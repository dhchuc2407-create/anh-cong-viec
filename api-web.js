// Bản cho iPhone (và trình duyệt): ảnh nằm trong kho riêng của app (IndexedDB), không vào thư viện Ảnh.
if (!api) {
  let db;
  const open = () => db ? Promise.resolve(db) : new Promise((ok, no) => {
    const r = indexedDB.open('anh-cong-viec', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('files'); r.result.createObjectStore('kv'); };
    r.onsuccess = () => { db = r.result; db.onclose = () => { db = null; }; ok(db); }; r.onerror = () => no(r.error);
  });
  async function tx(store, mode, f) {
    const d = await open();
    return new Promise((ok, no) => {
      const t = d.transaction(store, mode); const q = f(t.objectStore(store));
      t.oncomplete = () => ok(q && q.result);
      t.onerror = t.onabort = () => no(t.error && t.error.name === 'QuotaExceededError' ? new Error('Máy hết chỗ trống. Hãy sao lưu rồi xóa bớt ảnh cũ.') : t.error || new Error('Không ghi được dữ liệu'));
    });
  }
  // Lưu dạng ArrayBuffer: iOS có lúc làm hỏng Blob nằm trong IndexedDB
  const get = async k => { const b = await tx('files', 'readonly', s => s.get(k)); if (!b) throw new Error('Không đọc được ảnh'); return new Blob([b], { type: 'image/jpeg' }); };
  const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ c >>> 8; return ~c >>> 0; };
  function zipper() {
    const parts = [], dir = []; let off = 0;
    const rec = (sig, f) => { const b = new DataView(new ArrayBuffer(f.reduce((s, x) => s + x[0], 4))); b.setUint32(0, sig, true); let o = 4; for (const [n, v] of f) { n === 2 ? b.setUint16(o, v, true) : b.setUint32(o, v, true); o += n; } return new Uint8Array(b.buffer); };
    const now = new Date(), dt = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, dd = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate();
    return {
      add(name, buf) {
        const nb = new TextEncoder().encode(name), u = new Uint8Array(buf), c = crc(u);
        const mid = [[2, 0x800], [2, 0], [2, dt], [2, dd], [4, c], [4, u.length], [4, u.length], [2, nb.length], [2, 0]];
        const h = rec(0x04034b50, [[2, 20], ...mid]);
        parts.push(h, nb, new Blob([u])); // Blob để trình duyệt có thể đẩy xuống đĩa
        dir.push(rec(0x02014b50, [[2, 20], [2, 20], ...mid, [2, 0], [2, 0], [2, 0], [4, 0], [4, off]]), nb);
        off += h.length + nb.length + u.length;
      },
      done() { const n = dir.length / 2, sz = dir.reduce((s, x) => s + x.length, 0); return new Blob([...parts, ...dir, rec(0x06054b50, [[2, 0], [2, 0], [2, n], [2, n], [4, sz], [4, off], [2, 0]])], { type: 'application/zip' }); },
    };
  }
  const files = async (ids, names) => { const f = []; for (let i = 0; i < ids.length; i++) f.push(new File([await get('photo/' + ids[i])], names[i], { type: 'image/jpeg' })); return f; };
  async function send(files) {
    if (navigator.canShare && navigator.canShare({ files })) {
      try { await navigator.share({ files }); return true; }
      catch (e) { if (e.name === 'AbortError') return false; if (e.name !== 'NotAllowedError') throw e; }
      // Safari đòi một lần chạm mới sau khi chuẩn bị file lâu
      return new Promise(ok => askTap('Đã chuẩn bị xong', files.length > 1 ? `${files.length} ảnh sẵn sàng để gửi.` : files[0].name, 'Gửi hoặc lưu vào Tệp', async () => {
        try { await navigator.share({ files }); ok(true); } catch (e) { ok(false); }
      }, () => ok(false)));
    }
    for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
    return true;
  }
  // Sao lưu toàn bộ: một file ZIP chứa danh mục và mọi file ảnh, đọc lại được bằng restore
  async function backup(index) {
    const z = zipper(); z.add('danh-muc.json', new TextEncoder().encode(index).buffer);
    for (const k of await tx('files', 'readonly', s => s.getAllKeys())) z.add('files/' + k + '.jpg', await (await get(k)).arrayBuffer());
    const d = new Date(), n = x => String(x).padStart(2, '0');
    return new File([z.done()], `Sao-luu-anh-cong-viec-${d.getFullYear()}${n(d.getMonth() + 1)}${n(d.getDate())}-${n(d.getHours())}${n(d.getMinutes())}.zip`, { type: 'application/zip' });
  }
  async function restore(file, each) {
    const bad = () => new Error('Đây không phải file sao lưu của app, hoặc file bị hỏng');
    const buf = async (a, b) => new DataView(await file.slice(a, b).arrayBuffer());
    if (file.size < 22) throw bad();
    const e = await buf(file.size - 22, file.size); if (e.getUint32(0, true) !== 0x06054b50) throw bad();
    const n = e.getUint16(10, true), at = e.getUint32(16, true), dir = await buf(at, at + e.getUint32(12, true)), list = [];
    for (let i = 0, o = 0; i < n; i++) {
      if (dir.getUint32(o, true) !== 0x02014b50) throw bad();
      const len = dir.getUint32(o + 24, true), nl = dir.getUint16(o + 28, true), off = dir.getUint32(o + 42, true);
      const name = new TextDecoder().decode(new Uint8Array(dir.buffer, o + 46, nl)); list.push({ name, a: off + 30 + nl, len, crc: dir.getUint32(o + 16, true) }); o += 46 + nl;
    }
    const m = list.find(x => x.name === 'danh-muc.json'); if (!m) throw bad();
    const read = async x => { const b = await file.slice(x.a, x.a + x.len).arrayBuffer(); if (b.byteLength !== x.len || crc(new Uint8Array(b)) !== x.crc) throw bad(); return b; };
    let index; try { index = JSON.parse(new TextDecoder().decode(await read(m))); } catch (x) { throw bad(); }
    if (!index || !Array.isArray(index.photos) || !Array.isArray(index.projects)) throw bad();
    const files = list.filter(x => /^files\/(photo|orig|thumb)\/[a-z0-9]+\.jpg$/.test(x.name)); let done = 0;
    for (const x of files) { const b = await read(x); await tx('files', 'readwrite', s => s.put(b, x.name.slice(6, -4))); each(++done, files.length); }
    return index;
  }
  const pickFile = () => new Promise(ok => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: '.zip,application/zip', hidden: true }); document.body.append(i); i.onchange = () => { ok(i.files[0]); i.remove(); }; i.oncancel = () => { ok(null); i.remove(); }; i.click(); });
  let watch = null, picked = null, lastGeo = 0;
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true });
  input.setAttribute('capture', 'environment'); document.body.append(input);
  input.onchange = () => { picked = input.files[0]; input.value = ''; if (picked) __event('captured'); };
  input.oncancel = () => __event('captureCancelled');
  const err = e => __event('gps', { state: e.code === 1 ? 'denied' : e.code === 2 ? 'off' : 'wait' });
  const M = {
    async init() {
      const index = await tx('kv', 'readonly', s => s.get('index'));
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      return { index: index || '', storageOk: true, hidden: true, root: '' };
    },
    saveIndex: a => tx('kv', 'readwrite', s => s.put(a.json, 'index')),
    createFolder: async a => a.name, renameFolder: async a => a.to, deleteFolder: async () => true,
    async savePhoto(a) {
      const o = { photo: a.jpg, orig: a.orig, thumb: a.thumb }, b = {};
      for (const k in o) if (o[k]) b[k] = await o[k].arrayBuffer();
      await tx('files', 'readwrite', s => { for (const k in b) s.put(b[k], k + '/' + a.id); });
      return a.base + '.jpg';
    },
    movePhoto: async a => a.file,
    deletePhoto: a => tx('files', 'readwrite', s => { for (const k of ['photo', 'orig', 'thumb']) s.delete(k + '/' + a.id); }),
    async missing(a) { const keys = new Set(await tx('files', 'readonly', s => s.getAllKeys())); return a.files.filter(f => !keys.has('photo/' + f[0])).map(f => f[0]); },
    async zip(a) {
      const z = zipper(), used = new Set();
      for (let i = 0; i < a.ids.length; i++) {
        let n = a.files[i]; for (let k = 2; used.has(n); k++) n = a.files[i].replace(/\.jpg$/, `_${k}.jpg`); used.add(n);
        z.add(`${a.folder}/${n}`, await (await get('photo/' + a.ids[i])).arrayBuffer());
      }
      const u = new Uint8Array(a.csv.length * 2); for (let i = 0; i < a.csv.length; i++) { const c = a.csv.charCodeAt(i); u[i * 2] = c & 255; u[i * 2 + 1] = c >> 8; }
      z.add(`${a.folder}/danh-sach.csv`, u.buffer);
      return send([new File([z.done()], a.folder + '.zip', { type: 'application/zip' })]);
    },
    share: async a => send(a.list || await files(a.ids, a.files.map(f => f[1]))),
    async geocode(a) {
      // Nominatim (OpenStreetMap): tối đa 1 lượt mỗi giây theo quy định sử dụng
      const w = lastGeo + 1100 - Date.now(); lastGeo = Math.max(Date.now(), lastGeo + 1100); if (w > 0) await new Promise(r => setTimeout(r, w));
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&accept-language=vi&lat=${a.lat}&lon=${a.lon}`);
        const d = (await r.json()).address || {};
        return [d.road, d.hamlet || d.neighbourhood || d.quarter, d.village || d.suburb || d.town, d.county || d.city_district, d.city, d.state].filter((x, i, l) => x && l.indexOf(x) === i).join(', ');
      } catch (e) { return ''; }
    },
    async location(a) {
      if (watch != null) { navigator.geolocation.clearWatch(watch); watch = null; }
      if (a.on && navigator.geolocation) watch = navigator.geolocation.watchPosition(p => { const c = p.coords; __event('gps', { state: 'ok', lat: c.latitude, lon: c.longitude, acc: Math.round(c.accuracy), alt: c.altitude == null ? null : Math.round(c.altitude), age: Math.max(0, Date.now() - p.timestamp) }); }, err, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    },
    perm: async () => ({ camera: true, location: true, precise: true, storage: true }),
    openCamera: async () => { input.click(); }, capturedDone: async () => { picked = null; },
    openMap: async a => { window.open(`https://www.google.com/maps/search/?api=1&query=${a.lat},${a.lon}`, '_blank'); },
    camera: async () => {}, vibrate: async () => { if (navigator.vibrate) navigator.vibrate(25); }, bars: async () => {}, openSettings: async () => {},
  };
  const urls = new Map();
  api = {
    native: false,
    call: async (m, a = {}) => M[m](a),
    async url(kind, p) {
      const k = `${kind}/${p.id}/${p.v || 0}`; let u = urls.get(k);
      if (!u) { u = URL.createObjectURL(await get(kind + '/' + p.id)); urls.set(k, u); if (urls.size > 400) { const [o, v] = urls.entries().next().value; URL.revokeObjectURL(v); urls.delete(o); } }
      return u;
    },
    backup, restore, pickFile, send,
    files: l => files(l.map(p => p.id), l.map(p => p.file)),
    blob: async (kind, p) => kind === 'captured' ? picked : get(kind + '/' + p.id),
  };
  // Có bản mới: tự nạp lại khi app đang rảnh
  if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if (!S.cam && !S.vid && !waiting && $('#sheet').hidden) location.reload(); });
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
}
