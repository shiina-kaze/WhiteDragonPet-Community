"""Add/remove the local notification command. Leave all hook review and approval decisions to Codex."""
import argparse
import json
import os
from pathlib import Path
import shutil
import tempfile

parser = argparse.ArgumentParser(description="小白龙 · Codex 权限提醒")
parser.add_argument("action", choices=("install", "remove"))
args = parser.parse_args()
home = Path.home()
app = "小白龙.app/Contents/Resources/CodexReminder.zsh"
command = ('if [ -f "$HOME/Applications/' + app + '" ]; then /bin/zsh "$HOME/Applications/' + app +
           '"; elif [ -f "/Applications/' + app + '" ]; then /bin/zsh "/Applications/' + app + '"; fi')
entry = {"hooks": [{"type": "command", "command": command, "timeout": 3, "statusMessage": "小白龙 · 权限提醒"}]}
config = Path(os.environ.get("CODEX_HOME", home / ".codex")) / "hooks.json"
config = config.resolve()
data = json.loads(config.read_text()) if config.exists() else {"hooks": {}}
hooks = data["hooks"]
events = hooks.get("PermissionRequest", [])
if args.action == "install":
    if any(h.get("command") == command for group in events for h in group["hooks"]):
        print("已安装，未重复添加。")
        raise SystemExit
    if not any((root / app).is_file() for root in (home / "Applications", Path("/Applications"))):
        raise SystemExit("请先将小白龙 2.2 安装到应用程序目录。")
    hooks["PermissionRequest"] = events + [entry]
else:
    if entry not in events:
        print("没有本程序添加的提醒。")
        raise SystemExit
    events.remove(entry)
    if not events:
        del hooks["PermissionRequest"]
if config.exists():
    backup = config.with_name("hooks.before-dragon-" + args.action + ".json.bak")
    if not backup.exists():
        shutil.copy2(config, backup)
        backup.chmod(0o600)
with tempfile.NamedTemporaryFile(mode="w", dir=config.parent, delete=False) as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
    f.write("\n")
os.replace(f.name, config)
print("已添加权限提醒。请在 Codex 的 Hooks 设置里审核它。" if args.action == "install" else "已移除小白龙的权限提醒。")
