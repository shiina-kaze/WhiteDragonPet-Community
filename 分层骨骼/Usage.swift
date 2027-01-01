import SwiftUI

// Input excludes cache hits. Anthropic reports the two separately, the other APIs include hits.
struct TokenUsage:Equatable {
    var input:Int, output:Int, cached=0, estimated=false
    var total:Int {input+output+cached}
    static func read(_ body:[String:Any],prompt:String,answer:String,image:Bool)->Self {
        let u=(body["usage"] ?? body["usageMetadata"]) as? [String:Any] ?? [:]
        let details=(u["prompt_tokens_details"] ?? u["input_tokens_details"]) as? [String:Any]
        let hit=(details?["cached_tokens"] ?? u["cache_read_input_tokens"] ?? u["cachedContentTokenCount"] ?? u["prompt_cache_hit_tokens"]) as? Int ?? 0
        let input=(u["prompt_tokens"] ?? u["input_tokens"] ?? u["promptTokenCount"]) as? Int
        let output=(u["completion_tokens"] ?? u["output_tokens"] ?? u["candidatesTokenCount"]) as? Int
        let separate=u["cache_read_input_tokens"] != nil || u["cache_creation_input_tokens"] != nil
        let written=u["cache_creation_input_tokens"] as? Int ?? 0
        let gross=input ?? (estimate(prompt)+(image ? 1024:0))
        let cached=separate ? hit:min(gross,hit)
        return Self(input:gross+written-(separate ? 0:cached),output:(output ?? estimate(answer))+(u["thoughtsTokenCount"] as? Int ?? 0),
                    cached:cached,estimated:input==nil || output==nil)
    }
    static func estimate(_ text:String)->Int {
        (text.unicodeScalars.reduce(0){$0+($1.properties.isIdeographic ? 2:1)}+1)/2
    }
}

struct TokenPrice:Codable,Equatable {
    var input:Double,output:Double,cached:Double
    func cost(_ t:TokenUsage)->Double {
        (input*Double(t.input)+output*Double(t.output)+cached*Double(t.cached))/1_000_000
    }
    // Reference CNY per million tokens [input, output, cached read] (USD rates converted at 7.2 CNY/USD).
    // Longest prefix wins; custom rates belong to each profile + model.
    static let rates:[String:[Double]]=[
        // OpenAI
        "gpt-6.3-astra":[57.6,288,2.88],"gpt-6.2-astra":[57.6,288,2.88],
        "gpt-6.2-sol":[14.4,72,0.72],"gpt-6.1-sol":[14.4,72,0.72],
        "gpt-6.1-terra":[7.2,36,0.36],"gpt-6-luna":[0.72,3.6,0.072],
        "gpt-5.4-pro":[216,1296,21.6],"gpt-5.4-mini":[5.4,32.4,0.54],"gpt-5.4-nano":[1.44,9,0.144],"gpt-5.4":[18,108,1.8],
        "gpt-5.2":[12.6,100.8,1.26],"gpt-5-mini":[1.8,14.4,0.18],"gpt-5-nano":[0.36,2.88,0.036],"gpt-5":[9,72,0.9],
        "gpt-4.1-mini":[2.88,11.52,0.72],"gpt-4.1-nano":[0.72,2.88,0.18],"gpt-4.1":[14.4,57.6,3.6],
        "gpt-4o-mini":[1.08,4.32,0.54],"gpt-4o":[18,72,9],
        "o4-mini":[7.92,31.68,1.98],"o3-mini":[7.92,31.68,3.96],"o3":[14.4,57.6,3.6],
        // Anthropic Claude
        "claude-opus-5":[28.8,144,1.44],"claude-sonnet-5":[14.4,72,0.72],"claude-haiku-5":[0.72,3.6,0.072],
        "claude-opus":[28.8,144,1.44],"claude-sonnet":[14.4,72,0.72],"claude-haiku":[5.76,28.8,0.576],"claude":[14.4,72,0.72],
        // Google Gemini
        "gemini-4-carbon":[28.8,144,2.88],"gemini-4-neon":[21.6,108,2.16],
        "gemini-4-hydrogen":[10.8,54,1.08],"gemini-helium":[10.8,54,1.08],
        "gemini-3.8-flash":[5.4,27,0.54],"gemini-3.6-flash":[5.4,27,0.54],"gemini-3.5-flash-lite":[2.16,18,0.216],
        "gemini-3.1-pro":[14.4,86.4,1.44],"gemini-3-pro":[14.4,86.4,1.44],
        "gemini-2.5-pro":[9,72,0.9],"gemini-2.5-flash-lite":[0.72,2.88,0.072],"gemini-2.5-flash":[2.16,18,0.216],
        "gemini-2.0-flash":[0.72,2.88,0.18],"gemini":[2.16,18,0.216],
        // DeepSeek
        "deepseek-v4-pro":[9,27,0.3],"deepseek-flash":[2,8,0.04],"deepseek":[2,3,0.2],
        // 通义千问 Qwen
        "qwen3-max":[2.5,10,0.5],"qwen-max":[2.5,10,0.5],"qwen3.5-plus":[0.8,4.8,0.16],"qwen-plus":[0.8,4.8,0.16],
        "qwen3-vl-plus":[1,10,0.2],"qwen-vl-plus":[1,10,0.2],"qwen-flash":[0.8,2,0.16],
        "qwen-turbo":[0.37,1.47,0.07],"qwen-long":[0.5,2,0.1],"qwen":[0.8,2,0.16],
        // Kimi / Moonshot
        "kimi-k3.2-flash":[2,8,0.04],"kimi-k3.1-pro-highspeed":[26,136,1.3],"kimi-k3.1-pro":[13,68,1.3],
        "kimi-k2.5":[4,21,0.7],"kimi-k2":[4,21,0.7],"kimi":[4,16,0.7],
        "moonshot-v1-128k":[60,60,12],"moonshot-v1-32k":[24,24,4.8],"moonshot-v1-8k":[12,12,2.4],"moonshot":[12,12,2.4],
        // 智谱 GLM
        "glm-5.4":[8,28,2],"glm-5":[8,28,2],"glm-4.7-flash":[0,0,0],"glm-4.5-flash":[0,0,0],"glm-4-flash":[0,0,0],
        "glm-4.7":[4,16,0.8],"glm-4.5-air":[0.8,2,0.16],"glm-4.5":[4,16,0.8],"glm":[4,16,0.8],
        // 豆包 · 火山方舟
        "doubao-seed-lite":[0.3,2,0.06],"doubao-1-5-lite":[0.3,2,0.06],"doubao-lite":[0.3,2,0.06],
        "doubao-seed":[3.2,16,0.64],"doubao-1-5-pro":[3.2,16,0.64],"doubao-pro":[3.2,16,0.64],"doubao":[0.8,2,0.16],
        // 腾讯混元
        "hunyuan-lite":[0,0,0],"hunyuan-t1":[1,4,0.2],"hunyuan-turbos":[0.8,2,0.16],"hunyuan-turbo":[0.8,2,0.16],"hunyuan":[1,4,0.2],
        // MiniMax
        "minimax-m4":[5,20,0.3],"minimax-m3":[2.1,8.4,0.42],"minimax-m2":[2.1,8.4,0.42],"minimax":[2.1,8.4,0.42],
        // xAI Grok
        "grok-4.7":[14.4,43.2,3.6],"grok-4.5":[14.4,43.2,2.16],"grok-4.3":[9,18,1.44],"grok-4.20":[9,18,1.44],
        "grok-4.1-fast":[1.44,3.6,0.36],"grok-4-fast":[1.44,3.6,0.36],"grok-3-mini":[2.16,3.6,0.54],"grok":[14.4,43.2,3.6],
        // Mistral
        "mistral-large-4":[5.04,15.12,0.504],"mistral-large":[3.6,10.8,0.36],
        "mistral-medium":[10.8,54,1.08],"mistral-small":[1.08,4.32,0.108],"mistral":[1.08,4.32,0.108]
    ]
    static func reference(_ model:String)->Self? {
        let lower=model.lowercased().trimmingCharacters(in:.whitespacesAndNewlines)
        if lower.hasSuffix(":free") || lower=="openrouter/free" || lower=="free" {return Self(input:0,output:0,cached:0)}
        let tail=lower.split(separator:"/").last.map(String.init) ?? ""
        let name=tail.split(separator:":").first.map(String.init) ?? tail
        guard let key=rates.keys.filter({name.hasPrefix($0)}).max(by:{$0.count<$1.count}),let p=rates[key] else{return nil}
        return Self(input:p[0],output:p[1],cached:p[2])
    }
}

extension Options {
    var priceID:String {current.scope+"|"+current.model}
    var price:TokenPrice? {prices?[priceID] ?? TokenPrice.reference(current.model)}
}

struct UsageTotal:Codable,Equatable {
    var tokens=0, cost=0.0, estimates=0, unknown=0
    static func +(a:Self,b:Self)->Self {
        Self(tokens:a.tokens+b.tokens,cost:a.cost+b.cost,estimates:a.estimates+b.estimates,unknown:a.unknown+b.unknown)
    }
    var amount:String {
        if unknown>0 && cost==0 {return "未定价"}
        return String(format:cost>0 && cost<0.01 ? "¥%.5f":"¥%.2f",cost)+(unknown>0 ? "+":"")
    }
}

@MainActor final class UsageLedger:ObservableObject {
    enum Kind {case chat,screen,test}
    struct Account:Codable {
        var conversation=UsageTotal(),today=UsageTotal(),lifetime=UsageTotal()
        var day=Date()
    }
    private let file:URL?
    @Published private var accounts=[String:Account]()
    private var launch=[String:UsageTotal]()
    private var recent=[(Date,String,Kind,TokenUsage)]()
    @Published var error=""
    init(file:URL?){
        self.file=file
        if let file,FileManager.default.fileExists(atPath:file.path) {
            do{accounts=try JSONDecoder().decode([String:Account].self,from:Data(contentsOf:file))}
            catch{self.error="用量记录读取失败，原文件已保留。"}
        }
    }
    private func save(){
        guard let file,error.isEmpty else{return}
        do{
            try FileManager.default.createDirectory(at:file.deletingLastPathComponent(),withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
            try JSONEncoder().encode(accounts).write(to:file,options:.atomic)
        }catch{self.error="用量记录写入失败，"+error.localizedDescription}
    }
    func record(_ t:TokenUsage,role:String,price:TokenPrice?,kind:Kind,now:Date=Date()){
        let delta=UsageTotal(tokens:t.total,cost:price?.cost(t) ?? 0,estimates:t.estimated ? 1:0,unknown:price==nil ? 1:0)
        var a=accounts[role] ?? Account()
        if !Calendar.current.isDate(a.day,inSameDayAs:now){a.today=UsageTotal()}
        a.day=now;a.today=a.today+delta;a.lifetime=a.lifetime+delta
        if kind == .chat {a.conversation=a.conversation+delta}
        launch[role]=(launch[role] ?? UsageTotal())+delta
        recent.removeAll{now.timeIntervalSince($0.0)>=3600}
        if kind != .test {recent.append((now,role,kind,t))}
        accounts[role]=a;save()
    }
    func clearConversation(_ role:String){
        accounts[role]?.conversation=UsageTotal();save()
    }
    func reset(_ role:String?){
        if let role {launch[role]=nil;recent.removeAll{$0.1==role};accounts[role]=nil}
        else {launch.removeAll();recent.removeAll();accounts.removeAll()}
        save()
    }
    func totals(_ role:String?,now:Date=Date())->[UsageTotal] {
        var result=Array(repeating:UsageTotal(),count:4)
        for (id,a) in accounts where role==nil || role==id {
            result[0]=result[0]+a.conversation
            if Calendar.current.isDate(a.day,inSameDayAs:now){result[1]=result[1]+a.today}
            result[2]=result[2]+(launch[id] ?? UsageTotal())
            result[3]=result[3]+a.lifetime
        }
        return result
    }
    func forecast(_ id:String,_ options:Options,now:Date=Date())->(UsageTotal,String){
        let samples=recent.filter{$0.1==id && now.timeIntervalSince($0.0)<3600}
        let chats=samples.filter{$0.2 == .chat}.map{$0.3}
        let scans=options.screen && !options.quiet && options.visionScope==options.current.scope
        let images=scans ? samples.filter{$0.2 == .screen}.map{$0.3}:[]
        var events=chats.isEmpty ? Array(repeating:TokenUsage(input:700,output:100),count:6):chats
        let count=events.count
        if scans {events += images.isEmpty ? [TokenUsage(input:1400,output:80)]:images}
        let rate=options.price
        let sum=UsageTotal(tokens:events.reduce(0){$0+$1.total},cost:events.reduce(0){$0+(rate?.cost($1) ?? 0)},unknown:rate==nil ? 1:0)
        return (sum,(chats.isEmpty ? "示例":"近 1 小时")+" · 聊天 \(count) 次 · 看图 \(events.count-count) 次")
    }
}

struct UsageCard:View {
    @ObservedObject var model:Companion
    @ObservedObject var ledger:UsageLedger
    @State private var all=false
    @State private var reset=false
    var body:some View {
        let id=model.role.rawValue,scope=all ? nil:id
        let (hour,basis)=ledger.forecast(id,model.options)
        let totals=ledger.totals(scope)
        Section("用量与费用"){
            VStack(alignment:.leading,spacing:6){
                Text("约 "+String(format:"%.1fk",Double(hour.tokens)/1000)+" token/时 · "+hour.amount+"/时")
                    .font(.system(size:18,weight:.semibold)).monospacedDigit().foregroundStyle(grape)
                Text(model.role.name+" · "+basis).font(.caption)
                Text("按单价估算，以服务商账单为准").font(.caption).foregroundStyle(ink.opacity(0.76))
            }.padding(.vertical,3)
            Picker("统计范围",selection:$all){
                Text(model.role.name).tag(false);Text("全部角色").tag(true)
            }.pickerStyle(.segmented).labelsHidden()
            Grid(alignment:.trailing,horizontalSpacing:12,verticalSpacing:6){
                GridRow{Text("范围").gridColumnAlignment(.leading);Spacer();Text("Token");Text("费用");Text("估算请求")}.foregroundStyle(.secondary)
                ForEach(0..<4,id:\.self){i in
                    GridRow{Text(["本次对话","今日","本次启动","累计"][i]);Spacer();Text(totals[i].tokens.formatted());Text(totals[i].amount);Text("\(totals[i].estimates) 次")}
                }
            }.font(.system(size:12)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.72)
            HStack {
                if totals[3].unknown>0 {Text("\(totals[3].unknown) 次未定价").font(.caption)}
                Spacer()
                Button("重置统计",role:.destructive){reset=true}.controlSize(.small)
            }.alert("重置"+(all ? "全部角色":model.role.name)+"的用量统计？",isPresented:$reset){
                Button("取消",role:.cancel){}
                Button("重置",role:.destructive){ledger.reset(scope)}
            } message:{Text("保留聊天、记忆和自定义单价。")}
            if !ledger.error.isEmpty {Text(ledger.error).foregroundStyle(.red)}
        }
    }
}

struct PriceEditor:View {
    @ObservedObject var model:Companion
    func field(_ label:String,_ path:WritableKeyPath<TokenPrice,Double>)->some View{
        VStack(alignment:.leading,spacing:3){
            Text(label).font(.caption)
            TextField(label,value:Binding(get:{model.options.price?[keyPath:path] ?? 0},set:{value in
                guard value>=0,value.isFinite else{return}
                var price=model.options.price ?? TokenPrice(input:0,output:0,cached:0)
                price[keyPath:path]=value
                var prices=model.options.prices ?? [:];prices[model.options.priceID]=price;model.options.prices=prices
            }),format:.number.precision(.fractionLength(0...6))).labelsHidden().textFieldStyle(.roundedBorder)
        }
    }
    var body:some View {
        VStack(alignment:.leading,spacing:8){
            HStack{
                Text("元 / 百万 Token").font(.callout.bold())
                Spacer()
                if model.options.prices?[model.options.priceID] != nil {
                    Button("恢复参考价"){let id=model.options.priceID;model.options.prices?[id]=nil}.controlSize(.small)
                }else{Text(model.options.price==nil ? "请填写单价":"模型参考价").font(.caption)}
            }
            HStack{field("输入",\.input);field("输出",\.output);field("缓存读取",\.cached)}
        }.id(model.options.priceID)
    }
}
