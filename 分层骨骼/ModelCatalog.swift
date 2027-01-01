import Foundation

extension Service {
    var catalogID:String {scope+"|"+wire.rawValue}
    func catalogRequest(key:String,cursor:String?) throws->URLRequest {
        guard var url=origin?.appendingPathComponent("models"),wire != .codex else{throw Problem("请填写 HTTPS 接口根地址。")}
        guard !key.isEmpty else{throw Problem("请先保存当前接口的密钥，再获取语言模型。")}
        if let cursor {
            let param=wire == .gemini ? "pageToken":wire == .anthropic ? "after_id":"after"
            url.append(queryItems:[URLQueryItem(name:param,value:cursor)])
        }
        var request=URLRequest(url:url,timeoutInterval:15)
        switch wire {
        case .anthropic:
            request.setValue(key,forHTTPHeaderField:"x-api-key")
            request.setValue("2023-06-01",forHTTPHeaderField:"anthropic-version")
        case .gemini:request.setValue(key,forHTTPHeaderField:"x-goog-api-key")
        default:request.setValue("Bearer "+key,forHTTPHeaderField:"Authorization")
        }
        return request
    }

    // Prefer advertised text capabilities. Many compatible catalogs supply only an opaque ID.
    static func languageID(_ row:[String:Any])->String? {
        guard var id=(row["id"] ?? row["name"]) as? String,!id.isEmpty else{return nil}
        if id.hasPrefix("models/"){id.removeFirst(7)}
        if let methods=row["supportedGenerationMethods"] as? [String],!methods.contains("generateContent"){return nil}
        let caps=row["capabilities"] as? [String:Any],arch=row["architecture"] as? [String:Any]
        if caps?["completion_chat"] as? Bool == false {return nil}
        if let outputs=(arch?["output_modalities"] ?? row["output_modalities"] ?? row["outputModalities"]) as? [String] {
            return outputs.contains(where:{$0.lowercased()=="text"}) ? id:nil
        }
        let excluded=#/(?:^|[-_.:/ ])(?:tts|speech|audio|whisper|asr|transcrib\w*|realtime|live|embed\w*|rerank\w*|moderation|image\w*|imagen\w*|dall-e|sora|veo|video|music|lyria|stable-diffusion|sdxl|flux|bge|clip|ocr|text-to-image|text-to-video|omni-moderation)(?:$|[-_.:/ ])/#
        let kind=(row["type"] ?? row["model_type"] ?? row["task"]) as? String ?? ""
        guard !(id+" "+kind).lowercased().contains(excluded) else{return nil}
        return id
    }

    func catalogPage(_ data:Data)throws->([String],String?){
        guard let body=try JSONSerialization.jsonObject(with:data) as? [String:Any],
              let rows=(body["data"] ?? body["models"]) as? [[String:Any]] else{throw Problem("接口没有返回模型列表。")}
        let next:String?
        if wire == .gemini {next=body["nextPageToken"] as? String}
        else if body["has_more"] as? Bool == true {
            guard let cursor=(body["last_id"] ?? rows.last?["id"]) as? String else{throw Problem("模型列表缺少分页标识。")}
            next=cursor
        }else{next=nil}
        return (rows.compactMap(Self.languageID),next)
    }

    func languageModels() async throws->[String] {
        let key=try Brain.key(self)
        let session=URLSession(configuration:.ephemeral,delegate:NoRedirect(),delegateQueue:nil)
        defer{session.finishTasksAndInvalidate()}
        var cursor:String?,seen=Set<String>(),ids=Set<String>()
        repeat {
            try Task.checkCancellation()
            let req=try catalogRequest(key:key,cursor:cursor)
            let (data,response)=try await session.data(for:req)
            let code=(response as! HTTPURLResponse).statusCode
            guard (200...299).contains(code) else{throw Problem("获取语言模型失败（HTTP \(code)），请检查地址和密钥。")}
            let (page,next)=try catalogPage(data)
            ids.formUnion(page)
            if let next,!seen.insert(next).inserted {throw Problem("模型列表返回了重复的分页标识。")}
            cursor=next
        }while cursor != nil
        guard !ids.isEmpty else{throw Problem("这个接口未列出可用的语言模型。")}
        return ids.sorted{$0.localizedStandardCompare($1) == .orderedAscending}
    }
}
