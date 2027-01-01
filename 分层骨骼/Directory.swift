import SwiftUI
import AppKit

// The same model backs the desktop overlay and its page, even when that overlay is hidden.
@MainActor final class Directory: ObservableObject {
    @Published var publishing=false
    @Published var contact:Persona?
    @Published var preview=Desk.none
}

struct DirectoryView:View {
    let root:Dragon
    @ObservedObject var directory:Directory
    @ObservedObject var state:Companion
    var body:some View {
        Group {
            if let id=directory.contact,let person=root.roster.first(where:{$0.role==id}){
                ChatView(model:person.model).id(id)
            }else{
                VStack(alignment:.leading,spacing:0) {
                    HStack(alignment:.center){
                        Image(nsImage:NSImage(named:"PetStudio")!).resizable().frame(width:48,height:48)
                        VStack(alignment:.leading,spacing:4){
                            Text("桌伴工坊").font(.system(size:22,weight:.bold))
                            Text("PetStudio · \(root.roster.filter(\.onDesktop).count) 位在桌面").foregroundStyle(grape).font(.caption)
                        }
                        Spacer()
                        if directory.publishing {ProgressView().controlSize(.small).help("正在上传角色包")}
                        Button {root.importPack()} label:{Label("导入",systemImage:"square.and.arrow.down").padding(.vertical,7).padding(.horizontal,10).background(lilac,in:Capsule())}
                            .foregroundStyle(grape).buttonStyle(.plain).help("从 ZIP 添加角色")
                        Button {root.gather()} label:{Label("集合",systemImage:"person.3.fill").padding(.vertical,7).padding(.horizontal,11).background(lilac,in:Capsule())}
                            .foregroundStyle(grape).buttonStyle(.plain).disabled(!root.roster.contains(where:\.onDesktop))
                    }.padding(.horizontal,22).padding(.top,13).padding(.bottom,20)
                    ScrollView {
                        VStack(alignment:.leading,spacing:13){
                            HStack {Text("通讯录");Spacer();Text("桌面显示").fontWeight(.regular)}.font(.callout.weight(.medium)).foregroundStyle(grape).padding(.horizontal,7)
                            VStack(spacing:0){
                                ForEach(root.roster,id:\.role){pet in
                                    ContactRow(root:root,pet:pet,model:pet.model,show:pet.onDesktop)
                                    if pet.role != root.roster.last?.role {Divider().padding(.leading,79)}
                                }
                            }.background(.white,in:RoundedRectangle(cornerRadius:21))
                             .overlay(RoundedRectangle(cornerRadius:21).stroke(ink.opacity(0.06)))
                            Text("桌面场景").font(.callout.weight(.medium)).foregroundStyle(grape).padding(.top,9).padding(.leading,7)
                            VStack(spacing:11){
                                HStack(spacing:5){
                                    deskChoice(.none,"自动","sparkles")
                                    deskChoice(.listen,"听音室","opticaldisc")
                                    deskChoice(.work,"办公桌","desktopcomputer")
                                }
                                Divider()
                                HStack(spacing:10){
                                    Button{root.showRecord(force:true);root.refreshPlayingIfAuthorized()}label:{
                                    if let image=state.art{
                                        Image(nsImage:image).resizable().scaledToFill().frame(width:43,height:43).clipShape(RoundedRectangle(cornerRadius:7))
                                    }else{
                                        Image(systemName:"music.note").font(.system(size:20)).foregroundStyle(grape).frame(width:43,height:43).background(lilac,in:RoundedRectangle(cornerRadius:10))
                                    }
                                    }.help("唱片详情")
                                    VStack(alignment:.leading,spacing:3){
                                        Text(state.trackName.isEmpty ? "Apple Music":state.trackName).font(.body.weight(.semibold))
                                        Text(state.trackArtist.isEmpty ? "点左侧唱片查看详情":state.trackArtist).font(.caption).foregroundStyle(.secondary)
                                    }.lineLimit(1).frame(maxWidth:.infinity,alignment:.leading).contentShape(Rectangle()).onTapGesture{root.showRecord(force:true)}
                                    Button{root.action(60)}label:{Image(systemName:"backward.fill")}.help("上一首")
                                    Button{root.action(61)}label:{Image(systemName:state.playing ? "pause.fill":"play.fill").frame(width:25,height:30)}.help("播放或暂停")
                                    Button{root.action(62)}label:{Image(systemName:"forward.fill")}.help("下一首")
                                }.buttonStyle(.plain)
                                Divider()
                                ForEach(state.stations){station in
                                    Button {root.openStation(station)} label:{
                                        HStack(spacing:9){
                                            Image(systemName:station.id==Workstation.codex.id ? "terminal.fill":"desktopcomputer").foregroundStyle(grape)
                                            Text(station.name).fontWeight(.medium).lineLimit(1)
                                            Spacer()
                                            Text(station.status(state)).foregroundStyle(.secondary)
                                            Image(systemName:"arrow.up.right").foregroundStyle(grape)
                                        }.padding(.vertical,3).contentShape(Rectangle())
                                    }.buttonStyle(.plain)
                                }
                            }.padding(14).background(.white,in:RoundedRectangle(cornerRadius:19))
                            Text(directory.preview == .none ? "播放音乐、运行任务时，伙伴会自动分工。":"点「自动」恢复分工。没有对应任务时显示动作预览。")
                                .font(.caption).foregroundStyle(.secondary).fixedSize(horizontal:false,vertical:true).padding(.horizontal,5)
                        }.padding(.horizontal,17).padding(.bottom,18)
                    }
                }.foregroundStyle(ink).background(cream)
            }
        }.frame(minWidth:370,minHeight:500).tint(grape).preferredColorScheme(.light)
    }
    func deskChoice(_ d:Desk,_ title:String,_ icon:String)->some View{
        Button{root.chooseScene(d)}label:{
            Label(title,systemImage:icon).font(.system(size:12.5,weight:.medium)).lineLimit(1)
                .frame(maxWidth:.infinity).frame(height:32).foregroundStyle(directory.preview==d ? Color.white:grape)
                .background(directory.preview==d ? grape:lilac.opacity(0.62),in:RoundedRectangle(cornerRadius:10))
        }.buttonStyle(.plain)
    }
}

struct ContactRow:View {
    let root:Dragon,pet:Dragon
    @ObservedObject var model:Companion
    let show:Bool
    var status:String {
        if !show {return "已收起"}
        if model.busy && model.activity == .none {return "正在回复"}
        switch model.activity {case .work:return model.deskApp?.name ?? "办公桌";case .listen:return "听音室";case .none:return model.options.quiet ? "安静模式":"自由活动"}
    }
    var body:some View {
        HStack(spacing:10){
            Button{pet.openChat()} label:{
                HStack(spacing:12){
                    Image(nsImage:pet.role.image).resizable().scaledToFill().scaleEffect(pet.role.card.rigProfile == "dragon" ? 1.84:1.62).offset(x:2,y:pet.role == .dragon ? 23:26).frame(width:54,height:54)
                        .background(pet.role == .dragon ? lilac:pet.role == .gemini ? Color(red:1,green:0.91,blue:0.77):Color(red:0.82,green:0.94,blue:1)).clipShape(Circle())
                        .overlay(alignment:.bottomTrailing){Circle().fill(show ? Color(red:0.2,green:0.68,blue:0.47):Color.secondary.opacity(0.38)).frame(width:13,height:13).overlay(Circle().stroke(.white,lineWidth:2))}
                    VStack(alignment:.leading,spacing:4){
                        Text(pet.role.name).font(.system(size:17,weight:.semibold)).lineLimit(1)
                        Text(pet.role.platform+" · "+status).font(.system(size:12)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.88)
                    }
                    Spacer(minLength:0)
                }.contentShape(Rectangle())
            }.buttonStyle(.plain).help("和"+pet.role.name+"聊天")
            Button{pet.openChat(true)} label:{Image(systemName:"gearshape").font(.system(size:16)).frame(width:28,height:32).foregroundStyle(grape)}
                .buttonStyle(.plain).help(pet.role.name+"的设置")
            Menu {
                Button("导出角色包…"){root.exportPack(pet.role)}
                Button("导出并投稿…"){root.exportPack(pet.role,submit:true)}
                Button("发布到 GitHub…"){root.publishPack(pet.role)}.disabled(root.directory.publishing)
                if pet.role.imported {
                    Divider()
                    Button("移除角色…",role:.destructive){root.removePack(pet.role)}
                }
            } label:{Image(systemName:"ellipsis.circle").font(.system(size:16)).foregroundStyle(grape)}
            .menuStyle(.borderlessButton).menuIndicator(.hidden).fixedSize().help("导出、分享与管理")
            Toggle(pet.role.name+"显示在桌面",isOn:Binding(get:{show},set:{root.setVisible(pet,$0)})).labelsHidden().toggleStyle(.switch).controlSize(.small)
        }.padding(.horizontal,14).padding(.vertical,13)
    }
}
