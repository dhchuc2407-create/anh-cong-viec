# Ảnh Công Việc
Chụp ảnh hiện trường: in giờ, tọa độ, địa chỉ, ghi chú lên ảnh, lưu theo từng dự án.
- `web/`: giao diện chung. `api.js` nối với Android, `api-web.js` là phần lưu trữ cho iPhone (IndexedDB).
- `src/`, `res/`, `AndroidManifest.xml`: vỏ Android. Ảnh ở Documents/AnhCongViec/<dự án>.
- `build.sh`: tạo out/AnhCongViec.apk (không cần Android SDK). Bản mới phải tăng versionCode và ký bằng đúng khóa trong ky-app/, nếu không máy sẽ không cho cài đè.
- `build-web.sh`: tạo site/ cho iPhone, chạy sau build.sh.
- Thử: `node test/run.js android` và `node test/run.js ios` (biên dịch Store.java và Harness.java vào /tmp/hcls trước).
- KHÔNG đưa ky-app/ lên GitHub.
