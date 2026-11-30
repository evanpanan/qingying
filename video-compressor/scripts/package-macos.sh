#!/bin/bash
set -euo pipefail
root="$(dirname "$(dirname "$(realpath "$0")")")"
export PATH="$HOME/.cargo/bin:$PATH"
npm --prefix "$root" run tauri:build -- --bundles app
version="$(node -p "JSON.parse(require('fs').readFileSync('$root/src-tauri/tauri.conf.json')).version")"
arch="$(uname -m)"
[ "$arch" = "arm64" ] && arch="aarch64"
app="$root/src-tauri/target/release/bundle/macos/轻影.app"
staging="$(mktemp -d "${TMPDIR:-/tmp/}lightvid-dmg.XXXXXX")"
trap 'rm -rf "$staging"' EXIT

# A revisioned flat icon prevents LaunchServices from retaining an older resource.
cp "$root/src-tauri/icons/lightvid-mark.icns" "$app/Contents/Resources/lightvid-mark.icns"
/usr/libexec/PlistBuddy -c 'Set :CFBundleIconFile lightvid-mark.icns' "$app/Contents/Info.plist"

# Seal sidecars and resources after bundling. This is ad-hoc, not Apple notarization.
for binary in "$app"/Contents/MacOS/*; do
  codesign --force --sign - "$binary"
done
find "$app/Contents/Resources/desktop-ai" -type f \( -name '*.node' -o -name '*.dylib' \) -exec codesign --force --sign - {} \;
codesign --force --sign - "$app/Contents/Resources/desktop-ai/native/lightvid-whisper"
codesign --force --sign - "$app/Contents/Resources/desktop-ai/native/lightvid-enhance"
codesign --force --sign - "$app/Contents/Resources/desktop-ai/native/lightvid-inpaint"
codesign --force --sign - "$app"
codesign --verify --deep --strict --verbose=2 "$app"
ditto "$app" "$staging/轻影.app"
ln -s /Applications "$staging/Applications"
output="$root/public/downloads/轻影_${version}_${arch}.dmg"
hdiutil create -volname "轻影 ${version}" -srcfolder "$staging" -format UDZO -ov "$output"
hdiutil verify "$output"
shasum -a 256 "$output"


node "$root/scripts/build-installer.mjs"

# The archive must contain the final signed app, not the earlier Tauri bundle.
node "$root/scripts/build-update.mjs"
