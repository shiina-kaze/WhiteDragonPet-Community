import AppKit
import SQLite3

struct CodexTurn:Equatable {
    let thread:String,turn:String,state:String
    let end:Int64
    var running:Bool {state=="inProgress"}
    static func read(home:URL) throws->[CodexTurn]{
        // These two projections contain the lifecycle and the thread source. No item JSON or prompt is queried.
        let state=home.appendingPathComponent("state_5.sqlite")
        let history=home.appendingPathComponent("thread_history_1.sqlite")
        var db:OpaquePointer?
        let code=sqlite3_open_v2(history.path,&db,SQLITE_OPEN_READONLY | SQLITE_OPEN_URI,nil)
        defer{sqlite3_close(db)}
        guard code==SQLITE_OK else{throw Problem("未找到本机 Codex 任务索引")}
        sqlite3_busy_timeout(db,350)
        func query(_ sql:String) throws -> OpaquePointer {
            var q:OpaquePointer?
            guard sqlite3_prepare_v2(db,sql,-1,&q,nil)==SQLITE_OK,let q else {throw Problem("Codex 索引结构有变化")}
            return q
        }
        let attach=try query("ATTACH DATABASE ? AS catalog")
        defer{sqlite3_finalize(attach)}
        sqlite3_bind_text(attach,1,state.absoluteString+"?mode=ro",-1,unsafeBitCast(-1,to:sqlite3_destructor_type.self))
        guard sqlite3_step(attach)==SQLITE_DONE else {throw Problem("无法读取本机 Codex 会话状态")}
        let sql="""
        SELECT h.thread_id,h.turn_id,h.status,coalesce(h.completed_at,0)
        FROM (SELECT id FROM catalog.threads
              WHERE archived=0 AND thread_source='user' AND originator='Codex Desktop'
              ORDER BY updated_at_ms DESC LIMIT 40) AS d
        JOIN thread_turns h ON h.thread_id=d.id AND h.rollout_ordinal=
          (SELECT max(t.rollout_ordinal) FROM thread_turns t WHERE t.thread_id=d.id)
        ORDER BY h.started_at DESC
        """
        let q=try query(sql);defer{sqlite3_finalize(q)}
        var rows=[CodexTurn]()
        while true {
            let result=sqlite3_step(q)
            if result==SQLITE_DONE {return rows}
            guard result==SQLITE_ROW else{throw Problem("暂时无法读取 Codex 的任务状态")}
            func value(_ c:Int32)->String {String(cString:sqlite3_column_text(q,c))}
            let id=value(0)
            if UUID(uuidString:id) != nil {rows.append(CodexTurn(thread:id,turn:value(1),state:value(2),end:sqlite3_column_int64(q,3)))}
        }
    }
}

@MainActor final class JobMonitor:NSObject {
    private weak var owner:Dragon?
    private var timer:Timer?
    private var last:[CodexTurn]?
    private var lastPoll=Int64.max
    private var active=[CodexTurn]()
    var runningCount:Int {active.count}
    private var generation=0
    private var checked=Date()
    private var recent:String?
    private var loading=false
    private(set) var label="Codex · 未启用"
    private let queue=DispatchQueue(label:"dragon.codex-events",qos:.utility)
    private let marker=Companion.folder.appendingPathComponent("permission-event")
    private var home:URL {FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".codex")}
    static func completed(from old:[CodexTurn],to rows:[CodexTurn],since:Int64 = .max)->[CodexTurn]{
        let currents=Set(old.filter(\.running).map(\.turn))
        let known=Set(old.map(\.turn))
        return rows.filter{$0.state=="completed" && (currents.contains($0.turn) || ($0.end>=since && !known.contains($0.turn)))}
    }
    func start(_ pet:Dragon){
        stop();owner=pet;checked=Date()
        label="Codex · 正在读取"
        timer=Timer.scheduledTimer(timeInterval:3,target:self,selector:#selector(refresh),userInfo:nil,repeats:true)
        timer?.tolerance=0.5;refresh()
    }
    func stop(){
        generation+=1;timer?.invalidate();timer=nil;last=nil;lastPoll = .max;active=[];loading=false
        label="Codex · 未启用"
        owner?.tray?.button?.title=""
        owner?.tray?.button?.toolTip="桌伴小屋 · 双击聊天，右键切换动作"
    }
    @objc private func refresh(){
        guard !loading else{return}
        loading=true
        let path=home,token=generation,started=Int64(Date().timeIntervalSince1970)
        queue.async { [weak self] in
            let outcome=Result{try CodexTurn.read(home:path)}
            DispatchQueue.main.async { [weak self] in
                guard let self,self.generation==token,let pet=self.owner else{return}
                self.loading=false
                let previous=self.label,was=self.active.map(\.thread)
                switch outcome {
                case .failure(let error):self.label=error.localizedDescription;self.active=[]
                case .success(let rows):
                    let finished=Self.completed(from:self.last ?? [],to:rows,since:self.lastPoll)
                    self.lastPoll=started
                    self.active=rows.filter(\.running)
                    self.label=self.active.isEmpty ? "Codex · 空闲":"Codex · \(self.active.count) 项进行中"
                    if let done=finished.first {
                        self.recent=done.thread
                        if let pet=pet.dutySpeaker {
                            pet.interruptAutonomy();pet.react("wave")
                            pet.say((finished.count>1 ? "\(finished.count) 项 · ":"")+pet.role.line("finish"),seconds:8,thread:done.thread)
                        }
                    } else if was.isEmpty && !self.active.isEmpty,let pet=pet.dutySpeaker,pet.free && !pet.bubble.isVisible {
                        pet.react("charm")
                    }
                    self.last=rows
                }
                if previous != self.label || was != self.active.map(\.thread) {
                    pet.tray?.button?.title=self.active.isEmpty ? "":" \(self.active.count)"
                    pet.tray?.button?.toolTip=self.label
                    pet.tray?.menu=pet.menu()
                }
                self.checkPermission();pet.coordinate()
            }
        }
    }
    private func checkPermission(){
        guard let pet=owner,FileManager.default.fileExists(atPath:marker.path) else{return}
        do{
            guard let date=try marker.resourceValues(forKeys:[.contentModificationDateKey]).contentModificationDate,date>checked else{return}
            checked=date
            let id=try String(contentsOf:marker,encoding:.utf8).trimmingCharacters(in:.whitespacesAndNewlines)
            guard UUID(uuidString:id) != nil,Date().timeIntervalSince(date)<12 else{return}
            recent=id
            pet.permissionUntil=pet.now+9;pet.coordinate()
            if let pet=pet.dutySpeaker {
                pet.react("charm");pet.say(pet.role.line("review"),seconds:9,thread:id)
            }
        }catch{label="Codex 提醒读取失败"}
    }
    func open(){
        if active.isEmpty,let pet=owner,!pet.model.needsReview,
           let inApp=pet.roster.first(where:{$0.model.busy && $0.model.options.current.wire == .codex}){
            inApp.openChat();return
        }
        if let id=(owner?.model.needsReview==true ? recent:nil) ?? active.first?.thread ?? recent {openThread(id);return}
        if let url=NSWorkspace.shared.urlForApplication(withBundleIdentifier:"com.openai.codex"){
            NSWorkspace.shared.open(url)
        }
    }
    func openThread(_ id:String){
        if UUID(uuidString:id) != nil {
            NSWorkspace.shared.open(URL(string:"codex://threads/"+id)!)
        }
    }
    func populate(_ parent:NSMenu,target:Dragon) {
        let item=parent.addItem(withTitle:label,action:#selector(Dragon.select(_:)),keyEquivalent:"")
        item.target=target;item.tag=72
        if !active.isEmpty {
            let list=NSMenu();item.submenu=list
            for job in active {
                let row=list.addItem(withTitle:"进行中 · "+String(job.thread.suffix(6)),action:#selector(Dragon.select(_:)),keyEquivalent:"")
                row.target=target;row.tag=90;row.representedObject=job.thread
            }
        }
    }
}
