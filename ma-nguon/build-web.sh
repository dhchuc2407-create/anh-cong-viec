#!/bin/bash
# Tạo bản cho iPhone (GitHub Pages) vào thư mục docs-web, kèm APK nếu đã build.
set -e; cd "$(dirname "$0")"; rm -rf site; cp -r web site
V=$(cat web/* web/fonts/* 2>/dev/null | sha1sum | cut -c1-10); sed -i "s/__VER__/$V/" site/sw.js
cp icons/* site/
python3 -I - <<'P'
p='site/index.html';s=open(p).read()
s=s.replace('<!--WEB-->','''<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png"><link rel="icon" href="icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Ảnh Công Việc"><meta name="apple-mobile-web-app-status-bar-style" content="default">''')
s=s.replace('<script src="app.js">','<script src="api-web.js"></script>\n<script src="app.js">')
open(p,'w').write(s)
P
[ -f out/AnhCongViec.apk ] && cp out/AnhCongViec.apk site/ || true
