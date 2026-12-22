// Vẽ khung thông tin lên ảnh. Dùng chung cho khung xem trước và ảnh lưu thật.
const Stamp = (() => {
  const p2 = n => String(n).padStart(2, '0');
  const time = t => { const d = new Date(t); return `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())} ${date(t)}`; };
  const date = t => { const d = new Date(t); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`; };
  const coord = p => `${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}`;

  const icons = {
    time(c, s) { c.strokeStyle = '#fff'; c.beginPath(); c.arc(s / 2, s / 2, s * .4, 0, 7); c.moveTo(s / 2, s * .26); c.lineTo(s / 2, s / 2); c.lineTo(s * .68, s * .58); c.stroke(); },
    pin(c, s) { c.fillStyle = '#FF6B4A'; c.beginPath(); c.arc(s / 2, s * .38, s * .3, Math.PI * .9, Math.PI * 2.1); c.lineTo(s / 2, s * .96); c.closePath(); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(s / 2, s * .38, s * .11, 0, 7); c.fill(); },
    gps(c, s) { c.strokeStyle = '#7FD4FF'; c.beginPath(); c.arc(s / 2, s / 2, s * .4, 0, 7); c.moveTo(s * .1, s / 2); c.lineTo(s * .9, s / 2); c.stroke(); c.beginPath(); c.ellipse(s / 2, s / 2, s * .18, s * .4, 0, 0, 7); c.stroke(); },
    folder(c, s) { c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(s * .1, s * .22); c.lineTo(s * .4, s * .22); c.lineTo(s * .5, s * .34); c.lineTo(s * .9, s * .34); c.lineTo(s * .9, s * .82); c.lineTo(s * .1, s * .82); c.closePath(); c.stroke(); },
    note(c, s) { c.strokeStyle = '#FFD23F'; c.beginPath(); c.moveTo(s * .14, s * .88); c.lineTo(s * .22, s * .62); c.lineTo(s * .7, s * .12); c.lineTo(s * .9, s * .32); c.lineTo(s * .4, s * .8); c.closePath(); c.stroke(); },
  };

  function wrap(c, text, max, limit) {
    const out = [];
    for (const para of text.split('\n')) {
      let line = '';
      for (let word of para.split(/\s+/)) {
        const t = line ? line + ' ' + word : word;
        if (c.measureText(t).width <= max) { line = t; continue; }
        if (line) out.push(line);
        while (c.measureText(word).width > max) { // từ dài hơn cả khung
          let n = word.length; while (n > 1 && c.measureText(word.slice(0, n)).width > max) n--;
          out.push(word.slice(0, n)); word = word.slice(n);
        }
        line = word;
      }
      if (line) out.push(line);
    }
    if (out.length > limit) { out.length = limit; out[limit - 1] = out[limit - 1].replace(/.{1,2}$/, '') + '…'; }
    return out;
  }

  // p: {t, lat, lon, acc, addr, note, project}; o: cài đặt
  function draw(c, W, H, p, o) {
    const f = Math.min(W, H) * .029 * ({ s: .82, m: 1, l: 1.28 }[o.text] || 1);
    const font = w => `${w} ${f}px "Be Vietnam Pro", system-ui, sans-serif`;
    const lh = f * 1.5, pad = f * .85, ic = f * 1.05, gap = f * .4, m = Math.min(W, H) * .025;
    const max = W * (W > H ? .5 : .7) - pad * 2 - ic - gap;
    const rows = [];
    const add = (icon, text, w, color, limit) => { c.font = font(w); const l = wrap(c, text, max, limit); if (l.length) rows.push({ icon, l, w, color, width: Math.max(...l.map(x => c.measureText(x).width)) }); };
    c.save();
    if (o.time) add('time', time(p.t), 600, '#fff', 1);
    if (o.addr && p.addr) add('pin', p.addr, 600, '#fff', 3);
    if (o.gps && p.lat != null) add('gps', `GPS: ${coord(p)}` + (o.acc && p.acc ? ` ±${p.acc}m` : ''), 600, '#fff', 2);
    if (o.project && p.project) add('folder', p.project, 600, '#fff', 2);
    const infoRows = rows.length;
    if (p.note) add('note', p.note, 700, '#FFD23F', 6);
    if (!rows.length) { c.restore(); return; }
    const split = infoRows && rows.length > infoRows ? f * .8 : 0;
    const w = Math.max(...rows.map(r => r.width)) + ic + gap + pad * 2;
    const h = rows.reduce((s, r) => s + r.l.length * lh, 0) + pad * 1.5 + split;
    const right = o.corner[1] === 'r', x = right ? W - m - w : m, y = o.corner[0] === 't' ? m : H - m - h;
    c.fillStyle = 'rgba(18,24,22,.58)';
    const r = f * .5;
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.fill();
    c.textBaseline = 'middle'; c.lineJoin = c.lineCap = 'round'; c.lineWidth = f * .1;
    let cy = y + pad * .75;
    rows.forEach((row, i) => {
      if (split && i === infoRows) { c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(x + pad, cy + split / 2 - f * .03, w - pad * 2, Math.max(1, f * .06)); cy += split; }
      c.font = font(row.w); c.textAlign = right ? 'right' : 'left';
      row.l.forEach((t, k) => {
        const tx = right ? x + w - pad : x + pad + ic + gap, ty = cy + lh / 2;
        if (!k) {
          c.save(); c.translate(right ? tx - c.measureText(t).width - gap - ic : x + pad, ty - ic / 2 - f * .04);
          icons[row.icon](c, ic); c.restore();
        }
        c.fillStyle = row.color; c.fillText(t, tx, ty); cy += lh;
      });
    });
    c.restore();
  }
  return { draw, time, date, coord };
})();
