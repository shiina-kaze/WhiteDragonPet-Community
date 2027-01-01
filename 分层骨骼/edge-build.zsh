#!/bin/zsh
set -eu
cd "${0:A:h}"
dest="$1"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
uv run --isolated --no-project --python 3.13 --with-requirements edge-requirements.txt \
    pyinstaller --log-level ERROR --onefile --noconfirm --name EdgeSpeech \
    --distpath "$dest/MacOS" --workpath "$work/tmp" --specpath "$work" edge-speech.py
uv run --isolated --no-project --python 3.13 --with-requirements edge-requirements.txt \
    python - "$dest/Resources/Licenses" <<'PY'
from importlib.metadata import distributions
from pathlib import Path
import shutil,sys
root=Path(sys.argv[1])
for package in distributions():
    name=package.metadata["Name"]
    for f in package.files:
        if ".dist-info/" in str(f) and f.name.upper().startswith(("LICENSE","COPYING","NOTICE")):
            (root/name).mkdir(parents=True,exist_ok=True)
            shutil.copyfile(package.locate_file(f),root/name/f.name)
shutil.copyfile(Path(sys.base_prefix)/"lib/python3.13/LICENSE.txt",root/"Python.txt")
PY
