import AppKit
import CoreGraphics

struct DesktopWindow {
    let id:CGWindowID
    let pid:pid_t
    let rect:CGRect
}

extension Dragon {
    var free:Bool {onDesktop && selected==1 && !paused && !sleeping && !surface.dragging && !model.options.quiet && !model.busy}
    func interruptAutonomy(){
        if auto { play(1) }
        lastInput=now;nextIdle=0;idleCount=0
    }
    @objc func tick(){
        let t=now
        if role == .dragon && t>=syncAt {
            syncAt=t+0.22;coordinate()
            if now-lastMeetingCheck>1 {lastMeetingCheck=now;meet()}
        }
        if role == .dragon {syncBeat()}
        guard onDesktop else{return}
        cursor()
        if paused || surface.dragging {return}
        if turnAt>0 && t>=turnAt {
            turnAt=0;right.toggle()
            let turn = selected==6 ? "direction" : "heading"
            run("dragon.\(turn)(\(right));dragon.play('\(modes[selected])')")
        }
        guard t-lastTick>=0.15 else{return}
        lastTick=t
        if returnAt>0 && t>=returnAt {play(1)}
        if let id=perchWindow {
            if let window=frontWindow(id:id) {align(window)}
            else {play(1);keepVisible()}
        }
        let idle=[CGEventType.mouseMoved,.leftMouseDown,.rightMouseDown,.otherMouseDown,.scrollWheel,.leftMouseDragged,.rightMouseDragged,.keyDown,.flagsChanged].map {
            CGEventSource.secondsSinceLastEventType(.combinedSessionState,eventType:$0)
        }.min()!
        routine(time:t,inactive:min(idle,t-lastInput))
        if !onBody {hoverStart=0}
        else if hoverStart==0 {hoverStart=t}
        else if free && desk == .none && model.options.mouse && t-hoverStart>1.5 && t-lastApproach>6 {
            react("cheek");lastApproach=t;hoverStart=t+30
        }
        if t>=nextScene && free && model.options.screen {
            nextScene=t+15;look()
        }
    }
    func routine(time t:Double,inactive:Double){
        if auto && (inactive<model.options.idleSeconds || !model.options.wander || model.options.quiet){
            interruptAutonomy();react("tail");return
        }
        if auto && t>=autoUntil {
            play(1,automatic:true);auto=false;nextIdle=t+Double.random(in:13...21)
        }
        if desk != .none {return}
        if inactive<model.options.idleSeconds {
            idleCount=0;nextIdle=0;return
        }
        guard free,!perched,!voice.isOccupied,listening.start==nil,model.options.wander,t>=nextIdle,!onBody,!bubble.isVisible else{return}
        idleCount+=1
        switch idleCount%4 {
        case 1,3:
            if let neighbor=captain.roster.first(where:{$0.desk != .none && abs($0.panel.frame.midX-panel.frame.midX)<($0.panel.frame.width+panel.frame.width)*0.54}) {
                right=neighbor.panel.frame.midX<panel.frame.midX
            }
            play(4,automatic:true)
            autoUntil=t+Double.random(in:4.2...7.8)
            nextIdle=autoUntil+16
        case 2:react(role.card.rigProfile == "gemini" ? "charm":"wing");nextIdle=t+Double.random(in:11...20)
        default:
            react("tail");nextIdle=t+25
        }
    }
    func nearby(_ p:NSPoint,_ local:NSPoint,_ previous:NSPoint) {
        guard free,now-lastApproach>4,previous.x != -1 else{return}
        let w=panel.frame.width
        let distance=hypot(local.x-w*0.5,local.y-w*0.58)
        if desk == .none && distance<w*0.29 && hypot(previous.x-panel.frame.midX,previous.y-panel.frame.minY-w*0.58)>=w*0.29 {
            react("tail");lastApproach=now
        }
    }
    func travel(_ dist:Double){
        guard selected>=4,!paused,turnAt==0,!surface.dragging else{return}
        let screen=(panel.screen ?? NSScreen.main!).visibleFrame,w=panel.frame.width
        var low=screen.minX-0.105*w,high=screen.maxX-w*0.895
        if auto {
            // Leave a free walking lane beside occupied desks.
            for neighbor in captain.roster where neighbor !== self && neighbor.desk != .none {
                let r=neighbor.panel.frame
                guard r.minY<panel.frame.maxY && r.maxY>panel.frame.minY else{continue}
                if r.midX<panel.frame.midX {low=max(low,r.maxX-w*0.22)}
                else {high=min(high,r.minX-w*0.78)}
            }
            if low>=high {play(1,automatic:true);auto=false;nextIdle=now+13;return}
        }
        walkX+=(right ? dist:-dist)
        let end=targetX.map{right ? walkX >= $0 : walkX <= $0} ?? false
        let edge=right ? walkX>=high:walkX<=low
        walkX=max(low,min(high,end ? targetX! : walkX))
        let pixel=panel.backingScaleFactor
        panel.setFrameOrigin(NSPoint(x:(walkX*pixel).rounded()/pixel,y:panel.frame.minY))
        if bubble.isVisible {placeBubble()};if record?.isVisible==true {placeRecord()}
        if end {
            play(1);react("tail")
            if let art=model.art {say("这张封面，你喜欢吗？",art:art)}
        } else if edge {
            if auto {play(1,automatic:true);auto=false;nextIdle=now+13}
            else {
                run("dragon.play('idle')")
                turnAt=now+1.0
            }
        }
    }
    func frontWindow(id:CGWindowID?=nil,pid:pid_t?=nil)->DesktopWindow?{
        let a=CGWindowListCopyWindowInfo([.optionOnScreenOnly,.excludeDesktopElements],kCGNullWindowID) as? [[String:Any]] ?? []
        for row in a {
            guard let key=row[kCGWindowNumber as String] as? CGWindowID,id==nil || key==id,
                let process=row[kCGWindowOwnerPID as String] as? pid_t,process != getpid(),pid==nil || pid==process,
                row[kCGWindowLayer as String] as? Int==0,let box=row[kCGWindowBounds as String] as? NSDictionary,
                let r=CGRect(dictionaryRepresentation:box), r.width>135,r.height>96 else{continue}
            let y=NSScreen.screens[0].frame.maxY-r.maxY
            return DesktopWindow(id:key,pid:process,rect:CGRect(x:r.minX,y:y,width:r.width,height:r.height))
        }
        return nil
    }
    func align(_ window:DesktopWindow){
        let bounds=window.rect
        let screen=(NSScreen.screens.first{$0.frame.contains(CGPoint(x:bounds.midX,y:bounds.midY))} ?? NSScreen.main!).visibleFrame
        let w=panel.frame.width
        let y=min(screen.maxY-w*0.90,bounds.maxY-w*0.25)
        let x=max(screen.minX-w*0.1,min(screen.maxX-w*0.9,bounds.maxX-w*0.73))
        let origin=NSPoint(x:x,y:max(screen.minY-w*0.04,y))
        if panel.frame.origin != origin {panel.setFrameOrigin(origin);walkX=panel.frame.minX;placeBubble();placeRecord()}
    }
    func park(_ window:DesktopWindow?){
        play(1);perched=true;perchWindow=window?.id;rest()
        if let window {align(window)}
        else{
            let screen=(panel.screen ?? NSScreen.main!).visibleFrame
            panel.setFrameOrigin(NSPoint(x:panel.frame.minX,y:screen.minY-panel.frame.height*0.066))
            walkX=panel.frame.minX;placeBubble();placeRecord()
        }
    }
    func changed(_ old:Options,_ new:Options){
        if new.quiet || !new.wander {interruptAutonomy()}
        if old.current != new.current || !new.screen {
            if model.options.visionScope != nil {model.options.visionScope=nil}
            screenSignature=nil
        }
        if !new.mouse || new.quiet {run("dragon.unfollow()")}
        if old.music != new.music || old.quiet != new.quiet {captain.syncBeat()}
        if old.card != new.card || old.quiet != new.quiet {captain.hideThisSong=false;captain.coordinate()}
        if old.station != new.station || old.workDesk != new.workDesk || old.onlyTasks != new.onlyTasks {
            if let id=model.station?.id {captain.closedApps.remove(id)}
            captain.coordinate()
        }
        if old.codexEvents != new.codexEvents {
            if new.codexEvents==false {jobs.stop()} else {jobs.start(self)}
        }
        if !old.screen && new.screen && !testing {
            if CGPreflightScreenCaptureAccess() || CGRequestScreenCaptureAccess() {
                nextScene=now
            } else {
                model.options.screen=false
                model.notice="请在系统设置的「隐私与安全性 → 屏幕与系统录音」中允许桌伴小屋，再重新开启。"
            }
        }
        tray?.menu=menu()
    }
}
