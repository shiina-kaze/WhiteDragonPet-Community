import AVFoundation
import Accelerate

extension DragonSpeech {
    static let edgeVoices=[
        ("zh-CN-YunxiaNeural","云夏 · 少年音"),("zh-CN-YunxiNeural","云希 · 清朗男声"),
        ("zh-CN-YunyangNeural","云扬 · 稳重男声"),("zh-CN-XiaoyiNeural","晓伊 · 轻快女声"),
        ("zh-CN-XiaoxiaoNeural","晓晓 · 温暖女声")
    ]
    static let defaultEngine="edge"
    static let defaultVoice=edgeVoices[0].0
    static func api(_ o:Options)->Service {
        let root=o.speechRoot ?? ""
        return Service("语音",root.isEmpty ? Service.standard.root:root,o.speechModel ?? "gpt-4o-mini-tts")
    }
    static func speechAccount(_ o:Options,_ role:String)->String {"speech|"+role+"|"+api(o).root}
    static func speechRequest(_ text:String,_ o:Options,_ key:String)throws->URLRequest {
        let endpoint=api(o)
        guard let url=endpoint.origin else{throw Problem("请填写 HTTPS 语音根地址，例如 https://api.openai.com/v1。")}
        guard !key.isEmpty else{throw Problem("请为这个语音地址保存密钥。")}
        var req=URLRequest(url:url.appendingPathComponent("audio/speech"),timeoutInterval:25)
        req.httpMethod="POST"
        req.setValue("Bearer "+key,forHTTPHeaderField:"Authorization")
        req.setValue("application/json",forHTTPHeaderField:"Content-Type")
        req.httpBody=try JSONSerialization.data(withJSONObject:["model":endpoint.model,"input":text,"voice":o.speechVoice ?? "ash","response_format":"mp3"])
        return req
    }
    static func openAI(_ text:String,_ o:Options,_ role:String) async throws->Data {
        var key=try Secrets.read(speechAccount(o,role))
        if key.isEmpty && api(o).root==Service.standard.root {
            let service=o.current
            key=try Brain.key(service.root==Service.standard.root && [.responses,.chat].contains(service.wire) ? service:.standard)
        }
        let request=try speechRequest(text,o,key)
        let session=URLSession(configuration:.ephemeral,delegate:NoRedirect(),delegateQueue:nil)
        defer{session.finishTasksAndInvalidate()}
        let (data,response)=try await session.data(for:request)
        let code=(response as! HTTPURLResponse).statusCode
        guard code==200 else{throw Problem("语音接口返回 HTTP \(code)，请核对模型、音色和密钥。")}
        return data
    }

    // Keep spoken text out of process arguments. The bundled helper needs no Python installation.
    static func render(_ text:String,edge:String?) async throws->Data {
        let p=Process(),pipe=Pipe(),fm=FileManager.default
        let dir=fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try fm.createDirectory(at:dir,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])
        defer{do{try fm.removeItem(at:dir)}catch{NSLog("无法清理语音临时文件")}}
        let output=dir.appendingPathComponent(edge==nil ? "speech.aiff":"speech.mp3")
        if let edge {
            p.executableURL=Bundle.main.executableURL!.deletingLastPathComponent().appendingPathComponent("EdgeSpeech")
            p.arguments=[edge]
            try Data().write(to:output)
            p.standardOutput=try FileHandle(forWritingTo:output)
            p.environment=["HOME":NSHomeDirectory(),"TMPDIR":NSTemporaryDirectory(),"LANG":"en_US.UTF-8"]
        }else{
            p.executableURL=URL(fileURLWithPath:"/usr/bin/say")
            p.arguments=["-v","Tingting","-o",output.path]
        }
        p.standardInput=pipe;p.standardError=FileHandle.nullDevice
        try Task.checkCancellation()
        try p.run()
        let deadline=DispatchWorkItem {if p.isRunning {p.terminate()}}
        DispatchQueue.global().asyncAfter(deadline:.now()+(edge==nil ? 15:9),execute:deadline)
        defer{deadline.cancel()}
        return try await withTaskCancellationHandler(operation:{
            try await withCheckedThrowingContinuation { continuation in
                DispatchQueue.global(qos:.userInitiated).async {
                    continuation.resume(with:Result {
                        try pipe.fileHandleForWriting.write(contentsOf:Data(text.utf8))
                        try pipe.fileHandleForWriting.close()
                        p.waitUntilExit()
                        guard p.terminationStatus==0 else {throw Problem(edge==nil ? "Mac 语音合成失败，请检查普通话声音。":"Edge 在线朗读暂不可用。")}
                        return try Data(contentsOf:output)
                    })
                }
            }
        },onCancel:{if p.isRunning {p.terminate()}})
    }

    static func audio(_ text:String,_ o:Options,_ role:String,
                      renderVoice:(String,String?) async throws->Data=render) async throws->(Data,String){
        let engine=o.tts ?? defaultEngine
        switch engine {
        case "cosy":return (try await synthesize(text,o,role),"CosyVoice")
        case "openai":return (try await openAI(text,o,role),"OpenAI")
        case "edge","auto":
            do{
                let data=try await renderVoice(text,o.edgeVoice ?? defaultVoice)
                guard !data.isEmpty else{throw Problem("Edge 未返回音频。")}
                return (data,"Edge")
            }catch{
                try Task.checkCancellation()
                if engine=="edge" {throw error}
            }
        case "mac":break
        default:throw Problem("请重新选择朗读引擎。")
        }
        return (try await renderVoice(text,nil),"Mac")
    }

    // AVAudioPlayer caps volume at unity. Apply extra gain to decoded PCM only above 100%.
    static func playbackData(_ data:Data,volume:Double) throws->Data {
        guard volume>100 else{return data}
        let fm=FileManager.default,dir=fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try fm.createDirectory(at:dir,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])
        defer{do{try fm.removeItem(at:dir)}catch{NSLog("无法清理增益临时文件")}}
        let src=dir.appendingPathComponent("source"),dst=dir.appendingPathComponent("boost.caf")
        try data.write(to:src)
        let file=try AVAudioFile(forReading:src)
        let format=file.processingFormat
        guard let pcm=AVAudioPCMBuffer(pcmFormat:format,frameCapacity:AVAudioFrameCount(file.length)) else{throw Problem("无法读取音频。")}
        try file.read(into:pcm)
        var gain=Float(volume/100)
        for i in 0..<Int(format.channelCount){
            let samples=pcm.floatChannelData![i]
            vDSP_vsmul(samples,1,&gain,samples,1,vDSP_Length(pcm.frameLength))
        }
        try AVAudioFile(forWriting:dst,settings:format.settings).write(from:pcm)
        return try Data(contentsOf:dst)
    }
}
