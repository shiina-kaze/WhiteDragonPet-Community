import AppKit
import SwiftUI

struct Speech: View {
    var text:String
    var art:NSImage?
    var open:()->Void
    var body:some View {
        Button(action:open) {
            VStack(spacing:-1){
                HStack(spacing:10){
                    if let art {
                        Image(nsImage:art).resizable().scaledToFill().frame(width:44,height:44)
                            .clipShape(RoundedRectangle(cornerRadius:7)).rotationEffect(.degrees(-5))
                    }
                    Text(text).font(.system(size:14,weight:.medium)).lineSpacing(3).foregroundStyle(ink)
                        .lineLimit(3).fixedSize(horizontal:false,vertical:true)
                }.padding(.vertical,11).padding(.horizontal,15)
                 .background(cream,in:RoundedRectangle(cornerRadius:18))
                 .overlay(RoundedRectangle(cornerRadius:18).stroke(lilac,lineWidth:1.2))
                Triangle().fill(cream).frame(width:16,height:9)
            }.padding(9).shadow(color:ink.opacity(0.22),radius:5,y:3).frame(maxWidth:268)
        }.buttonStyle(.plain).help("打开聊天")
    }
}
private struct Triangle:Shape {
    func path(in r:CGRect)->Path{
        Path{p in p.move(to:.zero);p.addLine(to:CGPoint(x:r.width,y:0));p.addLine(to:CGPoint(x:r.midX,y:r.height));p.closeSubpath()}
    }
}

extension Dragon {
    func say(_ raw:String, art:NSImage?=nil,seconds:Double=4.5,thread:String?=nil){
        guard !recording,onDesktop else{return}
        let brief=raw.count>46 ? String(raw.prefix(45))+"…":raw
        dismissal?.cancel()
        let v=NSHostingView(rootView:Speech(text:brief,art:art){[weak self] in
            if let thread {self?.captain.jobs.openThread(thread);self?.bubble.orderOut(nil);self?.placeRecord()}
            else {self?.openChat()}})
        let size=v.fittingSize
        bubble.contentView=v;bubble.setContentSize(size)
        placeBubble()
        if !testing {bubble.orderFrontRegardless();placeRecord()}
        let job=DispatchWorkItem{[weak self] in self?.bubble.orderOut(nil);self?.placeRecord()}
        dismissal=job;DispatchQueue.main.asyncAfter(deadline:.now()+seconds,execute:job)
        lastAside=now
    }
    func placeBubble(){
        let r=panel.frame,s=(panel.screen ?? NSScreen.main!).visibleFrame,w=bubble.frame.width,h=bubble.frame.height
        var x=r.midX-w/2
        var y=r.minY+r.height*(desk != .none ? 0.955:selected==6 ? 0.93:0.825)
        if y+h>s.maxY {
            x=r.midX<s.midX ? r.midX+r.width*0.21:r.midX-r.width*0.21-w
            y=r.midY+r.height*0.1
        }
        bubble.setFrameOrigin(NSPoint(x:max(s.minX,min(s.maxX-w,x)),y:max(s.minY,min(s.maxY-h,y))))
    }
    func showContacts(){
        captain.directory.contact=nil
        captain.presentDirectory()
    }
    func openChat(_ settings:Bool=false){
        interruptAutonomy();bubble.orderOut(nil)
        model.settings=settings
        captain.directory.contact=role
        captain.presentDirectory()
    }
    private func presentDirectory(){
        if chat==nil {
            let win=NSWindow(contentRect:NSRect(x:0,y:0,width:406,height:639),styleMask:[.titled,.closable,.resizable,.miniaturizable],backing:.buffered,defer:false)
            win.title="桌伴小屋";win.isReleasedWhenClosed=false
            win.titlebarAppearsTransparent=true;win.titleVisibility = .hidden
            win.backgroundColor=NSColor(cream);win.appearance=NSAppearance(named:.aqua)
            win.level = .floating
            win.contentView=NSHostingView(rootView:DirectoryView(root:self,directory:directory,state:model))
            win.contentMinSize=NSSize(width:370,height:500)
            let screen=(panel.screen ?? NSScreen.main!).visibleFrame
            win.setContentSize(NSSize(width:406,height:min(639,screen.height-55)))
            chat=win
        }
        let win=chat!
        if !win.isVisible {
            let s=(panel.screen ?? NSScreen.main!).visibleFrame
            let minX=roster.filter(\.onDesktop).map{$0.panel.frame.minX+$0.panel.frame.width*0.1}.min() ?? s.midX+200
            win.setFrameOrigin(NSPoint(x:max(s.minX+6,min(s.maxX-win.frame.width,minX-win.frame.width-8)),y:max(s.minY+8,min(s.maxY-win.frame.height,panel.frame.minY+20))))
        }
        if !testing {
            if win.isMiniaturized {win.deminiaturize(nil)}
            NSApp.activate(ignoringOtherApps:true);win.makeKeyAndOrderFront(nil);placeRecord()
        }
    }
    func react(_ gesture:String){
        if !paused {run("dragon.react('\(gesture)')")}
    }
    func touched(_ zone:String) {
        let lines=role.card.lines[zone]!
        repeatCount=lastZone==zone && now-previousTouch<1.2 ? repeatCount+1:1
        previousTouch=now;lastZone=zone
        let i=nextLine[zone,default:0];nextLine[zone]=(i+1)%lines.count
        if sleeping {sleeping=false;rest()}
        if zone=="shoe" && desk == .none {play(4);returnAt=now+6}
        say(repeatCount>=4 ? role.line("repeat") : lines[i])
    }
    func rest(){run("dragon.rest(\(perched),\(sleeping))")}
    func play(_ index:Int,automatic:Bool=false){
        selected=index;paused=false;auto=automatic;returnAt=0;turnAt=0;targetX=nil
        if !automatic {nextIdle=0;idleCount=0;lastInput=now}
        perched=false;sleeping=false;perchWindow=nil;rest()
        walkX=panel.frame.minX
        let screen=(panel.screen ?? NSScreen.main!).visibleFrame
        if index>=4 {
            if walkX+panel.frame.width*0.5<screen.minX+panel.frame.width*0.48 {right=true}
            if walkX+panel.frame.width*0.5>screen.maxX-panel.frame.width*0.48 {right=false}
        }
        if index==0 {right=false}
        if index==4 || index==5 {run("dragon.heading(\(right))")}
        if index==0 || index==6 {run("dragon.direction(\(right))")}
        run("dragon.play('\(modes[index])')")
        tray?.menu=menu()
    }
    func menu()->NSMenu {
        let m=NSMenu()
        func add(_ title:String,_ tag:Int,_ checked:Bool=false,_ entry:NSMenu?=nil) {
            let item=(entry ?? m).addItem(withTitle:title,action:#selector(select(_:)),keyEquivalent:"")
            item.target=self;item.tag=tag;item.state=checked ? .on:.off
        }
        func submenu(_ title:String)->NSMenu {
            let sub=NSMenu();let item=m.addItem(withTitle:title,action:nil,keyEquivalent:"");item.submenu=sub;return sub
        }
        add("桌伴小屋 · 通讯录…",53)
        add("和"+role.name+"聊天…",50)
        add("陪伴设置…",51)
        add("安静模式",52,model.options.quiet)
        m.addItem(.separator())
        add("日常 · 自由活动",1,(selected==1 || auto) && !perched && !sleeping)
        add("散步",4,selected==4 && !auto)
        let acts=submenu("动作与停靠")
        for i in [5,6,2,3,0]{add(labels[i],i,selected==i,acts)}
        add("换个方向",12,false,acts)
        add("坐在 Dock 旁",31,perched && perchWindow==nil,acts)
        add("坐到前台窗口边",32,perchWindow != nil,acts)
        add("打个盹",33,sleeping,acts)
        let scenes=submenu("桌面场景")
        add("自动分工",84,captain.directory.preview == .none,scenes)
        add("我来听歌",85,desk == .listen,scenes)
        add("我来办公",86,desk == .work,scenes)
        add("收起这个场景",87,false,scenes)
        if role == .dragon {
        let songs=submenu("一起听歌")
        add("显示唱片卡",67,false,songs)
        for (i,t) in ["上一首","播放或暂停","下一首","看看正在播放"].enumerated(){add(t,60+i,false,songs)}
        m.addItem(.separator())
        add(voice.armed ? "关闭语音唤醒":"开启语音唤醒",71,voice.armed)
        jobs.populate(m,target:self)
        add("Codex 角色制作…",91,(try? CreatorSkill().state()) == .linked)
        let group=submenu("同屏伙伴")
        add("ChatGPT · 小白龙",83,onDesktop,group)
        for (i,p) in Persona.guests.enumerated(){add(p.platform+" · "+p.name,1000+i,companions[p]?.onDesktop==true,group)}
        add("集合到身边",82,false,group)
        }
        let display=submenu("大小与骨骼")
        for (i,n) in ["小号","标准","大号","特大"].enumerated(){add(n,20+i,scale==i,display)}
        add("显示骨骼",10,bones,display)
        add(paused ? "继续播放":"暂停动作",11)
        add("回到屏幕右下角",30)
        m.addItem(.separator());add(role == .dragon ? "退出桌伴小屋":"让"+role.name+"回家",40)
        return m
    }
    @objc func select(_ sender:NSMenuItem){
        if sender.tag==90,let id=sender.representedObject as? String {jobs.openThread(id)}
        else {action(sender.tag)}
    }
    func action(_ tag:Int){
        if tag==40 {if let leader {leader.toggle(role)}else{NSApp.terminate(nil)};return}
        guard ready else{return}
        switch tag {
        case 91:creatorSkill()
        case 10:bones.toggle();run("dragon.toggle(\(bones))")
        case 11:paused.toggle();run("dragon.pause(\(paused))")
        case 12:
            right.toggle()
            let turn = (selected==4 || selected==5) ? "heading" : "direction"
            run("dragon.\(turn)(\(right))")
        case 20...23:
            scale=tag-20;let w=sizes[scale]
            panel.setFrame(NSRect(x:panel.frame.midX-w/2,y:panel.frame.minY,width:w,height:w),display:true)
            keepVisible();captain.arrange()
        case 30:
            let rect=NSScreen.main!.visibleFrame
            panel.setFrameOrigin(NSPoint(x:rect.maxX-panel.frame.width*0.98,y:rect.minY+8))
            play(1);keepVisible()
        case 31:park(nil)
        case 32:park(frontWindow())
        case 33:play(1);sleeping=true;rest()
        case 53:showContacts()
        case 50:openChat()
        case 51:openChat(true)
        case 52:model.options.quiet.toggle();model.save();syncBeat();showRecord();if model.options.quiet {interruptAutonomy()}
        case 60...63,65,66:music(tag)
        case 67:showRecord(force:true);music(63)
        case 71:if voice.armed {voice.stop()}else{voice.start(wake:true)}
        case 72:jobs.open()
        case 1000...:if Persona.guests.indices.contains(tag-1000){toggle(Persona.guests[tag-1000])}
        case 82:gather()
        case 83:setVisible(self,!onDesktop)
        case 84:captain.chooseScene(.none)
        case 85:captain.chooseScene(.listen,person:self)
        case 86:captain.chooseScene(.work,person:self)
        case 87:captain.roomAction("close",from:self)
        default:play(tag)
        }
        captain.coordinate()
        tray?.menu=menu()
    }
    func command(_ text:String)->String? {
        let simple=text.trimmingCharacters(in:CharacterSet(charactersIn:"，。！？!？?~～ "))
        if text.hasPrefix("记住：") || text.hasPrefix("记住:"){
            let value=String(text.dropFirst(3)).trimmingCharacters(in:.whitespaces)
            if value.isEmpty {return "想让我记住什么？"}
            if !model.options.memory.isEmpty {model.options.memory+="\n"}
            model.options.memory+=value;return role.line("remember")
        }
        let local:[String:(Int,String)]=[
            "散步":(4,"walk"),"跑步":(5,"run"),"飞起来":(6,"fly"),"飞行":(6,"fly"),
            "回来":(1,"idle"),"待机":(1,"idle"),"挥手":(2,"wave"),"睡觉":(33,"sleep"),
            "坐在窗口上":(32,"park"),"坐在Dock上":(31,"park"),
            "播放音乐":(65,"song"),"放音乐":(65,"song"),"暂停音乐":(66,"quiet"),
            "上一首":(60,"song"),"下一首":(62,"song"),"正在播放":(63,"song")]
        if let (tag,reply)=local[simple] {if (60...66).contains(tag){captain.action(tag)}else{action(tag)};return role.line(reply)}
        switch simple {
        case "几点了","现在几点":return role.line("time").replacingOccurrences(of:"{time}",with:Date().formatted(date:.omitted,time:.shortened))
        case "电量","看看电量","还剩多少电":return battery()
        case "打开下载","打开下载文件夹":
            return NSWorkspace.shared.open(FileManager.default.urls(for:.downloadsDirectory,in:.userDomainMask)[0]) ? "下载文件夹打开啦。":"下载文件夹没有打开。"
        case "安静","安静模式","恢复陪伴":
            model.options.quiet=simple != "恢复陪伴";syncBeat();showRecord();if model.options.quiet {interruptAutonomy()}
            return role.line(model.options.quiet ? "quiet":"idle")
        default:return nil
        }
    }
}
