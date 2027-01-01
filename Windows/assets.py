"""Export the shared reference rates and build the offline character tools."""
import json
import re
from pathlib import Path
import shutil
import subprocess
import sys

source = Path("分层骨骼")
app = Path(sys.argv[1])
# Usage.swift is the single price source for both hosts. Reject malformed tables at build time.
swift = (source / "Usage.swift").read_text(encoding="utf-8")
table = swift.split("static let rates:[String:[Double]]=[", 1)[1].split("\n    ]", 1)[0]
rows = json.loads("{" + re.sub(r"(?m)^\s*//.*$", "", table) + "}")
rates = {name: dict(zip(("Input", "Output", "Cached"), row, strict=True)) for name, row in rows.items()}
(app / "Player/rates.json").write_text(json.dumps(rates, sort_keys=True), encoding="utf-8")

target = app / "Skills/layered-pet-rig"
assets = target / "assets"
engine = assets / "engine"
shutil.copytree("skills/layered-pet-rig", target, ignore=shutil.ignore_patterns("__pycache__", ".DS_Store", "node_modules"))
engine.mkdir()
for file in source.iterdir():
    if file.suffix in (".mjs", ".json") and file.name != "icon.mjs":
        shutil.copyfile(file, engine / file.name)
for folder in ("cast", "vendor", "room", "伙伴原画"):
    shutil.copytree(source / folder, engine / folder)
for name in ("LICENSE", "NOTICE.md"):
    shutil.copyfile(name, target / name)
shutil.copyfile(app / "Player/player.js", assets / "player.js")
shutil.copyfile("验收/桌面伙伴/纸鸢.zip", assets / "starter.zip")
subprocess.run(["node", "skills/layered-pet-rig/scripts/build-reel.mjs", source, assets], check=True)
sys.path.insert(0, str(target / "scripts"))
from reel import load_zip, write
write(assets / "peers.json", [load_zip(app / f"Player/{role}.zip") for role in ("dragon", "gemini", "deepseek")])
