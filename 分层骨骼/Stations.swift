import SwiftUI
import AppKit
import UniformTypeIdentifiers

struct Workstation:Codable,Equatable,Identifiable {
    let id:String
    let name:String
    static let codex=Self(id:"com.openai.codex",name:"Codex")
    static let antigravity=Self(id:"com.google.antigravity",name:"Antigravity")
    static func defaultApp(_ role:Persona)->Self? {
        if role == .dragon {return .codex}
        if role == .gemini {return .antigravity}
        return nil
    }
    @MainActor func status(_ state:Companion)->String {
        if id==Self.codex.id {
            if state.needsReview {return "有请求待确认"}
            if state.jobsRunning>0 {return "\(state.jobsRunning) 项进行中"}
        }
        return state.openApps.contains(id) ? "正在运行":"未运行"
    }
}

struct WorkstationSettings:View {
    @ObservedObject var model:Companion
    var body:some View {
        Section("专属工作站"){
            HStack{
                Text(model.station?.name ?? "未绑定").lineLimit(1)
                Spacer()
                Button("选择应用…"){
                    let panel=NSOpenPanel()
                    panel.directoryURL=URL(fileURLWithPath:"/Applications")
                    panel.allowedContentTypes=[.applicationBundle];panel.prompt="绑定工作站"
                    guard panel.runModal() == .OK,let url=panel.url else{return}
                    guard let id=Bundle(url:url)?.bundleIdentifier,id != Bundle.main.bundleIdentifier else{
                        model.owner?.packNotice("无法绑定","请选择另一个有应用标识的 Mac 应用。");return
                    }
                    model.options.station=Workstation(id:id,name:id==Workstation.codex.id ? "Codex":url.deletingPathExtension().lastPathComponent)
                    model.options.workDesk=true
                    model.options.onlyTasks = id==Workstation.codex.id ? true:false
                }
                if model.options.station != nil {
                    Button(Workstation.defaultApp(model.role)==nil ? "解除":"恢复默认"){model.options.station=nil;model.options.onlyTasks=nil}
                }
            }
            if let station=model.station {
                if station.id==Workstation.codex.id {
                    Toggle("有任务时自动显示办公桌",isOn:Binding(get:{model.options.workDesk != false},set:{model.options.workDesk=$0}))
                    Toggle("工具打开即常驻办公桌",isOn:Binding(get:{model.options.onlyTasks==false},set:{model.options.onlyTasks = !$0})).disabled(model.options.workDesk==false)
                    Button("打开 "+station.name){model.owner?.captain.openStation(station)}
                    Text("默认只在有任务进行或待确认时显示办公桌；开启常驻后，只要应用打开就会显示。")
                        .font(.caption).foregroundStyle(.secondary)
                }else{
                    Toggle("工具打开即常驻办公桌",isOn:Binding(get:{model.options.workDesk != false && model.options.onlyTasks==false},set:{on in
                        model.options.workDesk=true;model.options.onlyTasks = !on
                    }))
                    Button("打开 "+station.name){model.owner?.captain.openStation(station)}
                    Text("默认仅在通讯录显示运行状态，无任务时不打扰桌面；开启后只要该应用打开就会显示办公桌。")
                        .font(.caption).foregroundStyle(.secondary)
                }
            }else{
                Text("选择想关联的应用，可按需设为打开时常驻办公桌。").font(.caption).foregroundStyle(.secondary)
            }
        }
    }
}

extension Dragon {
    func readStations() {
        let running=Set(NSWorkspace.shared.runningApplications.filter{!$0.isTerminated && $0.activationPolicy == .regular}.compactMap(\.bundleIdentifier))
        if model.openApps != running {model.openApps=running;coordinate()}
    }
    func watchStations(){
        for name in [NSWorkspace.didLaunchApplicationNotification,NSWorkspace.didTerminateApplicationNotification,NSWorkspace.didWakeNotification] {
            observations.append(NSWorkspace.shared.notificationCenter.addObserver(forName:name,object:nil,queue:.main){[weak self] _ in
                Task { @MainActor in self?.readStations() }
            })
        }
        readStations()
    }
    func openStation(_ station:Workstation?) {
        guard let station else{return}
        if station.id==Workstation.codex.id && (model.jobsRunning>0 || model.needsReview){jobs.open();return}
        guard let url=NSWorkspace.shared.urlForApplication(withBundleIdentifier:station.id) else{
            packNotice("未找到 "+station.name,"可在伙伴设置中重新选择工作站。");return
        }
        NSWorkspace.shared.open(url)
    }
}
