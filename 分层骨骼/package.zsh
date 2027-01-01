#!/bin/zsh
set -eu
cd "$0:A:h/.."
out="$PWD/验收/桌面伙伴"
app="$out/桌伴工坊.build"
version=$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' "$app/Contents/Info.plist")
dmg="$out/PetStudio-arm64.dmg"
codesign --verify --deep --strict "$app"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/disk"
ditto "$app" "$work/disk/桌伴工坊.app"
ln -s /Applications "$work/disk/Applications"
hdiutil create -quiet -volname "桌伴工坊 $version" -srcfolder "$work/disk" -format UDZO -ov "$dmg"
hdiutil verify "$dmg"
unzip -q "$out/layered-pet-rig.zip" -d "$work/compare"
diff -qr "$work/compare" "$app/Contents/Resources/Skills"
python3 -B "$work/compare/layered-pet-rig/scripts/pet.py" preview "$out/纸鸢.zip" "$work/paper-crane-preview.html"
cp "$work/paper-crane-preview.html" "$out/"
cp "$out/纸鸢.zip" "$out/paper-crane.zip"
(cd "$out" && shasum -a 256 "PetStudio-arm64.dmg" layered-pet-rig.zip paper-crane.zip paper-crane-preview.html > SHA256SUMS)
