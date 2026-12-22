#!/bin/bash
# Build không cần Android SDK. Cần: aapt2, zipalign, apksigner, dalvik-exchange (gói Ubuntu cùng tên), JDK 8+
# và android-all-14-robolectric-10818077.jar (Maven Central) đặt ở $ANDROID_JAR.
set -e; cd "$(dirname "$0")"
J=${ANDROID_JAR:-/root/tc/android-all.jar}; KS=${KEYSTORE:-ky-app/anhcongviec.jks}
rm -rf out; mkdir -p out/gen out/cls out/assets/web
cp -r web/* out/assets/web/; rm -f out/assets/web/{api-web,sw}.js
aapt2 compile --dir res -o out/res.zip
aapt2 link -o out/base.apk -I "$J" --manifest AndroidManifest.xml --java out/gen -A out/assets --min-sdk-version 26 --target-sdk-version 34 out/res.zip
javac -nowarn --release 8 -cp "$J" -d out/cls $(find src out/gen -name '*.java') 2>&1 | grep -v -e '^Picked' -e warning -e '^Note' || true
test -f out/cls/vn/anhcongviec/app/MainActivity.class
dalvik-exchange --dex --min-sdk-version=26 --output=out/classes.dex out/cls 2>&1 | grep -v Picked || true
(cd out && zip -qj base.apk classes.dex)
zipalign -f 4 out/base.apk out/aligned.apk
apksigner sign --ks "$KS" --ks-pass file:"$(dirname "$KS")/mat-khau.txt" --out out/AnhCongViec.apk out/aligned.apk 2>&1 | grep -v Picked || true
apksigner verify -v out/AnhCongViec.apk 2>&1 | grep -E 'Verif|ERR'
