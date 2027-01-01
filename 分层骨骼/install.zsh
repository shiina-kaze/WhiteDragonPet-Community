#!/bin/zsh
set -eu
cd "${0:A:h}/.."
src="$PWD/验收/桌面伙伴/桌伴工坊.build"
if [[ "${1:-}" != --built ]]; then zsh 分层骨骼/build.zsh; fi
codesign --verify --strict --deep "$src"
swift - "$src" <<'SWIFT'
import AppKit
let fm=FileManager.default, source=URL(fileURLWithPath:CommandLine.arguments[1])
let apps=fm.homeDirectoryForCurrentUser.appendingPathComponent("Applications")
let dest=apps.appendingPathComponent("桌伴工坊.app"), legacy=apps.appendingPathComponent("桌伴小屋.app")
let id="com.shiina-kaze.whitedragon.rig", relative="Contents/Resources/Skills/layered-pet-rig"
func stop(_ reason:String)->Never {FileHandle.standardError.write(Data((reason+"\n").utf8));exit(1)}
guard Bundle(url:source)?.bundleIdentifier==id, fm.isReadableFile(atPath:source.appendingPathComponent(relative+"/SKILL.md").path) else {stop("构建标识或内置制作工具不完整。")}
let existing=[dest,legacy].filter{fm.fileExists(atPath:$0.path)}
for url in existing {
    guard try url.resourceValues(forKeys:[.isSymbolicLinkKey]).isSymbolicLink==false,
          Bundle(url:url)?.bundleIdentifier==id else {stop("同名位置已有其他内容，停止替换。")}
}
let slot=fm.homeDirectoryForCurrentUser.appendingPathComponent(".agents/skills/layered-pet-rig",isDirectory:false)
let migrate=(try? fm.destinationOfSymbolicLink(atPath:slot.path))==legacy.appendingPathComponent(relative).path
try fm.createDirectory(at:apps,withIntermediateDirectories:true)
let staging=apps.appendingPathComponent(".PetStudio-"+UUID().uuidString)
try fm.copyItem(at:source,to:staging)
let running=NSRunningApplication.runningApplications(withBundleIdentifier:id).filter{process in existing.contains{$0.path==process.bundleURL?.path}}
for app in running {app.terminate()}
let until=Date(timeIntervalSinceNow:10)
while running.contains(where:{!$0.isTerminated}) && Date()<until {RunLoop.current.run(until:Date(timeIntervalSinceNow:0.1))}
guard running.allSatisfy({$0.isTerminated}) else {try fm.removeItem(at:staging);stop("请先退出正在运行的桌伴。")}
let swap=existing.contains(dest)
if renamex_np(staging.path,dest.path,UInt32(swap ? RENAME_SWAP : RENAME_EXCL)) != 0 {
    let reason=String(cString:strerror(errno))
    try fm.removeItem(at:staging)
    stop("未能替换应用，原版仍在。"+reason)
}
if swap {try fm.removeItem(at:staging)}
if migrate {
    let temp=slot.deletingLastPathComponent().appendingPathComponent(UUID().uuidString)
    try fm.createSymbolicLink(at:temp,withDestinationURL:dest.appendingPathComponent(relative))
    guard rename(temp.path,slot.path)==0 else {try fm.removeItem(at:temp);stop("未能迁移制作工具，旧版已保留。")}
}
if existing.contains(legacy) {try fm.removeItem(at:legacy)}
try fm.removeItem(at:source)
print("已安装 "+dest.path)
SWIFT
if [[ -f "$HOME/.codex/hooks.json" ]] && grep -q '桌伴小屋.app/Contents/Resources/CodexReminder.zsh' "$HOME/.codex/hooks.json"; then
    python3 分层骨骼/codex-reminder.py migrate
fi
