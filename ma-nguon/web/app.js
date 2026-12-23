'use strict';
const $ = (q, r = document) => r.querySelector(q);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const P = {
  camera: 'M3 8h4l2-3h6l2 3h4v11H3z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14 M16 16l5 5', gear: 'M4 7h10 M18 7h2 M4 17h2 M10 17h10 M16 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4 M8 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  more: 'M12 5v.01 M12 12v.01 M12 19v.01', back: 'M15 5l-7 7 7 7', x: 'M6 6l12 12 M18 6L6 18', plus: 'M12 5v14 M5 12h14', folder: 'M3 6h6l2 3h10v10H3z', share: 'M12 15V3 M8 7l4-4 4 4 M5 12v8h14v-8', move: 'M3 6h6l2 3h10v10H3z M9 14h6 M13 12l2 2-2 2', trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13',
  pen: 'M4 20l1-5L16 4l4 4L9 19z', pin: 'M12 21s7-6.5 7-11a7 7 0 0 0-14 0c0 4.500 7 11 7 11 M12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4', copy: 'M9 9h11v11H9z M5 15H4V4h11v1', check: 'M5 12l5 5 9-10', grid: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z', torch: 'M13 2L5 14h6l-1 8 8-12h-6z', zip: 'M4 8l2-4h12l2 4v12H4z M4 8h16 M12 11v6 M9 14l3 3 3-3', phone: 'M7 2h10v20H7z M11 18h2', down: 'M12 4v11 M7 11l5 5 5-5 M5 20h14', chev: 'M6 9l6 6 6-6',
};
const I = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;

// ---------- dữ liệu ----------
const D = { v: 1, projects: [], active: null, photos: [], notes: [], note: '', set: { corner: 'tr', text: 'm', time: true, gps: true, acc: false, addr: true, project: false, gallery: true, size: 2880 } };
const S = { view: 'home', pid: null, q: '', sort: 'new', sel: null, list: [], at: 0, cam: false, gps: { state: 'wait' }, addr: null, missing: new Set(), env: {} };
const proj = id => D.projects.find(p => p.id === id);
const photosOf = id => D.photos.filter(p => p.p === id);
const F = p => ({ ...p, folder: (proj(p.p) || {}).folder });
let saveChain = Promise.resolve();
const persist = () => saveChain = saveChain.catch(() => {}).then(() => api.call('saveIndex', { json: JSON.stringify(D) }));
const online = () => navigator.onLine !== false;

let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
const guard = f => async (...a) => { try { return await f(...a); } catch (e) { console.error(e); toast(e.message || 'Có lỗi, thử lại giúp'); } };

// ---------- hiển thị ----------
const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { seen.unobserve(e.target); load(e.target); } }), { rootMargin: '500px' });
async function load(img) { const p = D.photos.find(x => x.id === img.dataset.t); if (p) try { img.src = await api.url(img.dataset.big ? 'photo' : 'thumb', F(p)); } catch (e) { /* để ô trống */ } }
const thumb = p => `<img data-t="${p.id}" alt="">`;
const hydrate = r => r.querySelectorAll('img[data-t]:not([src])').forEach(i => seen.observe(i));

const dayKey = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
function dayName(k) { const n = Math.round((dayKey(Date.now()) - k) / 864e5); return n === 0 ? 'Hôm nay' : n === 1 ? 'Hôm qua' : ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'][new Date(k).getDay()] + ', ' + Stamp.date(k); }
function dist(a, b) { const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return Math.hypot(x, y) * 6371000; }
const far = m => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(m < 1e4 ? 1 : 0).replace('.', ',') + ' km';
const isNear = () => S.view === 'near' || (S.view === 'project' && S.sort === 'near');
const here = () => S.gps.state === 'ok' && Date.now() - S.gps.at < 60000 ? S.gps : null;

function find(q) {
  const w = plain(q).split(/\s+/).filter(Boolean);
  return D.photos.filter(p => { const h = plain([p.note, p.addr, (proj(p.p) || {}).name, Stamp.date(p.t), p.t && `${new Date(p.t).getDate()}/${new Date(p.t).getMonth() + 1}`, p.lat != null ? Stamp.coord(p) : ''].join(' ')); return w.every(x => h.includes(x)); });
}
function grid(list, showProj) {
  S.list = [];
  const cell = (p, extra) => { S.list.push(p.id); const s = S.sel && S.sel.has(p.id); return `<button class="ph${s ? ' sel' : ''}" data-a="photo" data-id="${p.id}" aria-label="${esc(p.note || 'Ảnh')} ${Stamp.time(p.t)}">${thumb(p)}${S.missing.has(p.id) ? '<span class="gone">File không còn trong máy</span>' : ''}${p.note || extra ? `<span class="cap">${extra ? extra + '<br>' : ''}<i>${esc(p.note)}</i></span>` : ''}${S.sel ? `<span class="ck">${I('check')}</span>` : ''}</button>`; };
  const h = here();
  if (S.view === 'near' || (S.view === 'project' && S.sort === 'near')) {
    if (!h) return `<p class="mute">Đang lấy vị trí hiện tại...</p>`;
    const a = list.filter(p => p.lat != null).map(p => [dist(h, p), p]).sort((x, y) => x[0] - y[0]);
    return `<div class="grid" style="margin-top:12px">${a.map(([d, p]) => cell(p, far(d) + (showProj ? ', ' + esc((proj(p.p) || {}).name) : ''))).join('')}</div>${a.length < list.length ? `<p class="mute sm">${list.length - a.length} ảnh không có tọa độ nên không hiện ở đây.</p>` : ''}`;
  }
  const days = new Map(); [...list].sort((a, b) => b.t - a.t).forEach(p => { const k = dayKey(p.t); days.has(k) ? days.get(k).push(p) : days.set(k, [p]); });
  return [...days].map(([k, l]) => `<h2>${dayName(k)} <span class="mute sm">${l.length} ảnh</span></h2><div class="grid${l.length > 2 ? ' mosaic' : ''}">${l.map(p => cell(p, showProj ? esc((proj(p.p) || {}).name) : '')).join('')}</div>`).join('');
}
const VER = '1.5';
const tab = (a, i, t, on, n) => `<button data-a="${a}" class="${on ? 'on' : ''}"${on ? ' aria-current="page"' : ''}>${I(i)}${t}${n ? `<em>${n > 99 ? '99+' : n}</em>` : ''}</button>`;
const dock = () => { const w = S.view; return `<nav class="dock">${tab('home', 'folder', 'Dự án', w === 'home' || w === 'project')}${tab('all', 'grid', 'Tất cả', w === 'all')}<button class="cam" data-a="shoot" aria-label="Chụp ảnh">${I('camera')}</button>${api.native ? tab('near', 'pin', 'Gần tôi', w === 'near') : tab('gal', 'down', 'Lưu ảnh', false, notInGallery(D.photos).length)}${tab('settings', 'gear', 'Cài đặt', w === 'settings')}</nav>`; };
const selBar = () => { const d = S.sel.size ? '' : ' disabled'; return `<nav class="dock three"><button class="act" data-a="selshare"${d}>${I('share')}Gửi</button><button class="act" data-a="selmove"${d}>${I('move')}Chuyển</button><button class="act" data-a="seldel"${d}>${I('trash')}Xóa</button></nav>`; };
const selHead = () => `<header class="head sel"><button class="gb" data-a="unsel" aria-label="Bỏ chọn">${I('x')}</button><h1>${S.sel.size ? 'Đã chọn ' + S.sel.size : 'Chọn ảnh'}</h1><button class="btn" data-a="selall">Tất cả</button></header>`;

function notices() {
  let h = '';
  if (!api.native && !standalone) h += iOS
    ? `<div class="note"><b>Thêm app vào màn hình chính trước khi chụp</b>Trong Safari, bấm nút Chia sẻ rồi chọn "Thêm vào MH chính". Ảnh chụp ngay trong Safari sẽ không tự chuyển sang app.</div>`
    : /Android/.test(navigator.userAgent) ? `<div class="note"><b>Máy Android nên dùng bản cài đặt</b>Bản này lưu ảnh thành thư mục thật trong máy.<br><a class="btn p" href="AnhCongViec.apk" download>Tải app cho Android</a></div>` : '';
  if (S.env.needStorage) h += `<div class="note"><b>App cần quyền lưu ảnh vào máy</b><button class="btn p" data-a="storage">Cho phép</button></div>`;
  else if (S.env.storageOk === false) h += `<div class="note"><b>Không ghi được vào thư mục ảnh</b>Kiểm tra bộ nhớ còn trống không, rồi mở lại app.</div>`;
  else if (S.env.hidden === false) h += `<div class="note"><b>Máy này không cho ẩn thư mục ảnh</b>Ảnh vẫn nằm riêng từng thư mục, nhưng có thể hiện trong thư viện ảnh.</div>`;
  if (!api.native) { const n = D.photos.filter(p => !p.bk && !p.g).length; if (n >= 20) h += `<div class="note"><b>${n} ảnh chỉ có trong app này</b>Nếu xóa app khỏi màn hình chính thì ảnh mất theo. Vào Cài đặt, bấm "Tạo file sao lưu" để cất một bản vào Tệp.</div>`; }
  return h;
}

function render() {
  const m = $('#main'), v = S.view; let h = '';
  document.body.className = 'v-' + v;
  if (v === 'home') {
    h = S.sel ? selHead() : `<header class="head"><div><h1>Ảnh công việc</h1><p>${D.photos.length ? `${D.photos.length} ảnh trong ${D.projects.length} dự án` : 'Chụp, ghi chú và cất ảnh theo dự án'}</p></div><button class="gb" data-a="new" aria-label="Dự án mới">${I('plus')}</button></header>`;
    h += `<label class="search">${I('search')}<input id="q" type="search" placeholder="Tìm ghi chú, địa chỉ, ngày" value="${esc(S.q)}" autocomplete="off" enterkeyhint="search" aria-label="Tìm ảnh"><button data-a="clearq" aria-label="Xóa tìm kiếm"${S.q ? '' : ' hidden'}>${I('x')}</button></label><div id="body"></div>`;
    m.innerHTML = h + (S.sel ? selBar() : dock()); body(); return;
  }
  if (v === 'project') {
    const p = proj(S.pid), l = photosOf(S.pid), na = l.filter(x => x.lat != null && !x.addr).length, c = newest(l)[0];
    if (S.sel) h = selHead();
    else h = `<header class="cover${c ? '' : ' none'}">${c ? big(c) : ''}<div class="ctl"><button class="gb" data-a="home" aria-label="Quay lại">${I('back')}</button><button class="gb" data-a="pmenu" aria-label="Tùy chọn dự án">${I('more')}</button></div><div class="ttl"><h1>${esc(p.name)}</h1><p>${l.length ? `${l.length} ảnh, mới nhất ${Stamp.date(c.t)}` : 'Chưa có ảnh'}</p></div></header>`;
    if (l.length) h += (S.sel ? '' : `<div class="tools"><div class="seg"><button data-a="sort" data-v="new" class="${S.sort === 'new' ? 'on' : ''}">Theo ngày</button><button data-a="sort" data-v="near" class="${S.sort === 'near' ? 'on' : ''}">Gần tôi</button></div><button class="btn" data-a="select">Chọn</button></div>${galleryRow(l)}${na ? `<button class="row" data-a="fill">${I('pin')}<span>${na} ảnh chưa có địa chỉ<small>Bấm để điền khi có mạng</small></span></button>` : ''}`) + grid(l);
    else h += `<div class="empty">${I('camera')}<b>Bấm nút máy ảnh để chụp</b><p>Ảnh sẽ vào thẳng dự án này.</p></div>`;
  } else if (v === 'all' || v === 'near') {
    h = S.sel ? selHead() : `<header class="head"><div><h1>${v === 'all' ? 'Tất cả ảnh' : 'Ảnh gần tôi'}</h1><p>${v === 'all' ? 'Mọi dự án, mới nhất ở trên' : 'Gần chỗ đang đứng nhất ở trên'}</p></div>${D.photos.length ? '<button class="btn" data-a="select">Chọn</button>' : ''}</header>`;
    h += D.photos.length ? grid(D.photos, true) : `<div class="empty">${I('camera')}<b>Chưa có ảnh nào</b><p>Bấm nút máy ảnh để chụp tấm đầu tiên.</p></div>`;
  } else {
    const s = D.set, chk = (k, t, d) => `<label class="row"><span>${t}${d ? `<small>${d}</small>` : ''}</span><input type="checkbox" role="switch" data-set="${k}"${s[k] ? ' checked' : ''}></label>`;
    const seg = (k, o) => `<div class="seg${o.length > 3 ? ' four' : ''}">${o.map(([v, t]) => `<button data-a="set" data-k="${k}" data-v="${v}" class="${s[k] == v ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    h = `<header class="head"><div><h1>Cài đặt</h1><p>Xem trước chữ in lên ảnh</p></div></header>
      <canvas id="demo"></canvas>
      <h2>Vị trí khung chữ</h2>${seg('corner', [['tl', 'Trên trái'], ['tr', 'Trên phải'], ['bl', 'Dưới trái'], ['br', 'Dưới phải']])}
      <h2>Cỡ chữ</h2>${seg('text', [['s', 'Nhỏ'], ['m', 'Vừa'], ['l', 'Lớn']])}
      <h2>In lên ảnh</h2><div class="card">${chk('time', 'Ngày giờ')}${chk('gps', 'Tọa độ GPS')}${chk('acc', 'Sai số GPS', 'Ví dụ ±5m')}${chk('addr', 'Địa chỉ', api.native ? 'Chỉ có khi máy có mạng' : 'Cần mạng. Tọa độ được gửi tới OpenStreetMap để tra địa chỉ.')}${chk('project', 'Tên dự án')}</div>
      <h2>Thư viện ảnh của máy</h2><div class="card"><label class="row"><span>Chỉ lưu trong app<small>${api.native ? 'Đang tắt thì ảnh chụp xong tự vào thư viện, mỗi dự án một album' : 'Đang tắt thì đóng máy ảnh là hiện bảng lưu vào app Ảnh'}</small></span><input type="checkbox" role="switch" data-only${s.gallery ? '' : ' checked'}></label>${api.native ? '' : `<button class="row" data-a="hand">${I('down')}<span>Lưu từng ảnh bằng tay<small>Dùng khi bảng của iPhone không có "Lưu hình ảnh"</small></span></button>`}</div>
      <h2>Cỡ ảnh lưu</h2>${seg('size', [[1920, 'Nhẹ'], [2880, 'Vừa'], [4032, 'Lớn nhất']])}
      <h2>Ảnh nằm ở đâu</h2><p class="mute">${api.native ? 'Bộ nhớ trong, thư mục Documents, AnhCongViec, mỗi dự án một thư mục. Mở được bằng app File của máy hoặc khi cắm cáp vào máy tính. Gỡ app thì ảnh vẫn còn, nhưng app cài lại sẽ không tự đọc được ảnh cũ. Khi có bản mới, cài đè lên, không gỡ bản cũ.' : 'Trong kho riêng của app. Xóa app khỏi màn hình chính là mất ảnh trong app, nên hãy lưu vào thư viện Ảnh, hoặc mở dự án và chọn "Gửi cả dự án" để cất vào Tệp.'}</p>
      ${api.native ? '' : `<h2>Sao lưu toàn bộ</h2><div class="card"><button class="row" data-a="backup">${I('zip')}<span>Tạo file sao lưu<small>Mọi dự án, ảnh và ghi chú trong một file</small></span></button><button class="row" data-a="restore">${I('down')}<span>Khôi phục từ file sao lưu<small>Dùng khi thêm lại app hoặc đổi iPhone</small></span></button></div>`}
      <p class="mute sm">Phiên bản ${VER}${api.native ? '' : '. Dữ liệu địa chỉ © người đóng góp OpenStreetMap'}</p>`;
  }
  m.innerHTML = h + (S.sel ? selBar() : dock()); hydrate(m); demo();
}
const newest = l => [...l].sort((a, b) => b.t - a.t);
const big = p => `<img data-t="${p.id}" data-big="1" alt="">`;
function body() {
  const b = $('#body'), q = S.q.trim();
  if (q) { const l = find(q); b.innerHTML = l.length ? (S.sel ? '' : `<div class="tools"><span class="mute">Tìm thấy ${l.length} ảnh</span><button class="btn" data-a="select">Chọn</button></div>`) + grid(l, true) : `<div class="empty">${I('search')}<b>Không tìm thấy ảnh nào</b><p>Thử từ khác, gõ không dấu cũng được.</p></div>`; }
  else if (!D.projects.length) b.innerHTML = notices() + `<div class="empty">${I('folder')}<b>Tạo dự án đầu tiên</b><p>Mỗi dự án là một thư mục ảnh riêng, tách khỏi ảnh cá nhân.</p><button class="btn p" data-a="new">${I('plus')}Dự án mới</button></div>`;
  else {
    const last = p => photosOf(p.id).reduce((m, x) => Math.max(m, x.t), p.created);
    const cur = proj(D.active) || D.projects[0], rest = D.projects.filter(p => p !== cur).sort((a, c) => last(c) - last(a)), cl = newest(photosOf(cur.id)), rc = newest(D.photos).slice(0, 12);
    S.list = rc.map(p => p.id);
    b.innerHTML = notices() + galleryRow(D.photos)
      + `<article class="proj on hero${cl.length ? '' : ' none'}"><button data-a="open" data-id="${cur.id}">${cl[0] ? big(cl[0]) : ''}<span class="tag">Đang chụp vào đây</span><span class="ttl"><b>${esc(cur.name)}</b><small>${cl.length ? `${cl.length} ảnh, mới nhất ${Stamp.date(cl[0].t)}` : 'Chưa có ảnh'}</small></span></button></article>`
      + (D.photos.length > 1 ? `<h2>Mới chụp</h2><div class="reel">${rc.map(p => `<button class="ph" data-a="photo" data-id="${p.id}" aria-label="${esc(p.note || 'Ảnh')} ${Stamp.time(p.t)}">${thumb(p)}${p.note ? `<span class="cap"><i>${esc(p.note)}</i></span>` : ''}</button>`).join('')}</div>` : '')
      + `<h2>Dự án khác</h2><div class="folders">${rest.map(p => { const l = newest(photosOf(p.id)); return `<article class="proj"><button data-a="open" data-id="${p.id}"><span class="pic">${l[0] ? thumb(l[0]) : I('folder')}</span><b>${esc(p.name)}</b><small>${l.length ? `${l.length} ảnh, ${Stamp.date(l[0].t)}` : 'Chưa có ảnh'}</small></button></article>`; }).join('')}<button class="add" data-a="new">${I('plus')}Dự án mới</button></div>`;
  }
  hydrate(b);
}
function demo() {
  const c = $('#demo'); if (!c) return; c.width = 1200; c.height = 900; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 900); g.addColorStop(0, '#5E93BF'); g.addColorStop(.62, '#C9DCE8'); g.addColorStop(.63, '#6E8B57'); g.addColorStop(1, '#47603A'); x.fillStyle = g; x.fillRect(0, 0, 1200, 900);
  x.fillStyle = '#A9AAA5'; x.fillRect(560, 130, 38, 700); x.fillRect(440, 200, 280, 20); x.strokeStyle = '#333'; x.lineWidth = 4; for (const k of [450, 580, 708]) { x.beginPath(); x.moveTo(0, 150); x.quadraticCurveTo(k / 2, 230, k, 190); x.quadraticCurveTo((k + 1200) / 2, 240, 1200, 150); x.stroke(); }
  Stamp.draw(x, 1200, 900, { t: Date.now(), lat: 14.341728, lon: 108.090911, acc: 5, addr: 'Tên đường, xã, tỉnh', project: (proj(D.active) || { name: 'Tên dự án' }).name, note: 'Trụ 19' }, D.set);
}

// ---------- bảng trượt ----------
let sheetClose = null;
function sheet(html, onClose) { const s = $('#sheet'); const old = sheetClose; sheetClose = null; if (old) old(); s.innerHTML = `<div class="panel" role="dialog" aria-modal="true">${html}</div>`; s.hidden = false; sheetClose = onClose || null; return $('.panel', s); }
function closeSheet() { const s = $('#sheet'); if (s.hidden) return; s.hidden = true; s.innerHTML = ''; const f = sheetClose; sheetClose = null; if (f) f(); }
function ask(title, text, yes, bad) { return new Promise(ok => { let r = false; const p = sheet(`<h3>${esc(title)}</h3><p>${esc(text)}</p><div class="two"><button class="btn" data-x>Thôi</button><button class="btn ${bad ? 'bad' : 'p'}" data-y>${esc(yes)}</button></div>`, () => ok(r)); $('[data-x]', p).onclick = closeSheet; $('[data-y]', p).onclick = () => { r = true; closeSheet(); }; }); }
function askTap(title, text, btn, go, no) { let done = false; const p = sheet(`<h3>${esc(title)}</h3><p>${esc(text)}</p><button class="btn p w" data-y>${esc(btn)}</button>`, () => { if (!done) no(); }); $('[data-y]', p).onclick = () => { done = true; go(); closeSheet(); }; }
function prompt2(title, val, btn, o = {}) {
  return new Promise(ok => {
    let r = null;
    const p = sheet(`<h3>${esc(title)}</h3>${o.area ? `<textarea rows="3" maxlength="500" placeholder="${esc(o.ph || '')}">${esc(val)}</textarea>` : `<input type="text" maxlength="80" placeholder="${esc(o.ph || '')}" value="${esc(val)}" autocomplete="off">`}${o.chips && o.chips.length ? `<div class="chips">${o.chips.map(c => `<button class="chip">${esc(c)}</button>`).join('')}</div>` : ''}<div class="two">${o.clear && val ? '<button class="btn" data-c>Xóa ghi chú</button>' : '<button class="btn" data-x>Thôi</button>'}<button class="btn p" data-y>${esc(btn)}</button></div>`, () => ok(r));
    const i = $('textarea,input', p); const go = v => { r = v.trim(); closeSheet(); };
    $('[data-y]', p).onclick = () => go(i.value); if ($('[data-x]', p)) $('[data-x]', p).onclick = closeSheet; if ($('[data-c]', p)) $('[data-c]', p).onclick = () => go('');
    p.querySelectorAll('.chip').forEach(c => c.onclick = () => { i.value = c.textContent; i.focus(); });
    if (!o.area) i.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) go(i.value); };
    i.focus(); i.setSelectionRange(i.value.length, i.value.length);
  });
}
function menu(title, items) { const p = sheet(`<h3>${esc(title)}</h3>${items.map((x, i) => `<button class="row${x.bad ? ' bad' : ''}" data-i="${i}">${I(x.i)}<span>${esc(x.t)}${x.d ? `<small>${esc(x.d)}</small>` : ''}</span></button>`).join('')}`); p.querySelectorAll('.row').forEach(b => b.onclick = () => { closeSheet(); items[b.dataset.i].f(); }); }
function pickProject(title, except) {
  return new Promise(ok => {
    let r = null; const l = D.projects.filter(p => p.id !== except);
    const p = sheet(`<h3>${esc(title)}</h3><button class="row" data-n>${I('plus')}<span>Dự án mới</span></button>${l.map(x => `<button class="row" data-p="${x.id}">${I('folder')}<span>${esc(x.name)}<small>${photosOf(x.id).length} ảnh</small></span>${x.id === D.active ? I('check') : ''}</button>`).join('')}`, () => ok(r));
    p.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { r = b.dataset.p; closeSheet(); });
    $('[data-n]', p).onclick = () => { sheetClose = null; closeSheet(); newProject().then(ok); };
  });
}

// iPhone: bàn phím che phần dưới màn hình, đẩy bảng lên theo
if (window.visualViewport && iOS) { const f = () => { $('#sheet').style.paddingBottom = Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop) + 'px'; }; visualViewport.addEventListener('resize', f); visualViewport.addEventListener('scroll', f); }

// ---------- dự án ----------
const folderName = s => s.replace(/[\\/:*?"<>|\x00-\x1f]/g, '-').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 60).trim() || 'Du an';
async function storage() {
  if (!S.env.needStorage) return true;
  const p = await api.call('perm', { storage: true });
  if (!p.storage) { toast('Chưa có quyền lưu ảnh'); if (await ask('Cần quyền lưu ảnh', 'Mở cài đặt của app, vào Quyền và bật Bộ nhớ.', 'Mở cài đặt')) api.call('openSettings'); return false; }
  Object.assign(S.env, await api.call('init')); render(); return true;
}
async function newProject() {
  if (!await storage()) return null;
  const name = await prompt2('Dự án mới', '', 'Tạo', { ph: 'Ví dụ: Trạm biến áp Kon Tum' }); if (!name) return null;
  const same = D.projects.find(p => plain(p.name) === plain(name)); if (same) { toast('Đã có dự án này'); D.active = same.id; persist(); return same.id; }
  try {
    const p = { id: uid(), name, folder: await api.call('createFolder', { name: folderName(name) }), created: Date.now() };
    D.projects.push(p); D.active = p.id; await persist(); render(); return p.id;
  } catch (e) { toast(e.message); return null; }
}
function projectMenu() {
  const p = proj(S.pid), l = photosOf(p.id);
  const items = [
    { i: 'pen', t: 'Đổi tên dự án', f: guard(async () => { const n = await prompt2('Đổi tên dự án', p.name, 'Lưu'); if (!n || n === p.name) return; await queue(async () => { p.folder = await api.call('renameFolder', { from: p.folder, to: folderName(n) }); p.name = n; await persist(); }); render(); }) },
    ...(l.length ? [{ i: 'zip', t: 'Gửi cả dự án', d: 'Một file ZIP gồm ảnh và bảng danh sách Excel', f: guard(() => zipProject(p)) }] : []),
    { i: 'trash', t: 'Xóa dự án', bad: true, f: guard(async () => {
      if (!await ask('Xóa dự án?', l.length ? `"${p.name}" và ${l.length} ảnh sẽ bị xóa hẳn. ${delText()}` : `Xóa dự án trống "${p.name}".`, l.length ? `Xóa ${l.length} ảnh` : 'Xóa', true)) return;
      await removePhotos(photosOf(p.id).map(x => x.id)); await api.call('deleteFolder', { name: p.folder });
      D.projects = D.projects.filter(x => x !== p); if (D.active === p.id) D.active = D.projects.length ? D.projects[D.projects.length - 1].id : null;
      await persist(); S.view = 'home'; render();
    }) },
  ];
  if (D.active !== p.id) items.unshift({ i: 'camera', t: 'Chụp vào dự án này', f: () => { D.active = p.id; persist(); render(); } });
  menu(p.name, items);
}
function csv(l) {
  const cell = v => { v = String(v == null ? '' : v).replace(/[\t\r\n]+/g, ' '); if (/^[=+@]/.test(v)) v = "'" + v; return v.includes('"') ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return '\ufeff' + [['STT', 'Ghi chú', 'Thời gian', 'Vĩ độ', 'Kinh độ', 'Sai số (m)', 'Địa chỉ', 'Bản đồ', 'Tên file'], ...l.map((p, i) => [i + 1, p.note, Stamp.time(p.t), p.lat != null ? p.lat.toFixed(6) : '', p.lon != null ? p.lon.toFixed(6) : '', p.acc, p.addr, p.lat != null ? `https://www.google.com/maps?q=${p.lat.toFixed(6)},${p.lon.toFixed(6)}` : '', p.file])].map(r => r.map(cell).join('\t')).join('\r\n');
}
async function zipProject(p) {
  const l = photosOf(p.id).filter(x => !S.missing.has(x.id)).sort((a, b) => a.t - b.t); toast(`Đang đóng gói ${l.length} ảnh...`);
  const ok = await api.call('zip', { folder: p.folder, ids: l.map(x => x.id), files: l.map(x => x.file), csv: csv(l) });
  if (ok && !api.native) { l.forEach(x => { x.bk = 1; }); persist(); render(); }
}
const delText = () => api.native ? 'Xóa cả bản trong thư viện ảnh do app chép vào. Không lấy lại được.' : 'Không lấy lại được. Bản đã lưu vào thư viện Ảnh vẫn còn.';
const removePhotos = ids => queue(async () => { for (const id of ids) { const p = D.photos.find(x => x.id === id); if (!p) continue; await api.call('deletePhoto', { id, folder: F(p).folder, file: p.file }); if (api.native && p.g) await api.call('ungallery', { uri: p.g }); D.photos = D.photos.filter(x => x !== p); } await persist(); });
async function movePhotos(ids) {
  const cur = D.photos.find(p => p.id === ids[0]).p, to = await pickProject('Chuyển vào dự án', cur); if (!to) return false;
  await queue(async () => { for (const id of ids) { const p = D.photos.find(x => x.id === id); if (!p || p.p === to) continue; p.file = await api.call('movePhoto', { from: F(p).folder, file: p.file, to: proj(to).folder }); p.p = to; p.v = (p.v || 0) + 1; if (D.set.project) await restamp(p); else if (p.g) await gallery(p); } await persist(); });
  toast(`Đã chuyển ${ids.length} ảnh sang ${proj(to).name}`); return true;
}
const sharePhotos = ids => { const l = ids.map(id => D.photos.find(p => p.id === id)).filter(p => p && !S.missing.has(p.id)); if (!l.length) return toast('File không còn trong máy'); return api.call('share', { ids: l.map(p => p.id), files: l.map(p => [F(p).folder, p.file]) }); };

// ---------- lưu ảnh ----------
let chain = Promise.resolve(), waiting = 0;
function queue(f) { waiting++; const r = chain.then(f); chain = r.catch(() => {}).then(() => { waiting--; }); return r; }
const toBlob = (c, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('Máy thiếu bộ nhớ để xử lý ảnh')), 'image/jpeg', q));
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const fileBase = p => { const d = new Date(p.t), z = n => String(n).padStart(2, '0'); const s = plain(p.note || '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40); return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}` + (s ? '_' + s : ''); };
const info = p => ({ ...p, project: (proj(p.p) || {}).name });
const fonts = () => Promise.all(['600', '700'].map(w => document.fonts.load(`${w} 20px "Be Vietnam Pro"`, 'Trụ ảnh 1'))).catch(() => {});

async function store(src, p) { // src: ImageBitmap hoặc canvas
  const k = Math.min(1, D.set.size / Math.max(src.width, src.height)), w = Math.round(src.width * k), h = Math.round(src.height * k);
  const c = canvas(w, h), x = c.getContext('2d'); x.drawImage(src, 0, 0, w, h); if (src.close) src.close();
  const s = Math.min(w, h), t = canvas(360, 360); t.getContext('2d').drawImage(c, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 360, 360);
  const orig = await toBlob(c, .88), th = await toBlob(t, .78);
  Stamp.draw(x, w, h, info(p), D.set);
  const jpg = Exif.put(await toBlob(c, .9), info(p)); c.width = t.width = 0;
  p.file = await api.call('savePhoto', { id: p.id, folder: F(p).folder, base: fileBase(p), jpg, orig, thumb: th }); await gallery(p);
  D.photos.push(p); await persist();
}
// p.g: bản chép trong thư viện ảnh (Android: địa chỉ bản chép; iPhone: 1 khi đã lưu)
async function gallery(p) {
  if (!api.native || !D.set.gallery || p.only) return;
  try { p.g = await api.call('gallery', { folder: F(p).folder, file: p.file, old: p.g || null }); } catch (e) { console.error(e); toast('Ảnh đã lưu trong dự án, nhưng chưa chép được vào thư viện'); }
}
const notInGallery = l => D.set.gallery ? l.filter(p => !p.g && !p.only && !S.missing.has(p.id)) : [];
const galleryRow = l => { const n = api.native ? notInGallery(l).length : 0; return n && !S.sel ? `<button class="row galrow" data-a="gal">${I('down')}<span>Chép ${n} ảnh cũ vào thư viện ảnh</span></button>` : ''; };
// iPhone: web app không được tự ghi vào app Ảnh. Cách ngắn nhất là mở thẳng bảng chia sẻ ngay trong cú chạm,
// nên file phải được chuẩn bị sẵn từ lúc chụp.
const ready = new Map(), rkey = p => p.id + '.' + (p.v || 0);
const pending = () => notInGallery(D.photos).sort((a, b) => a.t - b.t).slice(0, 30);
async function prep() {
  if (api.native) return; const l = pending(), keep = new Set(l.map(rkey));
  for (const k of ready.keys()) if (!keep.has(k)) ready.delete(k);
  for (const p of l) { const k = rkey(p); if (!ready.has(k)) ready.set(k, (await api.files([p]))[0]); }
}
function saveNow() {
  const l = pending(); if (!l.length && !waiting) return toast(D.set.gallery ? 'Mọi ảnh đã có trong thư viện' : 'Đang bật "Chỉ lưu trong app"');
  if (!waiting && l.every(p => ready.has(rkey(p)))) return shareOut(l); // gọi ngay, không chờ gì
  return chain.then(prep).then(() => { const n = pending(); if (n.length) return shareOut(n); });
}
async function shareOut(l) {
  const files = l.map(p => ready.get(rkey(p)));
  const saved = async () => { l.forEach(p => { p.g = 1; }); await persist(); prep().catch(() => {}); if (!S.cam && !S.vid && $('#sheet').hidden) render(); const n = notInGallery(D.photos).length; toast(n ? `Còn ${n} ảnh, bấm Lưu ảnh để lưu tiếp` : `Đã lưu ${l.length} ảnh`); };
  if (!navigator.canShare || !navigator.canShare({ files })) { if (iOS) return byHand(l, saved); await api.send(files); return saved(); }
  try { await navigator.share({ files }); } catch (e) {
    if (e.name === 'NotAllowedError') return askTap(`Lưu ${l.length} ảnh vào máy`, 'iPhone cần thêm một lần chạm.', 'Lưu ảnh', () => shareOut(l), () => {});
    if (e.name === 'InvalidStateError') return toast('Bảng lưu đang kẹt, hãy đóng hẳn app rồi mở lại');
    return toast('Chưa lưu vào máy. Bấm Lưu ảnh khi cần.');
  }
  return saved();
}
async function byHand(l, saved) { // máy không có nút "Lưu hình ảnh"
  const p = sheet(`<h3>Lưu từng ảnh</h3><p>Nhấn giữ vào ảnh khoảng 1 giây, rồi chọn "Lưu vào Ảnh".</p><div class="hand"></div><button class="btn p w" data-y>Đã lưu xong</button><button class="btn w ghost" data-x>Để sau</button>`);
  $('[data-y]', p).onclick = () => { closeSheet(); guard(saved)(); }; $('[data-x]', p).onclick = closeSheet;
  for (const x of l) { const i = new Image(); i.alt = x.note || 'Ảnh'; i.src = await api.url('photo', F(x)); $('.hand', p).append(i); }
}
async function saveGallery() {
  if (!api.native) return saveNow();
  const l = notInGallery(S.view === 'project' ? photosOf(S.pid) : D.photos).slice(0, 50); if (!l.length) return;
  toast('Đang chép vào thư viện ảnh...');
  await queue(async () => { for (const p of l) if (D.photos.includes(p)) await gallery(p); await persist(); });
  render(); if (l.every(p => p.g)) toast(`Đã chép ${l.length} ảnh vào thư viện`);
}
async function restamp(p) { // vẽ lại chữ từ ảnh gốc
  const bmp = await createImageBitmap(await api.blob('orig', F(p))), c = canvas(bmp.width, bmp.height), x = c.getContext('2d');
  x.drawImage(bmp, 0, 0); bmp.close(); Stamp.draw(x, c.width, c.height, info(p), D.set);
  const jpg = Exif.put(await toBlob(c, .9), info(p)); c.width = 0;
  p.file = await api.call('savePhoto', { id: p.id, folder: F(p).folder, base: fileBase(p), jpg, oldFolder: F(p).folder, oldFile: p.file });
  p.v = (p.v || 0) + 1; p.bk = 0; if (api.native) await gallery(p); else p.g = 0;
}
function meta() {
  const g = S.gps.state === 'ok' && Date.now() - S.gps.at < 20000 ? S.gps : null;
  return { id: uid(), p: D.active, t: Date.now(), note: D.note, ...(D.set.gallery ? {} : { only: 1 }), lat: g ? g.lat : null, lon: g ? g.lon : null, acc: g ? g.acc : null, alt: g ? g.alt : null, addr: g && S.addr && S.addr.text && dist(S.addr, g) < 60 ? S.addr.text : '' };
}
// Ảnh vừa chụp mà chưa kịp có tọa độ hoặc địa chỉ: bổ sung khi có, trong 45 giây
let late = [];
function fillLate() {
  late = late.filter(p => Date.now() - p.t < 45000 && (p.lat == null || !p.addr));
  for (const p of late) {
    const g = S.gps; let ch = false;
    if (p.lat == null && g.state === 'ok' && g.at >= p.t - 5000) ch = true;
    const pos = p.lat != null ? p : ch ? g : null, ad = pos && !p.addr && S.addr && S.addr.text && dist(S.addr, pos) < 60 ? S.addr.text : '';
    if (!ch && !ad) continue;
    const add = ch ? { lat: g.lat, lon: g.lon, acc: g.acc, alt: g.alt } : {}; if (ad) add.addr = ad;
    if (p.filling) continue; p.filling = true;
    queue(async () => { delete p.filling; if (!D.photos.includes(p)) return; Object.assign(p, add); await restamp(p); await persist(); }).then(() => { prep().catch(() => {}); refresh(); }, () => {});
  }
}
function refresh() { if (S.cam) lastThumb(); if (S.vid) showPhoto(); else if (!S.cam && $('#sheet').hidden && !S.q && !S.sel) render(); }

const address = async p => String(await api.call('geocode', { lat: p.lat, lon: p.lon }) || '').replace(/^[A-Z0-9]{4,}\+[A-Z0-9]{2,},?\s*/, '').replace(/,?\s*(\d{5,6})?,?\s*(Việt Nam|Vietnam)$/i, '').trim();
let geoBusy = false;
async function lookup() {
  const g = S.gps; if (geoBusy || g.state !== 'ok' || !online() || !D.set.addr) return;
  if (S.addr && dist(S.addr, g) < 40 && (S.addr.text || Date.now() - S.addr.at < 20000)) return;
  geoBusy = true; try { const text = await address(g); S.addr = { lat: g.lat, lon: g.lon, text, at: Date.now() }; preview(); fillLate(); } catch (e) { /* thử lại lần sau */ } finally { geoBusy = false; }
}
on('gps', g => {
  if (g.state !== 'ok' && S.gps.state === 'ok' && g.state === 'wait' && Date.now() - S.gps.at < 20000) return;
  S.gps = { ...g, at: Date.now() - (g.age || 0) };
  if (S.cam) { gpsLine(); preview(); lookup(); } fillLate();
  if (isNear() && !S.cam && !S.near && here()) { S.near = true; render(); }
});
const locate = v => api.call('location', { on: v }).catch(() => {});

// ---------- máy ảnh ----------
let stream = null, track = null, still = true, shooting = false, starting = false;
async function openCamera() {
  if (!D.active) { if (!await newProject()) return; }
  if (!await storage()) return;
  S.cam = true; S.zoom = 1; S.torch = false;
  const c = $('#camera'); c.hidden = false; bars(); api.call('camera', { on: true });
  c.innerHTML = `<div class="ctop"><button class="ib" data-a="camclose" aria-label="Đóng máy ảnh">${I('x')}</button><button class="pill" data-a="campick">${I('folder')}<span></span>${I('chev')}</button><button class="ib" data-a="torch" aria-label="Đèn" hidden>${I('torch')}</button></div>
  <div class="find"><video autoplay playsinline muted></video><canvas></canvas><div class="zoom"></div><div class="blink"></div><div class="msg" hidden></div></div>
  <button class="gps" data-a="gps"></button>
  <div class="nb"><button class="t" data-a="note">${I('pen')}<span></span></button><button class="plus" data-a="plus" aria-label="Tăng số trong ghi chú">+1</button></div>
  <div class="shut"><button class="last" data-a="last" aria-label="Xem ảnh vừa chụp"></button><button class="trigger" data-a="snap" aria-label="Chụp"></button><button class="sysc" data-a="sys" aria-label="Chụp bằng máy ảnh của điện thoại">${I('phone')}Máy ảnh</button></div>`;
  camText(); gpsLine(); lastThumb(); fonts().then(preview);
  const p = await api.call('perm', { camera: true, location: true });
  locate(true);
  if (!p.camera) return camMsg('App chưa được dùng máy ảnh', 'Mở cài đặt', () => api.call('openSettings'));
  await startStream();
}
function camMsg(t, b, f) { const m = $('#camera .msg'); if (!m) return; m.hidden = !t; if (!t) return; m.innerHTML = `<b>${esc(t)}</b><button class="btn">${esc(b)}</button>`; $('button', m).onclick = f; }
async function startStream() {
  if (starting || stream || !S.cam) return; starting = true; camMsg('');
  try {
    if (!navigator.mediaDevices) throw new Error('none');
    const big = iOS ? { width: { ideal: 4032 }, height: { ideal: 3024 } } : { width: { ideal: 1920 }, height: { ideal: 1440 } };
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, ...big } });
    if (!S.cam || document.hidden) { s.getTracks().forEach(t => t.stop()); return; }
    stream = s; track = s.getVideoTracks()[0]; const v = $('#camera video'); v.srcObject = s; v.onresize = v.onloadedmetadata = preview; v.play().catch(() => {});
    track.onended = () => { stopStream(); if (S.cam) camMsg('Máy ảnh bị ngắt', 'Mở lại', startStream); };
    const cap = track.getCapabilities ? track.getCapabilities() : {};
    $('#camera [data-a=torch]').hidden = !cap.torch; S.torch = false; $('#camera [data-a=torch]').classList.remove('on');
    S.zcap = cap.zoom && cap.zoom.max >= 2 ? cap.zoom : null; zoomUI();
  } catch (e) {
    camMsg(e.name === 'NotAllowedError' ? (api.native ? 'Máy ảnh đang bị chặn' : 'App chưa được dùng máy ảnh. Mở lại app và bấm Cho phép.') : 'Không mở được máy ảnh trong app. Vẫn chụp được bằng nút Máy ảnh bên dưới.', 'Thử lại', startStream);
  } finally { starting = false; }
}
function stopStream() { if (stream) { track.onended = null; stream.getTracks().forEach(t => t.stop()); } stream = track = null; const v = $('#camera video'); if (v) v.srcObject = null; }
function zoomUI() { const z = $('#camera .zoom'), c = S.zcap; const base = c ? Math.max(1, c.min) : 1; z.innerHTML = c ? [c.min < .9 ? c.min : null, base, base * 2, base * 3, base * 5].filter(v => v && v <= c.max).map(v => `<button data-a="zoom" data-v="${v}" class="${Math.abs(v - S.zoom) < .01 ? 'on' : ''}">${String(+v.toFixed(1)).replace('.', ',')}x</button>`).join('') : ''; }
function closeCamera() { stopStream(); S.cam = false; $('#camera').hidden = true; $('#camera').innerHTML = ''; api.call('camera', { on: false }); if (!isNear()) setTimeout(() => { if (!S.cam && !isNear()) locate(false); }, late.length ? 45000 : 0); bars(); render(); }
function camText() { if (!S.cam) return; $('#camera .pill span').textContent = proj(D.active).name; const n = $('#camera .nb .t'); n.classList.toggle('has', !!D.note); $('span', n).textContent = D.note.replace(/\n/g, ' ') || 'Thêm ghi chú lên ảnh'; $('#camera .plus').hidden = !/\d+\D{0,3}$/.test(D.note); preview(); }
function gpsLine() {
  const e = $('#camera .gps'); if (!e) return; const g = S.gps, ok = g.state === 'ok' && Date.now() - g.at < 20000;
  e.className = 'gps num ' + (ok ? (g.acc <= 25 ? 'ok' : '') : g.state === 'denied' || g.state === 'off' ? 'bad' : '');
  e.textContent = ok ? `${Stamp.coord(g)}  ±${g.acc}m` : g.state === 'denied' ? 'Chưa cho phép vị trí. Bấm để bật.' : g.state === 'off' ? 'GPS đang tắt. Bấm để bật.' : 'Đang tìm GPS...';
}
function preview() {
  if (!S.cam) return; const f = $('#camera .find'), v = $('video', f), c = $('canvas', f); if (!v.videoWidth) return;
  const k = Math.min(f.clientWidth / v.videoWidth, f.clientHeight / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k, r = Math.min(3, devicePixelRatio || 1);
  if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); Object.assign(c.style, { width: w + 'px', height: h + 'px', left: (f.clientWidth - w) / 2 + 'px', top: (f.clientHeight - h) / 2 + 'px' }); }
  const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); Stamp.draw(x, c.width, c.height, info(meta()), D.set);
}
setInterval(() => { if (S.cam && stream) { gpsLine(); preview(); } }, 1000);
addEventListener('resize', () => setTimeout(preview, 60));

async function grab() {
  const v = $('#camera video'), tall = v.videoHeight > v.videoWidth;
  if (still && window.ImageCapture && ImageCapture.prototype.takePhoto) try {
    let to; const b = await Promise.race([new ImageCapture(track).takePhoto(), new Promise((_, no) => { to = setTimeout(() => no(new Error('chậm')), 4000); })]); clearTimeout(to);
    const m = await createImageBitmap(b);
    // Một số máy trả ảnh sai chiều hoặc nhỏ hơn khung hình: dùng khung hình thay thế
    if (m.width > m.height !== tall && Math.max(m.width, m.height) >= Math.max(v.videoWidth, v.videoHeight)) return m;
    m.close(); still = false;
  } catch (e) { still = false; }
  if (!v.videoWidth) throw new Error('Máy ảnh chưa sẵn sàng');
  const c = canvas(v.videoWidth, v.videoHeight); c.getContext('2d').drawImage(v, 0, 0); return c;
}
const snap = guard(async () => {
  if (shooting || !S.cam || !$('#sheet').hidden) return; if (!stream) return toast('Máy ảnh chưa sẵn sàng');
  if (waiting > 2) return toast('Đang lưu ảnh trước, chờ một chút');
  shooting = true; const b = $('#camera .trigger'); b.classList.add('busy');
  const m = meta(), bl = $('#camera .blink'); bl.classList.remove('go'); void bl.offsetWidth; bl.classList.add('go'); api.call('vibrate').catch(() => {});
  try { const src = await grab(); keep(src, m); } finally { shooting = false; b.classList.remove('busy'); }
});
function keep(src, m) {
  if (m.note) { D.notes = [m.note, ...D.notes.filter(n => n !== m.note)].slice(0, 10); }
  return queue(async () => { await fonts(); await store(src, m); }).then(() => { prep().catch(() => {}); if (m.lat == null || (!m.addr && D.set.addr)) { late.push(m); fillLate(); } S.missing.delete(m.id); lastThumb(true); }, e => { console.error(e); toast('Chưa lưu được ảnh: ' + (e.message || 'lỗi')); });
}
async function lastThumb() { const e = $('#camera .last'); if (!e) return; const p = D.photos[D.photos.length - 1]; if (!p) return; try { const u = await api.url('thumb', F(p)); e.innerHTML = `<img alt="" src="${u}">`; } catch (x) { /* bỏ qua */ } }

on('captured', guard(async () => { // ảnh từ máy ảnh của điện thoại
  if (!D.active || !proj(D.active)) return;
  const b = await api.blob('captured'); if (!b) return;
  const m = meta(); toast('Đang lưu ảnh...'); await keep(await createImageBitmap(b), m); await api.call('capturedDone'); if (S.cam) startStream(); else render();
}));
on('captureCancelled', () => { if (S.cam) startStream(); });
on('shutter', () => snap());
on('pause', () => stopStream());
on('resume', () => { if (S.cam && api) setTimeout(startStream, 400); });
document.addEventListener('visibilitychange', () => { if (api && !api.native) __event(document.hidden ? 'pause' : 'resume'); });

// ---------- xem ảnh ----------
let Z = { k: 1, x: 0, y: 0 };
function openViewer(id, list) { S.vlist = list; S.vid = id; $('#viewer').hidden = false; bars(); showPhoto(); }
function closeViewer() { S.vid = null; $('#viewer').hidden = true; $('#viewer').innerHTML = ''; bars(); if (S.cam) lastThumb(); else render(); }
async function showPhoto() {
  const p = D.photos.find(x => x.id === S.vid); if (!p) return closeViewer();
  const i = S.vlist.indexOf(p.id); Z = { k: 1, x: 0, y: 0 };
  $('#viewer').innerHTML = `<div class="top"><button class="ib" data-a="vclose" aria-label="Đóng">${I('back')}</button><span class="num">${i + 1} / ${S.vlist.length}</span><button class="ib" data-a="vdel" aria-label="Xóa ảnh">${I('trash')}</button></div>
  <div class="stage"><img alt="${esc(p.note || 'Ảnh')}"></div>
  <div class="info">${p.note ? `<b>${esc(p.note)}</b>` : ''}<div class="mute num">${Stamp.time(p.t)}, ${esc((proj(p.p) || {}).name)}</div>${p.addr ? `<div>${esc(p.addr)}</div>` : ''}${p.lat != null ? `<button class="co num" data-a="vcopy">${Stamp.coord(p)}${p.acc ? ` ±${p.acc}m` : ''} ${I('copy')}</button>` : '<div class="mute">Ảnh này không có tọa độ</div>'}</div>
  <div class="acts"><button class="act" data-a="vnote">${I('pen')}Ghi chú</button><button class="act" data-a="vmap"${p.lat == null ? ' disabled' : ''}>${I('pin')}Bản đồ</button><button class="act" data-a="vmove">${I('move')}Chuyển</button><button class="act" data-a="vshare">${I('share')}Gửi / Lưu</button></div>`;
  const img = $('#viewer .stage img'); gestures($('#viewer .stage'), img);
  try { const u = await api.url('photo', F(p)); if (S.vid === p.id) { img.onerror = () => { $('#viewer .stage').innerHTML = '<div class="find msg" style="display:grid;place-items:center;height:100%">File ảnh không còn trong máy</div>'; }; img.src = u; } } catch (e) { toast('File ảnh không còn trong máy'); }
}
function step(d) { const i = S.vlist.indexOf(S.vid) + d; if (i < 0 || i >= S.vlist.length) return false; S.vid = S.vlist[i]; showPhoto(); return true; }
function gestures(st, img) {
  const pts = new Map(); let base = null, tap = 0, moved = 0;
  const set = a => { img.style.transition = a ? 'transform .18s' : ''; img.style.transform = `translate(${Z.x}px,${Z.y}px) scale(${Z.k})`; };
  const clamp = () => { const mx = st.clientWidth * (Z.k - 1) / 2, my = st.clientHeight * (Z.k - 1) / 2; Z.x = Math.max(-mx, Math.min(mx, Z.x)); Z.y = Math.max(-my, Math.min(my, Z.y)); };
  const start = () => { const a = [...pts.values()]; const r = st.getBoundingClientRect(); base = { ...Z, n: a.length, cx: a.reduce((s, p) => s + p.x, 0) / a.length - r.left - r.width / 2, cy: a.reduce((s, p) => s + p.y, 0) / a.length - r.top - r.height / 2, d: a[1] ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0 }; };
  st.onpointerdown = e => { st.setPointerCapture(e.pointerId); if (!pts.size) moved = 0; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); start(); };
  st.onpointermove = e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const a = [...pts.values()], r = st.getBoundingClientRect(), cx = a.reduce((s, p) => s + p.x, 0) / a.length - r.left - r.width / 2, cy = a.reduce((s, p) => s + p.y, 0) / a.length - r.top - r.height / 2;
    if (a.length > 1) { moved = 99; Z.k = Math.max(1, Math.min(6, base.k * Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) / base.d)); const q = Z.k / base.k; Z.x = cx - (base.cx - base.x) * q; Z.y = cy - (base.cy - base.y) * q; clamp(); }
    else { const dx = cx - base.cx, dy = cy - base.cy; moved = Math.max(moved, Math.hypot(dx, dy)); if (Z.k > 1) { Z.x = base.x + dx; Z.y = base.y + dy; clamp(); } else { Z.x = dx; Z.y = 0; } }
    set();
  };
  st.onpointerup = st.onpointercancel = e => {
    if (!pts.delete(e.pointerId)) return; if (pts.size) return start();
    if (Z.k === 1 && Math.abs(Z.x) > 60 && e.type === 'pointerup' && base.k === 1) { if (step(Z.x < 0 ? 1 : -1)) return; }
    if (Z.k === 1) { Z.x = Z.y = 0; set(true); }
    if (moved < 8 && e.type === 'pointerup') { if (Date.now() - tap < 300) { tap = 0; if (Z.k > 1) Z = { k: 1, x: 0, y: 0 }; else { Z = { k: 2.5, x: -base.cx * 1.5, y: -base.cy * 1.5 }; clamp(); } set(true); } else tap = Date.now(); }
  };
}
async function fillAddresses() {
  if (!online()) return toast('Đang không có mạng');
  const l = photosOf(S.pid).filter(p => p.lat != null && !p.addr && !S.missing.has(p.id)); let n = 0, memo = [];
  toast('Đang tìm địa chỉ...');
  for (const p of l) { let a = memo.find(m => dist(m, p) < 30); if (!a) { a = { lat: p.lat, lon: p.lon, text: await address(p) }; if (a.text) memo.push(a); else if (!memo.length) break; } if (a.text) { await queue(async () => { if (!D.photos.includes(p)) return; p.addr = a.text; await restamp(p); await persist(); n++; }); } }
  toast(n ? `Đã điền địa chỉ cho ${n} ảnh` : 'Chưa tìm được địa chỉ, thử lại khi mạng tốt hơn'); refresh();
}
function bars() { if (!api.native) return; const dark = matchMedia('(prefers-color-scheme: dark)').matches, lay = S.cam || S.vid; api.call('bars', { color: lay ? '#070B16' : dark ? '#0A1636' : '#A9D2FF', light: !lay && !dark }).catch(() => {}); }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', bars);

// ---------- thao tác ----------
function go(v) { if (S.view === 'home') S.scroll = scrollY; const n = isNear(); S.view = v; S.sort = 'new'; if (n && v !== 'near') locate(false); render(); scrollTo(0, 0); }
const A = {
  home() { const same = S.view === 'home'; go('home'); if (same && S.q) A.clearq(); scrollTo(0, same ? 0 : S.scroll || 0); },
  all() { go('all'); }, near() { go('near'); S.near = false; api.call('perm', { location: true }).then(() => locate(true)); },
  new: async () => { const id = await newProject(); if (id) { S.q = ''; S.pid = id; S.view = 'project'; render(); } },
  open(b) { S.scroll = scrollY; S.pid = b.dataset.id; S.view = 'project'; D.active = S.pid; persist(); render(); scrollTo(0, 0); },
  settings() { go('settings'); fonts().then(demo); },
  clearq() { S.q = ''; render(); }, pmenu: projectMenu, storage,
  shoot: openCamera,
  sort(b) { S.sort = b.dataset.v; S.near = false; if (S.sort === 'near') api.call('perm', { location: true }).then(() => locate(true)); else locate(false); render(); },
  async backup() {
    if (!D.photos.length) return toast('Chưa có ảnh để sao lưu');
    toast('Đang tạo file sao lưu...'); await chain;
    const f = await api.backup(JSON.stringify(D)), mb = Math.max(1, Math.round(f.size / 1048576));
    askTap('File sao lưu đã sẵn sàng', `${D.photos.length} ảnh, khoảng ${mb} MB. Trong bảng hiện ra, chọn "Lưu vào Tệp", chọn nơi lưu rồi bấm Lưu.`, 'Lưu file sao lưu', guard(() => api.send([f])), () => {});
  },
  async restore() {
    const f = await api.pickFile(); if (!f) return; toast('Đang đọc file sao lưu...');
    const n = await api.restore(f, (i, t) => { if (i % 10 === 0) toast(`Đang khôi phục ${Math.round(i / t * 100)}%`); });
    // Gộp vào dữ liệu đang có, không ghi đè ảnh hay dự án mới hơn
    const have = new Set(D.photos.map(p => p.id)); let add = 0;
    for (const p of n.projects) if (!proj(p.id)) D.projects.push(p);
    for (const p of n.photos) if (!have.has(p.id) && proj(p.p)) { delete p.filling; D.photos.push(p); add++; }
    D.photos.sort((a, b) => a.t - b.t); if (!proj(D.active)) D.active = proj(n.active) ? n.active : (D.projects[0] || {}).id || null;
    D.notes = [...new Set([...D.notes, ...(n.notes || [])])].slice(0, 10); if (!have.size) D.set = { ...D.set, ...n.set };
    S.missing = new Set(await api.call('missing', { files: D.photos.map(p => [p.id, F(p).folder, p.file]) }));
    await persist(); go('home'); toast(add ? `Đã khôi phục ${add} ảnh` : 'Các ảnh trong file này đã có sẵn trong app');
  },
  fill: fillAddresses, gal: saveGallery,
  select() { S.sel = new Set(); render(); }, unsel() { S.sel = null; render(); },
  selall() { S.sel = S.sel.size === S.list.length ? new Set() : new Set(S.list); render(); },
  selshare: () => sharePhotos([...S.sel]),
  async selmove() { if (await movePhotos([...S.sel])) { S.sel = null; render(); } },
  async seldel() { const n = S.sel.size; if (await ask(`Xóa ${n} ảnh?`, delText(), `Xóa ${n} ảnh`, true)) { await removePhotos([...S.sel]); S.sel = null; render(); toast(`Đã xóa ${n} ảnh`); } },
  photo(b) { const id = b.dataset.id; if (S.sel) { S.sel.has(id) ? S.sel.delete(id) : S.sel.add(id); b.classList.toggle('sel'); $('.head h1').textContent = S.sel.size ? 'Đã chọn ' + S.sel.size : 'Chọn ảnh'; document.querySelectorAll('.dock.three .act').forEach(x => { x.disabled = !S.sel.size; }); } else openViewer(id, [...S.list]); },
  set(b) { const k = b.dataset.k; D.set[k] = k === 'size' ? +b.dataset.v : b.dataset.v; persist(); const y = scrollY; render(); scrollTo(0, y); },
  camclose() { const shot = !api.native && D.set.gallery && (waiting || notInGallery(D.photos).length); const done = shot ? saveNow() : null; closeCamera(); return done; },
  hand() { const l = pending(); return l.length ? byHand(l, async () => { l.forEach(p => { p.g = 1; }); await persist(); render(); }) : toast('Mọi ảnh đã có trong thư viện'); }, snap, torch: async b => { S.torch = !S.torch; await track.applyConstraints({ advanced: [{ torch: S.torch }] }); b.classList.toggle('on', S.torch); },
  zoom: async b => { S.zoom = +b.dataset.v; await track.applyConstraints({ advanced: [{ zoom: S.zoom }] }); zoomUI(); },
  async campick() { const id = await pickProject('Chụp vào dự án'); if (id) { D.active = id; persist(); camText(); } },
  async note() { const n = await prompt2('Ghi chú trên ảnh', D.note, 'Xong', { area: true, clear: true, ph: 'Ví dụ: Trụ 19', chips: D.notes }); if (n != null) { D.note = n; persist(); camText(); } },
  plus() { D.note = D.note.replace(/(\d+)(\D{0,3})$/, (_, n, r) => String(+n + 1).padStart(n.length, '0') + r); persist(); camText(); },
  async gps() { if (S.gps.state === 'denied') { const p = await api.call('perm', { location: true }); if (p.location) locate(true); if (!p.location || !api.native) api.native ? api.call('openSettings') : toast('Mở Cài đặt iPhone, Quyền riêng tư, Dịch vụ định vị, rồi cho phép Safari'); } else if (S.gps.state === 'off') api.native ? api.call('openSettings', { location: true }) : toast('Bật Dịch vụ định vị trong Cài đặt của máy'); },
  sys() { stopStream(); return api.call('openCamera').catch(e => { startStream(); throw e; }); },
  last() { const l = D.photos.filter(p => p.p === D.active).map(p => p.id).reverse(); const p = D.photos[D.photos.length - 1]; if (p) openViewer(p.id, l.includes(p.id) ? l : [p.id]); },
  vclose: closeViewer,
  async vdel() { const id = S.vid; if (!await ask('Xóa ảnh này?', delText(), 'Xóa ảnh', true)) return; const i = S.vlist.indexOf(id); await removePhotos([id]); S.vlist.splice(i, 1); S.vid = S.vlist[Math.min(i, S.vlist.length - 1)]; S.vid ? showPhoto() : closeViewer(); },
  async vnote() { const p = D.photos.find(x => x.id === S.vid); const n = await prompt2('Sửa ghi chú', p.note, 'Lưu', { area: true, clear: true, chips: D.notes }); if (n == null || n === p.note) return; await queue(async () => { const old = p.note; p.note = n; try { await fonts(); await restamp(p); } catch (e) { p.note = old; throw e; } await persist(); }); prep().catch(() => {}); if (S.vid === p.id) showPhoto(); toast('Đã sửa ghi chú trên ảnh'); },
  vmap() { const p = D.photos.find(x => x.id === S.vid); return api.call('openMap', { lat: p.lat, lon: p.lon, label: p.note || 'Ảnh' }); },
  async vmove() { if (await movePhotos([S.vid])) showPhoto(); }, vshare: () => sharePhotos([S.vid]),
  async vcopy() { const p = D.photos.find(x => x.id === S.vid), t = Stamp.coord(p); try { await navigator.clipboard.writeText(t); } catch (e) { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); } toast('Đã chép tọa độ'); },
};
let held = false;
document.addEventListener('click', e => { if (held) { held = false; e.preventDefault(); return; } if (e.target.id === 'sheet') return closeSheet(); const b = e.target.closest('[data-a]'); if (b && !b.disabled && A[b.dataset.a]) guard(async () => A[b.dataset.a](b))(); });
document.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; $('[data-a=clearq]').hidden = !S.q; body(); } });
document.addEventListener('change', e => { if (e.target.dataset && 'only' in e.target.dataset) { D.set.gallery = !e.target.checked; persist(); prep().catch(() => {}); toast(D.set.gallery ? 'Ảnh sẽ lưu cả vào thư viện của máy' : 'Ảnh chỉ lưu trong app'); return; } const k = e.target.dataset && e.target.dataset.set; if (k) { D.set[k] = e.target.checked; persist(); demo(); } });
let hold; // giữ lâu để chọn nhiều ảnh
document.addEventListener('pointerdown', e => { held = false; const b = e.target.closest('.ph'); clearTimeout(hold); if (b && !S.sel) hold = setTimeout(() => { held = true; S.sel = new Set([b.dataset.id]); const y = scrollY; render(); scrollTo(0, y); api.call('vibrate').catch(() => {}); }, 450); });
for (const n of ['pointerup', 'pointercancel', 'scroll']) document.addEventListener(n, () => { clearTimeout(hold); if (n === 'pointerup') setTimeout(() => { held = false; }, 50); }, true);
document.addEventListener('contextmenu', e => { if (e.target.closest('.ph')) e.preventDefault(); });
window.__back = () => {
  if (!$('#sheet').hidden) closeSheet(); else if (S.vid) closeViewer(); else if (S.cam) closeCamera(); else if (S.sel) A.unsel(); else if (S.view !== 'home') A.home(); else if (S.q) A.clearq(); else return false;
  return true;
};

(async () => {
  try {
    S.env = await api.call('init');
    if (S.env.index) { const d = JSON.parse(S.env.index); Object.assign(D, d, { set: { ...D.set, ...d.set } }); D.photos.forEach(p => delete p.filling); }
    if (!api.native && D.mig !== 2) { D.photos.forEach(p => { p.g = 0; }); D.mig = 2; } // 1.1 đánh dấu đã lưu dù chưa chắc
    delete S.env.index; render(); fonts();
    prep().catch(() => {});
    if (S.env.captured) { locate(true); __event('captured'); }
    if (!S.env.needStorage && D.photos.length) { S.missing = new Set(await api.call('missing', { files: D.photos.map(p => [p.id, F(p).folder, p.file]) })); if (S.missing.size) render(); }
  } catch (e) { console.error(e); $('#main').innerHTML = `<div class="empty"><b>App chưa mở được</b><p>${esc(e.message)}</p></div>`; }
})();
