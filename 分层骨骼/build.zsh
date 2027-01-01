#!/bin/zsh
set -eu
cd "${0:A:h}/.."
app="验收/桌面伙伴/桌伴工坊.build"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
for name in stage.js gemini.js deepseek.js Portrait.png gemini.png deepseek.png; do
    old="$app/Contents/Resources/$name"
    if [[ -f "$old" ]]; then rm -- "$old"; fi
done
if [[ ${1:-} != --player ]]; then
    node 分层骨骼/layers.mjs
    node 分层骨骼/partners.mjs
    node 分层骨骼/claude.mjs
fi
node 分层骨骼/bundle.mjs
python3 -B 分层骨骼/packs.py
zsh 分层骨骼/pack-skill.zsh
# Extract only this build's deterministic ZIP before signing. Never merge stale files.
skills="$app/Contents/Resources/Skills"
if [[ -d "$skills" ]]; then rm -rf -- "$skills"; fi
unzip -q 验收/桌面伙伴/layered-pet-rig.zip -d "$skills"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
zsh 分层骨骼/edge-build.zsh "$PWD/$app/Contents"
swiftc -target arm64-apple-macos14.0 -O -import-objc-header 分层骨骼/PackArchive.h -larchive -module-cache-path "$work/modules" 分层骨骼/*.swift -o "$app/Contents/MacOS/Dragon"
icons="$work/PetStudio.iconset"
mkdir "$icons"
for size in 16 32 128 256 512; do
    sips -z $size $size 分层骨骼/AppIcon.png --out "$icons/icon_${size}x${size}.png" >/dev/null
    sips -z $((size*2)) $((size*2)) 分层骨骼/AppIcon.png --out "$icons/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$icons" -o "$app/Contents/Resources/PetStudio.icns"
cp LICENSE NOTICE.md "$app/Contents/Resources/"
cp 分层骨骼/CodexReminder.zsh "$app/Contents/Resources/"
cp 分层骨骼/Info.plist "$app/Contents/Info.plist"
plutil -lint "$app/Contents/Info.plist"
codesign --force --sign - "$app"
codesign --verify --strict --deep "$app"
