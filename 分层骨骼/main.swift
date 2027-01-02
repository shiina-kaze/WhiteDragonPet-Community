import AppKit
import WebKit
import SwiftUI

final class Surface: NSView {
    weak var owner: Dragon!
    var anchor = NSPoint.zero
    var origin = NSPoint.zero
    var dragging = false, carried = false, movingRoom = false
    var down = NSPoint.zero
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func mouseDown(with event: NSEvent) {
        anchor = NSEvent.mouseLocation
        origin = window!.frame.origin
        down=convert(event.locationInWindow,from:nil)
        dragging = true;carried=false;movingRoom=owner.desk != .none
        owner.interruptAutonomy()
    }
    override func mouseDragged(with event: NSEvent) {
        let p = NSEvent.mouseLocation
        if !carried && hypot(anchor.x-p.x,anchor.y-p.y)<4 {return}
        if owner.desk != .none {
            if carried && !movingRoom {owner.run("dragon.carry(false,0)")}
            movingRoom=true
        }
        if !carried {
            if !movingRoom {owner.play(1);owner.bubble.orderOut(nil)}
            carried=true
        }
        if !movingRoom {owner.run("dragon.carry(true,\(tanh(event.deltaX/10)))")}
        window!.setFrameOrigin(NSPoint(x:origin.x+p.x-anchor.x,y:origin.y+p.y-anchor.y))
        if owner.bubble.isVisible {owner.placeBubble()}
        owner.captain.placeRecord()
    }
    override func mouseUp(with event: NSEvent) {
        dragging = false
        owner.finishDrag()
        if carried {
            drop()
        } else if event.clickCount>1 {owner.openChat()}
        else {owner.tap(down.x,bounds.height-down.y)}
    }
    func drop(){
        owner.keepVisible()
        if !movingRoom {owner.run("dragon.carry(false,0)")}
        if !movingRoom && owner.desk == .none {
            owner.react("body")
            owner.say(owner.role.line("landing"))
        }
        owner.captain.placeRecord()
        if owner.bubble.isVisible {owner.placeBubble()}
    }
    override func rightMouseDown(with event: NSEvent) {
        NSMenu.popUpContextMenu(owner.menu(), with:event, for:self)
    }
}

@MainActor final class Dragon: NSObject, WKScriptMessageHandler, WKNavigationDelegate, NSApplicationDelegate {
    let panel = NSPanel(contentRect:.zero,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
    let surface = Surface()
    let model=Companion()
    var record:NSPanel?,hideThisSong=false
    var role=Persona.dragon
    var desk=Desk.none
    var captain:Dragon {leader ?? self}
    var onDesktop:Bool {role == .dragon ? model.options.visible != false:captain.model.options.team?.contains(role.rawValue) != false}
    var roster:[Dragon] {[self]+Persona.guests.compactMap{companions[$0]}}
    var dutyWindow:NSPanel?
    var assignedWork:Dragon? {roster.first{$0.desk == .work}}
    var assignedMusic:Dragon? {roster.first{$0.desk == .listen}}
    let directory=Directory()
    var permissionUntil=0.0
    var lastArrangement=""
    var leadStation:Workstation?
    var leadChoice:Persona?
    var activeDesktopCount=0
    var recordExplicit=false
    var lastExchange=0.0
    var groupExchange=0
    var lastAssignment=[Persona:Desk]()
    var artURL=""
    var trackRevision=0
    var closedApps=Set<String>()
    var suppressed=Set<Desk>()
    var syncAt=0.0
    var companions=[Persona:Dragon]()
    weak var leader:Dragon?
    lazy var usage=UsageLedger(file:testing ? nil:Companion.folder.appendingPathComponent("usage.json"))
    lazy var voice=VoiceUnit(owner:self)
    let jobs=JobMonitor()
    var neighbors=Set<String>()
    var lastMeeting=0.0, lastMeetingCheck=0.0
    let bubble=NSPanel(contentRect:.zero,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
    var chat:NSWindow?
    var dismissal:DispatchWorkItem?
    var nextLine=[String:Int]()
    var lastZone="",repeatCount=0,previousTouch=0.0
    var lastInput=0.0,lastTick=0.0,lastApproach=0.0,hoverStart=0.0,lastAside=0.0,nextScene=0.0
    var autoUntil=0.0,nextIdle=0.0,turnAt=0.0,returnAt=0.0
    var right=false,walkX=0.0,auto=false,sleeping=false,perched=false
    var perchWindow:CGWindowID?,targetX:Double?
    var watching=false,visualHint="",lastApp="",idleCount=0
    var now:Double {ProcessInfo.processInfo.systemUptime}
    let testing=CommandLine.arguments.contains("--self-test")
    var lastLocal=NSPoint(x:-1,y:-1)
    var listening=Listening()
    var tempo=0
    var observations=[NSObjectProtocol]()
    var screenSignature:Data?,lastVision=0.0
    let musicQueue=DispatchQueue(label:"dragon.apple-music")

    var web: WKWebView!
    var ticker: Timer?
    var ready = false, paused = false, bones = false
    var selected = CommandLine.arguments.contains("--walk") ? 4 : 1, scale = 0
    var onBody = false
    var lastMouse = NSPoint(x:-1,y:-1)
    let modes = ["demo","idle","wave","pat","walk","run","fly"]
    let labels = ["原地演示","日常 · 自由活动","挥手","摸摸头","散步","跑步","飞行"]
    let sizes = [290.0,410.0,560.0,720.0]
    let recording = CommandLine.arguments.dropFirst().first == "--capture"
    let resources = Bundle.main.resourceURL!
    var tray: NSStatusItem!
    func applicationDidFinishLaunching(_ notification: Notification) {
        if recording,CommandLine.arguments.count>4,["room","rooms","motion","turns","hands","wink","wave"].contains(CommandLine.arguments[3]) {
            let source=CommandLine.arguments[4]
            if let person=Persona.allCases.first(where:{$0.rawValue==source}) {role=person}
            else {
                do {role=Persona(pack:try CharacterPack(url:URL(fileURLWithPath:source)))}
                catch {stop(error.localizedDescription);return}
            }
        }
        startPanel()
    }
    func startPanel(){
        model.owner=self
        model.role=role
        if !recording && !testing {model.load()} else {model.options=role.defaults}
        bubble.isOpaque=false;bubble.backgroundColor = .clear;bubble.hasShadow=false
        bubble.level = NSWindow.Level(rawValue:NSWindow.Level.floating.rawValue+1)
        bubble.collectionBehavior = [.canJoinAllSpaces,.fullScreenAuxiliary,.ignoresCycle]
        bubble.hidesOnDeactivate=false;bubble.isReleasedWhenClosed=false
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .nonPersistent()
        cfg.userContentController.add(self,name:"dragon")
        web = WKWebView(frame:.zero,configuration:cfg)
        web.setValue(false, forKey:"drawsBackground")
        web.navigationDelegate = self
        web.autoresizingMask = [.width,.height]
        panel.title = role.name+" · "+role.platform
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.hidesOnDeactivate = false
        panel.level = .floating
        panel.collectionBehavior = [.canJoinAllSpaces,.fullScreenAuxiliary,.ignoresCycle]
        panel.ignoresMouseEvents = true
        panel.isReleasedWhenClosed = false
        surface.owner = self
        surface.autoresizingMask = [.width,.height]
        let size = sizes[scale]
        let frame = NSScreen.main!.visibleFrame
        panel.setFrame(NSRect(x:frame.maxX-size*0.98,y:frame.minY+8,width:size,height:size),display:false)
        let root = NSView(frame:NSRect(origin:.zero,size:panel.frame.size))
        panel.contentView = root
        web.frame = root.bounds
        surface.frame = root.bounds
        root.addSubview(web)
        root.addSubview(surface)
        if recording || testing {
            panel.alphaValue = 0
        } else if role == .dragon {
            tray = NSStatusBar.system.statusItem(withLength:NSStatusItem.variableLength)
            tray.button?.image = NSImage(systemSymbolName:"pawprint.fill",accessibilityDescription:"桌伴工坊")
            tray.button?.toolTip = "桌伴工坊 · 双击聊天，右键切换动作"
            tray?.menu = menu()
        }
        if onDesktop || testing || recording {panel.orderFrontRegardless()}
        do {
            let html = try String(contentsOf: resources.appendingPathComponent("index.html"), encoding:.utf8)
            let script = try String(contentsOf: resources.appendingPathComponent("player.js"), encoding:.utf8)
            let inline = "<script>window.payload=\(role.pack.payload);window.persona='\(role.card.rigProfile)';window.captureMode=\(recording);window.probeMode=\(testing);</script><script>" + script + "</script>"
            web.loadHTMLString(html.replacingOccurrences(of:"<script src=\"player.js\"></script>",with:inline),baseURL:nil)
        } catch {stop(error.localizedDescription)}
    }
    func stop(_ reason:String) {
        if recording || testing {
            FileHandle.standardError.write(Data((reason+"\n").utf8))
            exit(1)
        }
        if role.imported,let leader {
            leader.setVisible(self,false)
            model.notice=reason
            leader.packNotice(role.name+" 无法载入",reason)
            return
        }
        let alert = NSAlert()
        alert.messageText = "桌伴工坊载入失败"
        alert.informativeText = reason
        alert.runModal()
        NSApp.terminate(nil)
    }
    func webView(_ webView: WKWebView,didFail navigation: WKNavigation!,withError error:Error){ stop(error.localizedDescription) }
    func webView(_ webView: WKWebView,didFailProvisionalNavigation navigation: WKNavigation!,withError error:Error){ stop(error.localizedDescription) }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView){ stop("WebKit 已终止渲染进程。") }
    func run(_ code:String) {
        web.evaluateJavaScript(code) { [weak self] _,error in
            if let error { self?.stop(error.localizedDescription) }
        }
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage) {
        guard message.frameInfo.isMainFrame,let d=message.body as? [String:Any] else {return}
        if let e=d["error"] as? String { stop(e);return }
        if let hit=d["hit"] as? Bool {
            onBody=hit
            if !surface.dragging { finishDrag() }
        }
        if let tag=d["roomAction"] as? String {captain.roomAction(tag,from:self)}
        if let zone=d["touch"] as? String {touched(zone)}
        if let dist=d["travel"] as? Double {travel(dist)}
        if d["ready"] != nil {
            ready = true
            if recording { capture();return }
            play(selected)
            if testing {if role == .dragon {selfTest()};return}
            if !onDesktop {run("dragon.pause(true)");panel.orderOut(nil)}
            if role != .dragon && onDesktop {
                panel.orderFrontRegardless();keepVisible()
                if desk == .none {react(role == .gemini ? "wave":"tail")}
            }
            lastInput=now;lastAside=now;nextScene=now+3;lastApproach=now
            if role == .dragon {
                connectDesktop()
                if model.options.codexEvents != false {jobs.start(self)}
                restoreTeam()
                watchStations()
                showContacts()
                DispatchQueue.main.async { self.creatorSkill(firstRun:true) }
            }else{
                captain.coordinate()
            }
            ticker = Timer.scheduledTimer(timeInterval:1/30,target:self,selector:#selector(tick),userInfo:nil,repeats:true)
            if role == .dragon && onDesktop && !UserDefaults.standard.bool(forKey:"welcomed") {
                say("点点我的龙帽试试。双击我，或点这里聊天。",seconds:7)
                UserDefaults.standard.set(true,forKey:"welcomed")
            }
        }
    }
    func cursor() {
        let now = NSEvent.mouseLocation
        let moved = lastMouse != now && model.options.mouse && !model.options.quiet
        let p = panel.convertPoint(fromScreen:now)
        if moved || p != lastLocal || surface.dragging {
            lastLocal=p
            if moved && !surface.dragging && !model.options.quiet && model.options.mouse {nearby(now,p,lastMouse)}
            run("dragon.cursor(\(p.x),\(surface.bounds.height-p.y),\(moved))")
            lastMouse = now
        }
    }
    func finishDrag() { panel.ignoresMouseEvents = !onBody }
    func keepVisible() {
        let frame=(panel.screen ?? NSScreen.main!).visibleFrame
        let w=panel.frame.width
        let inset=desk == .none ? 0.1:0.012
        let x=max(frame.minX-w*inset,min(frame.maxX-w*(1-inset),panel.frame.minX))
        let y=max(frame.minY-0.03*w,min(frame.maxY-w*(1-inset),panel.frame.minY))
        panel.setFrameOrigin(NSPoint(x:x,y:y))
        walkX=panel.frame.minX;placeBubble();placeRecord()
        lastMouse = NSPoint(x:-1,y:-1)
        if ready && onDesktop {cursor()}
    }
    func tap(_ x:CGFloat,_ y:CGFloat){
        paused = false
        run("dragon.tap(\(x),\(y))")
        tray?.menu = menu()
    }
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool {
        if ready {showContacts()}
        return true
    }
    func applicationWillTerminate(_ notification:Notification) {
        voice.stop();model.cancel();jobs.stop()
        for pet in companions.values {pet.dispose()}
    }
    // A deterministic export path shares the very same WKWebView and GL context as the pet.
    var output:URL!
    var queue:[Double]=[]
    var traces:[[String:Any]]=[]
    var video=false
    func capture(){
        let args=CommandLine.arguments
        output=URL(fileURLWithPath:args[2],isDirectory:true)
        if args[3]=="hands" {
            video=true
            queue=(0..<420).map {Double($0)/30}
            run("dragon.play('idle')")
        } else if args[3]=="wave" {
            video=true
            queue=(0..<120).map{Double($0)/30}
            run("dragon.play('idle');dragon.react('wave')")
        } else if args[3]=="wink" {
            video=true
            queue=(0...60).map{Double($0)/100}
            run("dragon.play('idle');dragon.react('cheek')")
        } else if args[3]=="turns" {
            video=true
            queue=(0..<240).map{Double($0)/30}
        } else if args[3]=="motion" {
            video=true
            queue=(0..<360).map{Double($0)/30}
        } else if args[3].hasPrefix("room") {
            video=true
            queue=args[3]=="rooms" ? (0..<450).map{Double($0)/30} : [1.45,2.1,3.5,8.75,9.12,12.3]
            run("dragon.play('idle')")
        } else if args[3]=="listen" {
            video=true
            queue=(0..<840).map{Double($0)/30}
            run("dragon.play('idle')")
        } else {
            video=args[3]=="film"
            queue = video ? (0..<735).map {Double($0)/30} : args.dropFirst(3).map{Double($0)!}
        }
        do {try FileManager.default.createDirectory(at:output,withIntermediateDirectories:true)}
        catch {stop(error.localizedDescription);return}
        frame(0)
    }
    func frame(_ index:Int) {
        if index==queue.count {
            do {
                try JSONSerialization.data(withJSONObject:traces).write(to:output.appendingPathComponent("trace.json"))
            } catch {stop(error.localizedDescription)}
            print("Captured \(index) WebKit frames")
            exit(0)
        }
        if CommandLine.arguments[3]=="hands" {
            switch index {
            case 12,303: run("dragon.react('wave')")
            case 120...155: run("dragon.carry(true,\(index<136 ? 0.85 : -0.85))")
            case 161: run("dragon.carry(false,0);dragon.react('body')")
            case 184: run("dragon.room({kind:'work',count:1})")
            case 285: run("dragon.room({kind:'work',count:1,request:true})")
            case 347: run("dragon.room({kind:'work',count:1})")
            default: break
            }
        }
        if CommandLine.arguments[3]=="turns" {
            // Repeat the desktop's one-second pause at each boundary.
            switch index {
            case 0,68,184: run("dragon.play('idle')")
            case 15,214: run("dragon.direction(false);dragon.play('walk')")
            case 98: run("dragon.direction(true);dragon.play('walk')")
            case 150: run("dragon.play('run')")
            default: break
            }
        }
        if CommandLine.arguments[3]=="motion" {
            switch index {
            case 0: run("dragon.play('idle')")
            case 15: run("dragon.play('walk')")
            case 64: run("dragon.play('run')")
            case 99: run("dragon.play('idle');dragon.room({kind:'listen',playing:true,name:'暮色唱片店',artist:'桌面伙伴',album:'窗边的晚风'});dragon.music(108)")
            case 165: run("dragon.music(0);dragon.room({kind:'work',count:2,playing:true})")
            case 192: run("dragon.react('wave')")
            case 298: run("dragon.room({kind:'none'})")
            case 330: run("dragon.react('cheek')")
            default: break
            }
        }
        if CommandLine.arguments[3].hasPrefix("room") {
            let short=CommandLine.arguments[3] != "rooms"
            if index==0 {run("dragon.room({kind:'listen',playing:true,name:'暮色唱片店',artist:'桌面伙伴',album:'窗边的晚风'});dragon.music(108)")}
            if index==(short ? 3:225) {run("dragon.music(0);dragon.room({kind:'work',count:2,playing:true})")}
            if index==(short ? 5:387) {run("dragon.room({kind:'work',count:2,playing:true,request:true})")}
        }
        if CommandLine.arguments[3]=="listen" {
            if index==90 {run("dragon.music(108)")}
            if index==690 {run("dragon.music(0)")}
        }
        web.evaluateJavaScript("dragon.frame(\(queue[index]),\(video),\(CommandLine.arguments[3]=="motion"))") { [self] value,error in
            if let error {stop(error.localizedDescription);return}
            let record=value as! [String:Any]
            let png=Data(base64Encoded:record["image"] as! String)!
            do {
                try png.write(to:output.appendingPathComponent(String(format:"%04d.png",index)))
            } catch {stop(error.localizedDescription);return}
            traces.append(record["trace"] as! [String:Any])
            frame(index+1)
        }
    }
}
if CommandLine.arguments.count==3,CommandLine.arguments[1]=="--check-pack" {
    do {
        let pack=try CharacterPack(url:URL(fileURLWithPath:CommandLine.arguments[2]))
        print(pack.card.name,pack.card.version,"OK");exit(0)
    } catch {FileHandle.standardError.write(Data((error.localizedDescription+"\n").utf8));exit(1)}
}
let app=NSApplication.shared
let delegate=MainActor.assumeIsolated { Dragon() }
app.setActivationPolicy(.accessory)
app.delegate=delegate
app.run()
