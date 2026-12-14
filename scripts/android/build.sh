#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
root="$PWD"
version=$(node -p 'require("./apps/mobile/app.json").expo.version')
code=$(node -p 'require("./apps/mobile/app.json").expo.android.versionCode')
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "$code" =~ ^[0-9]+$ ]]
if [[ -n "${RELEASE_TAG:-}" ]]; then test "$RELEASE_TAG" = "v$version"; fi
work=$(mktemp -d)
export PATH="${BUILD_TOOLS:-${ANDROID_HOME:-}/build-tools/35.0.0}:$PATH"
jar="${ANDROID_JAR:-${ANDROID_HOME:-}/platforms/android-35/android.jar}"
out="$root/livraisons"
mkdir -p "$out" "$work"/{dex,classes,res/drawable-xxxhdpi}
cp apps/mobile/assets/icon.png "$work/res/drawable-xxxhdpi/icon.png"
cp -R scripts/android/res/* "$work/res/"
sed "s/@CODE@/$code/g;s/@VERSION@/$version/g" scripts/android/AndroidManifest.xml > "$work/AndroidManifest.xml"
cd apps/mobile
CI=1 EXPO_OFFLINE=1 ../../node_modules/.bin/expo export --platform web --max-workers 2 --output-dir "$work/site"
cd "$work"
sed -i 's/lang="en"/lang="fr"/' site/index.html
java -m jdk.compiler/com.sun.tools.javac.Main -encoding UTF-8 -source 8 -target 8 -bootclasspath "$(dirname "$(command -v d8)")/core-lambda-stubs.jar:$jar" -d classes "$root/scripts/android/MainActivity.java"
d8 --min-api 26 --lib "$jar" --output dex classes/app/evangileconnect/mobile/*.class
aapt2 compile --dir res -o res.zip
aapt2 link -o base.apk -I "$jar" --manifest AndroidManifest.xml res.zip
python - <<'PY'
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
with ZipFile('base.apk','a',compression=ZIP_DEFLATED) as z:
 z.write('dex/classes.dex','classes.dex')
 for p in sorted(Path('site').rglob('*')):
  if p.is_file() and p.name!='metadata.json':
   z.write(p,'assets/www/'+p.relative_to('site').as_posix())
PY
zipalign -f 4 base.apk aligned.apk
if [[ -z "${KEYSTORE:-}" ]]; then
  cp aligned.apk "$out/unsigned-$version.apk"
  echo "Archive non signée, publication désactivée."
  exit 0
fi
apk="$out/Evangile-Connect-$version.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass "file:${KEYSTORE_PASSWORD_FILE:?}" --out "$apk" aligned.apk
apksigner verify --verbose --print-certs "$apk" | tee verification.txt
grep -q 'certificate SHA-256 digest: 8b5d40175e56cd8847f4532fffb7f05ee7324f2a7259cab705e942baf7c8cda2' verification.txt
zipalign -c 4 "$apk"
