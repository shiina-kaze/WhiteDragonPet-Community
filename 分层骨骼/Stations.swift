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
                }
                if model.options.station != nil {
                    Button(Workstation.defaultApp(model.role)==nil ? "解除":"恢复默认"){model.options.station=nil}
                }
            }
            if let station=model.station {
                Toggle("运行时自动显示办公桌",isOn:Binding(get:{model.options.workDesk != false},set:{model.options.workDesk=$0}))
                if station.id==Workstation.codex.id {
                    Toggle("只在有任务或待确认时显示",isOn:Binding(get:{model.options.onlyTasks==true},set:{model.options.onlyTasks=$0})).disabled(model.options.workDesk==false)
                }
                Button("打开 "+station.name){model.owner?.captain.openStation(station)}
                Text(station.id==Workstation.codex.id ? "有任务时显示任务数，点击桌上的显示器可回到会话。":"根据应用启动和退出切换场景。只显示运行状态，点击桌上的显示器可切回应用。")
                    .font(.caption).foregroundStyle(.secondary)
            }else{
                Text("装好后再选应用即可。绑定只保存在这台 Mac。").font(.caption).foregroundStyle(.secondary)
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
