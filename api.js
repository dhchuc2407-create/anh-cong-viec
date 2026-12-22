// Cầu nối với phần Android. Trên iPhone, api-web.js thay thế bằng bản chạy trong trình duyệt.
const Events = {};
const on = (ev, f) => (Events[ev] = Events[ev] || []).push(f);
window.__event = (ev, data) => (Events[ev] || []).forEach(f => f(data));
let api = null;
if (window.Native) {
  const wait = {}; let n = 0;
  window.__done = (id, err, res) => { const w = wait[id]; delete wait[id]; if (w) err ? w[1](new Error(err)) : w[0](res); };
  const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = no; r.readAsDataURL(b); });
  api = {
    native: true,
    async call(m, a = {}) {
      a = { ...a };
      for (const k of ['jpg', 'orig', 'thumb']) if (a[k] instanceof Blob) a[k] = await b64(a[k]);
      return new Promise((ok, no) => { const id = 'c' + ++n; wait[id] = [ok, no]; Native.call(id, m, JSON.stringify(a)); });
    },
    url(kind, p) {
      const e = encodeURIComponent;
      return kind === 'captured' ? `/captured/${Date.now()}` : kind === 'photo' ? `/photo/${e(p.folder)}/${e(p.file)}?v=${p.v || 0}` : `/${kind}/${p.id}?v=${p.v || 0}`;
    },
    async blob(kind, p) { const r = await fetch(this.url(kind, p)); if (!r.ok) throw new Error('Không đọc được ảnh'); return r.blob(); },
  };
}
