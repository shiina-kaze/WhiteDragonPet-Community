#!/bin/zsh
set -eu
cd "$0:A:h/.."
out="$PWD/验收/桌面伙伴"
mkdir -p "$out"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
skill="$work/layered-pet-rig"
ditto skills/layered-pet-rig "$skill"
dest="$skill/assets/engine"
mkdir -p "$dest"
for file in 分层骨骼/*.{mjs,json}; do
    if [[ ${file:t} != icon.mjs ]]; then cp "$file" "$dest/"; fi
done
cp LICENSE NOTICE.md "$skill/"
cp "$out/桌伴工坊.build/Contents/Resources/player.js" "$skill/assets/"
cp "$out/纸鸢.zip" "$skill/assets/starter.zip"
ditto 分层骨骼/cast "$dest/cast"
ditto 分层骨骼/vendor "$dest/vendor"
ditto 分层骨骼/room "$dest/room"
if [[ -d 分层骨骼/伙伴原画 ]]; then ditto 分层骨骼/伙伴原画 "$dest/伙伴原画"; fi
node skills/layered-pet-rig/scripts/build-reel.mjs 分层骨骼 "$skill/assets"
python3 -B - "$work" "$out/桌伴工坊.build/Contents/Resources" <<'PYZIP'
from pathlib import Path
import sys,zipfile
root=Path(sys.argv[1])
skill=root/"layered-pet-rig"
sys.path.insert(0,str(skill/"scripts"))
from reel import load_zip,write
write(skill/"assets/peers.json",[load_zip(Path(sys.argv[2])/(role+".zip")) for role in ("dragon","gemini","deepseek")])
with zipfile.ZipFile(root/"layered-pet-rig.zip","x",zipfile.ZIP_DEFLATED) as archive:
    for file in sorted((root/"layered-pet-rig").rglob("*")):
        if file.is_file() and file.name!=".DS_Store" and "__pycache__" not in file.parts:
            info=zipfile.ZipInfo(file.relative_to(root).as_posix())
            info.external_attr=(0o100755 if file.suffix==".py" else 0o100644)<<16
            archive.writestr(info,file.read_bytes(),compress_type=zipfile.ZIP_DEFLATED)
PYZIP
cp "$work/layered-pet-rig.zip" "$out/layered-pet-rig.zip"
