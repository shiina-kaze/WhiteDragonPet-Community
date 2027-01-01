import AppKit
import SwiftUI
import Speech
import AVFoundation

enum DragonSpeech {
    static let voices=["longze_v2":"龙泽 · 元气少年感","longwangwang":"龙汪汪 · 台湾少年音"]
    static let suffix="/api/v1/services/audio/tts/SpeechSynthesizer"
    static func account(_ workspace:String)->String {"cosyvoice-cn|"+workspace}
    static func request(_ text:String,_ options:Options,_ key:String) throws -> URLRequest {
        let workspace=options.workspace ?? ""
        guard workspace.isEmpty || workspace.range(of:"^[A-Za-z0-9-]+$",options:.regularExpression) != nil else {
            throw Problem("请填写百炼北京业务空间 ID，无需填网址。")
        }
        guard !key.isEmpty else{throw Problem("请在语音设置里保存百炼的密钥。")}
        let host=workspace.isEmpty ? "dashscope.aliyuncs.com" : workspace+".cn-beijing.maas.aliyuncs.com"
        var req=URLRequest(url:URL(string:"https://"+host+suffix)!,timeoutInterval:24)
        req.httpMethod="POST";req.setValue("Bearer "+key,forHTTPHeaderField:"Authorization")
        req.setValue("application/json",forHTTPHeaderField:"Content-Type")
        let input:[String:Any]=["text":String(text.prefix(240)),"voice":options.timbre ?? "longze_v2","format":"wav","sample_rate":24000]
        req.httpBody=try JSONSerialization.data(withJSONObject:["model":"cosyvoice-v2","input":input] as [String:Any])
        return req
    }
    static func synthesize(_ text:String,_ options:Options) async throws -> Data {
        let key=try Secrets.read(account(options.workspace ?? ""))
        let r=try request(text,options,key)
        let session=URLSession(configuration:.ephemeral,delegate:NoRedirect(),delegateQueue:nil)
        defer{session.finishTasksAndInvalidate()}
        let (data,response)=try await session.data(for:r)
        let code=(response as! HTTPURLResponse).statusCode
        guard code==200 else {throw Problem("百炼语音合成失败（HTTP \(code)），请核对空间、模型与密钥。")}
        let body=try JSONSerialization.jsonObject(with:data) as? [String:Any]
        let output=body?["output"] as? [String:Any]
        let audio=output?["audio"] as? [String:Any]
        if let str=audio?["data"] as? String,!str.isEmpty,let wav=Data(base64Encoded:str) {return wav}
        guard let link=audio?["url"] as? String,let url=URL(string:link),url.scheme=="https" else {
            throw Problem("百炼没有返回可播放的语音，请检查音色和接口权限。")
        }
        let (wav,download)=try await session.data(from:url)
        guard (download as! HTTPURLResponse).statusCode==200 else {throw Problem("合成语音读取失败。")}
        return wav
    }
    // Drop all words before the last wake phrase, including previous ambient conversation.
    static func addressed(_ text:String)->String?{
        guard let match=text.matches(of: #/小\s*白\s*[龙龍隆笼]/#).last else{return nil}
        return String(text[match.range.upperBound...]).trimmingCharacters(in:.punctuationCharacters.union(.whitespacesAndNewlines))
    }
    // The audio tap runs on the input device's real-time callback, outside the UI actor.
    static func install(_ input:AVAudioInputNode,_ format:AVAudioFormat,_ req:SFSpeechAudioBufferRecognitionRequest){
        input.installTap(onBus:0,bufferSize:1024,format:format){buffer,_ in req.append(buffer)}
    }
    static func localUtterance(_ text:String)->AVSpeechUtterance {
        let utterance=AVSpeechUtterance(string:text)
        let voices=AVSpeechSynthesisVoice.speechVoices().filter{$0.language=="zh-CN"}
        utterance.voice=voices.first(where:{$0.gender == .male}) ?? voices.first(where:{$0.name=="Eddy"}) ?? AVSpeechSynthesisVoice(language:"zh-CN")
        utterance.rate=0.49;utterance.pitchMultiplier=1.14
        return utterance
    }
}

@MainActor final class VoiceUnit:NSObject,ObservableObject,AVSpeechSynthesizerDelegate,AVAudioPlayerDelegate {
    enum Mode {case off,permission,standby,hearing,thinking,talking}
    @Published var mode=Mode.off
    @Published var armed=false
    @Published var message=""
    var isOccupied:Bool {mode != .off && mode != .standby}
    unowned let owner:Dragon
    private let synth=AVSpeechSynthesizer()
    private var player:AVAudioPlayer?
    private var mic:AVAudioEngine?
    private var request:SFSpeechAudioBufferRecognitionRequest?
    private var session:SFSpeechRecognitionTask?
    private var recognition:SFSpeechRecognizer?
    private var delivery:Task<Void,Never>?
    private var serial=0, followup=false, demo=false
    private var utterance:AVSpeechUtterance?
    private var timeout:Timer?,endOfPhrase:Timer?,meter:Timer?,lips:Timer?
    private var phrase=""
    init(owner:Dragon){
        self.owner=owner;super.init();synth.delegate=self
    }
    func start(wake:Bool){
        guard !owner.model.busy else{return}
        stop();let generation=serial
        mode = .permission;message="正在准备本机识别…"
        Task{
            let allow=await AVCaptureDevice.requestAccess(for:.audio)
            guard serial==generation else{return}
            if !allow {failed("请在系统设置的隐私与安全性中允许桌伴小屋使用麦克风。");return}
            let granted=await withCheckedContinuation{cont in SFSpeechRecognizer.requestAuthorization{cont.resume(returning:$0)}}
            guard serial==generation else{return}
            if granted != .authorized {failed("请在隐私与安全性的语音识别中允许桌伴小屋。");return}
            guard let recognizer=SFSpeechRecognizer(locale:Locale(identifier:"zh-CN")),recognizer.supportsOnDeviceRecognition else {
                failed("这台 Mac 的本机中文识别暂不可用，请先下载普通话听写语言。");return
            }
            recognition=recognizer;armed=wake
            owner.tray?.menu=owner.menu()
            listen(addressed:!wake)
            if mode == .standby {owner.say("叫我「小白龙」就好。")}
        }
    }
    func stop(){
        armed=false;followup=false;demo=false;mode = .off
        closeMic();delivery?.cancel();delivery=nil
        meter?.invalidate();lips?.invalidate()
        player?.stop();player=nil;utterance=nil
        synth.stopSpeaking(at:.immediate)
        if owner.ready {owner.run("dragon.speak(0)")}
        message="";owner.tray?.menu=owner.menu()
    }
    func cancelPending(){if mode == .thinking {stop()}}
    func failed(_ reason:String){
        stop();message=reason;owner.model.notice=reason
        owner.say(reason)
    }
    private func closeMic(){
        serial+=1;timeout?.invalidate();endOfPhrase?.invalidate()
        if let mic {mic.stop();mic.inputNode.removeTap(onBus:0)}
        mic=nil;request?.endAudio();request=nil
        session?.cancel();session=nil
    }
    private func listen(addressed:Bool){
        closeMic()
        guard let recognition,recognition.isAvailable else{failed("普通话识别暂不可用。");return}
        let generation=serial
        let audio=AVAudioEngine(),input=audio.inputNode
        let format=input.outputFormat(forBus:0)
        guard format.sampleRate>0,format.channelCount>0 else{failed("没有可用的麦克风输入。");return}
        let req=SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults=true;req.requiresOnDeviceRecognition=true
        req.contextualStrings=["小白龙","播放音乐","暂停音乐","下一首","打开唱片机","散步","结束对话"]
        DragonSpeech.install(input,format,req)
        mic=audio;request=req;phrase=""
        mode=addressed ? .hearing:.standby
        message=addressed ? "正在听…":"等待「小白龙」"
        session=recognition.recognitionTask(with:req){[weak self] result,error in
            let words=result?.bestTranscription.formattedString,final=result?.isFinal ?? false
            DispatchQueue.main.async {
                guard let self,generation==self.serial else{return}
                if let words {self.hear(words,final:final)}
                if generation != self.serial {return}
                if let error {
                    let e=error as NSError
                    if e.code==1110 && self.armed {self.listen(addressed:false)}
                    else {self.failed("语音识别结束，"+e.localizedDescription)}
                }else if final {self.finishHearing()}
            }
        }
        do{audio.prepare();try audio.start()}catch{failed(error.localizedDescription);return}
        setDeadline(addressed ? 9:48)
    }
    private func setDeadline(_ seconds:Double){
        timeout?.invalidate()
        timeout=Timer.scheduledTimer(timeInterval:seconds,target:self,selector:#selector(finishHearing),userInfo:nil,repeats:false)
    }
    private func hear(_ words:String,final:Bool){
        let after=DragonSpeech.addressed(words)
        if mode == .standby {
            guard after != nil else{return}
            mode = .hearing;message="正在听…";owner.interruptAutonomy();owner.react("tail");owner.say("嗯？我在。",seconds:2)
            setDeadline(10)
        }
        guard mode == .hearing else{return}
        guard let post=after ?? (armed && !followup ? nil:words) else{return}
        let next=post.trimmingCharacters(in:.whitespacesAndNewlines.union(.punctuationCharacters))
        if !next.isEmpty && next != phrase {
            phrase=next;message="正在听 · "+String(next.suffix(24))
            endOfPhrase?.invalidate()
            endOfPhrase=Timer.scheduledTimer(timeInterval:1.32,target:self,selector:#selector(finishHearing),userInfo:nil,repeats:false)
        }
        if final && !phrase.isEmpty {finishHearing()}
    }
    @objc private func finishHearing(){
        let question=phrase
        let addressed=mode == .hearing
        closeMic()
        if question.isEmpty {
            if !armed {stop();return}
            let waitForQuestion=addressed && !followup
            followup=waitForQuestion
            listen(addressed:waitForQuestion);return
        }
        if ["结束对话","先这样","不用了","再见","停止聆听","关闭语音"].contains(question){
            if armed && question != "关闭语音" && question != "停止聆听" {
                followup=false;listen(addressed:false);owner.say("好，我在这儿。")
            }else{stop();owner.say("麦克风已关闭。")}
            return
        }
        guard !owner.model.busy && owner.model.input.isEmpty && owner.model.image==nil else{
            failed("聊天框里还有内容。先处理它，再叫我吧。");return
        }
        mode = .thinking;message="正在想…"
        owner.model.input=question
        owner.model.ask(spoken:true)
    }
    func preview(){
        guard !owner.model.busy else{return}
        stop();demo=true;respond("我在呢，哥哥。今天要一起听哪张唱片？")
    }
    func respond(_ text:String){
        closeMic();mode = .talking
        let label=String(text.prefix(240))
        if !demo {owner.say(text)}
        if owner.model.options.tts != "cosy" {
            message="正在说话…"
            let u=DragonSpeech.localUtterance(label);utterance=u;synth.speak(u)
            return
        }
        message="正在合成少年声…"
        let options=owner.model.options
        delivery=Task{
            do{
                let wav=try await DragonSpeech.synthesize(label,options)
                try Task.checkCancellation()
                let p=try AVAudioPlayer(data:wav)
                player=p;p.delegate=self;p.isMeteringEnabled=true
                guard p.play() else{throw Problem("语音无法播放。")}
                message="正在说话…"
                startMeter()
            }catch{if !Task.isCancelled {failed(error.localizedDescription)}}
        }
    }
    private func startMeter(){
        meter=Timer.scheduledTimer(timeInterval:1/24,target:self,selector:#selector(level),userInfo:nil,repeats:true)
    }
    @objc private func level(){
        guard let player else{return}
        player.updateMeters()
        let energy=max(0,min(1,(player.averagePower(forChannel:0)+43)/33))
        owner.run("dragon.speak(\(energy))")
    }
    @objc private func closeLips(){owner.run("dragon.speak(0)")}
    nonisolated func speechSynthesizer(_ synthesizer:AVSpeechSynthesizer,willSpeakRangeOfSpeechString characterRange:NSRange,utterance:AVSpeechUtterance){
        Task{@MainActor in
            guard self.utterance === utterance else{return}
            self.articulate()
        }
    }
    private func articulate(){
        lips?.invalidate();owner.run("dragon.speak(0.46)")
        lips=Timer.scheduledTimer(timeInterval:0.115,target:self,selector:#selector(closeLips),userInfo:nil,repeats:false)
    }
    nonisolated func speechSynthesizer(_ synthesizer:AVSpeechSynthesizer,didFinish utterance:AVSpeechUtterance){
        Task{@MainActor in if self.utterance === utterance {self.done()} }
    }
    nonisolated func audioPlayerDidFinishPlaying(_ player:AVAudioPlayer,successfully flag:Bool){
        Task{@MainActor in if self.player === player {if flag {self.done()} else {failed("播放中断。")}}}
    }
    private func done(){
        meter?.invalidate();lips?.invalidate();closeLips();utterance=nil;player=nil
        if !armed || demo {stop();return}
        followup=true;message="可以继续问我。"
        let generation=serial
        DispatchQueue.main.asyncAfter(deadline:.now()+0.42){[weak self] in
            guard let self,self.armed,self.serial==generation else{return}
            self.listen(addressed:true)
        }
    }
}

struct VoiceButton:View {
    @ObservedObject var unit:VoiceUnit
    var body:some View{
        Button{if unit.mode != .off {unit.stop()} else{unit.start(wake:false)}} label:{
            Image(systemName:unit.mode != .off ? "waveform.circle.fill":"mic").frame(width:22,height:30)
                .font(.system(size:17)).foregroundStyle(unit.mode != .off ? Color.red:grape)
        }.buttonStyle(.plain).help(unit.message.isEmpty ? "按一下，说一句":unit.message)
    }
}

struct VoiceSettings:View {
    @ObservedObject var unit:VoiceUnit
    @ObservedObject var model:Companion
    @State private var token=""
    @State private var status=""
    var body:some View{
        Section("语音对话"){
            Toggle("本次运行时，听到「小白龙」后回应",isOn:Binding(get:{unit.armed},set:{v in if v {unit.start(wake:true)} else {unit.stop()}}))
                .disabled(unit.mode == .permission)
            Text("本机识别普通话，唤醒后只发送问题文字。回答后 9 秒内可追问。说「结束对话」回到待命，「关闭语音」关闭麦克风。")
                .font(.caption).foregroundStyle(.secondary)
            Picker("朗读声音",selection:Binding(get:{model.options.tts ?? "mac"},set:{model.options.tts=$0})){
                Text("Mac 系统语音").tag("mac");Text("百炼 · CosyVoice").tag("cosy")
            }
            if model.options.tts=="cosy" {
                Picker("音色",selection:Binding(get:{model.options.timbre ?? "longze_v2"},set:{model.options.timbre=$0})){
                    ForEach(DragonSpeech.voices.keys.sorted(),id:\.self){key in Text(DragonSpeech.voices[key]!).tag(key)}
                }
                TextField("北京业务空间 ID",text:Binding(get:{model.options.workspace ?? ""},set:{model.options.workspace=$0;token="";status=""}),prompt:Text("旧版公共地址可留空"))
                SecureField("百炼 API Key",text:$token,prompt:Text("已保存的密钥不回显"))
                HStack{Button("保存密钥"){save(token)}.disabled(token.isEmpty);Button("删除密钥"){save("")}}
                Text("将待朗读的回复文字发送至阿里云百炼，按服务商用量计费。与对话 API 分开配置。").font(.caption).foregroundStyle(.secondary)
                if !status.isEmpty {Text(status).font(.caption)}
            }
            HStack{
                Button(unit.isOccupied ? "停止":"试听这句话"){if unit.isOccupied {unit.stop()}else{unit.preview()}}
                Text(unit.message).lineLimit(2).font(.caption)
            }
        }
    }
    func save(_ value:String){
        do{
            try Secrets.save(value.trimmingCharacters(in:.whitespacesAndNewlines),endpoint:DragonSpeech.account(model.options.workspace ?? ""))
            token="";status=value.isEmpty ? "已删除":"已保存到钥匙串"
        }catch{status=error.localizedDescription}
    }
}
