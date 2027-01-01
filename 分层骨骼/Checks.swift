import AppKit
import WebKit

// Exercise the shipping view hierarchy and rendering path, with fixed animation time and no user data.
extension Dragon {
    func checkCreatorSkill() throws {
        let fm=FileManager.default,root=output!.appendingPathComponent("SkillTest-"+UUID().uuidString)
        let testApp=root.appendingPathComponent("Applications/桌伴工坊.app")
        let link=CreatorSkill(home:root,app:testApp)
        try fm.createDirectory(at:link.target.deletingLastPathComponent(),withIntermediateDirectories:true)
        defer {try? fm.removeItem(at:root)}
        let packaged=CreatorSkill().target
        try fm.createSymbolicLink(at:link.target,withDestinationURL:packaged)
        try link.connect()
        try link.connect()
        guard try link.state() == .linked else {throw Problem("重复启用失败")}
        // Replacement of the app should expose the new files without another install.
        try fm.removeItem(at:link.target)
        try fm.createDirectory(at:link.target,withIntermediateDirectories:false)
        let revision=Data("next version".utf8)
        try revision.write(to:link.target.appendingPathComponent("SKILL.md"))
        guard try Data(contentsOf:link.slot.appendingPathComponent("SKILL.md"))==revision else {throw Problem("升级后仍为旧版")}
        try link.disconnect()
        try fm.removeItem(at:link.target)
        try fm.createSymbolicLink(at:link.target,withDestinationURL:packaged)
        for url in [link.legacy,link.slot] {
            try fm.createDirectory(at:url,withIntermediateDirectories:true)
            let custom=url.appendingPathComponent("SKILL.md")
            try revision.write(to:custom)
            guard try link.state() == .custom(url) else {throw Problem("未发现独立版")}
            var rejected=false
            do {try link.connect()} catch is Problem {rejected=true}
            guard rejected,try Data(contentsOf:custom)==revision else {throw Problem("覆盖了自定义制作工具")}
            try fm.removeItem(at:url)
        }
        print("PASS bundled skill, first use, idempotence, in-place update, disconnect and custom installs")
    }
    func selfTest(){
        output=URL(fileURLWithPath:CommandLine.arguments[2],isDirectory:true)
        Task{
            do {
                try FileManager.default.createDirectory(at:output,withIntermediateDirectories:true)
                try checkCreatorSkill()
                let result=try await web.evaluateJavaScript("""
                (()=>{
                  const d=dragon,r=innerHeight*.828/1402;
                  const point=([x,y])=>[innerWidth*.5075+(x-561)*r,innerHeight*.564+(y-701)*r];
                  d.sample(0);
                  const pts=[[505,244],[385,152],[438,429],[315,942],[286,632],[522,798],[469,689],[911,828],[438,1262],[40,40]];
                  const touch=pts.map(p=>d.pickAt(...point(p)));
                  d.direction(true);
                  const reverse=pts.map(p=>{let [x,y]=point(p);return d.pickAt(innerWidth-x,y)});
                  d.direction(false);
                  d.tap(...point(pts[0]));
                  return {touch,reverse};
                })()
                """) as! [String:[Any]]
                let expected=["head","horn","cheek","hand","wing","body","charm","tail","shoe","-"]
                for entry in ["touch","reverse"] {
                    let zones=result[entry]!.map{$0 as? String ?? "-"}
                    print(entry,zones)
                    guard zones==expected else {throw Problem("触碰区域不匹配 \(zones)")}
                }
                guard lastZone=="head" else {throw Problem("触碰消息未到达")}
                try await pose("摸头","dragon.sample(.55)")
                try await pose("抬手","dragon.react('wave');dragon.sample(1.21)")
                let hand=try await web.evaluateJavaScript("""
                    (()=>{let [x,y]=dragon.status.points.handR,k=innerHeight*.828/1402;
                      return dragon.pickAt(innerWidth*.5075+(x-561)*k,innerHeight*.564+(y-701)*k)})()
                    """) as? String
                guard hand=="hand" else{throw Problem("抬手识别失败")}
                try await pose("眨眼","dragon.react('cheek');dragon.sample(.33)")
                try await pose("拖动","dragon.carry(true,.9);dragon.sample(.46)")
                try await pose("放下","dragon.carry(false,0);dragon.sample(1.3)")
                try await pose("停靠","dragon.rest(true,false);dragon.sample(1)")
                try await pose("休息","dragon.rest(false,true);dragon.sample(.98)")
                try await pose("翅膀","dragon.rest(false,false);dragon.sample(1.7);dragon.react('wing');dragon.sample(.51)")
                try await pose("甩尾","dragon.react('tail');dragon.sample(.11)")
                try await pose("摇角","dragon.react('horn');dragon.sample(.29)")
                try await pose("衣袋","dragon.react('body');dragon.sample(.3)")
                try await pose("挂件","dragon.react('charm');dragon.sample(.36)")
                for tag in [60,61,62,63,65,66] {
                    var problem:NSDictionary?
                    if !NSAppleScript(source:MusicBridge.script(tag))!.compileAndReturnError(&problem){throw Problem("AppleScript \(tag) \(String(describing:problem))")}
                }
                let swing=try await web.evaluateJavaScript("""
                    (()=>{
                      let maxSpeed=0,maxTilt=0,prev=dragon.status.hx;
                      for(let i=0;i<36;i++){
                        dragon.cursor(i<18 ? innerWidth:0,innerHeight,true);
                        dragon.probeStep(1/30);
                        let v=dragon.status.hx;
                        maxSpeed=Math.max(maxSpeed,Math.abs(prev-v)*30);maxTilt=Math.max(maxTilt,Math.abs(v));prev=v;
                      }
                      dragon.unfollow();return [maxSpeed,maxTilt]
                    })()
                    """) as! [Double]
                guard swing[0]<=1.051,swing[1]<0.36 else{throw Problem("指针跟随过快或过大")}
                print("PASS gaze, max horizontal rate \(swing[0]), max weight \(swing[1])")
                try checkListening()
                try checkSpeech()
                try checkUsage(output)
                try await checkVoices()
                try checkJobs()
                track(true,"微风吹过的唱片店 · 一段很长很长的曲名","小白龙和朋友们",108,nil,announce:false,album:"窗边的晚风",year:2026,number:2,total:9,duration:246)
                showRecord(force:true)
                try await snapshot("唱片卡",record!)
                guard model.playing && model.trackName.hasPrefix("微风") && tempo==108 else {throw Problem("音乐响应失败")}
                hideRecord()
                let onset=listening.next
                track(true,"暮色唱片店","桌面伙伴",152,nil,announce:false,album:"窗边的晚风")
                guard !hideThisSong,listening.next==onset else {throw Problem("换歌重置了间隔")}
                try await pose("听歌","dragon.play('idle');dragon.music(108);dragon.sample(2.8)")
                let mouth=try await web.evaluateJavaScript("dragon.status.smile") as! Double
                guard mouth<0.001 else {throw Problem("音乐触发了开口")}
                try await pose("朗读","dragon.music(0);dragon.speak(0.78);dragon.sample(.32)")
                let speaking=try await web.evaluateJavaScript("dragon.status.smile") as! Double
                guard speaking>0.5 else {throw Problem("语音未触发开口")}
                run("dragon.speak(0)")
                track(false,"","",0,nil,announce:false)
                // Aim at the actual character, then leave the floating window.
                // The user's physical cursor may happen to be over the old room.
                try await pose("起身","dragon.cursor(innerWidth*.5,innerHeight*.39,false);dragon.sample(.62)")
                guard onBody else {throw Problem("起身后角色命中失败")}
                routine(time:now,inactive:31)
                guard selected==1 else{throw Problem("鼠标还在身上就开始散步")}
                _=try await web.evaluateJavaScript("dragon.cursor(-1,-1,false);dragon.sample(0)")
                guard !onBody else{throw Problem("鼠标离开后仍在阻止散步")}
                print("PASS stand up, hover inhibits wandering, release on pointer exit")
                routine(time:now,inactive:29)
                guard selected==1 else{throw Problem("过早散步")}
                let x=panel.frame.minX
                routine(time:now,inactive:31)
                try await pose("散步","dragon.sample(1.6)")
                let dx=x-panel.frame.minX
                guard auto && dx>55 else{throw Problem("未在桌面位移 \(dx)")}
                routine(time:now,inactive:0)
                guard !auto && selected==1 else{throw Problem("未能收步")}
                try await pose("收步","dragon.sample(1.6)")
                play(4);travel(9999)
                guard turnAt>0 else{throw Problem("边缘未收步")}
                turnAt=now-1;tick()
                guard right else {throw Problem("边缘未转向")}
                let edge=panel.frame.minX
                try await pose("转向","dragon.sample(1)")
                guard panel.frame.minX>edge+20 else{throw Problem("转向后没有移动")}
                play(1)
                if !NSScreen.screens.contains(where:{$0.visibleFrame.contains(bubble.frame)}) {throw Problem("气泡越界")}
                try checkProviders()
                try await checkModelCatalog()
                openChat()
                try await snapshot("对话",chat!)
                model.input="现在几点";model.ask()
                guard model.lines.count==2 && !model.busy else{throw Problem("本机命令失败")}
                model.input="记住：我喜欢蓝色";model.ask()
                guard model.options.memory=="我喜欢蓝色" else{throw Problem("记忆未保存")}
                guard Companion.split("[挥手] 测试").0=="wave" else{throw Problem("表情解析失败")}
                try await snapshot("消息",chat!)
                model.settings=true
                // Isolated demonstration data, never written to the user's ledger.
                usage.record(TokenUsage(input:14200,output:1050,cached:4800),role:role.rawValue,price:model.options.price,kind:.chat)
                usage.record(TokenUsage(input:200,output:8,estimated:true),role:role.rawValue,price:model.options.price,kind:.test)
                chat!.setContentSize(NSSize(width:428,height:810))
                chat!.orderFrontRegardless()
                try await snapshot("设置",chat!)
                chat!.setContentSize(NSSize(width:428,height:660))
                model.settingsPage=1
                try await snapshot("语音配音",chat!)
                let previousEngine=model.options.tts
                model.options.tts="cosy"
                try await snapshot("百炼配音",chat!)
                model.options.tts=previousEngine
                model.settingsPage=0
                model.options.services.append(Service.templates[2])
                model.options.selected=Service.templates[2].id
                try await snapshot("添加接口",chat!)
                model.options.selected="codex"
                try await snapshot("本机登录",chat!)
                try await snapshot("气泡",bubble)
                let fixture=NSImage(size:NSSize(width:800,height:200))
                fixture.lockFocus();NSColor.white.setFill();NSRect(x:0,y:0,width:800,height:200).fill()
                ("Build succeeded" as NSString).draw(at:NSPoint(x:55,y:82),withAttributes:[.font:NSFont.systemFont(ofSize:58),.foregroundColor:NSColor.black])
                fixture.unlockFocus()
                let check=try await Scene.detect(fixture.cgImage(forProposedRect:nil,context:nil,hints:nil)!)
                guard check?.gesture=="wing",Scene.match("编译失败")?.0=="horn" else{throw Problem("本机识别失败")}
                let testRect=CGRect(x:0.13,y:0.7,width:0.42,height:0.08)
                func classify(_ text:String)->Scene.Event?{
                    Scene.event([(text,testRect)],bounds:CGRect(x:0,y:0,width:1000,height:600))
                }
                let denied=["付款失败 编译失败","Build failed · password","正在共享屏幕 Error:","验证码 123456 发生错误"]
                guard classify("日常文档")==nil,check?.box==nil,
                      denied.allSatisfy({classify($0)?.gesture==""}),
                      Scene.skip("com.tencent.xinWeChat"),!Scene.skip("com.apple.dt.Xcode"),
                      let error=classify("Build failed 10:12"),let crop=error.box,crop.maxY<200,crop.width<500,
                      error.fingerprint==classify("BUILD FAILED 11:43")?.fingerprint else{throw Problem("看屏筛选或裁切失败")}
                print("PASS local foreground filter, denied apps and sensitive text, crop and semantic deduplication")
                try await checkGuests()
                let liveX=panel.frame.minX
                play(4)
                panel.alphaValue=0.01
                run("dragon.resumeLive()")
                try await Task.sleep(nanoseconds:1_850_000_000)
                let liveDelta=panel.frame.minX-liveX
                guard liveDelta>25 else {throw Problem("实时位移不够，实际 \(liveDelta)pt")}
                print("PASS real-time WKWebView -> NSPanel \(liveDelta) pt")
                print("PASS 9 touch zones + mirror + palm, native idle travel \(dx) pt, stop, turn, music scripts & notification state, local commands, chat, Vision OCR")
                exit(0)
            }catch{stop(String(describing:error))}
        }
    }
    func checkMirror() async throws {
        let valid=try await web.evaluateJavaScript("""
          (()=>{
            const d=dragon,k=innerHeight*.828/1402;
            d.play('idle');d.room({kind:'none'});d.rest(false,false);d.music(0);d.unfollow();d.direction(false);d.sample(1.5);
            const [u,v]=d.status.points.eyeR,x=innerWidth*.5075+(u-561)*k,y=innerHeight*.564+(v-701)*k;
            if(d.pickAt(x,y)!=='cheek')return '正向眼睛未命中';
            d.direction(true);
            if(d.pickAt(innerWidth-x,y)!=='cheek')return '镜像眼睛未命中';
            d.tap(innerWidth-x,y);d.probeStep(.1);
            const {wink,blink}=d.status;
            const before=d.status.points.hips[0];
            d.cursor(innerWidth,.4*innerHeight,true);d.carry(true,1);d.probeStep(.18);
            const pull=d.status.points.hips[0]-before;
            d.probeStep(.72);
            const gaze=d.status.hx;
            d.carry(false,0);d.unfollow();d.probeStep(.7);
            d.room({kind:'listen'});d.sample(1.2);
            const seated=!d.status.gait.right && d.status.seated===1;
            d.room({kind:'none'});d.sample(.6);
            const restored=d.status.gait.right;
            d.direction(false);
            return wink===1 && blink<.001 && gaze<0 && pull<0 && seated && restored?'OK':JSON.stringify({wink,blink,gaze,pull,seated,restored});
          })()
          """) as! String
        guard valid=="OK" else {throw Problem(role.name+" 镜像检查失败 "+valid)}
        print("PASS",role.name,"mirrored eye tap, wink, gaze, pull and desk reset")
    }
    func checkGuests() async throws{
        restoreTeam()
        guard roster.allSatisfy({$0.scale==0 && $0.panel.frame.size==NSSize(width:290,height:290)}) else{
            throw Problem("启动时未统一使用小号")
        }
        print("PASS small startup size on all four panels (290 × 290 pt)")
        showContacts()
        chat!.setContentSize(NSSize(width:428,height:750))
        try await snapshot("通讯录",chat!)
        chat!.orderOut(nil)
        for _ in 0..<100 where !companions.values.allSatisfy(\.ready) {
            try await Task.sleep(nanoseconds:70_000_000)
        }
        for role in Persona.guests {
            guard let guest=companions[role],guest.ready,guest.model.options.current.name==role.platform,
                guest.model.root != model.root,guest.model.lines.isEmpty,guest.model.options.memory.isEmpty
                else{throw Problem("伙伴加载或配置隔离失败")}
            guest.output=output
            try await guest.pose(role.name,"dragon.sample(.82)")
            let zones=try await guest.web.evaluateJavaScript("""
            (()=>{
              const k=innerHeight*.828/1402, seen=new Set();
              for(let x=175;x<924;x+=32)for(let y=80;y<1340;y+=33){
                const z=dragon.pickAt(innerWidth*.5075+(x-561)*k,innerHeight*.564+(y-701)*k);
                if(z)seen.add(z);
              }
              return Array.from(seen)
            })()
            """) as! [String]
            let required:Set<String>=["head","horn","cheek","hand","body","charm","shoe","tail"]
            guard required.isSubset(of:zones) else{throw Problem(role.name+"触碰缺失 "+required.subtracting(zones).joined(separator:","))}
            guard zones.contains("wing") == (role == .deepseek) else{throw Problem("肩部或鲸鳍响应错误")}
            print("PASS",role.name,zones)
            try await guest.pose(role.name+"·挥手","dragon.react('wave');dragon.sample(1.35)")
            _=try await guest.web.evaluateJavaScript("dragon.probeStep(2.4)")
            guest.play(4)
            try await guest.pose(role.name+"·散步","dragon.sample(1.45)")
            guest.play(1)
            guest.openChat()
            try await snapshot(role.name+"·对话",chat!)
            guest.model.input="记住："+role.name;guest.model.ask()
            guard guest.model.options.memory==role.name,model.options.memory=="我喜欢蓝色" else{throw Problem("伙伴记忆串用")}

        }
        // Exercise each built-in avatar, including a paused record and the
        // return from a wave, before checking the three-person handoff.
        for pet in roster {
            chooseScene(.listen,person:pet)
            try await pet.pose(pet.role.name+"·托腮","dragon.music(0);dragon.sample(1.8)")
            let hands=try await pet.web.evaluateJavaScript("""
            (()=>{
              const d=dragon, p=d.status.points;
              const hits=['handR','handL'].map(key=>{
                const [x,y]=p[key],k=innerHeight*.76/1402;
                return d.pickAt(innerWidth*.5215+(x-561)*k,innerHeight*.5115+(y-701)*k);
              });
              return d.status.hands.concat(hits);
            })()
            """) as? [String]
            guard hands==["listen","listen","hand","hand"] else{throw Problem(pet.role.name+"听歌手型或触碰异常")}
            try await pet.pose(pet.role.name+"·听歌挥手","dragon.react('wave');dragon.sample(1.2)")
            _=try await pet.web.evaluateJavaScript("dragon.probeStep(2.8)")
            chooseScene(.work,person:pet)
            try await pet.pose(pet.role.name+"·按键","dragon.sample(1.3)")
            guard try await pet.web.evaluateJavaScript("dragon.status.hands") as? [String]==["keys","keys"] else{throw Problem(pet.role.name+"办公手型异常")}
        }
        chooseScene(.none)
        setVisible(companions[.claude]!,false)
        try await checkDeskHandoff()
        try await checkWorkstations()
        setVisible(companions[.claude]!,true)
        if CommandLine.arguments.count>3 {try await checkPack(URL(fileURLWithPath:CommandLine.arguments[3]))}
        for pet in [self]+Array(companions.values) {try await pet.checkMirror()}
        for member in companions.values {member.dispose()}
        companions.removeAll()
        print("PASS 4 rigs, independent API profiles, chat and preference memory")
    }
    func checkDeskHandoff() async throws {
        let gem=companions[.gemini]!,sea=companions[.deepseek]!
        for mask in 0..<(1 << Persona.allCases.count) {
            let available=Persona.allCases.enumerated().filter{(1 << $0.offset) & mask != 0}.map(\.element)
            for music in [true,false] {for work in [true,false] {for main in [Desk.work,.listen,.none] {
                let jobs=DeskPlan.make(available:available,work:work ? [.codex]:[],owners:[:],music:music,preferred:main,lead:available.last).scenes
                let size=min(available.count,(music ? 1:0)+(work ? 1:0))
                guard jobs.count==size,Set(jobs.values).count==size,jobs.keys.allSatisfy(available.contains) else{throw Problem("重复分工")}
                if work && music,let first=available.last {
                    guard jobs[first]==(main == .listen ? .listen:.work) else{throw Problem("个人优先场景分配错误")}
                }
            }}}
        }
        print("PASS 192 assignment combinations")
        showContacts()
        model.busy=true
        track(true,"暮色唱片店","桌面伙伴",106,nil,announce:false,album:"窗边的晚风",year:2026,number:2,total:8,duration:245)
        guard assignedWork===self,assignedMusic===gem,sea.desk == .none,!needsMusicCard,!needsDutyCard else{throw Problem("三人分工失败")}
        let roomBounds=[self,gem].map{$0.panel.frame.insetBy(dx:$0.panel.frame.width*0.022,dy:16)}
        let idleBounds=sea.panel.frame.insetBy(dx:sea.panel.frame.width*0.225,dy:20)
        guard !roomBounds[0].intersects(roomBounds[1]),!roomBounds.contains(where:idleBounds.intersects) else{throw Problem("多人场景遮挡")}
        let turns=exchangeLines(crew:roster)
        guard turns.map({$0.0.role})==[.dragon,.gemini,.deepseek] else{throw Problem("分工对话错误")}
        for (pet,line) in turns {
            pet.say(line)
            try await snapshot(pet.role.name+"·接话",pet.bubble)
        }
        try await snapshot("通讯录·分工",chat!)
        try await pose("办公桌","dragon.sample(2.03)")
        try await gem.pose("小基米·听音室","dragon.sample(1.7)")
        let officeHits=try await web.evaluateJavaScript("['170,455','850,704','912,294'].map(v=>dragon.probeHit(...v.split(',').map(Number)))") as! [String]
        let deckHits=try await gem.web.evaluateJavaScript("['190,460','818,410','696,706','780,706','865,706'].map(v=>dragon.probeHit(...v.split(',').map(Number)))") as! [String]
        guard officeHits==["station","listen","close"],deckHits==["toggle","info","prev","toggle","next"] else{throw Problem("场景按钮命中偏移")}
        print("PASS monitor, swap, close, vinyl, sleeve and three media controls")
        try await pose("办公桌·抬手","dragon.react('wave');dragon.sample(1.1)")
        _=try await web.evaluateJavaScript("dragon.probeStep(2.6)")
        setVisible(self,false)
        guard assignedWork===gem,assignedMusic===sea else{throw Problem("主角收起未交接")}
        try await sea.pose("小肥鱼·听音室","dragon.sample(2.13)")
        try await gem.pose("小基米·办公桌","dragon.sample(1.8)")
        setVisible(gem,false)
        guard assignedWork===sea,needsMusicCard,!needsDutyCard,let record else{throw Problem("单人遗漏音乐")}
        try await sea.pose("小肥鱼·办公桌","dragon.sample(1.9)")
        try await sea.pose("小肥鱼·办公桌挥手","dragon.react('wave');dragon.sample(1.21)")
        _=try await sea.web.evaluateJavaScript("dragon.probeStep(2.5)")
        guard let desktop=sea.panel.screen?.visibleFrame,desktop.contains(record.frame) else{throw Problem("音乐小窗越界")}
        try await snapshot("单人·音乐小窗",record)
        gem.openChat(true)
        try await snapshot("收起后·伙伴设置",chat!)
        chooseScene(.listen,person:sea)
        guard assignedMusic===sea,needsDutyCard,!needsMusicCard,let dutyWindow else{throw Problem("单人遗漏任务")}
        guard desktop.contains(dutyWindow.frame) else{throw Problem("任务小窗越界")}
        try await snapshot("单人·任务小窗",dutyWindow)
        let testCover=NSImage(size:NSSize(width:360,height:360),flipped:false){rect in
            NSColor(calibratedRed:0.92,green:0.84,blue:0.68,alpha:1).setFill();rect.fill()
            Persona.gemini.image.draw(in:NSRect(x:30,y:-65,width:300,height:375));return true
        }
        track(true,"测试专辑 · 「初见」","桌面伙伴",102,testCover,announce:false,album:"星空",year:2026,number:5,total:8,duration:187)
        try await Task.sleep(nanoseconds:150_000_000)
        guard artURL.hasPrefix("data:image/jpeg;base64,"),model.trackYear==2026,model.trackDuration==187 else{throw Problem("专辑封面传递失败")}
        try await sea.pose("小肥鱼·切换封面","dragon.sample(1.4)")
        setVisible(gem,true)
        chooseScene(.listen,person:gem)
        try await Task.sleep(nanoseconds:200_000_000)
        try await gem.pose("小基米·专辑","dragon.sample(1.7)")
        guard try await gem.web.evaluateJavaScript("dragon.status.cover") as? Bool == true else{throw Problem("真实封面未载入")}
        track(true,"下一张","桌面伙伴",92,nil,announce:false,album:"无封面")
        try await gem.pose("小基米·无封面","dragon.sample(.42)")
        guard try await gem.web.evaluateJavaScript("dragon.status.cover") as? Bool == false,artURL.isEmpty else{throw Problem("无封面时仍显示旧封面")}
        try gem.checkDrag()
        try sea.checkDrag()
        chooseScene(.listen,person:sea)
        setVisible(gem,false)
        print("PASS artwork, metadata, real cover → missing artwork, silent listening and office drag")
        permissionUntil=now+9;coordinate()
        guard model.needsReview,assignedMusic===sea else{throw Problem("待确认任务覆盖音乐")}
        try await snapshot("单人·待确认",dutyWindow)
        permissionUntil=0
        chooseScene(.work,person:sea)
        guard needsMusicCard,!needsDutyCard,model.playing,model.jobsRunning==1 else{throw Problem("交换主场景中断任务")}
        setVisible(sea,false)
        guard assignedMusic==nil,assignedWork==nil,!needsMusicCard,!needsDutyCard else{throw Problem("全收起仍有小窗")}
        gem.openChat()
        guard directory.contact == .gemini,!gem.onDesktop else{throw Problem("隐藏后无法聊天")}
        chooseScene(.none)
        for member in roster where member.role != .claude {setVisible(member,true)}
        guard assignedWork===self,assignedMusic===gem else{throw Problem("恢复自动分工失败")}
        model.busy=false;coordinate()
        guard assignedWork==nil,assignedMusic===self,!needsDutyCard else{throw Problem("任务结束未收起")}
        track(false,"","",0,nil,announce:false)
        guard lastAssignment.isEmpty,!needsMusicCard,!needsDutyCard else{throw Problem("播放结束场景残留")}
        print("PASS 3 → 2 → 1 (both main views, both minipanels, review) → 0 (hidden chat) → 3, stop and return")
    }
    func checkDrag() throws{
        let original=panel.frame.origin,when=lastAside,view=bubble.contentView
        func mouse(_ type:NSEvent.EventType)->NSEvent{
            NSEvent.mouseEvent(with:type,location:NSPoint(x:70,y:100),modifierFlags:[],timestamp:now,windowNumber:panel.windowNumber,context:nil,eventNumber:1,clickCount:1,pressure:1)!
        }
        surface.mouseDown(with:mouse(.leftMouseDown))
        surface.anchor.x-=16
        surface.mouseDragged(with:mouse(.leftMouseDragged))
        surface.mouseUp(with:mouse(.leftMouseUp))
        guard surface.carried,!surface.dragging else{throw Problem("拖动事件丢失")}
        if desk == .none {
            guard lastAside>when,bubble.contentView !== view else{throw Problem("自由活动落地反馈丢失")}
        }else{
            guard surface.movingRoom,lastAside==when,bubble.contentView===view else{throw Problem("拖房间时说了落地台词")}
        }
        panel.setFrameOrigin(original);keepVisible()
    }
    func checkWorkstations() async throws{
        let gem=companions[.gemini]!,sea=companions[.deepseek]!
        guard gem.model.station == .antigravity,model.station == .codex,sea.model.station==nil else{throw Problem("工作站绑定错误")}
        try checkDrag()
        let installed=NSWorkspace.shared
        for station in [Workstation.codex,.antigravity] {
            print("LOCAL",station.name,installed.urlForApplication(withBundleIdentifier:station.id) != nil ? "installed":"not installed",
                  NSRunningApplication.runningApplications(withBundleIdentifier:station.id).isEmpty ? "closed":"running")
        }
        readStations()
        // Default behavior: merely having AI tools open with no active task must NOT open desks.
        model.openApps=[Workstation.codex.id,Workstation.antigravity.id];model.busy=false;coordinate()
        guard assignedWork==nil,gem.model.deskApp==nil else{throw Problem("无任务时默认弹出了办公桌")}
        // Enabling always-on toggle opens desk whenever the tool is running.
        gem.model.options.onlyTasks=false
        model.openApps=[Workstation.antigravity.id];coordinate()
        guard assignedWork===gem,gem.model.deskApp == .antigravity else{throw Problem("开启常驻后 Antigravity 分配错误")}
        model.openApps.insert(Workstation.codex.id)
        model.busy=true
        track(true,"远方的灯","纸飞机社",98,nil,announce:false)
        guard model.deskApp == .codex,gem.model.deskApp == .antigravity,assignedMusic===sea else{throw Problem("两个工作站加音乐分配错误")}
        try await pose("双工作站·小白龙","dragon.sample(2.0)")
        try await gem.pose("双工作站·小基米","dragon.sample(2.0)")
        try await sea.pose("双工作站·小肥鱼","dragon.sample(2.0)")
        guard try await gem.web.evaluateJavaScript("dragon.status.station") as? String=="Antigravity" else{throw Problem("工作站名没有传给播放器")}
        showContacts();try await snapshot("双工作站·通讯录",chat!)
        setVisible(sea,false);setVisible(gem,false)
        guard needsMusicCard,needsDutyCard,model.overflow == [.antigravity],let dutyWindow,let record,
              !dutyWindow.frame.intersects(record.frame.insetBy(dx:12,dy:12)) else{throw Problem("单人双工作站与歌曲小窗错误")}
        try await snapshot("双工作站·小窗",dutyWindow)
        setVisible(gem,true);setVisible(sea,true)
        roomAction("close",from:gem)
        guard gem.model.deskApp == nil,model.deskApp == .codex else{throw Problem("收起一个工作站影响其他伙伴")}
        model.openApps.removeAll();model.busy=false;track(false,"","",0,nil,announce:false);gem.model.options.onlyTasks=nil
        guard lastAssignment.isEmpty else{throw Problem("任务结束工作站残留")}
        let other=Workstation(id:"example.local",name:"自选应用")
        sea.model.options.station=other;sea.model.options.onlyTasks=false;model.openApps=[other.id];coordinate()
        guard assignedWork===sea,sea.model.deskApp==other else{throw Problem("自选工作站无法联动")}
        sea.model.options.station=nil;sea.model.options.onlyTasks=nil;model.openApps.removeAll();coordinate()
        print("PASS default tasks-only desk (idle apps stay free), always-on toggle, 2 workstations + music, custom binding, exit")
    }
    func checkPack(_ source:URL) async throws{
        let role=Persona(pack:try CharacterPack(url:source))
        let saved=packsFolder.appendingPathComponent(role.card.id+".zip")
        try register(role)
        let guest=companions[role]!
        for _ in 0..<120 where !guest.ready {try await Task.sleep(nanoseconds:60_000_000)}
        guard guest.ready,guest.onDesktop,guest.model.root != model.root,guest.model.options.current.scope != model.options.current.scope else{throw Problem("角色导入失败")}
        let crew=roster
        for event in CharacterCard.events {
            let lines=crew.filter{!$0.role.imported}.map{$0.role.card.lines[event]![0]}
            guard Set(lines).count==4 else{throw Problem("角色示例台词重复 "+event)}
        }
        guest.output=output
        guest.model.input="记住：角色隔离";guest.model.ask()
        guard guest.model.options.memory=="角色隔离",model.options.memory=="我喜欢蓝色" else{throw Problem("新角色与旧角色记忆串用")}
        chat!.setContentSize(NSSize(width:428,height:830))
        showContacts();try await snapshot("导入角色",chat!)
        guest.openChat();try await snapshot("导入角色·聊天",chat!)
        for mode in ["idle","walk","run","fly","wave"] {
            try await guest.pose("角色包·"+mode,"dragon.play('"+mode+"');dragon.sample(1.46)")
        }
        for (scene,name) in [(Desk.work,"办公桌"),(.listen,"听音室")] {
            chooseScene(scene,person:guest)
            try await guest.pose("角色包·"+name,"dragon.sample(2.34)")
            try guest.checkDrag()
        }
        chooseScene(.none)
        let exported=output.appendingPathComponent("export.zip")
        try guest.role.pack.archive.write(to:exported)
        guard try Data(contentsOf:saved)==Data(contentsOf:exported),try Data(contentsOf:source)==Data(contentsOf:saved) else{throw Problem("导出混入本地数据")}
        var duplicate=false
        do {try register(role)} catch is Problem {duplicate=true}
        guard duplicate else{throw Problem("重复导入未拒绝")}
        detach(role)
        restorePacks();restoreTeam()
        guard let restored=companions[role],restored.role.pack.archive==role.pack.archive,!restored.onDesktop else{throw Problem("重载角色失败")}
        for _ in 0..<120 where !restored.ready {try await Task.sleep(nanoseconds:60_000_000)}
        guard restored.ready else{throw Problem("重载后未就绪")}
        setVisible(restored,true);detach(role)
        try FileManager.default.removeItem(at:saved)
        try FileManager.default.removeItem(at:exported)
        guard roster.count==4 else{throw Problem("移除角色后列表异常")}
        print("PASS 5th role, all personal lines, import, duplicate refusal, travel, chat isolation, both desks, byte-identical export, reload and remove")
    }
    func checkJobs() throws{
        let task=CodexTurn(thread:"1",turn:"A",state:"inProgress",end:0)
        let done=CodexTurn(thread:"1",turn:"A",state:"completed",end:10)
        let second=CodexTurn(thread:"2",turn:"B",state:"inProgress",end:0)
        guard JobMonitor.completed(from:[],to:[done]).isEmpty,
              JobMonitor.completed(from:[second],to:[second,done],since:9)==[done],
              JobMonitor.completed(from:[task,second],to:[second,done])==[done],
              JobMonitor.completed(from:[second,done],to:[done]).isEmpty else{throw Problem("任务状态误报")}
        print("PASS Codex active -> completed, no old or repeated notifications")
    }
    func pose(_ name:String,_ code:String) async throws{
        let base64=try await web.evaluateJavaScript(code) as! String
        try Data(base64Encoded:base64)!.write(to:output.appendingPathComponent(name+".png"))
    }
    func snapshot(_ name:String,_ window:NSWindow) async throws{
        let v=window.contentView!
        try await Task.sleep(nanoseconds:180_000_000)
        v.layoutSubtreeIfNeeded();v.displayIfNeeded()
        let bitmap=v.bitmapImageRepForCachingDisplay(in:v.bounds)!
        v.cacheDisplay(in:v.bounds,to:bitmap)
        try bitmap.representation(using:.png,properties:[:])!.write(to:output.appendingPathComponent(name+".png"))
    }
}

private func checkProviders() throws {
    let responses:[Wire:(String,String,String)]=[
        .chat:("/chat/completions","Authorization",#"{"choices":[{"message":{"content":"ok"}}]}"#),
        .responses:("/responses","Authorization",#"{"output":[{"content":[{"type":"output_text","text":"ok"}]}]}"#),
        .gemini:(":generateContent","x-goog-api-key",#"{"candidates":[{"content":{"parts":[{"thought":true,"text":"private"},{"text":"ok"}]}}]}"#),
        .anthropic:("/messages","x-api-key",#"{"content":[{"type":"text","text":"ok"}]}"#)
    ]
    for var service in Service.templates {
        if service.root.isEmpty {service.root="https://example.org/v1"}
        if service.model.isEmpty {service.model="test-model"}
        let (path,field,raw)=responses[service.wire]!
        for img in [nil,Data("picture".utf8)] {
            let r=try service.request("Hello",img,"test_key",system:"SYS_RULE")
            let body=String(decoding:r.httpBody!,as:UTF8.self)
            guard r.url!.absoluteString.hasSuffix(path),r.url!.scheme=="https",
                  r.value(forHTTPHeaderField:field)?.contains("test_key")==true,
                  !body.contains("test_key"),body.contains("Hello"),body.contains("SYS_RULE"),
                  body.contains("cGljdHVyZQ==")==(img != nil),
                  try service.parse(JSONSerialization.jsonObject(with:Data(raw.utf8)) as! [String:Any])=="ok" else{throw Problem("接口检查失败 \(service.name)")}
        }
    }
    var alt=Service.standard;alt.root="https://example.org/v1"
    guard !alt.canUseDefaultKey,alt.scope != Service.standard.scope else{throw Problem("密钥隔离失败")}
    print("PASS \(Service.templates.count) API templates, 4 wire formats, text + image")
}

private func checkListening() throws {
    var spans=[Double](),rests=[Double]()
    for _ in 0..<256 {
        var v=Listening()
        guard v.update(at:0,playing:true,available:true,bpm:100)==0,(3...12).contains(v.next) else {throw Problem("播放时立即起跳")}
        let at=v.next
        guard v.update(at:at,playing:true,available:true,bpm:108)==108 else {throw Problem("未按时起拍")}
        let end=v.finish
        spans.append(end-at)
        guard v.update(at:at+2,playing:true,available:true,bpm:160)==160,v.finish==end else{throw Problem("换拍导致循环重启")}
        guard v.update(at:end,playing:true,available:true,bpm:100)==0 else {throw Problem("听歌未停止")}
        let next=v.next
        rests.append(next-end)
        guard v.update(at:end+10,playing:true,available:true,bpm:96)==0,v.next==next,
              v.update(at:next,playing:true,available:true,bpm:0)==96 else{throw Problem("休息期间误触发")}
        guard v.update(at:next+3,playing:true,available:false,bpm:108)==0,
              v.update(at:next+4,playing:true,available:true,bpm:108)==0 else{throw Problem("互动未中断")}
        let again=v.next
        guard v.update(at:again,playing:true,available:true,bpm:100)==100,
              v.update(at:again+2,playing:false,available:true,bpm:100)==0,
              v.update(at:again+3,playing:true,available:true,bpm:100)==0 else {throw Problem("暂停后重新起跳")}
    }
    guard spans.allSatisfy({(18...35).contains($0)}),rests.allSatisfy({(60...150).contains($0)}),
          Set(spans).count>1,Set(rests).count>1 else{throw Problem("听歌随机间隔超出范围")}
    print("PASS 256 listening cycles, 18–35 s of motion and 60–150 s at rest, tempo changes, pause and interruption")
}

private func checkSpeech() throws {
    guard DragonSpeech.addressed("旁边的声音") == nil,DragonSpeech.addressed("小白龙，打开音乐")=="打开音乐",DragonSpeech.addressed("小白龙。") == "",
          DragonSpeech.addressed("前面的话 小 白 龙，今天星期几？")=="今天星期几",
          DragonSpeech.addressed("小白龙之前的话小白龍，关闭语音。")=="关闭语音" else{throw Problem("唤醒词边界错误")}
    var o=Options()
    guard try DragonSpeech.request("语音测试",o,"test-only").url?.host=="dashscope.aliyuncs.com" else{throw Problem("百炼公共地址错误")}
    o.workspace="ws-test"
    let request=try DragonSpeech.request("语音测试",o,"test-only")
    let body=try JSONSerialization.jsonObject(with:request.httpBody!) as! [String:Any]
    let input=body["input"] as! [String:Any]
    guard request.url?.host=="ws-test.cn-beijing.maas.aliyuncs.com",input["voice"] as? String=="longze_v2",
        body["model"] as? String=="cosyvoice-v2",input["format"] as? String=="wav",
        request.value(forHTTPHeaderField:"Authorization")=="Bearer test-only" else{throw Problem("语音合成请求错误")}
    print("PASS wake phrase, pre-wake text exclusion, latest wake command, CosyVoice request structure (offline)")
}

@MainActor private func checkUsage(_ dir:URL) throws {
    let rows:[([String:Any],TokenUsage)]=[
        (["usage":["prompt_tokens":120,"completion_tokens":30,"prompt_tokens_details":["cached_tokens":20]] as [String:Any]],TokenUsage(input:100,output:30,cached:20)),
        (["usage":["input_tokens":120,"output_tokens":30,"input_tokens_details":["cached_tokens":20]] as [String:Any]],TokenUsage(input:100,output:30,cached:20)),
        (["usage":["input_tokens":90,"output_tokens":30,"cache_read_input_tokens":20,"cache_creation_input_tokens":10]],TokenUsage(input:100,output:30,cached:20)),
        (["usageMetadata":["promptTokenCount":120,"candidatesTokenCount":25,"thoughtsTokenCount":5,"cachedContentTokenCount":20]],TokenUsage(input:100,output:30,cached:20)),
        ([:],TokenUsage(input:1027,output:2,estimated:true))
    ]
    for (json,expected) in rows {
        let body=try JSONSerialization.jsonObject(with:JSONSerialization.data(withJSONObject:json)) as! [String:Any]
        guard TokenUsage.read(body,prompt:"你好OK",answer:"收到",image:true)==expected else{throw Problem("Token 统计错误")}
    }
    let price=TokenPrice(input:2,output:8,cached:1)
    guard abs(price.cost(rows[0].1)-0.00046)<1e-10,TokenPrice.reference("openai/gpt-4o-mini-2024")?.input==1.08,
          TokenPrice.reference("gpt-4o")?.input==18,TokenPrice.reference("kimi-k3.1-pro")?.input==13,
          TokenPrice.reference("MiniMax-M4")?.output==20,TokenPrice.reference("grok-4.7")?.input==14.4,
          TokenPrice.reference("mistral-small-latest")?.input==1.08,TokenPrice.reference("openrouter/free")?.input==0,
          TokenPrice.reference("deepseek/deepseek-r1:free")?.output==0 else{throw Problem("缓存扣减或单价前缀错误")}
    let url=dir.appendingPathComponent(UUID().uuidString)
    defer{try? FileManager.default.removeItem(at:url)}
    let l=UsageLedger(file:url)
    l.record(rows[0].1,role:"dragon",price:price,kind:.chat,now:Date().addingTimeInterval(-90000))
    l.record(rows[4].1,role:"dragon",price:price,kind:.test)
    l.record(rows[2].1,role:"gemini",price:price,kind:.screen)
    guard l.totals("dragon").map(\.tokens)==[150,1029,1179,1179],l.totals(nil).last?.estimates==1,
          UsageLedger(file:url).totals(nil).map(\.tokens)==[150,1179,0,1329] else{throw Problem("统计区间或角色汇总错误")}
    l.clearConversation("dragon");l.reset("gemini")
    guard l.totals(nil).map(\.tokens)==[0,1029,1179,1179] else{throw Problem("用量重置范围错误")}
    print("PASS 4 usage formats, cache pricing, image estimates, role/day/launch/conversation, persistence and reset")
}

extension Dragon {
    func checkVoices() async throws {
        let old=model.options
        defer{model.options=old;voice.stop()}
        var o=Options()
        for role in ["dragon","gemini","deepseek","claude","paper-crane"] {
            let (_,engine)=try await DragonSpeech.audio("你好",o,role){_,voice in
                guard voice=="zh-CN-YunxiaNeural" else{throw Problem("默认音色错误 "+role)}
                return Data([1])
            }
            guard engine=="Edge",DragonSpeech.defaultEngine=="edge" else{throw Problem("默认语音引擎错误")}
        }
        print("PASS default Edge Yunxia for four built-in roles and a guest")
        o.tts="auto"
        o.speechRoot="https://example.org/v1";o.speechModel="tts-1";o.speechVoice="nova"
        o.speed=120;o.volume=200;o.autoRead=true;o.edgeVoice=DragonSpeech.edgeVoices.last!.0
        o.prices=[o.priceID:TokenPrice(input:1,output:2,cached:0.1)]
        let req=try DragonSpeech.speechRequest("你好",o,"test-only")
        guard req.url?.path=="/v1/audio/speech",req.value(forHTTPHeaderField:"Authorization")=="Bearer test-only",
              try JSONDecoder().decode(Options.self,from:JSONEncoder().encode(o))==o,
              DragonSpeech.speechAccount(o,"dragon") != DragonSpeech.speechAccount(o,"gemini"),
              DragonSpeech.edgeVoices.count>=5 else{throw Problem("语音配置错误")}
        let (_,fallback)=try await DragonSpeech.audio("你好",o,"dragon"){_,voice in
            if voice != nil {throw URLError(.notConnectedToInternet)}
            return Data([1])
        }
        guard fallback=="Mac" else{throw Problem("离线语音回退失败")}
        print("PASS TTS settings, isolated credentials, automatic offline fallback and OpenAI speech request")
        guard let live=ProcessInfo.processInfo.environment["PETSTUDIO_TEST_SPEECH"] else{return}
        for mode in live.split(separator:",").map(String.init) {
            model.options.tts=mode=="tts-1" ? "openai":mode
            model.options.speechModel=mode=="tts-1" ? "tts-1":"gpt-4o-mini-tts"
            model.options.speechVoice=mode=="tts-1" ? "nova":"ash"
            model.options.volume=mode=="mac" ? 105:65
            model.options.speed=110
            _=try await web.evaluateJavaScript("window.lipPeak=0;window.rawSpeak??=dragon.speak.bind(dragon);dragon.speak=v=>{window.lipPeak=Math.max(lipPeak,v);rawSpeak(v)};true")
            voice.respond("你好，我是小白龙。",preview:true)
            for _ in 0..<350 where voice.mode == .talking {try await Task.sleep(for:.milliseconds(100))}
            let peak=try await web.evaluateJavaScript("window.lipPeak") as? Double ?? 0
            guard voice.mode == .off,voice.message.isEmpty,voice.peak>0,peak>0 else{throw Problem(mode+" 实际朗读或口型失败 "+voice.message)}
            print("PASS live TTS",mode,voice.engine,"playback completed, WebKit mouth peak",peak)
        }
    }
}

extension Dragon {
    func checkModelCatalog() async throws {
        let open=Service.standard,claude=Service.templates[1],gem=Service.templates[2]
        let raw=#"{"data":[{"id":"gpt-4o"},{"id":"gpt-image-2.6-sunburst"},{"id":"tts-1"},{"id":"gpt-4o-mini-transcribe"},{"id":"text-embedding-3-large"},{"id":"vendor/vision-chat","architecture":{"output_modalities":["text"]}},{"id":"art","output_modalities":["image"]},{"id":"omni-moderation-latest"},{"id":"gpt-live-1"},{"id":"gpt-realtime"},{"id":"gpt-audio-mini"},{"id":"mistral","capabilities":{"completion_chat":false}}],"has_more":true,"last_id":"next"}"#
        let (ids,next)=try open.catalogPage(Data(raw.utf8))
        let google=#"{"models":[{"name":"models/gemini-2.5-flash","supportedGenerationMethods":["generateContent"]},{"name":"models/gemini-preview-tts","supportedGenerationMethods":["generateContent"]},{"name":"models/vector","supportedGenerationMethods":["embedContent"]}],"nextPageToken":"p2"}"#
        let (g,page)=try gem.catalogPage(Data(google.utf8))
        let a=try open.catalogRequest(key:"test",cursor:next),b=try claude.catalogRequest(key:"test",cursor:next),c=try gem.catalogRequest(key:"test",cursor:page)
        guard ids==["gpt-4o","vendor/vision-chat"],g==["gemini-2.5-flash"],
              a.url?.path=="/v1/models",a.url?.query=="after=next",a.value(forHTTPHeaderField:"Authorization")=="Bearer test",
              b.url?.query=="after_id=next",b.value(forHTTPHeaderField:"x-api-key")=="test",
              c.url?.query=="pageToken=p2",c.value(forHTTPHeaderField:"x-goog-api-key")=="test" else{throw Problem("模型目录筛选或分页错误")}
        var choices=ids+[open.model]
        if ProcessInfo.processInfo.environment["PETSTUDIO_TEST_MODELS"]=="1" {
            choices=try await open.languageModels()
            print("PASS live catalog",choices.count,"language models")
        }
        model.testModels[open.catalogID]=choices
        var o=model.options
        for id in choices {
            o.current.model=id
            let request=try o.current.request("你好",nil,"test")
            let payload=try JSONSerialization.jsonObject(with:request.httpBody!) as! [String:Any]
            guard payload["model"] as? String==id,try JSONDecoder().decode(Options.self,from:JSONEncoder().encode(o)).current.model==id else{throw Problem("所选模型未生效")}
        }
        print("PASS model catalog auth, paging, language filtering, selection, persistence and request payload")
    }
}
