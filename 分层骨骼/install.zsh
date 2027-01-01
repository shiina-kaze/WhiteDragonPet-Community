#!/bin/zsh
# Build outside Launch Services and swap into the one existing Applications location.
set -eu
cd "${0:A:h}/.."
src="$PWD/验收/桌面伙伴/桌伴小屋.build"
if [[ "${1:-}" != --built ]]; then zsh 分层骨骼/build.zsh; fi
codesign --verify --strict --deep "$src"
swift - "$src" <<'SWIFT'
import AppKit
let fm=FileManager.default, source=URL(fileURLWithPath:CommandLine.arguments[1])
let name="桌伴小屋.app", id="com.shiina-kaze.whitedragon.rig"
let paths=[fm.homeDirectoryForCurrentUser.appendingPathComponent("Applications"),URL(fileURLWithPath:"/Applications")].map{$0.appendingPathComponent(name)}
let existing=paths.filter{fm.fileExists(atPath:$0.path)}
func stop(_ reason:String)->Never {FileHandle.standardError.write(Data((reason+"\n").utf8));exit(1)}
guard existing.count<2 else {stop("两个应用程序目录里各有一份桌伴小屋，请先选定保留的一份。")}
let dest=existing.first ?? paths[0]
guard Bundle(url:source)?.bundleIdentifier==id else {stop("构建标识不匹配。")}
if !existing.isEmpty {
    guard try dest.resourceValues(forKeys:[.isSymbolicLinkKey]).isSymbolicLink==false,
          Bundle(url:dest)?.bundleIdentifier==id else {stop("同名位置已有其他内容，停止替换。")}
}
let old=NSRunningApplication.runningApplications(withBundleIdentifier:id).filter{$0.bundleURL?.path==dest.path}
for running in old {running.terminate()}
let until=Date(timeIntervalSinceNow:10)
while old.contains(where:{!$0.isTerminated}) && Date()<until {RunLoop.current.run(until:Date(timeIntervalSinceNow:0.1))}
guard old.allSatisfy({$0.isTerminated}) else {stop("请先退出正在运行的桌伴小屋。")}
try fm.createDirectory(at:dest.deletingLastPathComponent(),withIntermediateDirectories:true)
let staging=dest.deletingLastPathComponent().appendingPathComponent(".DeskMates-"+UUID().uuidString)
try fm.copyItem(at:source,to:staging)
let result=renamex_np(staging.path,dest.path,UInt32(existing.isEmpty ? RENAME_EXCL : RENAME_SWAP))
if result != 0 {
    let reason=String(cString:strerror(errno))
    try fm.removeItem(at:staging)
    stop("未能替换应用，原版仍在。"+reason)
}
if !existing.isEmpty {try fm.removeItem(at:staging)}
try fm.removeItem(at:source)
print("已安装 "+dest.path)
SWIFT
