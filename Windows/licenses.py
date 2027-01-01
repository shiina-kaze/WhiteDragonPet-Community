"""Include redistributable runtime notices beside the frozen speech helper."""
from importlib.metadata import distributions
from pathlib import Path
import shutil
import sys

root = Path(sys.argv[1])
root.mkdir(exist_ok=True)
for package in distributions():
    for entry in package.files:
        if ".dist-info/" in str(entry) and entry.name.upper().startswith(("LICENSE", "COPYING", "NOTICE")):
            target = root / package.metadata["Name"]
            target.mkdir(exist_ok=True)
            shutil.copyfile(package.locate_file(entry), target / entry.name)
shutil.copyfile(Path(sys.base_prefix) / "LICENSE.txt", root / "Python.txt")
