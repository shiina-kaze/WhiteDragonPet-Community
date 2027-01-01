import AppKit
import WebKit

@main struct WalkTest {
    @MainActor static func main(){
        let app=NSApplication.shared
        app.setActivationPolicy(.accessory)
        Task { @MainActor in do{try await run()}catch{print(error);exit(82)} }
        app.run()
    }
    @MainActor static func run() async throws {
        let root=URL(fileURLWithPath:FileManager.default.currentDirectoryPath)
        let args=CommandLine.arguments
        let mode=args[1], dest=root.appendingPathComponent(args[2])
        try FileManager.default.createDirectory(at:dest,withIntermediateDirectories:true)
        let web=WKWebView(frame:NSRect(x:0,y:0,width:1240,height:760))
        web.configuration.preferences.inactiveSchedulingPolicy = .none
        let win=NSWindow(contentRect:NSRect(x:12,y:32,width:1240,height:760),styleMask:.borderless,backing:.buffered,defer:false)
        win.ignoresMouseEvents=true;win.alphaValue=0.015;win.level = .floating;win.contentView=web;win.orderFrontRegardless()
        if mode != "ui" {web.configuration.userContentController.addUserScript(WKUserScript(source:"window.isFilm=true;",injectionTime:.atDocumentStart,forMainFrameOnly:true))}
        let file=root.appendingPathComponent("reel.html")
        web.loadFileURL(file,allowingReadAccessTo:file)
        func sleep(_ amount:Int) async throws {try await Task.sleep(nanoseconds:UInt64(amount)*1000000)}
        var ready=false
        for _ in 0..<200 {
            try await sleep(125)
            if let state=try await web.evaluateJavaScript("window.errorInfo||document.querySelector('#warn')?.innerText||window.isReady||false") as? String {print(state);exit(33)}
            if try await web.evaluateJavaScript("!!window.isReady") as? Bool == true {ready=true;break}
        }
        guard ready else {print("failed to initialize");exit(32)}
        if mode=="ui" {
            let tests=["window.rewind()","document.querySelector('#single').click()","document.querySelector('#pace').click();document.querySelector('#direction').click()","document.querySelector('#stop').click()","document.querySelector('#bones').click()","document.querySelector('#step').click()","document.querySelector('#slow').click();document.querySelector('#stop').click();document.querySelector('#single').click()"]
            for (i,operation) in tests.enumerated(){
                _=try await web.evaluateJavaScript(operation+";true")
                try await sleep(i==2 ? 1550 : 460)
                let state=try await web.evaluateJavaScript("JSON.stringify(window.checkStatus())")
                print(i,state as Any)
                let snap=try await web.takeSnapshot(configuration:nil)
                try NSBitmapImageRep(data:snap.tiffRepresentation!)!.representation(using:.png,properties:[:])!.write(to:dest.appendingPathComponent("check\(i).png"))
            }
            exit(0)
        }
        let indices=args[3].split(separator:",").map{Int($0)!}
        let maximum=indices.count==1 ? indices[0]-1 : indices.max()!
        let all=indices.count==1
        var rows=[String]()
        for i in 0...maximum {
            let show=all||indices.contains(i)
            if !show {continue}
            let obj=try await web.evaluateJavaScript("window.capture(\(i),'\(mode)')") as! [String:Any]
            for kind in ["solo","four","raw"]{
                if let png=obj[kind] as? String{
                    let file=dest.appendingPathComponent(String(format:"%@-%04d.png",kind,i))
                    try Data(base64Encoded:png)!.write(to:file)
                }
            }
            rows.append(obj["trace"] as! String)
            if i%60==0{ print(i);fflush(stdout) }
        }
        try ("["+rows.joined(separator:",")+"]").write(to:dest.appendingPathComponent("trace.json"),atomically:true,encoding:.utf8)
        print("frames",rows.count)
        win.orderOut(nil);exit(0)
    }
}
