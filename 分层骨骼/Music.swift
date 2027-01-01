import AppKit
import Carbon

// Only these fixed AppleScript statements can reach Music. No chat or model text is interpolated.
enum MusicBridge {
    static func script(_ tag:Int)->String {
        let cmd=[60:"previous track",61:"playpause",62:"next track",63:"",65:"play",66:"pause"][tag]!
        return """
        tell application id "com.apple.Music"
            \(cmd)
            if player state is stopped then return {"stopped", "", "", 0}
            set t to current track
            set rate to 0
            try
                set rate to bpm of t
            end try
            set albumTitle to ""
            set albumYear to 0
            set songNumber to 0
            set songCount to 0
            set secondsLong to 0
            try
                set albumTitle to album of t as string
                set albumYear to year of t
                set songNumber to track number of t
                set songCount to track count of t
                set secondsLong to round (duration of t)
            end try
            set r to {(player state as string), (name of t as string), (artist of t as string), rate, albumTitle, albumYear, songNumber, songCount, secondsLong}
            try
                if (count of artworks of t) > 0 then set end of r to raw data of artwork 1 of t
            end try
            return r
        end tell
        """
    }
}

struct Listening {
    var start:Double?
    var finish=0.0, next=0.0
    var wasPlaying=false
    var sent=0
    mutating func update(at time:Double, playing:Bool, available:Bool, bpm:Int)->Int {
        if !playing || !available {
            if start != nil {
                next=time+Double.random(in:60...150)
                start=nil
            }
            if !playing {wasPlaying=false}
            return 0
        }
        if !wasPlaying {
            wasPlaying=true
            next=max(next,time+Double.random(in:3...12))
        }
        if start != nil && time>=finish {
            start=nil
            next=time+Double.random(in:60...150)
        }
        if start==nil && time>=next {
            start=time;finish=time+Double.random(in:18...35)
        }
        return start != nil ? ((45...210).contains(bpm) ? bpm : 96) : 0
    }
}

extension Dragon {
    func refreshPlayingIfAuthorized(){
        guard !model.options.quiet,model.options.music || model.options.card != false,
              !NSRunningApplication.runningApplications(withBundleIdentifier:"com.apple.Music").isEmpty else{return}
        musicQueue.async { [weak self] in
            let target=NSAppleEventDescriptor(bundleIdentifier:"com.apple.Music")
            guard AEDeterminePermissionToAutomateTarget(target.aeDesc,typeWildCard,typeWildCard,false)==noErr else{return}
            DispatchQueue.main.async { [weak self] in self?.music(63,announce:false) }
        }
    }
    func syncBeat(){
        guard role == .dragon else {captain.syncBeat();return}
        let hearer=assignedMusic ?? roster.first{$0.onDesktop && $0.desk == .none && !$0.model.options.quiet}
        let available=hearer.map{$0.free && !$0.perched && !$0.voice.isOccupied && now-$0.previousTouch>3} ?? false
        let bpm=listening.update(at:now,playing:model.playing && model.options.music,available:available,bpm:tempo)
        for person in roster where person.ready {
            let value=person === hearer ? bpm:0
            if person.listening.sent != value {
                person.listening.sent=value
                person.run("dragon.music(\(value))")
            }
        }
    }
    static func sleeve(_ image:NSImage?)->String{
        guard let image else{return ""}
        let icon=NSImage(size:NSSize(width:300,height:300))
        icon.lockFocus()
        let d=min(image.size.width,image.size.height)
        let crop=NSRect(x:(image.size.width-d)/2,y:(image.size.height-d)/2,width:d,height:d)
        image.draw(in:NSRect(origin:.zero,size:icon.size),from:crop,operation:.sourceOver,fraction:1)
        icon.unlockFocus()
        guard let raw=icon.tiffRepresentation,let data=NSBitmapImageRep(data:raw)?.representation(using:.jpeg,properties:[.compressionFactor:0.88]) else{return ""}
        return "data:image/jpeg;base64,"+data.base64EncodedString()
    }
    func track(_ playing:Bool,_ name:String,_ artist:String,_ bpm:Int,_ art:NSImage?,announce:Bool,
               album:String="",year:Int=0,number:Int=0,total:Int=0,duration:Int=0){
        let title=[name,artist].filter{!$0.isEmpty}.joined(separator:" · ")
        let different=title != model.song || (!album.isEmpty && !model.trackAlbum.isEmpty && album != model.trackAlbum)
        let started=playing && !model.playing
        if different {hideThisSong=false;suppressed.remove(.listen)}
        if name.isEmpty && !playing {recordExplicit=false}
        model.trackName=name;model.trackArtist=artist
        model.playing=playing;model.song=title
        if different || !album.isEmpty {model.trackAlbum=album}
        if different || year>0 {model.trackYear=year}
        if different || number>0 {model.trackNumber=number}
        if different || total>0 {model.trackCount=total}
        if different || duration>0 {model.trackDuration=duration}
        if different || art != nil {model.art=art;artURL=Self.sleeve(art)}
        if different || bpm>0 {tempo=bpm}
        trackRevision+=1;coordinate()
        guard playing,model.options.music,announce,free,desk == .none,(different || started),!name.isEmpty else{return}
        if model.options.card==false && now-lastAside>12 {say("一起听《\(name)》吧。",art:art)}
    }
    func music(_ tag:Int,announce:Bool=true){
        if [63,66].contains(tag) && NSRunningApplication.runningApplications(withBundleIdentifier:"com.apple.Music").isEmpty {
            if announce {say("音乐还没打开。点播放就可以开始。")}
            return
        }
        let source=MusicBridge.script(tag)
        musicQueue.async { [weak self] in
            var failure:NSDictionary?
            let desc=NSAppleScript(source:source)!.executeAndReturnError(&failure)
            if let failure {
                let code=failure[NSAppleScript.errorNumber] as? Int ?? -1
                DispatchQueue.main.async {
                    if !announce {return}
                    let text=code == -1743 ? "请在系统设置的「隐私与安全性 → 自动化」里允许桌伴小屋控制音乐。":"音乐暂时没能响应（\(code)），请先在音乐里选一首歌。"
                    self?.say(text);self?.model.notice=text
                }
                return
            }
            let playing=desc.atIndex(1)?.stringValue=="playing",name=desc.atIndex(2)?.stringValue ?? ""
            let artist=desc.atIndex(3)?.stringValue ?? "",bpm=Int(desc.atIndex(4)?.int32Value ?? 0)
            let data=desc.numberOfItems>=10 ? desc.atIndex(10)?.data:nil
            let album=desc.atIndex(5)?.stringValue ?? ""
            let values=(6...9).map{Int(desc.atIndex($0)?.int32Value ?? 0)}
            DispatchQueue.main.async {
                guard let self else{return}
                let art=data.flatMap{NSImage(data:$0)}
                self.track(playing,name,artist,bpm,art,announce:false,album:album,year:values[0],number:values[1],total:values[2],duration:values[3])
                if announce && !name.isEmpty && self.model.options.card != false {if tag==63 || !playing {self.showRecord(force:true)}}
                else if announce {
                    self.say(name.isEmpty ? "还没选歌呢。" : (playing ? "正在播放\n":"已暂停\n")+name,art:art)
                }
            }
        }
    }
}
