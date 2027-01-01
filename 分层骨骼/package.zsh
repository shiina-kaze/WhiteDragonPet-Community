#!/bin/zsh
set -eu
cd "$0:A:h/.."
out="$PWD/验收/桌面伙伴"
app="$out/桌伴小屋.build"
version=$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' "$app/Contents/Info.plist")
dmg="$out/DeskMates-arm64.dmg"
codesign --verify --deep --strict "$app"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/disk"
ditto "$app" "$work/disk/桌伴小屋.app"
ln -s /Applications "$work/disk/Applications"
hdiutil create -quiet -volname "桌伴小屋 $version" -srcfolder "$work/disk" -format UDZO -ov "$dmg"
hdiutil verify "$dmg"
unzip -q "$out/layered-pet-rig.zip" -d "$work/compare"
diff -qr "$work/compare" "$app/Contents/Resources/Skills"
(cd "$out" && shasum -a 256 "DeskMates-arm64.dmg" layered-pet-rig.zip 纸鸢.zip > SHA256SUMS)
