import AppKit

struct DeskPlan {
    var scenes=[Persona:Desk]()
    var desks=[Persona:Workstation]()
    var overflow=[Workstation]()
    static func make(available:[Persona],work:[Workstation],owners:[String:Persona],music:Bool,preferred:Desk,lead:Persona?) -> DeskPlan {
        var plan=DeskPlan(),people=available,pending=work
        if let lead,let i=people.firstIndex(of:lead){people.insert(people.remove(at:i),at:0)}
        func give(_ role:Persona,_ station:Workstation){
            plan.scenes[role] = .work;plan.desks[role]=station
            people.removeAll{$0==role};pending.removeAll{$0.id==station.id}
        }
        if preferred == .listen,music,!people.isEmpty {plan.scenes[people.removeFirst()] = .listen}
        if preferred == .work,let first=people.first,let station=pending.first {give(first,station)}
        // Reserve each matching seat before handing any remaining work to a stand-in.
        for app in work where pending.contains(app) {
            if let owner=owners[app.id],people.contains(owner) {give(owner,app)}
        }
        while let role=people.first,let station=pending.first {give(role,station)}
        if music && preferred != .listen,let dj=people.first {plan.scenes[dj] = .listen}
        plan.overflow=pending
        return plan
    }
}

extension Dragon {
    var dutySpeaker:Dragon? {
        let speaker=roster.first{$0.model.deskApp?.id==Workstation.codex.id} ?? roster.first{$0.onDesktop && !$0.model.options.quiet}
        guard let speaker,!speaker.surface.dragging,!speaker.voice.isOccupied,!speaker.sleeping else{return nil}
        return speaker
    }
    func chooseScene(_ scene:Desk,person:Dragon?=nil,station:Workstation?=nil){
        leadStation=station
        directory.preview=scene
        leadChoice=person?.role
        if scene != .none,let actor=person ?? roster.first(where:{$0.onDesktop && !$0.model.options.quiet}) {
            if actor.selected != 1 || actor.paused || actor.perched || actor.sleeping {actor.play(1)}
        }
        closedApps.removeAll();suppressed.removeAll();recordExplicit=false;hideThisSong=false
        coordinate()
    }
    func roomAction(_ action:String,from person:Dragon){
        switch action {
        case "close":
            if let station=person.model.deskApp {closedApps.insert(station.id)}
            else if person.desk == .listen {suppressed.insert(.listen)}
            if directory.preview==person.desk {directory.preview = .none;leadChoice=nil}
            recordExplicit=false;coordinate()
        case "listen":chooseScene(.listen,person:person)
        case "station":openStation(person.model.deskApp)
        case "info":showRecord(force:true);refreshPlayingIfAuthorized()
        case "prev":music(60)
        case "toggle":music(61)
        case "next":music(62)
        default:break
        }
    }
    func coordinate(){
        guard role == .dragon else {captain.coordinate();return}
        let team=roster
        let available=team.filter{$0.onDesktop && !$0.model.options.quiet && !$0.perched && !$0.sleeping && !$0.paused && ($0.selected==1 || $0.auto)}
        let count=jobs.runningCount+team.filter{$0.model.busy && $0.model.options.current.wire == .codex}.count
        let review=permissionUntil>now && model.options.codexEvents != false
        if model.jobsRunning != count {model.jobsRunning=count}
        if model.needsReview != review {model.needsReview=review}
        let doing=count>0 || review
        if !model.playing {suppressed.remove(.listen)}
        let preferred=directory.preview
        var stations=[Workstation](),active=[Workstation](),owners=[String:Persona]()
        for pet in team {
            guard let app=pet.model.station else{continue}
            if !stations.contains(where:{$0.id==app.id}) {stations.append(app)}
            guard pet.model.options.workDesk != false else{continue}
            let codex=app.id==Workstation.codex.id
            let alwaysOn=pet.model.options.onlyTasks == false
            let open=model.openApps.contains(app.id) && alwaysOn
            guard open || (codex && doing) else{continue}
            if owners[app.id]==nil || !available.contains(where:{$0.role==owners[app.id]}) {owners[app.id]=pet.role}
            if !active.contains(where:{$0.id==app.id}) {active.append(app)}
        }
        if doing && !stations.contains(where:{$0.id==Workstation.codex.id}) {
            stations.insert(.codex,at:0)
            if model.options.workDesk != false {active.insert(.codex,at:0)}
        }
        if model.stations != stations {model.stations=stations}
        closedApps.formIntersection(active.map(\.id))
        active.removeAll{closedApps.contains($0.id)}
        if preferred == .work {
            let actor=available.first{$0.role==leadChoice} ?? available.first
            let station=leadStation ?? actor?.model.station ?? active.first ?? .codex
            active.removeAll{$0.id==station.id};active.insert(station,at:0)
        }
        let listen=preferred == .listen || (model.playing && model.options.card != false && !suppressed.contains(.listen))
        let result=DeskPlan.make(available:available.map(\.role),work:active,owners:owners,music:listen,preferred:preferred,lead:leadChoice)
        let plan=result.scenes
        if model.overflow != result.overflow {model.overflow=result.overflow}
        let visible=team.filter(\.onDesktop).count
        let flags=team.map{"\($0.role.rawValue):\($0.ready):\($0.onDesktop):\($0.model.options.quiet):\(plan[$0.role]?.rawValue ?? "-"):\($0.scale)"}
        let stationState=active.map{app in app.id+app.name+app.status(model)+(owners[app.id]?.rawValue ?? "")}.joined(separator:"|")
        let stamp=flags.joined()+stationState+(leadChoice?.rawValue ?? "")+"\(count),\(review),\(trackRevision),\(model.playing),\(preferred),\(model.options.card != false)"
        guard stamp != lastArrangement else{return}
        lastArrangement=stamp
        let changed=plan != lastAssignment || visible != activeDesktopCount
        if changed {recordExplicit=false;groupExchange+=1}
        activeDesktopCount=visible
        for pet in team {
            let desk=plan[pet.role] ?? .none
            let station=result.desks[pet.role]
            if pet.model.deskApp != station {pet.model.deskApp=station}
            let isCodex=station?.id==Workstation.codex.id
            if pet.desk != desk {
                if desk != .none && pet.surface.dragging && !pet.surface.movingRoom {
                    pet.surface.movingRoom=true
                    if pet.surface.carried {pet.run("dragon.carry(false,0)")}
                }
                if pet.auto {pet.interruptAutonomy()}
                pet.desk=desk;pet.model.activity=desk
                pet.placeBubble()
            }
            if pet.ready {
                let info:[String:Any]=["kind":desk.rawValue,"playing":model.playing,
                    "name":model.trackName,"artist":model.trackArtist,"album":model.trackAlbum,
                    "art":desk == .listen ? artURL:"","count":isCodex ? count:0,"request":isCodex && review,
                    "station":station?.name ?? "","open":model.openApps.contains(station?.id ?? "")]
                let json=String(decoding:try! JSONSerialization.data(withJSONObject:info),as:UTF8.self)
                pet.run("dragon.room(\(json))")
            }
        }
        if changed {
            lastAssignment=plan
            if !plan.isEmpty || visible>1 {arrange()}
            if !active.isEmpty && model.playing {exchange(crew:available)}
        }
        showRecord();showDuty();syncBeat()
        tray?.menu=menu()
    }
    func exchangeLines(crew:[Dragon])->[(Dragon,String)]{
        guard let worker=assignedWork,let dj=assignedMusic else{return []}
        var lines=[(worker,worker.role.line("work")),(dj,dj.role.line("music"))]
        if let third=crew.first(where:{$0 !== worker && $0 !== dj}) {lines.append((third,third.role.line("third")))}
        return lines
    }
    func exchange(crew:[Dragon]){
        guard !testing,now-lastExchange>75 else{return}
        let lines=exchangeLines(crew:crew)
        guard !lines.isEmpty else{return}
        lastExchange=now
        let token=groupExchange
        for (index,pair) in lines.enumerated(){
            let (actor,text)=pair
            DispatchQueue.main.asyncAfter(deadline:.now()+0.65+Double(index)*2.65){[weak self,weak actor] in
                guard let self,let actor,self.groupExchange==token,self.model.playing,
                      self.assignedWork != nil,actor.ready,actor.free,!actor.bubble.isVisible,
                      !actor.voice.isOccupied,!self.model.needsReview,actor.now-actor.previousTouch>5 else{return}
                actor.react(index==2 ? "wave":index==1 ? "charm":"cheek");actor.say(text,seconds:2.45)
            }
        }
    }
}
