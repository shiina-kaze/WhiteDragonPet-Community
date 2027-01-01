import SwiftUI
import AppKit

private struct SmallPanel<Content:View>:View {
    @ViewBuilder let content:Content
    var body:some View{
        content.padding(.horizontal,14).padding(.vertical,12).frame(width:296)
            .foregroundStyle(ink).buttonStyle(.plain).background(cream,in:RoundedRectangle(cornerRadius:19))
            .overlay(RoundedRectangle(cornerRadius:19).stroke(lilac,lineWidth:1)).padding(10)
            .shadow(color:ink.opacity(0.2),radius:6,y:3).preferredColorScheme(.light)
    }
}

struct RecordCard:View {
    @ObservedObject var state:Companion
    var credit:String {
        let text=[state.trackArtist,state.trackAlbum].filter{!$0.isEmpty}.joined(separator:" · ")
        return text.isEmpty ? "Apple Music":text
    }
    var details:String {
        var parts=[String]()
        if state.trackYear>0 {parts.append(String(state.trackYear))}
        if state.trackNumber>0 {parts.append("第 \(state.trackNumber) 首"+(state.trackCount>0 ? " / 共 \(state.trackCount) 首":""))}
        if state.trackDuration>0 {parts.append(String(format:"%d:%02d",state.trackDuration/60,state.trackDuration%60))}
        return parts.joined(separator:" · ")
    }
    var body:some View {
        SmallPanel{
            HStack(spacing:12){
                ZStack {
                    if let cover=state.art {
                        Image(nsImage:cover).resizable().scaledToFill().frame(width:72,height:72).clipShape(RoundedRectangle(cornerRadius:9))
                    }else{
                        Circle().fill(ink)
                        ForEach([39.0,48,55,61,66],id:\.self){n in
                            Circle().stroke(.white.opacity(0.14),lineWidth:0.65).frame(width:n,height:n)
                        }
                        Circle().fill(lilac).frame(width:31)
                        Image(systemName:"music.note").foregroundStyle(grape).font(.system(size:14,weight:.bold))
                    }
                }.frame(width:72,height:72)
                VStack(alignment:.leading,spacing:3) {
                    Text(state.trackName.isEmpty ? "Apple Music":state.trackName).font(.system(size:14,weight:.semibold))
                        .padding(.trailing,19).help(state.song)
                    Text(credit)
                        .font(.system(size:11.5)).foregroundStyle(grape).help(state.trackAlbum)
                    Text(details.isEmpty ? (state.playing ? "正在播放":"已暂停"):details).font(.system(size:10.5)).foregroundStyle(.secondary)
                    HStack(spacing:12) {
                        Button {state.owner?.action(60)} label:{Image(systemName:"backward.fill")}.help("上一首")
                        Button {state.owner?.action(61)} label:{Image(systemName:state.playing ? "pause.fill":"play.fill")}.help("播放或暂停")
                        Button {state.owner?.action(62)} label:{Image(systemName:"forward.fill")}.help("下一首")
                        Spacer()
                        Button {state.owner?.chooseScene(.listen,person:state.owner?.assignedMusic ?? state.owner?.assignedWork)}
                          label:{Image(systemName:"arrow.triangle.2.circlepath").foregroundStyle(grape)}.help("切到听音室")
                    }.font(.system(size:12,weight:.medium)).frame(height:20)
                }.lineLimit(1)
            }.overlay(alignment:.topTrailing){
                Button{state.owner?.hideRecord()} label:{Image(systemName:"xmark").font(.system(size:10,weight:.bold)).frame(width:22,height:22)}
                    .offset(x:5,y:-4).foregroundStyle(grape).help("收起到下一首")
            }
        }
    }
}

struct DutyCard:View {
    @ObservedObject var state:Companion
    var body:some View {
        SmallPanel{
            VStack(spacing:8){
                ForEach(state.overflow){station in
                    HStack(spacing:12){
                        Button{state.owner?.openStation(station)}label:{
                            Image(systemName:station.id==Workstation.codex.id ? "terminal.fill":"desktopcomputer")
                                .font(.system(size:19)).foregroundStyle(grape).frame(width:40,height:40)
                                .background(lilac,in:RoundedRectangle(cornerRadius:12))
                            VStack(alignment:.leading,spacing:4){
                                Text(station.name).font(.system(size:14,weight:.semibold)).lineLimit(1)
                                Text(station.status(state)).font(.system(size:12)).foregroundStyle(grape)
                            }
                            Spacer()
                            Image(systemName:"arrow.up.right").foregroundStyle(grape)
                        }.help("打开 "+station.name)
                        if let owner=state.owner,let dj=owner.assignedMusic {
                            Divider().frame(height:23)
                            Button{owner.chooseScene(.work,person:dj,station:station)}
                                label:{Image(systemName:"arrow.triangle.2.circlepath").foregroundStyle(grape)}.help("切到办公桌")
                        }
                    }
                }
            }
        }
    }
}

extension Dragon {
    private func mini<V:View>(_ title:String,_ content:V)->NSPanel{
        let window=NSPanel(contentRect:.zero,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
        window.title=title;window.isOpaque=false;window.backgroundColor = .clear;window.hasShadow=false
        window.hidesOnDeactivate=false;window.isReleasedWhenClosed=false
        window.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.ignoresCycle]
        window.level=NSWindow.Level(rawValue:NSWindow.Level.floating.rawValue+1)
        let v=NSHostingView(rootView:content)
        window.contentView=v;window.setContentSize(v.fittingSize)
        return window
    }
    var needsMusicCard:Bool {
        recordExplicit || (model.playing && !hideThisSong && assignedMusic==nil && assignedWork != nil)
    }
    var needsDutyCard:Bool {!model.overflow.isEmpty && (assignedWork != nil || assignedMusic != nil)}
    func showRecord(force:Bool=false){
        if role != .dragon {captain.showRecord(force:force);return}
        if force {hideThisSong=false;recordExplicit=true}
        guard needsMusicCard else{record?.orderOut(nil);return}
        if record==nil {record=mini("桌伴小屋 · 正在播放",RecordCard(state:model))}
        placeRecord()
        if !testing {record?.orderFrontRegardless()}
    }
    func showDuty(){
        guard needsDutyCard else{dutyWindow?.orderOut(nil);return}
        if dutyWindow==nil {dutyWindow=mini("桌伴小屋 · 任务",DutyCard(state:model))}
        if let view=dutyWindow?.contentView {view.layoutSubtreeIfNeeded();dutyWindow?.setContentSize(view.fittingSize)}
        placeRecord()
        if !testing {dutyWindow?.orderFrontRegardless()}
    }
    func hideRecord(){recordExplicit=false;hideThisSong=true;record?.orderOut(nil);placeRecord()}
    func placeRecord(){
        if role != .dragon {captain.placeRecord();return}
        let host=assignedMusic ?? assignedWork ?? roster.first(where:\.onDesktop) ?? self
        let r=host.panel.frame,s=(host.panel.screen ?? NSScreen.main!).visibleFrame
        var y=r.minY+r.height*(host.desk != .none ? 0.96:host.selected==6 ? 0.94:0.83)
        if host.bubble.isVisible {y=max(y,host.bubble.frame.maxY-6)}
        var sideY=r.midY
        for card in [needsDutyCard ? dutyWindow:nil,needsMusicCard ? record:nil].compactMap({$0}){
            let a=card.frame.size
            var x=r.midX-a.width/2,top=y
            if top+a.height>s.maxY {
                x=r.midX<s.midX ? r.maxX-5:r.minX-a.width+5
                top=sideY-a.height/2;sideY-=a.height
            }else{y+=a.height-9}
            if let chat,chat.isVisible,chat.frame.intersects(NSRect(x:x,y:top,width:a.width,height:a.height)){
                x=chat.frame.midX<r.midX ? chat.frame.maxX-3:chat.frame.minX-a.width+3
            }
            card.setFrameOrigin(NSPoint(x:min(s.maxX-a.width,max(s.minX,x)),y:min(s.maxY-a.height,max(s.minY,top))))
        }
    }
}
