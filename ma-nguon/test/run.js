const { chromium } = require('/opt/node-tools/node_modules/playwright'); const fs = require('fs'), cp = require('child_process'), http = require('http'), path = require('path');
const mode = process.argv[2], T = '/tmp/acv-' + mode; fs.rmSync(T, { recursive: true, force: true }); fs.mkdirSync(T + '/shot', { recursive: true });
const assert = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
let srv;
(async () => {
  let url;
  if (mode === 'android') { srv = cp.spawn('java', ['-cp', '/tmp/hcls:/root/tc/json.jar', 'vn.anhcongviec.app.Harness', T, '/tmp/scene.jpg'], { stdio: 'inherit' }); url = 'http://127.0.0.1:8099/app/index.html'; await new Promise(r => setTimeout(r, 1500)); }
  else { const mt = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', png: 'image/png', webmanifest: 'application/manifest+json' };
    srv = http.createServer((q, r) => { let f = 'site' + q.url.split('?')[0]; if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': mt[path.extname(f).slice(1)] || 'application/octet-stream' }); r.end(b); }); }).listen(8098); url = 'http://localhost:8098/'; }
  const args = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=/tmp/cam.mjpeg'];
  const ctx = await chromium.launchPersistentContext(T + '/prof', { executablePath: '/usr/bin/google-chrome', headless: true, args, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, permissions: ['geolocation', 'camera'], geolocation: { latitude: 14.341728, longitude: 108.090911, accuracy: 5 }, acceptDownloads: true, timezoneId: 'Asia/Ho_Chi_Minh', ...(mode === 'ios' ? { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1' } : {}) });
  ctx.setDefaultTimeout(8000);
  await ctx.route('**/nominatim.openstreetmap.org/**', r => r.fulfill({ json: { address: { road: 'Quốc lộ 14', village: 'Xã Ia Chim', state: 'Tỉnh Quảng Ngãi' } }, headers: { 'access-control-allow-origin': '*' } }));
  if (mode === 'android') await ctx.addInitScript(() => { window.sent = []; window.Native = { call(id, m, a) { window.sent.push(m);
    if (m === 'location') { if (JSON.parse(a).on) setTimeout(() => window.nogps || __event('gps', { state: 'ok', lat: 14.341728, lon: 108.090911, acc: 5, alt: 540, age: 0 }), 300); }
    fetch('/call', { method: 'POST', body: JSON.stringify({ m, a: JSON.parse(a) }) }).then(r => r.json()).then(r => r.e ? __done(id, r.e) : __done(id, null, r.r)); } }; });
  const pg = ctx.pages()[0]; pg.on('pageerror', e => assert(false, 'pageerror ' + e.message)); pg.on('console', m => m.type() === 'error' && console.log('console:', m.text()));
  const shot = n => pg.screenshot({ path: `${T}/shot/${n}.png` }), tap = s => pg.click(s), wait = ms => pg.waitForTimeout(ms), count = () => pg.evaluate(() => D.photos.length);
  const idle = async n => { await pg.waitForFunction(n => D.photos.length === n && waiting === 0, n, { timeout: 20000 }); };
  await pg.goto(url); await pg.waitForSelector('.empty'); await shot('1-trong');
  await tap('.empty [data-a=new]'); await pg.fill('#sheet input', 'TBA 483 Kon Tum'); await tap('[data-y]'); await pg.waitForSelector('.pmenu, [data-a=pmenu]');
  await tap('[data-a=shoot]'); await pg.waitForFunction(() => document.querySelector('video')?.videoWidth > 0); await tap('[data-a=note]'); await pg.fill('#sheet textarea', 'Trụ 19'); await tap('[data-y]'); await wait(2500); await shot('2-may-anh');
  await tap('[data-a=snap]'); await idle(1); await tap('[data-a=plus]'); await wait(1100); await tap('[data-a=snap]'); await idle(2); await wait(500);
  assert(await pg.evaluate(() => D.photos[1].note === 'Trụ 20' && D.photos.every(p => p.lat && p.addr.includes('Ia Chim'))), 'ghi chú +1, tọa độ, địa chỉ');
  // chụp khi chưa có GPS: không in chữ chờ, tự bổ sung sau
  await pg.evaluate(() => { S.gps = { state: 'wait' }; S.addr = null; D.note = 'Tủ điện hạ thế'; camText(); if (!api.native) {} }); await tap('[data-a=snap]'); await pg.waitForFunction(() => D.photos.length === 3);
  await pg.evaluate(() => __event('gps', { state: 'ok', lat: 14.35, lon: 108.1, acc: 8, alt: 500, age: 0 })); await pg.waitForFunction(() => D.photos[2].lat != null && D.photos[2].addr && waiting === 0, null, { timeout: 15000 }); assert(true, 'bổ sung GPS sau khi chụp');
  await pg.evaluate(() => { D.note = ''; }); if (mode === 'ios') await pg.evaluate(() => { window.calls = 0; navigator.canShare = () => true; navigator.share = async o => { window.calls++; window.active = navigator.userActivation.isActive; window.shared = o.files.length; if (window.calls === 1) throw new DOMException('', 'AbortError'); }; }); await wait(300); await tap('[data-a=camclose]'); await wait(400); await shot('3-du-an');
  const files = () => cp.execSync(`find ${T}/Pictures -name '*.jpg' | wc -l`).toString().trim();
  if (mode === 'android') assert(files() === '3', 'tự chép 3 ảnh vào thư viện, không trùng sau khi điền GPS');
  else { assert(await pg.evaluate(() => calls === 1 && shared === 3 && active && document.querySelector('#sheet').hidden && D.photos.every(p => !p.g)), 'đóng máy ảnh là mở bảng lưu 3 ảnh ngay trong cú chạm; hủy thì chưa đánh dấu');
    await tap('[data-a=gal]'); await wait(500); assert(await pg.evaluate(() => calls === 2 && shared === 3), 'nút Lưu ảnh mở thẳng bảng lưu'); await pg.evaluate(() => { navigator.canShare = undefined; }); assert(await pg.evaluate(() => D.photos.every(p => p.g === 1)) && await pg.locator('.dock em').count() === 0, 'lưu ảnh mới vào thư viện một lần'); }
  await shot('3-du-an'); await tap('.ph'); await wait(700); await shot('4-xem-anh');
  await tap('[data-a=vnote]'); await pg.fill('#sheet textarea', 'Tủ điện hạ thế, aptomat 400A cần siết lại đầu cốt pha B'); await tap('[data-y]'); await pg.waitForFunction(() => waiting === 0 && !document.querySelector('#toast').textContent.includes('Đang')); await wait(700); await shot('5-sua-ghi-chu');
  assert(await count() === 3, 'sửa không nhân đôi');
  const jpg = await pg.evaluate(async () => { const p = D.photos[2], b = await api.blob('photo', F(p)); return btoa(String.fromCharCode(...new Uint8Array(await b.arrayBuffer()))); }).catch(async () => pg.evaluate(async () => { const p = D.photos[2], b = await api.blob('photo', F(p)); const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (const c of u) s += String.fromCharCode(c); return btoa(s); }));
  fs.writeFileSync(T + '/anh.jpg', Buffer.from(jpg, 'base64'));
  await tap('[data-a=vclose]'); await tap('[data-a=home]'); await wait(300); await tap('[data-a=new]'); await pg.fill('#sheet input', 'Đường dây 22kV Đăk Hà'); await tap('[data-y]'); await wait(500);
  await tap('[data-a=home]'); await wait(200); await tap('.proj:not(.on) [data-a=open]'); await wait(300); await tap('[data-a=select]'); await tap('.ph >> nth=2'); await tap('[data-a=selmove]'); await wait(200); await shot('6-chuyen'); await tap('#sheet [data-p]'); await wait(700);
  assert(await pg.evaluate(() => D.photos.filter(p => p.p === D.projects[1].id).length === 1), 'chuyển dự án');
  await tap('[data-a=sort][data-v=near]'); await wait(900); await shot('7-gan-toi'); assert(await pg.locator('.ph').count() === 2, 'sắp theo khoảng cách');
  await tap('[data-a=home]'); await wait(300); await shot('8-trang-chu'); await tap('[data-a=all]'); await wait(400); await shot('8b-tat-ca'); await tap('[data-a=home]'); await wait(200); await pg.fill('#q', 'tru 19'); await wait(300); assert(await pg.locator('.ph').count() === 1, 'tìm không dấu'); await shot('9-tim');
  await tap('[data-a=clearq]'); await tap('.proj [data-a=open] >> nth=0'); await wait(200); await tap('[data-a=pmenu]'); await wait(200); await shot('10-menu');
  if (mode === 'ios') { const dl = pg.waitForEvent('download'); await tap('#sheet .row:has-text("Gửi cả")'); await (await dl).saveAs(T + '/out.zip'); } else { await tap('#sheet .row:has-text("Gửi cả")'); await wait(1000); }
  await tap('[data-a=pmenu]'); await tap('#sheet .row:has-text("Đổi tên")'); await pg.fill('#sheet input', 'Trạm 483/116: Kon Tum'); await tap('[data-y]'); await wait(600);
  assert(await pg.evaluate(async () => (await api.call('missing', { files: D.photos.map(p => [p.id, F(p).folder, p.file]) })).length === 0), 'đổi tên thư mục, ảnh còn đủ');
  await pg.reload(); await wait(1000); assert(await count() === 3, 'mở lại vẫn đủ ảnh'); await tap('[data-a=settings]'); await wait(600); await shot('11-cai-dat'); await tap('[data-a=home]');
  await tap('.proj [data-a=open] >> nth=0'); await tap('.grid .ph'); await tap('[data-a=vdel]'); await wait(200); await tap('[data-y]'); await wait(800); assert(await count() === 2, 'xóa ảnh'); if (mode === 'android') assert(files() === '2', 'sửa, chuyển, xóa: thư viện khớp với app');
  // ảnh từ máy ảnh của điện thoại
  if (mode === 'android') { await pg.evaluate(() => { if (S.vid) closeViewer(); __event('captured'); }); await idle(3); assert(true, 'nhận ảnh từ máy ảnh hệ thống'); console.log(cp.execSync(`cd ${T} && find Documents Pictures -type f | sort`).toString()); }
  await pg.evaluate(() => { while (__back()); }); await tap('[data-a=shoot]'); await wait(1200); await pg.setViewportSize({ width: 844, height: 390 }); await wait(500); await shot('12-ngang');
  await pg.evaluate(() => closeCamera()); await pg.setViewportSize({ width: 390, height: 844 }); await pg.emulateMedia({ colorScheme: 'dark' }); await wait(300); await shot('13-toi');
  { // cần gạt: bật thì không lưu vào máy
    await tap('[data-a=settings]'); assert(!await pg.locator('[data-only]').isChecked(), 'cần gạt mặc định tắt'); await tap('[data-only]'); await wait(200); await shot('15-can-gat');
    const n = await count(), c = mode === 'android' ? files() : await pg.evaluate(() => { navigator.canShare = () => true; window.calls = 0; });
    await tap('[data-a=shoot]'); await pg.waitForFunction(() => stream); await wait(500); await tap('[data-a=snap]'); await idle(n + 1); await tap('[data-a=camclose]'); await wait(500);
    assert(mode === 'android' ? files() === c : await pg.evaluate(() => window.calls === 0), 'bật cần gạt: ảnh chỉ nằm trong app');
    await tap('[data-a=home]'); await wait(200); await tap('.reel .ph'); await tap('[data-a=vdel]'); await tap('[data-y]'); await wait(400); await pg.evaluate(() => { while (__back()); navigator.canShare = undefined; }); await tap('[data-a=settings]'); await tap('[data-only]'); await tap('[data-a=home]'); await wait(200); await shot('16-cuoi');
  }
  if (mode === 'ios') { // sao lưu, xóa sạch như khi gỡ app, rồi khôi phục
    const before = await pg.evaluate(() => JSON.stringify([D.projects, D.photos.map(p => [p.id, p.note, p.lat, p.addr])]));
    await tap('[data-a=settings]'); await tap('[data-a=backup]'); await pg.waitForSelector('#sheet [data-y]'); const dl = pg.waitForEvent('download'); await tap('#sheet [data-y]'); await (await dl).saveAs(T + '/saoluu.zip');
    await pg.evaluate(async () => { for (const s of ['files', 'kv']) await new Promise(ok => { const r = indexedDB.open('anh-cong-viec'); r.onsuccess = () => { const t = r.result.transaction(s, 'readwrite'); t.objectStore(s).clear(); t.oncomplete = () => { r.result.close(); ok(); }; }; }); });
    await pg.reload(); await wait(700); assert(await count() === 0, 'đã xóa sạch'); await tap('[data-a=settings]'); const fc = pg.waitForEvent('filechooser'); await tap('[data-a=restore]'); await (await fc).setFiles(T + '/saoluu.zip'); await pg.waitForFunction(() => D.photos.length === 2);
    await wait(300); assert(before === await pg.evaluate(() => JSON.stringify([D.projects, D.photos.map(p => [p.id, p.note, p.lat, p.addr])])) && await pg.evaluate(async () => { for (const p of D.photos) for (const k of ['photo', 'orig', 'thumb']) (await createImageBitmap(await api.blob(k, p))).close(); return S.missing.size === 0; }), 'khôi phục đủ dự án, ghi chú và ảnh');
    await tap('[data-a=settings]'); const fc2 = pg.waitForEvent('filechooser'); await tap('[data-a=restore]'); fs.writeFileSync(T + '/hong.zip', fs.readFileSync(T + '/saoluu.zip').subarray(0, 90000)); await (await fc2).setFiles(T + '/hong.zip'); await wait(500); assert(await pg.evaluate(() => document.querySelector('#toast').textContent.includes('hỏng') && D.photos.length === 2), 'file hỏng bị từ chối'); await shot('14-sao-luu');
    srv.close(); srv.closeAllConnections(); await pg.reload(); await wait(1200); assert(await pg.evaluate(() => D.photos.length === 2 && !!document.querySelector('.proj')), 'mở được khi mất mạng'); } else srv.kill();
  await ctx.close(); process.exit();
})().catch(e => { console.error('FAIL', e.stack.slice(0, 900)); if (srv && srv.kill) srv.kill(); process.exit(1); });
