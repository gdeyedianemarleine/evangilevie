#!/usr/bin/env bash
# Prépare un APK déjà signé pour le workflow de publication sans clé dans GitHub.
set -euo pipefail
cd "$(dirname "$0")/../.."
export PATH="${BUILD_TOOLS:-${ANDROID_HOME:-}/build-tools/35.0.0}:$PATH"
version=$(node -p 'require("./apps/mobile/app.json").expo.version')
code=$(node -p 'require("./apps/mobile/app.json").expo.android.versionCode')
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "$code" =~ ^[0-9]+$ ]]
name="Evangile-Connect-$version.apk"
file="livraisons/$name"
manifest=".github/releases/v$version"
test -s "$file"
cert=$(apksigner verify --print-certs "$file")
grep -Fx 'Signer #1 certificate SHA-256 digest: 8b5d40175e56cd8847f4532fffb7f05ee7324f2a7259cab705e942baf7c8cda2' <<< "$cert"
metadata=$(aapt dump badging "$file")
grep -F "package: name='app.evangileconnect.mobile' versionCode='$code' versionName='$version'" <<< "$metadata"
zipalign -c 4 "$file"
if [[ "${1:-}" != --prepare ]]; then
  if test -f "$manifest.sha256"; then (cd livraisons && sha256sum -c "../$manifest.sha256"); fi
  echo 'Vérification locale terminée. Aucun envoi.'
  exit 0
fi
if test -e "$manifest.sha256" || test -e "$manifest.commit"; then
  echo 'Cette version est déjà préparée. Augmentez version et versionCode.' >&2
  exit 1
fi
repo='https://github.com/gdeyedianemarleine/evangilevie.git'
git fetch --no-tags "$repo" refs/heads/android-packages
parent=$(git rev-parse FETCH_HEAD)
blob=$(git hash-object -w "$file")
tree=$(printf '100644 blob %s\t%s\n' "$blob" "$name" | git mktree)
commit=$(git commit-tree "$tree" -p "$parent" -m "Distribuer le paquet Android signé $version")
git push "$repo" "$commit:refs/heads/android-packages"
mkdir -p .github/releases
printf '%s\n' "$commit" > "$manifest.commit"
(cd livraisons && sha256sum "$name") > "$manifest.sha256"
echo "Ajoutez $manifest.commit et $manifest.sha256 au commit de publication sur main."
