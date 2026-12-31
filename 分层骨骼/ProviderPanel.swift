import SwiftUI

struct ProviderPanel: View {
    @ObservedObject var model:Companion
    @State private var key=""
    @State private var status=""
    @State private var confirm=false
    @State private var checking=false
    private var current:Service {model.options.current}
    var body:some View {
        Picker("当前使用",selection:$model.options.selected) {
            ForEach(model.options.services){p in Text(p.name).tag(p.id)}
        }.disabled(checking)
        HStack {
            Menu("添加 API…"){
                ForEach(Service.templates){p in
                    Button(p.name){
                        var service=p;service.id=UUID().uuidString
                        let count=model.options.services.filter{$0.name.hasPrefix(p.name)}.count
                        if count>0 {service.name+=" \(count+1)"}
                        model.options.services.append(service);model.options.selected=service.id
                    }
                }
            }.fixedSize()
            Spacer()
            if current.id != model.role.defaults.selected && current.id != "codex" {
                Button("移除配置",role:.destructive){confirm=true}
            }
        }.disabled(checking)
        .alert("移除「\(current.name)」？",isPresented:$confirm) {
            Button("取消",role:.cancel){}
            Button("移除",role:.destructive){
                let old=current
                do {
                    try Secrets.save("",endpoint:old.scope)
                    model.options.selected=model.role.defaults.selected;model.options.services.removeAll{$0.id==old.id}
                }catch{status=error.localizedDescription}
            }
        } message:{Text("移除这套接口及其密钥。本机聊天记录保留。")}
        if current.wire == .codex {
            Text("使用本机已登录的 Codex 和对应额度。").font(.caption).foregroundStyle(.secondary)
        }else{
            Group{
                if current.id != "openai" {
                    TextField("备注名",text:$model.options.current.name)
                    Picker("协议",selection:$model.options.current.wire) {
                        ForEach(Wire.allCases.filter{$0 != .codex},id:\.self){p in Text(p.rawValue).tag(p)}
                    }
                    VStack(alignment:.leading,spacing:6){
                        Text("根地址").font(.callout)
                        TextField("根地址",text:$model.options.current.root,prompt:Text("https://…/v1"),axis:.vertical)
                            .labelsHidden().textFieldStyle(.roundedBorder).lineLimit(1...4).font(.system(size:12,design:.monospaced)).multilineTextAlignment(.leading)
                    }
                }
                TextField("模型 ID",text:$model.options.current.model,prompt:Text("填入服务商提供的模型或接入点 ID"))
                if let url=current.endpoint {
                    Text(url.absoluteString).font(.caption).foregroundStyle(.secondary).textSelection(.enabled)
                }
                SecureField("API Key",text:$key,prompt:Text("已保存的密钥不回显"))
                HStack{
                    Button("保存密钥"){store(key)}.disabled(key.isEmpty)
                    Button("删除密钥"){store("")}
                    Spacer()
                    Button(checking ? "测试中…" : "测试连接"){check()}.disabled(!key.isEmpty)
                }
                if !status.isEmpty {Text(status).font(.caption)}
                Text(current.canUseDefaultKey ? "未填时使用本机 OPENAI_API_KEY。连接测试会发送一句简短问候，按 API 用量计费。":"先保存密钥，再测试。连接测试会发送一句简短问候，按服务商用量计费。").font(.caption).foregroundStyle(.secondary)
            }.disabled(checking)
            .onChange(of:current.scope){_,_ in key="";status=""}
        }
        Text("每个接口仅接收自己的最近对话、主动记下的偏好和这一次附图。").font(.caption).foregroundStyle(.secondary)
            .onChange(of:model.options.selected){_,_ in key="";status=""}
    }
    func store(_ value:String){
        guard current.origin != nil else{status="请先填写 HTTPS 根地址。";return}
        do {
            try Secrets.save(value.trimmingCharacters(in:.whitespacesAndNewlines),endpoint:current.scope)
            key="";status=value.isEmpty ? "已删除当前地址的密钥。":"已存入本机钥匙串。"
        }catch{status=error.localizedDescription}
    }
    func check(){
        checking=true;status=""
        var options=model.options;options.nickname="朋友";options.memory=""
        Task{
            defer{checking=false}
            do{
                let reply=try await Brain().answer(options,lines:[Line(mine:true,text:"测试连接，回复你好。",scope:options.current.scope)],picture:nil,role:model.role)
                status="连接成功 · "+String(Companion.split(reply).1.prefix(45))
            }catch{status=error.localizedDescription}
        }
    }
}
