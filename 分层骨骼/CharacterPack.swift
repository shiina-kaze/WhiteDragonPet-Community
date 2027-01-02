import AppKit
import ImageIO

struct CharacterCard:Decodable {
    let id,name,author,platform,version,rigProfile,identity,greeting:String
    let schema:Int
    let lines:[String:[String]]
    static let events=Set("head horn cheek hand wing tail charm body shoe repeat landing work music third meet reply walk run fly idle wave sleep park quiet remember finish review song idea picture time".split(separator:" ").map(String.init))
    func validate() throws {
        func text(_ s:String,_ limit:Int)->Bool {
            !s.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty && s.unicodeScalars.count<=limit && s.rangeOfCharacter(from:.controlCharacters)==nil
        }
        guard schema==1, id.wholeMatch(of:#/[a-z][a-z0-9-]{2,39}/#) != nil,
              version.wholeMatch(of:#/[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}/#) != nil,
              ["dragon","gemini","deepseek"].contains(rigProfile), text(name,24),text(author,48),
              text(platform,24),text(identity,600),text(greeting,160),
              Set(lines.keys)==Self.events else {throw Problem("角色资料或台词字段不符合第 1 版规范。")}
        for (event,list) in lines {
            guard (1...12).contains(list.count),list.allSatisfy({text($0,120) && (event != "time" || $0.contains("{time}")) && (event != "meet" || $0.contains("{name}"))}) else{throw Problem("请检查台词 "+event)}
        }
    }
}

struct CharacterPack {
    typealias Object=[String:Any]
    let card:CharacterCard
    let portrait:NSImage
    let archive:Data
    let payload:String
    static let limit=32*1024*1024
    static let contract=try! JSONSerialization.jsonObject(with:Data(contentsOf:Bundle.main.url(forResource:"contract",withExtension:"json")!)) as! Object
    static let parts=Set((contract["layers"] as! [Object]).map{$0["id"] as! String})
    static let entries=Set(parts.map{"parts/"+$0+".png"}).union(["manifest.json","rig.json","skeleton.json","avatar.png","room.png","props.png"])

    private static func read(_ data:Data) throws -> [String:Data] {
        let problem=Problem("角色 ZIP 损坏、文件不全或含有未允许的文件。请用制作工具重新打包。")
        guard data.count>0,data.count<=limit,let a=archive_read_new() else{throw problem}
        defer {archive_read_free(a)}
        return try data.withUnsafeBytes { bytes in
            guard archive_read_support_format_zip(a)==0,archive_read_open_memory(a,bytes.baseAddress,bytes.count)==0 else{throw problem}
            var files=[String:Data](),total=0,entry:OpaquePointer?
            while true {
                let result=archive_read_next_header(a,&entry)
                if result==1 {break}
                guard result==0,let e=entry,archive_entry_filetype(e)==0o100000,
                      archive_entry_symlink(e)==nil,archive_entry_hardlink(e)==nil,
                      let path=archive_entry_pathname(e),let key=String(validatingUTF8:path),
                      (entries.contains(key) || key=="forearm.png"),files[key]==nil else{throw problem}
                let size=Int(archive_entry_size(e))
                guard size>0,size<=(key.hasSuffix(".png") ? 8*1024*1024:256*1024),total+size<=limit else{throw problem}
                var file=Data(count:size+1)
                try file.withUnsafeMutableBytes { buffer in
                    var n=0
                    while n<=size {
                        let read=archive_read_data(a,buffer.baseAddress!.advanced(by:n),size+1-n)
                        guard read>=0 else{throw problem}
                        if read==0 {break}
                        n+=read
                    }
                    guard n==size else{throw problem}
                }
                file.removeLast();files[key]=file;total+=size
            }
            guard entries.isSubset(of:files.keys) else{throw problem}
            return files
        }
    }

    init(url:URL) throws {
        guard let length=try url.resourceValues(forKeys:[.fileSizeKey]).fileSize,length<=Self.limit else{throw Problem("角色包大小上限为 32 MiB。")}
        let data=try Data(contentsOf:url)
        let files=try Self.read(data)
        let invalid=Problem("图层、网格或骨架与角色模板不符。请使用 Skill 检查工程。")
        func object(_ name:String)throws->Object{
            guard let value=try JSONSerialization.jsonObject(with:files[name]!) as? Object else{throw invalid}
            return value
        }
        func png(_ key:String,_ w:Int,_ h:Int)throws->CGImage {
            guard let src=CGImageSourceCreateWithData(files[key]! as CFData,nil),
                CGImageSourceGetType(src) as String?=="public.png",CGImageSourceGetCount(src)==1,
                let props=CGImageSourceCopyPropertiesAtIndex(src,0,nil) as? [String:Any],
                props[kCGImagePropertyPixelWidth as String] as? Int==w,props[kCGImagePropertyPixelHeight as String] as? Int==h,
                let image=CGImageSourceCreateImageAtIndex(src,0,[kCGImageSourceShouldCacheImmediately:true] as CFDictionary),
                CGImageSourceGetStatusAtIndex(src,0) == .statusComplete else{throw Problem("请检查 PNG 图像 "+key)}
            return image
        }
        func uri(_ key:String)->String {"data:image/png;base64,"+files[key]!.base64EncodedString()}
        let card=try JSONDecoder().decode(CharacterCard.self,from:files["manifest.json"]!)
        try card.validate()
        guard Set(try object("manifest.json").keys)==Set(["schema","id","name","author","platform","version","rigProfile","identity","greeting","lines"]) else{throw invalid}
        let spec=Self.contract["bones"] as! [String:[Any]]
        let skin=try object("skeleton.json")
        var rig=try object("rig.json")
        guard skin["schema"] as? Int==1,rig["schema"] as? Int==2,
              rig["canvasWidth"] as? Int==1122,rig["canvasHeight"] as? Int==1402,
              let bones=skin["bones"] as? [String:[Any]],Set(bones.keys)==Set(spec.keys),
              let bindings=skin["bindings"] as? [String:Object],Set(bindings.keys)==Self.parts,
              var layers=rig["parts"] as? [Object],layers.count==Self.parts.count else{throw invalid}
        func point(_ raw:Any?)throws->[Double]{
            guard let xy=raw as? [Double],xy.count==2,(0...1122).contains(xy[0]),(0...1402).contains(xy[1]) else{throw invalid}
            return xy
        }
        for key in ["headPivot","neckPivot","eyeLCenter","eyeRCenter","mouthCenter"] {_=try point(rig[key])}
        var pivots=[String:[Double]]()
        for (id,b) in bones {
            guard b.count==3,(b[0] is NSNull && spec[id]![0] is NSNull || b[0] is String && b[0] as? String == spec[id]![0] as? String) else{throw invalid}
            pivots[id]=try point(Array(b.dropFirst()))
        }
        for (id,b) in bones where ["elbow","wrist","knee","shoe"].contains(where:id.hasPrefix) {
            guard let parent=b[0] as? String,let p=pivots[parent],let q=pivots[id],hypot(p[0]-q[0],p[1]-q[1])>=5 else{throw invalid}
        }
        var seen=Set<String>(),area=0
        for i in layers.indices {
            let layer=layers[i]
            guard let id=layer["id"] as? String,!seen.contains(id),let binding=bindings[id],
                  let bone=binding["bone"] as? String,let pivot=pivots[bone],(layer["pivot"] as? [Double])==pivot,
                  (layer["src"] as? String)=="parts/"+id+".png",layer["zIndex"] as? Int==i,
                  let xsize=layer["meshCols"] as? Int,let ysize=layer["meshRows"] as? Int,(1...48).contains(xsize),(1...48).contains(ysize),
                  let b=layer["bounds"] as? [String:Int],let w=b["w"],let h=b["h"],let x=b["x"],let y=b["y"],
                  w>0,h>0,w<=1122,h<=1402,x>=0,y>=0,x<=1122-w,y<=1402-h,
                  let group=layer["group"] as? String,["body","face","head","hair","accessory"].contains(group),
                  let alpha=layer["opacity"] as? Double,(0...1).contains(alpha),
                  layer["clipBy"]==nil || seen.contains(layer["clipBy"] as? String ?? "") else{throw invalid}
            if let raw=binding["bareForearm"] {
                guard ["arm_R_sleeve","arm_L_sleeve"].contains(id),
                      let rows=raw as? [[Any]],rows.count==3,
                      rows.allSatisfy({row in row.count==3 && row.allSatisfy{
                          guard let n=$0 as? NSNumber else{return false}
                          return CFGetTypeID(n) != CFBooleanGetTypeID() && !CFNumberIsFloatType(n) && (0...255).contains(n.intValue)
                      }}) else{throw invalid}
            }
            if let raw=binding["blend"] {
                guard let blend=raw as? Object,let axis=blend["axis"] as? [Double],axis.count==2,hypot(axis[0],axis[1])>0,
                      let joints=blend["joints"] as? [[Any]],(1...33).contains(joints.count) else{throw invalid}
                for j in joints {
                    guard j.count==3,let name=j[0] as? String,pivots[name] != nil,
                          let low=j[1] as? Double,let high=j[2] as? Double,high>low else{throw invalid}
                }
            }
            seen.insert(id);area+=w*h
            guard area<=12_000_000 else{throw invalid}
            let key="parts/"+id+".png"
            _=try png(key,w,h);layers[i]["src"]=uri(key)
        }
        rig["parts"]=layers
        guard Set(rig.keys)==Set(["schema","modelName","version","canvasWidth","canvasHeight","parts","headPivot","neckPivot","eyeLCenter","eyeRCenter","mouthCenter"]),
              Set(skin.keys).isSubset(of:["schema","bones","bindings","trailingTip"]) else{throw invalid}
        if let tip=skin["trailingTip"] {_=try point(tip)}
        rig["modelName"]=card.rigProfile
        let rooms=["room.png","props.png"]
        for key in rooms {_=try png(key,1254,1254)}
        var payload:Object=["id":card.id,"rig":rig,"skin":skin,"art":rooms.map(uri)]
        if files["forearm.png"] != nil {
            _=try png("forearm.png",312,492)
            payload["forearm"]=uri("forearm.png")
        }
        // Serialize data as JSON, never as code or HTML from the archive.
        self.payload=String(decoding:try JSONSerialization.data(withJSONObject:payload,options:.withoutEscapingSlashes),as:UTF8.self)
            .replacingOccurrences(of:"<",with:"\\u003c")
        self.card=card;archive=data
        portrait=NSImage(cgImage:try png("avatar.png",1122,1402),size:.zero)
    }
}
