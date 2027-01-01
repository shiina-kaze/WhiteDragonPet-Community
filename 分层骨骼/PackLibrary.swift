import AppKit
import UniformTypeIdentifiers

enum PackSharing {
    static let community="shiina-kaze/WhiteDragonPet-Community"
    static func publish(_ role:Persona,repository:String,gh:String) throws -> URL {
        guard repository.wholeMatch(of:#/[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_][A-Za-z0-9_.-]{0,99}/#) != nil else{throw Problem("请用「用户名/仓库名」填写已有仓库。")}
        let fm=FileManager.default,dir=fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try fm.createDirectory(at:dir,withIntermediateDirectories:false)
        defer {try? fm.removeItem(at:dir)}
        let card=role.card,zip=dir.appendingPathComponent(card.id+".zip"),tag="pet-"+card.id+"-v"+card.version
        try role.pack.archive.write(to:zip)
        let process=Process(),pipe=Pipe()
        process.executableURL=URL(fileURLWithPath:gh)
        process.arguments=["release","create",tag,zip.path,"--repo",repository,"--latest=false",
                           "--title="+card.name+" · "+card.version,"--notes","桌伴工坊角色包。下载 ZIP 后，在通讯录中点「导入」。"]
        process.standardOutput=pipe;process.standardError=pipe;process.standardInput=FileHandle.nullDevice
        try process.run()
        let report=pipe.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        guard process.terminationStatus==0 else{throw Problem(String(decoding:report.prefix(500),as:UTF8.self))}
        return URL(string:"https://github.com/"+repository+"/releases/tag/"+tag)!
    }
}

extension Dragon {
    var packsFolder:URL {(testing ? output!:Companion.folder).appendingPathComponent("Packs",isDirectory:true)}
    func packNotice(_ title:String,_ details:String){
        let alert=NSAlert();alert.messageText=title;alert.informativeText=details;alert.runModal()
    }
    func checkNew(_ role:Persona)throws{
        if let previous=Persona.allCases.first(where:{$0.card.id==role.card.id || $0.name==role.name}) {
            throw Problem("已有「"+previous.name+"」。请更换角色 ID 和重名的昵称，或先移除原角色。")
        }
    }
    func restorePacks(){
        let fm=FileManager.default
        guard fm.fileExists(atPath:packsFolder.path) else{return}
        do {
            let urls=try fm.contentsOfDirectory(at:packsFolder,includingPropertiesForKeys:nil,options:.skipsHiddenFiles)
            for url in urls.sorted(by:{$0.path<$1.path}) where url.pathExtension=="zip" {
                do {
                    let role=Persona(pack:try CharacterPack(url:url))
                    try checkNew(role)
                    guard url.lastPathComponent==role.card.id+".zip" else{throw Problem("角色 ID 与保存的文件名不一致。")}
                    Persona.guests.append(role)
                } catch {packNotice("未载入 "+url.lastPathComponent,error.localizedDescription)}
            }
        } catch {packNotice("读取角色文件夹失败",error.localizedDescription)}
    }
    func register(_ role:Persona)throws{
        try checkNew(role)
        try FileManager.default.createDirectory(at:packsFolder,withIntermediateDirectories:true)
        try role.pack.archive.write(to:packsFolder.appendingPathComponent(role.card.id+".zip"),options:.withoutOverwriting)
        Persona.guests.append(role)
        addGuest(role)
        setVisible(companions[role]!,true)
        directory.objectWillChange.send()
    }
    func importPack(){
        let panel=NSOpenPanel()
        panel.allowedContentTypes=[.zip];panel.prompt="检查角色包";panel.allowsMultipleSelection=false
        guard panel.runModal() == .OK,let url=panel.url else{return}
        do {
            let role=Persona(pack:try CharacterPack(url:url))
            try checkNew(role)
            let alert=NSAlert()
            alert.icon=role.image;alert.messageText="添加「"+role.name+"」到桌面？"
            alert.informativeText="\(role.card.author) · \(role.card.version)\n\(role.identity)\n\n“\(role.greeting)”\n\n这个角色会使用自己的聊天记录和接口设置。"
            alert.addButton(withTitle:"添加伙伴");alert.addButton(withTitle:"取消")
            if alert.runModal() == .alertFirstButtonReturn {try register(role)}
        }catch{packNotice("未导入角色",error.localizedDescription)}
    }
    func detach(_ role:Persona){
        guard role.imported,let pet=companions[role] else{return}
        setVisible(pet,false)
        if directory.contact==role {directory.contact=nil}
        pet.dispose();companions.removeValue(forKey:role)
        Persona.guests.removeAll{$0==role}
        coordinate();directory.objectWillChange.send()
        tray?.menu=menu()
    }
    func removePack(_ role:Persona){
        guard role.imported else{return}
        let alert=NSAlert();alert.messageText="移除「"+role.name+"」？"
        alert.informativeText="角色包会移至废纸篓。本机聊天和设置会保留，再次导入同一 ID 时可继续使用。"
        alert.addButton(withTitle:"移除");alert.addButton(withTitle:"取消")
        guard alert.runModal() == .alertFirstButtonReturn else{return}
        do {
            try FileManager.default.trashItem(at:packsFolder.appendingPathComponent(role.card.id+".zip"),resultingItemURL:nil)
            detach(role)
        }catch{packNotice("移除失败",error.localizedDescription)}
    }
    func exportPack(_ role:Persona,submit:Bool=false){
        let panel=NSSavePanel();panel.allowedContentTypes=[.zip]
        panel.nameFieldStringValue=role.card.id+".zip"
        panel.message=submit ? "保存后打开 GitHub 投稿页。把这个 ZIP 拖到正文，再提交。":"仅导出角色图层、房间、骨架和人设台词。"
        guard panel.runModal() == .OK,let url=panel.url else{return}
        do {
            try role.pack.archive.write(to:url,options:.atomic)
            NSWorkspace.shared.activateFileViewerSelecting([url])
            if submit {NSWorkspace.shared.open(URL(string:"https://github.com/"+PackSharing.community+"/issues/new?template=character.md")!)}
        }catch{packNotice("导出失败",error.localizedDescription)}
    }
    func publishPack(_ role:Persona){
        guard let gh=["/opt/homebrew/bin/gh","/usr/local/bin/gh",NSHomeDirectory()+"/.local/bin/gh"].first(where:FileManager.default.isExecutableFile(atPath:)) else{
            packNotice("需安装 GitHub CLI 并登录","也可以用「导出并投稿」在浏览器提交角色包。");return
        }
        let alert=NSAlert(),field=NSTextField(frame:NSRect(x:0,y:0,width:310,height:25))
        field.placeholderString="用户名/仓库名";alert.accessoryView=field
        alert.messageText="发布「"+role.name+"」到 GitHub"
        alert.informativeText="仅上传角色 ZIP 到你有写入权限的仓库。请确认你有权分享其中的美术与台词。"
        alert.addButton(withTitle:"下一步");alert.addButton(withTitle:"取消")
        guard alert.runModal() == .alertFirstButtonReturn else{return}
        let repo=field.stringValue.trimmingCharacters(in:.whitespacesAndNewlines)
        let confirm=NSAlert()
        confirm.messageText="确认发布到 "+repo+"？"
        confirm.informativeText="会创建新的 GitHub Release，附带 \(role.card.id).zip。若目标仓库公开，任何人都能下载。"
        confirm.addButton(withTitle:"发布 "+role.card.version);confirm.addButton(withTitle:"取消")
        guard confirm.runModal() == .alertFirstButtonReturn else{return}
        directory.publishing=true
        Task {
            defer {directory.publishing=false}
            do {
                let url=try await Task.detached {try PackSharing.publish(role,repository:repo,gh:gh)}.value
                NSWorkspace.shared.open(url)
            }catch{packNotice("发布失败，请检查登录、仓库权限和版本号",error.localizedDescription)}
        }
    }
}
