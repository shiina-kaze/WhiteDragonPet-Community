#!/bin/zsh
set -eu
cd "${0:A:h}/.."
app="验收/桌面伙伴/桌伴小屋.build"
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
swiftc -target arm64-apple-macos14.0 -O -import-objc-header 分层骨骼/PackArchive.h -larchive -module-cache-path "$work/modules" 分层骨骼/*.swift -o "$app/Contents/MacOS/Dragon"
sips -s format icns 开发源码/dragon.ico --out "$app/Contents/Resources/Dragon.icns" >/dev/null
cp 分层骨骼/CodexReminder.zsh "$app/Contents/Resources/"
cp 分层骨骼/Info.plist "$app/Contents/Info.plist"
plutil -lint "$app/Contents/Info.plist"
codesign --force --sign - "$app"
codesign --verify --strict --deep "$app"
