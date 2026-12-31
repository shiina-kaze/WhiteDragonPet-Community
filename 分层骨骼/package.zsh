#!/bin/zsh
set -eu
cd "$0:A:h/.."
out="$PWD/验收/桌面伙伴"
app="$out/小白龙.app"
version=$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' "$app/Contents/Info.plist")
dmg="$out/WhiteDragonPet-$version-arm64.dmg"
codesign --verify --deep --strict "$app"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/disk"
ditto "$app" "$work/disk/小白龙.app"
ln -s /Applications "$work/disk/Applications"
hdiutil create -quiet -volname "小白龙 $version" -srcfolder "$work/disk" -format UDZO -ov "$dmg"
hdiutil verify "$dmg"
zsh 分层骨骼/pack-skill.zsh
(cd "$out" && shasum -a 256 "WhiteDragonPet-$version-arm64.dmg" layered-pet-rig.zip 纸鸢.zip > SHA256SUMS)
