import AppKit
import SwiftUI
import UniformTypeIdentifiers

@MainActor final class Companion: ObservableObject {
    @Published var options=Options()
    @Published var lines=[Line]()
    @Published var input=""
    @Published var notice=""
    @Published var settings=false
    @Published var settingsPage=0
    var testModels=[String:[String]]()
    @Published var busy=false
    @Published var trackAlbum=""
    @Published var trackYear=0
    @Published var trackNumber=0
    @Published var trackCount=0
    @Published var trackDuration=0
    var station:Workstation? {options.station ?? Workstation.defaultApp(role)}
    @Published var openApps=Set<String>()
    @Published var stations=[Workstation]()
    @Published var overflow=[Workstation]()
    @Published var deskApp:Workstation?
    @Published var jobsRunning=0
    @Published var needsReview=false
    @Published var activity=Desk.none
    @Published var scanStatus="尚未识别"
    @Published var trackName=""
    @Published var trackArtist=""
    @Published var song=""
    @Published var playing=false
    @Published var art:NSImage?
    @Published var image:Data?
    weak var owner:Dragon?
    var task: Task<Void,Never>?
    private var requestID=UUID()
    static let folder=FileManager.default.urls(for:.applicationSupportDirectory,in:.userDomainMask)[0].appendingPathComponent("WhiteDragonPet")
    var role=Persona.dragon
    var root:URL {role == .dragon ? Self.folder:Self.folder.appendingPathComponent(role.rawValue)}
    private var prefs:URL {root.appendingPathComponent("settings.json")}
    private var history:URL {root.appendingPathComponent("chat.json")}
    func load() {
        options=role.defaults
        let fm=FileManager.default
        do {
            if fm.fileExists(atPath:prefs.path) {options=try JSONDecoder().decode(Options.self,from:Data(contentsOf:prefs))}
            if options.history && fm.fileExists(atPath:history.path) {lines=try JSONDecoder().decode([Line].self,from:Data(contentsOf:history))}
        } catch {notice="读取本机记录失败，"+error.localizedDescription}
    }
    func save(){
        guard owner?.testing != true else {return}
        do {
            let fm=FileManager.default
            try fm.createDirectory(at:root,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
            try JSONEncoder().encode(options).write(to:prefs,options:.atomic)
            if options.history {try JSONEncoder().encode(lines).write(to:history,options:.atomic)}
            else if fm.fileExists(atPath:history.path) {try fm.removeItem(at:history)}
        }catch{notice="本机保存失败，"+error.localizedDescription}
    }
    func cancel(){
        requestID=UUID();task?.cancel();task=nil;busy=false;owner?.voice.cancelPending()
    }
    func clear() {
        owner?.captain.usage.clearConversation(role.rawValue)
        cancel();lines.removeAll();notice="";image=nil;save()
    }
    func ask(spoken:Bool=false){
        guard !busy else {return}
        let typed=input.trimmingCharacters(in:.whitespacesAndNewlines)
        let picture=image
        guard !typed.isEmpty || picture != nil else{return}
        let text=typed.isEmpty ? "看看这张图，你发现了什么？" : typed
        input="";image=nil;notice=""
        lines.append(Line(mine:true,text:text,image:picture != nil,scope:options.current.scope))
        if lines.count>79 {lines.removeFirst(lines.count-79)}
        if picture==nil,let answer=owner?.command(text){
            lines.append(Line(mine:false,text:answer));save();if spoken || options.autoRead==true {owner?.voice.respond(answer)};return
        }
        save();busy=true
        let key=UUID();requestID=key
        let previous=lines,settings=options,brain=Brain()
        task=Task{
            defer {if requestID==key {busy=false;task=nil}}
            do {
                let (raw,usage)=try await brain.answer(settings,lines:previous,picture:picture,role:role)
                owner?.captain.usage.record(usage,role:role.rawValue,price:settings.price,kind:.chat)
                guard requestID==key else{return}
                let (gesture,text)=Self.split(raw)
                if text.isEmpty {throw Problem("模型没有返回文字。")}
                lines.append(Line(mine:false,text:text,scope:options.current.scope));save()
                owner?.react(gesture)
                if (spoken && owner?.voice.mode == .thinking) || (!spoken && options.autoRead==true) {owner?.voice.respond(text)}
                else {owner?.say(text)}
            }catch{
                if requestID==key {
                    notice=error.localizedDescription;image=picture;input=typed
                    if spoken,owner?.voice.mode == .thinking {owner?.voice.failed(notice)}
                    if role != .dragon {owner?.say(notice)}
                }
            }
        }
    }
    static func split(_ source:String)->(String,String) {
        let reply=source.trimmingCharacters(in:.whitespacesAndNewlines)
        let tags=["微笑":"cheek","得意":"tail","挥手":"wave","思考":"charm","开心":"wing","害羞":"pat","惊讶":"horn","难过":"body"]
        for (key,value) in tags {
            for prefix in ["["+key+"]","【"+key+"】"] where reply.hasPrefix(prefix){
                return (value,String(reply.dropFirst(prefix.count)).trimmingCharacters(in:.whitespacesAndNewlines))
            }
        }
        return ("cheek",reply)
    }
    func attach(_ source:NSImage?){
        guard let source,source.isValid,source.size.width>0,source.size.height>0 else{notice="请选择一张可读取的图片。";return}
        let k=min(1,1536/max(source.size.width,source.size.height))
        let size=NSSize(width:max(1,round(source.size.width*k)),height:max(1,round(source.size.height*k)))
        let rep=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:Int(size.width),pixelsHigh:Int(size.height),bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:rep)
        NSColor.white.setFill();NSRect(origin:.zero,size:size).fill()
        source.draw(in:NSRect(origin:.zero,size:size))
        NSGraphicsContext.restoreGraphicsState()
        image=rep.representation(using:.jpeg,properties:[.compressionFactor:0.82])
        notice=image==nil ? "图片转换失败。":""
    }
    func chooseImage(){
        let p=NSOpenPanel()
        p.allowedContentTypes=[.image];p.allowsMultipleSelection=false
        if p.runModal() == .OK,let u=p.url {attach(NSImage(contentsOf:u))}
    }
    func snip(){
        let dest=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString+".png")
        let p=Process();p.executableURL=URL(fileURLWithPath:"/usr/sbin/screencapture")
        p.arguments=["-i","-x",dest.path]
        let window=owner?.captain.chat
        window?.orderOut(nil)
        p.terminationHandler={ _ in
            DispatchQueue.main.async{
                window?.makeKeyAndOrderFront(nil)
                if FileManager.default.fileExists(atPath:dest.path) {
                    self.attach(NSImage(contentsOf:dest))
                    do{try FileManager.default.removeItem(at:dest)}catch{self.notice="临时截图未能清理，请检查临时目录。"}
                }
            }
        }
        do {try p.run()}catch{notice=error.localizedDescription;window?.makeKeyAndOrderFront(nil)}
    }
}

let ink=Color(red:0.20,green:0.15,blue:0.31)
let grape=Color(red:0.40,green:0.29,blue:0.64)
let lilac=Color(red:0.93,green:0.90,blue:0.99)
let cream=Color(red:0.987,green:0.978,blue:0.962)

struct ChatView: View {
    @ObservedObject var model:Companion
    @FocusState private var active:Bool
    @State private var clearAlert=false
    var body:some View {
        VStack(spacing:0) {
            HStack(spacing:12) {
                Button{model.owner?.showContacts()}label:{Image(systemName:"chevron.left").font(.system(size:16,weight:.semibold)).frame(width:24,height:36)}.help("返回通讯录")
                Image(nsImage:model.role.image).resizable().scaledToFill().scaleEffect(model.role.card.rigProfile == "dragon" ? 2.05:1.72).offset(x:2,y:22).frame(width:46,height:46).background(lilac).clipShape(Circle())
                VStack(alignment:.leading,spacing:3){
                    Text(model.settings ? model.role.name+"的设置" : model.role.name).font(.system(size:17,weight:.bold))
                    Text(model.busy ? "正在想怎么回答…" : model.options.current.name).font(.system(size:11)).foregroundStyle(grape)
                }
                Spacer()
                if !model.settings {
                    Button {clearAlert=true} label:{Image(systemName:"trash").frame(width:28,height:28)}
                        .help("清空对话").disabled(model.lines.isEmpty)
                }
                Button {model.notice="";model.settings.toggle();active = !model.settings} label:{
                    Image(systemName:model.settings ? "checkmark" : "gearshape").frame(width:31,height:31).background(lilac,in:Circle())
                }.help(model.settings ? "完成" : "陪伴设置")
            }.padding(.horizontal,18).padding(.vertical,12).buttonStyle(.plain)
            Divider()
            if model.settings { SettingsPanel(model:model) }
            else { messages;if model.role == .dragon {controls}; composer }
            if !model.notice.isEmpty {
                Text(model.notice).font(.callout).foregroundStyle(.red).textSelection(.enabled).padding(12).frame(maxWidth:.infinity,alignment:.leading)
            }
        }
        .foregroundStyle(ink).background(cream).tint(grape).preferredColorScheme(.light)
        .frame(minWidth:362,minHeight:460)
        .onAppear {active = !model.settings}
        .onChange(of:model.busy){_,waiting in if !waiting && !model.settings {active=true}}
        .onChange(of:model.options) {old,new in
            model.owner?.changed(old,new);model.save()
        }
        .alert("清空本机对话？",isPresented:$clearAlert) {
            Button("取消",role:.cancel){}
            Button("清空",role:.destructive){model.clear()}
        } message:{Text("会删除本机的聊天记录，保留你主动记下的偏好。")}
    }
    var messages:some View {
        ScrollViewReader { scroll in
            ScrollView {
                LazyVStack(spacing:12){
                    if model.lines.isEmpty {
                        HStack {Text(model.role.greeting).lineSpacing(4).padding(14).background(Color.white,in:RoundedRectangle(cornerRadius:17));Spacer()}
                        HStack(spacing:6){
                            ForEach(model.role == .dragon ? ["散步","看看电量","正在播放"]:["散步","挥手","现在几点"],id:\.self){cmd in
                                Button(cmd){model.input=cmd;model.ask()}.buttonStyle(.plain).font(.callout).foregroundStyle(grape)
                                    .padding(.horizontal,11).padding(.vertical,7).background(lilac,in:Capsule())
                            };Spacer()
                        }
                    }
                    ForEach(model.lines) { line in
                        HStack {
                            if line.mine {Spacer(minLength:32)}
                            VStack(alignment:.leading,spacing:5){
                                if line.image {Label("曾附图片",systemImage:"photo").font(.caption)}
                                Text(line.text).lineSpacing(3).textSelection(.enabled).fixedSize(horizontal:false,vertical:true)
                            }.padding(.horizontal,14).padding(.vertical,11)
                                .foregroundStyle(line.mine ? Color.white:ink)
                                .background(line.mine ? grape:Color.white,in:RoundedRectangle(cornerRadius:16))
                            if !line.mine {Spacer(minLength:32)}
                        }
                    }
                    if model.busy { HStack {ProgressView().controlSize(.small);Text(model.role.name+"正在想…").font(.callout);Spacer()} }
                    Color.clear.frame(height:2).id("bottom")
                }.font(.system(size:14)).padding(16)
            }
            .onAppear {scroll.scrollTo("bottom",anchor:.bottom)}
            .onChange(of:model.lines.count){_,_ in scroll.scrollTo("bottom",anchor:.bottom)}
            .onChange(of:model.busy){_,_ in scroll.scrollTo("bottom",anchor:.bottom)}
        }
    }
    var controls:some View {
        HStack(spacing:10){
            if let art=model.art { Image(nsImage:art).resizable().frame(width:30,height:30).clipShape(RoundedRectangle(cornerRadius:5)) }
            else {Image(systemName:"music.note").foregroundStyle(grape).frame(width:22)}
            Text(model.song.isEmpty ? "Apple Music":model.song).font(.callout).lineLimit(1).truncationMode(.tail)
            Spacer()
            ForEach([("backward.fill",60,"上一首"),(model.playing ? "pause.fill":"play.fill",61,"播放或暂停"),("forward.fill",62,"下一首")],id:\.1) { item in
                Button {model.owner?.action(item.1)} label:{Image(systemName:item.0).frame(width:22,height:27)}.help(item.2)
            }
        }.buttonStyle(.plain).padding(.horizontal,13).padding(.vertical,6).background(lilac.opacity(0.6))
    }
    var composer:some View {
        VStack(spacing:6) {
            if let data=model.image,let image=NSImage(data:data){
                HStack {Image(nsImage:image).resizable().scaledToFit().frame(maxWidth:90,maxHeight:54)
                    Text("发送后供当前模型查看").font(.callout)
                    Spacer();Button {model.image=nil} label:{Image(systemName:"xmark.circle.fill")}.buttonStyle(.plain)}
            }
            HStack(alignment:.bottom,spacing:10){
                Menu {
                    Button("选择图片…"){model.chooseImage()}
                    Button("粘贴剪贴板图片"){model.attach(NSImage(pasteboard:.general))}
                    Button("截取屏幕区域…"){model.snip()}
                } label:{Image(systemName:"plus.circle").font(.system(size:19))}
                    .menuStyle(.borderlessButton).menuIndicator(.hidden).fixedSize().frame(height:31).disabled(model.busy)
                if let pet=model.owner,model.role == .dragon {VoiceButton(unit:pet.voice)}
                TextField("和"+model.role.name+"说句话…",text:$model.input)
                    .focused($active).textFieldStyle(.plain).font(.system(size:14)).lineLimit(1...5).padding(.vertical,7)
                    .onSubmit {model.ask()}.disabled(model.busy)
                Button {if model.busy {model.cancel()}else{model.ask()}} label:{
                    Image(systemName:model.busy ? "stop.fill":"arrow.up").font(.system(size:15,weight:.semibold))
                        .frame(width:31,height:31).foregroundStyle(.white).background(grape,in:Circle())
                }.buttonStyle(.plain).help(model.busy ? "停止生成":"发送")
            }
        }.padding(12).background(Color.white)
    }
}

struct SettingsPanel: View {
    @ObservedObject var model:Companion
    @State private var consent=false
    var body:some View {
        Picker("设置",selection:$model.settingsPage){
            Text("用量与接口").tag(0);Text("语音配音").tag(1);Text("陪伴与记忆").tag(2)
        }.pickerStyle(.segmented).labelsHidden().padding(.horizontal,18).padding(.vertical,10)
        Form {
            if model.settingsPage==0 {
                if let pet=model.owner {UsageCard(model:model,ledger:pet.captain.usage)}
                Section("对话与接口") {
                    TextField("怎么称呼你",text:$model.options.nickname,prompt:Text("例如：朋友、小名"))
                    ProviderPanel(model:model).disabled(model.busy)
                }
            }else if model.settingsPage==1 {
                if let pet=model.owner {VoiceSettings(unit:pet.voice,model:model)}
            }else{
                WorkstationSettings(model:model)
                if let pet=model.owner,model.role == .dragon {
                    TeamSettings(pet:pet,model:model)
                }
                Section("日常动作"){
                    Toggle("靠近鼠标时回应",isOn:$model.options.mouse)
                    Toggle("空闲时自己散步",isOn:$model.options.wander)
                    if model.options.wander {
                        Stepper("空闲 \(Int(model.options.idleSeconds)) 秒后出发",value:$model.options.idleSeconds,in:10...300,step:10)
                    }
                    if model.role == .dragon {
                        Toggle("听歌时偶尔轻轻摆动",isOn:$model.options.music)
                        Toggle("播放音乐时自动进入听音室",isOn:Binding(get:{model.options.card != false},set:{model.options.card=$0}))
                        Toggle("切换应用时回应",isOn:$model.options.apps)
                        Toggle("感知前台窗口（报错与完成提醒）",isOn:$model.options.screen)
                        if model.options.screen {
                            Toggle("报错时自动发给当前模型分析",isOn:Binding(get:{model.options.visionScope==model.options.current.scope},set:{v in
                                if v {consent=true} else {model.options.visionScope=nil}
                            })).alert("允许自动分析报错行？",isPresented:$consent){
                                Button("取消",role:.cancel){}
                                Button("开启"){model.options.visionScope=model.options.current.scope}
                            } message:{
                                Text("识别到新报错时，仅截取报错所在行发给「\(model.options.current.name)」给出简短建议（至少间隔 2 分钟，切换接口自动关闭）。")
                            }
                        }
                        Text(model.options.visionScope==model.options.current.scope && model.options.screen ? "仅发送新报错所在行，自动过滤隐私和重复画面。":"约每 15 秒在本机识别前台窗口，用于报错、完成提示或萌宠互动，需要屏幕录制权限，画面不落盘。").font(.caption).foregroundStyle(.secondary)
                    }
                    if model.options.screen {Text(model.scanStatus).font(.caption).foregroundStyle(grape)}
                    Toggle("安静模式 · 仅保留主动互动",isOn:$model.options.quiet)
                }
                Section("本机记忆"){
                    Toggle("保留最近 80 条对话",isOn:$model.options.history)
                    Text("关闭后清除本机聊天记录；图片仅在当次对话有效。").font(.caption).foregroundStyle(.secondary)
                    TextField("长期记忆与偏好",text:$model.options.memory,prompt:Text("例如：写代码喜欢简洁、聊天别太啰嗦…"),axis:.vertical).lineLimit(2...6)
                }
            }
        }.formStyle(.grouped).id(model.settingsPage)
    }
}
