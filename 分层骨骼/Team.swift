import AppKit
import SwiftUI

struct Persona:Hashable {
    let rawValue:String
    let pack:CharacterPack
    var card:CharacterCard {pack.card}
    var image:NSImage {pack.portrait}
    var name:String {card.name}
    var platform:String {card.platform}
    var identity:String {card.identity}
    var greeting:String {card.greeting}
    var imported:Bool {rawValue.hasPrefix("pet-")}
    static func ==(a:Self,b:Self)->Bool {a.rawValue==b.rawValue}
    func hash(into hasher:inout Hasher){hasher.combine(rawValue)}
    init(pack:CharacterPack){
        self.pack=pack;rawValue="pet-"+pack.card.id
    }
    private init(_ id:String){
        pack=try! CharacterPack(url:Bundle.main.url(forResource:id,withExtension:"zip")!)
        rawValue=id
    }
    static let dragon=Persona("dragon"),gemini=Persona("gemini"),deepseek=Persona("deepseek"),claude=Persona("claude")
    static var guests=[gemini,deepseek,claude]
    static var allCases:[Persona] {[dragon]+guests}
    func line(_ key:String)->String {card.lines[key]!.randomElement()!}
    var defaults:Options {
        var o=Options()
        if self != .dragon {
            var primary=imported ? Service.standard:Service.templates.first{$0.name==platform}!
            primary.id=rawValue
            o.services=[primary,.local];o.selected=primary.id
            o.idleSeconds=self == .gemini ? 40:50
        }
        return o
    }
}

extension Dragon {
    func restoreTeam(){
        lastMeeting=now
        if !testing {restorePacks()}
        if model.options.team == nil {model.options.team=Persona.guests.map(\.rawValue)}
        for p in Persona.guests where companions[p]==nil {addGuest(p)}
        coordinate()
        tray?.menu=menu()
    }
    func addGuest(_ persona:Persona){
        let next=Dragon()
        next.role=persona;next.leader=self;next.scale=0
        companions[persona]=next
        next.startPanel()
        placeGuest(next)
    }
    func placeGuest(_ pet:Dragon){
        let screen=(panel.screen ?? NSScreen.main!).visibleFrame,w=pet.panel.frame.width
        let order=Persona.guests.filter{companions[$0] != nil}.firstIndex(of:pet.role)!+1
        let dir:CGFloat=panel.frame.midX>screen.midX ? -1:1
        let x=panel.frame.midX+dir*(panel.frame.width*0.27+w*(0.29+CGFloat(order-1)*0.61)+20)-w/2
        pet.panel.setFrameOrigin(NSPoint(x:x,y:panel.frame.minY))
        pet.walkX=x;pet.right=dir<0
        if pet.ready {pet.play(1);pet.keepVisible();pet.react("wave")}
    }
    func arrange(center:Bool=false){
        let crew=roster.filter(\.onDesktop)
        guard let anchor=crew.first else{return}
        let screen=(anchor.panel.screen ?? NSScreen.main!).visibleFrame
        let widths=crew.map{$0.panel.frame.width*($0.desk == .none ? 0.55:0.98)}
        if !center {
            for pet in crew { pet.keepVisible() }
            let occupied=zip(crew,widths).map{pet,w in pet.panel.frame.insetBy(dx:(pet.panel.frame.width-w)/2,dy:18)}
            if !occupied.enumerated().contains(where:{i,r in occupied.dropFirst(i+1).contains(where:r.intersects)}) {return}
        }
        let total=widths.reduce(0,+)+CGFloat(crew.count-1)*10
        let leftToRight=anchor.panel.frame.midX<screen.midX
        let end=leftToRight ? anchor.panel.frame.midX-widths[0]/2:anchor.panel.frame.midX+widths[0]/2-total
        let start=max(screen.minX,min(screen.maxX-total,center ? screen.midX-total/2:end))
        var x=leftToRight ? start:start+total
        let y=center ? screen.minY+8:anchor.panel.frame.minY
        for (pet,w) in zip(crew,widths){
            let mid=x+(leftToRight ? w/2:-w/2)
            pet.panel.setFrameOrigin(NSPoint(x:mid-pet.panel.frame.width/2,y:y))
            pet.keepVisible()
            x += (w+10)*(leftToRight ? 1:-1)
        }
    }
    func gather(){
        for pet in roster where pet.onDesktop && pet.desk == .none {pet.play(1)}
        coordinate();arrange(center:true)
        neighbors.removeAll();lastMeeting=now-71;meet()
    }
    func setVisible(_ pet:Dragon,_ show:Bool){
        guard pet.onDesktop != show else{return}
        if pet === self {model.options.visible=show}
        else {model.options.team=Persona.guests.filter{p in p==pet.role ? show:companions[p]?.onDesktop==true}.map(\.rawValue)}
        if !show {
            pet.dismissal?.cancel();pet.bubble.orderOut(nil);pet.panel.orderOut(nil)
            if pet.ready {pet.run("dragon.pause(true)")}
            if leadChoice==pet.role {leadChoice=nil;leadStation=nil}
        } else if pet.ready {
            pet.play(1)
            pet.panel.orderFrontRegardless()
            pet.keepVisible()
        }
        coordinate();model.save();tray?.menu=menu()
    }
    func toggle(_ persona:Persona){
        if let pet=companions[persona]{setVisible(pet,!pet.onDesktop)}
    }
    func dispose(){
        ticker?.invalidate();ticker=nil;model.cancel();dismissal?.cancel()
        web.stopLoading();web.navigationDelegate=nil
        web.configuration.userContentController.removeScriptMessageHandler(forName:"dragon")
        chat?.close();bubble.close();panel.close();record?.close();dutyWindow?.close()
    }
    func meet(){
        let crew=roster.filter{$0.onDesktop && $0.desk == .none}
        var nearby=Set<String>()
        for (i,a) in crew.enumerated() where a.ready {
            for b in crew.dropFirst(i+1) where b.ready {
                let pair=a.role.rawValue+"-"+b.role.rawValue
                let distance=hypot(a.panel.frame.midX-b.panel.frame.midX,a.panel.frame.minY-b.panel.frame.minY)
                let radius=(a.panel.frame.width+b.panel.frame.width)*0.42
                guard distance<radius+(neighbors.contains(pair) ? 28:0) else{continue}
                nearby.insert(pair)
                if !neighbors.contains(pair),distance>100,now-lastMeeting>70,!a.perched,!b.perched,!voice.isOccupied,
                    listening.start==nil,a.free,b.free,!a.bubble.isVisible,!b.bubble.isVisible,
                    a.chat?.isKeyWindow != true,b.chat?.isKeyWindow != true {
                    lastMeeting=now
                    a.react("wave");b.react("tail")
                    let hello=a.role.line("meet").replacingOccurrences(of:"{name}",with:b.role.name)
                    let reply=b.role.line("reply")
                    a.say(hello,seconds:3.1)
                    DispatchQueue.main.asyncAfter(deadline:.now()+3.25){[weak b] in
                        guard let b,b.desk == .none,b.free,!b.bubble.isVisible,b.panel.isVisible else{return}
                        b.react("cheek");b.say(reply,seconds:3)
                    }
                }
            }
        }
        neighbors=nearby
    }
}

struct TeamSettings:View {
    let pet:Dragon
    @ObservedObject var model:Companion
    var body:some View{
        Section("同屏伙伴"){
            Button("打开桌伴小屋通讯录"){pet.showContacts()}
            Button("集合到身边"){pet.gather()}
        }
        Section("Codex 任务"){
            Toggle("显示任务状态和完成提醒",isOn:Binding(get:{model.options.codexEvents != false},set:{model.options.codexEvents=$0}))
            Text("仅读本机任务编号、时间和状态。权限请求提醒需在 Codex 中信任对应的钩子。").font(.caption).foregroundStyle(.secondary)
        }
    }
}
