import AppKit

/// The signed copy travels with the app. Only one link lives in the user's skill search path.
struct CreatorSkill {
    static let name="layered-pet-rig"
    static let relative="Contents/Resources/Skills/"+name
    let home:URL
    let app:URL
    private let fm=FileManager.default
    init(home:URL=FileManager.default.homeDirectoryForCurrentUser,app:URL=Bundle.main.bundleURL) {
        self.home=home;self.app=app
    }
    var target:URL {app.appendingPathComponent(Self.relative)}
    var slot:URL {home.appendingPathComponent(".agents/skills/"+Self.name,isDirectory:false)}
    var legacy:URL {home.appendingPathComponent(".codex/skills/"+Self.name,isDirectory:false)}
    var locations:[URL] {
        [home.appendingPathComponent("Applications"),URL(fileURLWithPath:"/Applications")]
    }
    var installed:Bool {
        locations.contains{$0.standardizedFileURL.path==app.deletingLastPathComponent().standardizedFileURL.path}
    }
    enum State:Equatable {case available, linked, moved, custom(URL)}
    func state() throws -> State {
        // Check the link itself, including a link whose former application has gone away.
        for url in [slot,legacy] {
            let attrs:[FileAttributeKey:Any]
            do {attrs=try fm.attributesOfItem(atPath:url.path)}
            catch let e as CocoaError where e.code == .fileReadNoSuchFile {continue}
            if url==slot,attrs[.type] as? FileAttributeType == .typeSymbolicLink {
                let old=try fm.destinationOfSymbolicLink(atPath:url.path)
                if old==target.path {return .linked}
                if locations.contains(where:{dir in ["桌伴工坊","桌伴小屋"].contains{dir.appendingPathComponent($0+".app/"+Self.relative).path==old}}),
                   !fm.fileExists(atPath:old) {return .moved}
            }
            return .custom(url)
        }
        return .available
    }
    func connect() throws {
        guard installed else {throw Problem("请先把桌伴工坊拖到「应用程序」并从那里打开。")}
        for item in ["SKILL.md","scripts/pet.py","scripts/reel.py","assets/starter.zip","assets/player.js","assets/gait.js","assets/peers.json"] {
            guard fm.isReadableFile(atPath:target.appendingPathComponent(item).path) else {throw Problem("内置制作工具缺少 "+item+"，请使用完整的桌伴工坊安装包。")}
        }
        switch try state(){
        case .linked:return
        case .custom:throw Problem("已有独立安装的同名 Skill，已保留原文件。")
        case .moved:try fm.removeItem(at:slot)
        case .available:try fm.createDirectory(at:slot.deletingLastPathComponent(),withIntermediateDirectories:true)
        }
        try fm.createSymbolicLink(at:slot,withDestinationURL:target)
    }
    func disconnect() throws {
        guard try state() == .linked else {throw Problem("链接已变化，请重新查看。")}
        try fm.removeItem(at:slot)
    }
}

extension Dragon {
    func creatorSkill(firstRun:Bool=false){
        let skill=CreatorSkill(),defaults=UserDefaults.standard,key="askedAboutCreatorSkill"
        if firstRun && (!skill.installed || defaults.bool(forKey:key)) {return}
        do {
            let state=try skill.state()
            if firstRun && (state == .linked || state == .moved) {return}
            if firstRun,case .custom=state {return}
            let dialog=NSAlert()
            if !skill.installed {
                packNotice("请先安装桌伴工坊","将工坊拖入「应用程序」后再打开，从爪印菜单启用角色制作。")
                return
            }
            switch state {
            case .linked:
                dialog.messageText="Codex 角色制作已启用"
                dialog.informativeText="在 Codex 新对话中输入 $layered-pet-rig 就能开始。若找不到，请重启 Codex。原位更新工坊时，制作工具会一起更新。"
                dialog.addButton(withTitle:"复制示例指令")
                dialog.addButton(withTitle:"关闭")
                dialog.addButton(withTitle:"断开链接")
                let response=dialog.runModal()
                if response == .alertFirstButtonReturn {
                    NSPasteboard.general.clearContents()
                    NSPasteboard.general.setString("用 $layered-pet-rig 给桌伴工坊做一位新伙伴。先看全身立绘，定稿后给我看四人同场走路、跑步和转身。",forType:.string)
                } else if response == .alertThirdButtonReturn {
                    try skill.disconnect()
                    defaults.set(true,forKey:key)
                }
            case .custom(let url):
                dialog.messageText="已保留独立安装的同名 Skill"
                dialog.informativeText="工坊不会覆盖或重复安装。如果想随工坊更新，请先把这个文件夹移出技能目录，再回到爪印菜单启用。\n\n"+url.path
                dialog.addButton(withTitle:"在访达中显示")
                dialog.addButton(withTitle:"关闭")
                if dialog.runModal() == .alertFirstButtonReturn {NSWorkspace.shared.activateFileViewerSelecting([url])}
            case .available,.moved:
                dialog.messageText=state == .moved ? "重新连接 Codex 角色制作？":"启用 Codex 角色制作？"
                dialog.informativeText="在 ~/.agents/skills 中创建一个指向工坊内置工具的链接。以后在 Codex 中输入 $layered-pet-rig 就能制作角色，更新工坊时一起更新。也可以稍后在爪印菜单中启用。"
                dialog.addButton(withTitle:state == .moved ? "修复链接":"启用")
                dialog.addButton(withTitle:"稍后")
                if dialog.runModal() == .alertFirstButtonReturn {try skill.connect()}
                defaults.set(true,forKey:key)
            }
            tray?.menu=menu()
        }catch{packNotice("无法连接角色制作工具",error.localizedDescription)}
    }
}
