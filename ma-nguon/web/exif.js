// Ghi EXIF (thời gian, tọa độ, ghi chú) vào JPEG để Google Photos, Windows... đọc được vị trí.
const Exif = (() => {
  const p2 = n => String(n).padStart(2, '0');
  const utf8 = s => [...new TextEncoder().encode(s)];
  const asc = s => [2, [...utf8(s), 0]];
  const rat = pairs => [5, pairs.flatMap(([a, b]) => [...u32(a), ...u32(b)]), pairs.length];
  const u32 = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255];
  const u16 = n => [n >> 8 & 255, n & 255];
  const size = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1 };
  function dms(v) { v = Math.abs(v); let t = Math.round(v * 3600 * 10000); const d = Math.floor(t / 36e6); t -= d * 36e6; const m = Math.floor(t / 6e5); return rat([[d, 1], [m, 1], [t - m * 6e5, 10000]]); }
  function ifd(entries, start) {
    const tags = Object.keys(entries).map(Number).sort((a, b) => a - b);
    let off = start + 2 + tags.length * 12 + 4; const head = [...u16(tags.length)], data = [];
    for (const t of tags) {
      const [type, bytes, count] = entries[t];
      head.push(...u16(t), ...u16(type), ...u32(count || bytes.length / size[type]));
      if (bytes.length <= 4) head.push(...bytes, ...Array(4 - bytes.length).fill(0));
      else { head.push(...u32(off)); data.push(...bytes); off += bytes.length; if (off & 1) { data.push(0); off++; } }
    }
    return [...head, 0, 0, 0, 0, ...data];
  }
  function app1(p) {
    const d = new Date(p.t), dt = `${d.getFullYear()}:${p2(d.getMonth() + 1)}:${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
    const z = -d.getTimezoneOffset(), tz = (z < 0 ? '-' : '+') + p2(Math.floor(Math.abs(z) / 60)) + ':' + p2(Math.abs(z) % 60);
    const main = { 0x0112: [3, u16(1)], 0x0131: asc('Anh Cong Viec'), 0x0132: asc(dt), 0x8769: [4, u32(0)] };
    if (p.note) main[0x010E] = asc(p.note.slice(0, 1000));
    if (p.lat != null) main[0x8825] = [4, u32(0)];
    const sub = { 0x9000: [7, utf8('0232')], 0x9003: asc(dt), 0x9004: asc(dt), 0x9011: asc(tz) };
    const cm = [p.note, p.addr, p.project].filter(Boolean).join(' | ').slice(0, 2000);
    if (cm) sub[0x9286] = [7, [...utf8('UNICODE'), 0, ...[...Array(cm.length).keys()].flatMap(i => u16(cm.charCodeAt(i)))]];
    const a = 8, b = a + ifd(main, a).length, sb = ifd(sub, b), c = b + sb.length;
    main[0x8769] = [4, u32(b)]; let gps = [];
    if (p.lat != null) {
      main[0x8825] = [4, u32(c)];
      const u = d.toISOString(), g = { 0: [1, [2, 3, 0, 0]], 1: asc(p.lat < 0 ? 'S' : 'N'), 2: dms(p.lat), 3: asc(p.lon < 0 ? 'W' : 'E'), 4: dms(p.lon), 7: rat([[d.getUTCHours(), 1], [d.getUTCMinutes(), 1], [d.getUTCSeconds(), 1]]), 18: asc('WGS-84'), 29: asc(u.slice(0, 10).replace(/-/g, ':')) };
      if (p.alt != null) { g[5] = [1, [p.alt < 0 ? 1 : 0]]; g[6] = rat([[Math.abs(Math.round(p.alt)), 1]]); }
      if (p.acc) g[31] = rat([[p.acc, 1]]);
      gps = ifd(g, c);
    }
    const body = [...utf8('Exif'), 0, 0, 0x4D, 0x4D, 0, 42, ...u32(8), ...ifd(main, a), ...sb, ...gps];
    return new Uint8Array([0xFF, 0xE1, ...u16(body.length + 2), ...body]);
  }
  return { put: (blob, p) => new Blob([blob.slice(0, 2), app1(p), blob.slice(2)], { type: 'image/jpeg' }) };
})();
