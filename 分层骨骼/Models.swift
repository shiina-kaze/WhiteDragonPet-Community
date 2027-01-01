import Foundation

enum Wire:String,CaseIterable,Codable {
    case responses = "OpenAI Responses"
    case chat = "Chat Completions"
    case anthropic = "Claude Messages"
    case gemini = "Gemini GenerateContent"
    case codex = "Codex · 本机登录"
}

struct Service:Identifiable,Equatable,Codable {
    var id=UUID().uuidString
    var name:String
    var wire:Wire
    var root:String
    var model:String
    init(_ name:String,_ root:String,_ model:String,_ wire:Wire = .chat,id:String=UUID().uuidString) {
        self.id=id;self.name=name;self.wire=wire;self.root=root;self.model=model
    }
    static let standard=Service("OpenAI","https://api.openai.com/v1","gpt-4.1-mini",.responses,id:"openai")
    static let local=Service("Codex · 本机登录","","",.codex,id:"codex")
    static let templates:[Service]=[
        .standard,
        Service("Claude","https://api.anthropic.com/v1","claude-haiku-5-5",.anthropic),
        Service("Gemini","https://generativelanguage.googleapis.com/v1beta","gemini-helium",.gemini),
        Service("DeepSeek","https://api.deepseek.com","deepseek-flash"),
        Service("通义千问","https://dashscope.aliyuncs.com/compatible-mode/v1","qwen-plus"),
        Service("Kimi","https://api.moonshot.cn/v1","kimi-k3.1-pro"),
        Service("智谱 GLM","https://open.bigmodel.cn/api/paas/v4","glm-5.4"),
        Service("豆包 · 火山方舟","https://ark.cn-beijing.volces.com/api/v3",""),
        Service("腾讯混元","https://api.hunyuan.cloud.tencent.com/v1",""),
        Service("MiniMax","https://api.minimax.cn/v1","MiniMax-M4"),
        Service("Grok","https://api.x.ai/v1","grok-4.7"),
        Service("Mistral","https://api.mistral.ai/v1","mistral-small-latest"),
        Service("硅基流动","https://api.siliconflow.cn/v1",""),
        Service("OpenRouter","https://openrouter.ai/api/v1","openrouter/free"),
        Service("自定义 API","","")
    ]
    var origin:URL? {
        guard let url=URL(string:root),url.scheme=="https",let host=url.host,!host.isEmpty,
              url.user==nil,url.password==nil,url.query==nil,url.fragment==nil else{return nil}
        return url
    }
    // Bind the credential and the conversation context to a single profile AND service address.
    var scope:String {id+"|"+root}
    var endpoint:URL?{
        guard let url=origin else{return nil}
        switch wire {
        case .responses:return url.appendingPathComponent("responses")
        case .chat:return url.appendingPathComponent("chat/completions")
        case .anthropic:return url.appendingPathComponent("messages")
        case .gemini:
            guard !model.contains("/") else{return nil}
            return url.appendingPathComponent("models").appendingPathComponent(model+":generateContent")
        case .codex:return nil
        }
    }
    var canUseDefaultKey:Bool {id==Service.standard.id && root==Service.standard.root && (wire == .responses || wire == .chat)}
    func request(_ text:String,_ image:Data?,_ key:String,system:String?=nil) throws -> URLRequest {
        guard let url=endpoint,!model.trimmingCharacters(in:.whitespaces).isEmpty else {throw Problem("请填写 HTTPS 接口根地址，并选择语言模型。")}
        if key.isEmpty {throw Problem("请在陪伴设置中为「\(name)」保存 API 密钥。")}
        var req=URLRequest(url:url,timeoutInterval:90)
        req.httpMethod="POST";req.setValue("application/json",forHTTPHeaderField:"Content-Type")
        let data=image?.base64EncodedString()
        let sys=system?.trimmingCharacters(in:.whitespacesAndNewlines) ?? ""
        var payload:[String:Any]=["model":model]
        switch wire {
        case .responses,.chat:
            let official=wire == .responses
            req.setValue("Bearer "+key,forHTTPHeaderField:"Authorization")
            var parts:[[String:Any]]=[["type":official ? "input_text":"text","text":text]]
            if let data {
                let picture="data:image/jpeg;base64,"+data
                if official {parts.append(["type":"input_image","image_url":picture])}
                else {parts.append(["type":"image_url","image_url":["url":picture]])}
            }
            let message:[String:Any]=["role":"user","content":official || image != nil ? parts as Any : text as Any]
            if official {
                payload["store"]=false
                if !sys.isEmpty {payload["instructions"]=sys}
                payload["input"]=[message]
            } else {
                var messages:[[String:Any]]=[]
                if !sys.isEmpty {messages.append(["role":"system","content":sys])}
                messages.append(message)
                payload["messages"]=messages
            }
        case .anthropic:
            req.setValue(key,forHTTPHeaderField:"x-api-key");req.setValue("2023-06-01",forHTTPHeaderField:"anthropic-version")
            var parts:[[String:Any]]=[["type":"text","text":text]]
            if let data {parts.append(["type":"image","source":["type":"base64","media_type":"image/jpeg","data":data]])}
            payload["max_tokens"]=1024
            if !sys.isEmpty {payload["system"]=sys}
            payload["messages"]=[["role":"user","content":parts] as [String:Any]]
        case .gemini:
            req.setValue(key,forHTTPHeaderField:"x-goog-api-key")
            var parts:[[String:Any]]=[["text":text]]
            if let data {parts.append(["inline_data":["mime_type":"image/jpeg","data":data]])}
            payload=["contents":[["role":"user","parts":parts] as [String:Any]]]
            if !sys.isEmpty {payload["systemInstruction"]=["parts":[["text":sys]]]}
        case .codex:throw Problem("本机登录不使用 API 地址。")
        }
        req.httpBody=try JSONSerialization.data(withJSONObject:payload)
        return req
    }
    func parse(_ body:[String:Any]) throws -> String {
        typealias Rows=[[String:Any]]
        var answer=[String]()
        switch wire {
        case .responses:
            let outputs=body["output"] as? Rows ?? []
            answer=outputs.flatMap{$0["content"] as? Rows ?? []}.compactMap{$0["text"] as? String}
        case .chat:
            let m=(body["choices"] as? Rows)?.first?["message"] as? [String:Any]
            if let text=m?["content"] as? String {answer=[text]}
            else {answer=(m?["content"] as? Rows ?? []).compactMap{$0["text"] as? String}}
        case .gemini:
            let content=(body["candidates"] as? Rows)?.first?["content"] as? [String:Any]
            answer=(content?["parts"] as? Rows ?? []).filter{$0["thought"] as? Bool != true}.compactMap{$0["text"] as? String}
        case .anthropic:answer=(body["content"] as? Rows ?? []).filter{$0["type"] as? String=="text"}.compactMap{$0["text"] as? String}
        case .codex:break
        }
        guard !answer.isEmpty else {throw Problem("「\(name)」没有返回文字，请核对接口协议和模型能力。")}
        return answer.joined(separator:"\n")
    }
}

enum Desk:String {case none,listen,work}
struct Options: Codable, Equatable {
    var services:[Service]=[.standard,.local]
    var selected="openai"
    var current:Service {
        get {services.first(where:{$0.id==selected})!}
        set {services[services.firstIndex(where:{$0.id==selected})!]=newValue}
    }
    var nickname="朋友"
    var memory="",history=true,quiet=false,wander=true,mouse=true
    var music=true,apps=true,screen=false
    var visionScope:String?
    var card:Bool?, codexEvents:Bool?, team:[String]?,visible:Bool?,workDesk:Bool?
    var prices:[String:TokenPrice]?
    var autoRead:Bool?,edgeVoice:String?,speechRoot:String?,speechModel:String?,speechVoice:String?
    var volume:Double?,speed:Double?
    var tts:String?,workspace:String?,timbre:String?
    var station:Workstation?,onlyTasks:Bool?
    var idleSeconds=30.0
}
