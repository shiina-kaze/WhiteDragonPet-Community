using System.Windows.Threading;
using System.IO.Compression;
using System.Speech.Recognition;
using System.Net;
using System.Net.Sockets;

namespace Dragon;

static class Verify
{
    // This path runs the packaged renderer on the Windows desktop. Only our own test windows
    // are captured, with a solid backplate to verify alpha independently from the page.
    public static async Task Run(Team team, string sample)
    {
        string Out(string file) => Path.Combine(team.Root, file);
        void Log(string s) => File.AppendAllText(Out("result.txt"), s + "\n");
        void Check(bool ok, string text) { if (!ok) throw new InvalidOperationException(text); Log("PASS " + text); }
        async Task<JsonElement> JS(Pet p, string code)
        {
            var value = await p.Web.CoreWebView2.ExecuteScriptAsync(code);
            return JsonSerializer.Deserialize<JsonElement>(value);
        }
        async Task Shot(Pet p, string key, double seconds)
        {
            var png = await JS(p, FormattableString.Invariant($"dragon.sample({seconds})"));
            File.WriteAllBytes(Out(key + ".png"), Convert.FromBase64String(png.GetString()!));
        }
        async Task Panel(Window w, string name)
        {
            w.UpdateLayout(); await Task.Delay(180);
            var view = (FrameworkElement)w.Content;
            var scale = VisualTreeHelper.GetDpi(w).DpiScaleX;
            var bmp = new RenderTargetBitmap((int)Math.Round((view.ActualWidth + view.Margin.Left + view.Margin.Right) * scale),
                (int)Math.Round((view.ActualHeight + view.Margin.Top + view.Margin.Bottom) * scale), 96*scale, 96*scale, PixelFormats.Pbgra32);
            bmp.Render(w); var encoder = new PngBitmapEncoder(); encoder.Frames.Add(BitmapFrame.Create(bmp));
            using var file = File.Create(Out(name + ".png")); encoder.Save(file);
        }
        var d = team.Pets[0]; var g = team.Pets[1]; var f = team.Pets[2]; var k = team.Pets[3];
        Log(System.Environment.OSVersion + " · WebView2 " + team.Environment.BrowserVersionString + " · " + Forms.Screen.AllScreens.Length + " screen(s)");
        foreach (var p in team.Pets)
        {
            var result = await JS(p, "[dragon.status.layers,dragon.status.bones,!!document.querySelector('#stage').getContext('webgl2')]");
            Check(result[0].GetInt32() == 42 && result[1].GetInt32() == 33 && result[2].GetBoolean(), p.Card.id + " " + result);
            var scale = VisualTreeHelper.GetDpi(p).DpiScaleX;
            Check(p.P.Size == 290 && Math.Abs(p.Bounds().Width - 290*scale) <= 1 && Math.Abs(p.Bounds().Height - 290*scale) <= 1 && p.Card.lines.Count == 31,
                $"{p.NameTag} small {p.Width}x{p.Height} {p.Bounds()} @{scale} and {p.Card.lines.Count} events");
            await Shot(p, p.Card.id, 0);
            await JS(p, "dragon.play('walk');dragon.direction(false)");
            await Shot(p,p.Card.id+"-left",.7);
            Check(!(await JS(p,"dragon.status.gait.right")).GetBoolean(), p.NameTag+" left gait");
            await JS(p,"dragon.direction(true)");
            await Shot(p,p.Card.id+"-right",0);
            Check((await JS(p,"dragon.status.gait.right && document.querySelector('#stage').style.transform==='scaleX(-1)'")).GetBoolean(), p.NameTag+" mirrored gait");
            await JS(p,"dragon.direction(false);dragon.play('idle');dragon.probeStep(.9);dragon.react('cheek')");
            await Shot(p,p.Card.id+"-wink",.2);
            Check((await JS(p,"dragon.status.wink>.99 && dragon.status.blink===0")).GetBoolean(),p.NameTag+" single eye closed");
            var curve = await JS(p,"Array.from({length:45},()=>{dragon.probeStep(.01);return dragon.status.wink})");
            var values = curve.EnumerateArray().Select(x=>x.GetDouble()).ToArray();
            Check(values[^1] == 0 && values.Zip(values.Skip(1)).All(t=>t.First >= t.Second),p.NameTag+" smooth eye reopen");
        }
        var touch = await JS(d, """
            (()=>{
              const k=innerHeight*.828/1402;
              const pts=[[505,244],[385,152],[438,429],[315,942],[286,632],[522,798],[469,689],[911,828],[438,1262],[40,40]]
                .map(([x,y])=>[innerWidth*.5075+(x-561)*k,innerHeight*.564+(y-701)*k]);
              const a=pts.map(p=>dragon.pickAt(...p));
              dragon.direction(true);const b=pts.map(([x,y])=>dragon.pickAt(innerWidth-x,y));
              dragon.direction(false);dragon.tap(...pts[0]);return [a.join(),b.join()];
            })()
            """);
        Check(touch.EnumerateArray().All(x => x.GetString() == "head,horn,cheek,hand,wing,body,charm,tail,shoe,") && d.LastZone == "head", "nine zones and mirror " + touch);
        await JS(d, "dragon.cursor(innerWidth,innerHeight,true);dragon.probeStep(.4)");
        Check(Math.Abs((await JS(d, "dragon.status.hx")).GetDouble()) > .005, "gaze");
        var pt = d.Bounds().Location;
        d.Press(pt); d.Drag(new(pt.X - 35, pt.Y - 45)); await Shot(d, "carried", .44);
        Check(d.Bounds().X == pt.X - 35, "drag"); d.ReleaseDrag(); await Shot(d, "landing", .9);
        var size = d.Bounds().Width; d.Zoom(120); await Task.Delay(240);
        Check(d.Bounds().Width > size, "wheel zoom"); d.Zoom(-120); await Task.Delay(240);
        foreach (var mode in new[] { "walk", "run", "fly" })
        {
            d.Play(mode); var before = d.Bounds(); await Shot(d, mode, 1.4); await Task.Delay(90);
            Check(before.X != d.Bounds().X, mode + " travel");
        }
        var edge = Forms.Screen.FromHandle(d.Handle()).WorkingArea;
        d.Move(edge.Left - d.Bounds().Width / 10 + 1, d.Bounds().Y); d.Play("walk");
        await Shot(d, "at-edge", .9); await Task.Delay(1200); d.Tick(0);
        int x0 = d.Bounds().X; await Shot(d,"return",.9); await Task.Delay(100);
        Check(d.Bounds().X > x0 && (await JS(d,"dragon.status.gait.right")).GetBoolean(), "real window edge turn and right travel");
        d.Play("park"); await Shot(d, "park", 1); d.Play("idle"); team.Gather();
        var menu = d.Menu(); menu.IsOpen = true; await Task.Delay(120);
        team.BuildTray();
        Check(menu.IsOpen && menu.Items.Count >= 16 && team.Tray.Visible && team.Tray.ContextMenuStrip!.Items.Count >= 10, "pet and tray menus"); menu.IsOpen = false;
        team.Running.UnionWith(["Codex", "Antigravity"]); team.Jobs = new(0); team.Coordinate();
        Check(d.Station == "" && g.Station == "", "idle AI tools stay off desk by default");
        g.P.AlwaysShowDesk = true;
        team.Running.UnionWith(["Codex", "Antigravity"]); team.Jobs = new(2); team.Track = new(true, "窗边的晚风", "桌面伙伴", "月景"); team.Coordinate();
        Check(d.Station == "Codex" && g.Station == "Antigravity" && f.Scene == "listen", "station owners and DJ");
        g.P.AlwaysShowDesk = false;
        foreach (var p in team.Pets) await Shot(p, p.Card.id + "-room", 2);
        Check((await JS(d, "dragon.probeHit(170,490)")).ToString() == "station" &&
            (await JS(f, "dragon.probeHit(780,705)")).ToString() == "toggle", "device hit targets");
        pt = d.Bounds().Location; d.Press(pt); d.Drag(new(pt.X + 12, pt.Y - 18)); await Shot(d, "room-drag", .42); d.ReleaseDrag();
        Check((await JS(d, "dragon.status.seated")).GetDouble() > .98, "room drag keeps seat");
        team.Gather();
        var plate = new Window
        {
            WindowStyle = WindowStyle.None,
            ResizeMode = ResizeMode.NoResize,
            ShowActivated = false,
            ShowInTaskbar = false,
            Topmost = true,
            Background = new SolidColorBrush(Color.FromRgb(35, 70, 90))
        };
        var bounds = team.Pets.Select(p => p.Bounds()).Aggregate(Drawing.Rectangle.Union);
        var dpi = VisualTreeHelper.GetDpi(d).DpiScaleX;
        plate.Width = (bounds.Width + 4) / dpi; plate.Height = (bounds.Height + 4) / dpi;
        plate.Show(); plate.Move(bounds.Left - 2, bounds.Top - 2);
        foreach (var p in team.Pets) { p.Topmost = false; p.Topmost = true; await JS(p, "dragon.resumeLive()"); }
        await Task.Delay(1350);
        using (var screen = Pictures.Capture(bounds))
        {
            var corner = screen.GetPixel(5, 5); var center = screen.GetPixel(d.Bounds().Width / 2, d.Bounds().Height / 2);
            Log("desktop " + bounds + " dpi=" + dpi + " corner=" + corner + " center=" + center);
            if (Math.Abs(corner.B - 90) < 4 && Math.Abs(corner.R - 35) < 4) screen.Save(Out("desktop.png"), Drawing.Imaging.ImageFormat.Png);
            Check(Math.Abs(corner.B - 90) < 4 && Math.Abs(corner.R - 35) < 4 && center != corner, "desktop alpha and composition");
        }
        plate.Close();
        team.Jobs = new(2, null, true); team.Coordinate(); await Task.Delay(210);
        Check((await JS(d, "dragon.status.request")).GetBoolean(), "approval in engine");
        team.Toggle(k, false); team.Toggle(g, false); team.Toggle(f, false);
        Check(team.MiniType == "listen" && d.Scene == "work", "single user music controls");
        team.Swap(); Check(team.MiniType == "work" && d.Scene == "listen", "switch to task card");
        team.Swap(); Check(d.Scene == "work" && team.MiniType == "listen", "switch back");
        team.Toggle(k, true); team.Toggle(g, true); team.Toggle(f, true); team.Choose("none");
        var guest = await team.Import(Pack.Read(sample, true));
        var trace = await JS(guest, """
            (()=>{
              dragon.play("demo");
              const frames=[];
              for(let i=0;i<735;i++){
                if(i)dragon.probeStep(1/30);
                frames.push(structuredClone(dragon.status));
              }
              dragon.play("idle");
              return frames;
            })()
            """);
        Check(trace.GetArrayLength() == 735, "full demo trace");
        File.WriteAllText(Out("trace.json"), trace.GetRawText());
        await Shot(guest, "paper-crane", .8);
        File.WriteAllBytes(Out("export.zip"), guest.Pack.Archive);
        Check(guest.Card.id == "paper-crane" && (await JS(guest, "dragon.status.bones")).GetInt32() == 33 &&
            Pack.Read(Out("export.zip")).Archive.SequenceEqual(File.ReadAllBytes(sample)), "paper-crane import, render and identical export");
        team.Contacts(); var contacts = Application.Current.Windows.OfType<ContactsWindow>().Single();
        await Panel(contacts, "import");
        team.Remove(guest);
        Check(team.Pets.Count == 4 && !File.Exists(Out("Packs/paper-crane.zip")), "remove imported zip");
        await Panel(contacts, "contacts"); contacts.Close();
        team.Contacts();
        var reopened = Application.Current.Windows.OfType<ContactsWindow>().Single();
        Check(reopened != contacts && reopened.IsVisible, "contacts reopen after close");
        reopened.Close();
        var old = Out("legacy");
        Directory.CreateDirectory(Path.Combine(old,"profiles"));
        var source = Path.Combine(old,"dragon.json");
        File.WriteAllText(source, """{"Mode":"Codex","Name":"伙伴","Notes":"问候","History":[{"Me":true,"Text":"你好"}]}""");
        var migrated = Profile.Load(Path.Combine(old,"profiles","dragon.json"),"dragon");
        Check(migrated.Current.Wire=="codex" && migrated.Lines[0].Text=="你好" && migrated.Nickname=="伙伴" && migrated.Memory=="问候","legacy standalone profile");
        var previous = Path.Combine(old,"profiles","gemini.json");
        File.WriteAllText(previous,JsonSerializer.Serialize(new { Size=410, Selected=2, Services=Service.Templates,
            Lines=new[] { new Line(Service.Templates[2].Scope,true,"hello") } }));
        var restored = Profile.Load(previous,"gemini");
        Check(restored.Size==290 && restored.Prompt(g.Card,"test").User.Contains("hello"),"2.4 profile and chat, small startup");
        Pricing(team, Check);
        d.Configure(); var settings = d.Settings!;
        await Panel(settings, "settings");
        await Controls(settings, d, Check);
        settings.Select(1); await Panel(settings, "voice");
        foreach (var i in new[] { 0,2,3,4,1 })
        {
            Nodes(settings).OfType<ComboBox>().First().SelectedIndex = i;
            settings.UpdateLayout();
            Check(d.P.Voice.Engine == new[] { "auto", "edge", "openai", "cosy", "sapi" }[i], "engine " + d.P.Voice.Engine);
            if (i == 3) Check(!Nodes(settings).OfType<Expander>().First().IsExpanded, "optional workspace collapsed");
        }
        settings.Select(2); await Panel(settings, "memory");
        settings.Select(0); settings.Close();
        d.OpenChat(); d.Chat!.Attach(f.Pack.Avatar); await Panel(d.Chat, "attachment"); d.Chat.Close();
        var s = d.P;
        string marker = Guid.NewGuid().ToString();
        s.Services[0] = s.Current.Edit(s.Current.Root, s.Current.Model, "", marker, false);
        s.Lines.Add(new(s.Current.Scope, true, "scope sentinel")); d.Save();
        var loaded = Profile.Load(d.FileName, d.Card.id);
        using (var req = loaded.Current.Request("offline", null, "persona"))
            Check(req.Headers.Authorization?.Parameter == marker && !File.ReadAllText(d.FileName).Contains(marker), "DPAPI on disk");
        loaded.Selected = 1;
        Check(!loaded.Prompt(d.Card, "test").User.Contains("scope sentinel") && loaded.Services[0].Edit("https://example.invalid", "test", "", "", false).Secret == "", "profile isolation");
        foreach (var svc in Service.Templates.Where(x => x.Wire != "codex"))
        {
            var test = svc.Edit("http://127.0.0.1:1", "offline", "", "", false);
            using var request = test.Request("offline", [1, 2, 3], "persona");
            var body = await request.Content!.ReadAsStringAsync();
            var reply = svc.Wire switch
            {
                "gemini" => """{"candidates":[{"content":{"parts":[{"text":"ok"}]}}]}""",
                "claude" => """{"content":[{"text":"ok"}]}""",
                "responses" => """{"output":[{"type":"message","content":[{"text":"ok"}]}]}""",
                _ => """{"choices":[{"message":{"content":"ok"}}]}"""
            };
            var parsed = JsonNode.Parse(body)!;
            var system = svc.Wire switch {
                "gemini" => parsed["systemInstruction"]!["parts"]![0]!["text"],
                "claude" => parsed["system"],
                "responses" => parsed["instructions"],
                _ => parsed["messages"]![0]!["role"]!.ToString() == "system" ? parsed["messages"]![0]!["content"] : null
            };
            Check(system?.ToString() == "persona" && body.Contains("AQID") && test.Parse(JsonNode.Parse(reply)!) == "ok", svc.Name + " offline");
        }
        foreach (var app in new[] { "Codex", "Antigravity" })
            Log(app + " running=" + (Desktop.Find(app).File != null));
        var jobs = await Task.Run(() => Jobs.Read(team.Root));
        if (File.Exists(Path.Combine(Jobs.Home, "thread_history_1.sqlite")))
            Check(jobs.Error == null, "Codex index " + (jobs.Error ?? "available") + ", " + jobs.Count + " active");
        else Log("No local Codex index");
        Jobs.Mark(team.Root, JsonSerializer.Serialize(new { session_id = Guid.NewGuid() }));
        Check(Jobs.Read(team.Root).Review, "permission event");
        var track = await team.Media.Read(); Log("SMTC session query OK · playing=" + track.Playing + " · art=" + (track.Art != ""));
        await MediaCheck.Run(team, Log);
        Log("Windows recognizers " + string.Join(",", SpeechRecognitionEngine.InstalledRecognizers().Select(x => x.Culture.Name)));
        foreach (var engine in new[] { "sapi", "edge" })
        {
            d.P.Voice.Engine = engine;
            await JS(d, "window.levels=[];window.originalSpeak??=dragon.speak;dragon.speak=v=>{levels.push(v);originalSpeak(v)}");
            await d.Speech.Read("你好，朋友。我在这里。").WaitAsync(TimeSpan.FromSeconds(35));
            var meter = await JS(d, "[Math.max(...levels),levels.length,levels.at(-1)]");
            Check(d.Speech.Engine.ToLowerInvariant() == engine && d.Speech.Peak > 0 && meter[0].GetDouble() > 0 &&
                meter[1].GetInt32() > 4 && meter[2].GetDouble() == 0, engine + " playback and lips " + meter + " " + d.Speech.Status);
        }
        d.P.Voice.Engine = "auto"; d.P.Voice.Edge = "invalid-test-voice";
        await d.Speech.Read("离线测试。");
        Check(d.Speech.Engine == "SAPI" && d.Speech.Peak > 0,"automatic fallback");
        d.P.Voice.Engine = "sapi";
        var prior = d.Speech.Read("这条触碰台词会被下一条回复打断。");
        await Task.Delay(450);
        await d.Speech.Read("已打断。"); await prior;
        Check(d.Speech.Peak > 0 && !d.Speech.Busy,"interrupt previous speech");
        var link = new DirectoryInfo(Out("test-skill"));
        var target = Path.Combine(AppContext.BaseDirectory,"Skills","layered-pet-rig");
        Sharing.Connect(link,target); link.Refresh();
        Check(link.LinkTarget == target && File.Exists(Path.Combine(link.FullName,"assets","gait.js")), "bundled creator junction");
        link.Delete();
        Check(Observer.Private("password 123") && !Observer.Private("build failed"),"screen privacy filter");
        Check(team.Failure == null, "no renderer or host errors");
    }

    static IEnumerable<DependencyObject> Nodes(DependencyObject root)
    {
        yield return root;
        for (int i=0; i<VisualTreeHelper.GetChildrenCount(root); i++)
            foreach (var node in Nodes(VisualTreeHelper.GetChild(root,i))) yield return node;
    }

    static async Task Controls(Settings settings, Pet pet, Action<bool,string> check)
    {
        var p = pet.P;
        void Click(string text)
        {
            settings.UpdateLayout();
            Nodes(settings).OfType<Button>().Single(b=>b.Content as string == text).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        }
        var inputs = Nodes(settings).OfType<TextBox>().Where(t=>t.Name.StartsWith("Price")).OrderBy(t=>t.Name).ToArray();
        inputs[0].Text="10"; inputs[1].Text="20"; inputs[2].Text="1";
        check(p.Rate(p.Current) == new Price(10,20,1),"edit three price controls");
        Click("恢复参考价"); check(p.Rate(p.Current) == new Price(2.88m,11.52m,.72m),"restore price button");
        Click("全部角色"); Click(pet.NameTag);
        using var server = new TcpListener(IPAddress.Loopback,0);
        server.Start();
        var original = p.Current;
        p.Services[0] = original.Edit("http://" + server.LocalEndpoint, "sample", "", "", false);
        settings.Select(0); settings.UpdateLayout();
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(12));
        async Task Respond(string path, string data)
        {
            using var socket = await server.AcceptTcpClientAsync(deadline.Token);
            using var stream = socket.GetStream();
            using var reader = new StreamReader(stream, Encoding.ASCII);
            var line = await reader.ReadLineAsync(deadline.Token);
            check(line?.Contains(path) == true, "HTTP " + path);
            int length = 0; bool chunked = false;
            while (await reader.ReadLineAsync(deadline.Token) is { Length: > 0 } header)
            {
                if (header.StartsWith("Content-Length:")) length=int.Parse(header.Split(':')[1]);
                if (header.Contains("chunked")) chunked=true;
            }
            if (chunked)
            {
                while ((length = Convert.ToInt32(await reader.ReadLineAsync(deadline.Token),16))>0)
                {
                    await reader.ReadBlockAsync(new char[length],deadline.Token);
                    await reader.ReadLineAsync(deadline.Token);
                }
            }
            else if (length>0) await reader.ReadBlockAsync(new char[length],deadline.Token);
            var bytes = Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nConnection: close\r\nContent-Length: "+data.Length+"\r\n\r\n"+data);
            await stream.WriteAsync(bytes,deadline.Token);
        }
        Click("刷新");
        await Respond("GET /models ", """{"data":[{"id":"gpt-4o"},{"id":"tts-1"}],"has_more":true,"last_id":"a"}""");
        await Respond("GET /models?after=a ", """{"data":[{"id":"gpt-5-mini"}]}""");
        var models = Nodes(settings).OfType<ComboBox>().Single(x=>x.IsEditable);
        while (models.Items.Count != 2) await Task.Delay(20,deadline.Token);
        models.SelectedIndex=1;
        await Task.Delay(80);
        check(p.Current.Model == "gpt-5-mini","language model dropdown and pagination " + p.Current.Model);
        long before = pet.Team.Usage.Totals("dragon")[3].Count;
        Click("测试连接");
        await Respond("POST /responses ", """{"output":[{"type":"message","content":[{"text":"ok"}]}],"usage":{"input_tokens":5,"output_tokens":3}}""");
        while (pet.Team.Usage.Totals("dragon")[3].Count == before) await Task.Delay(20,deadline.Token);
        check(pet.Team.Usage.Totals("dragon")[3].Count == before+8, "connection test counted");
        p.Services[0]=original;
    }

    static void Pricing(Team team, Action<bool,string> check)
    {
        static Tokens Read(string json) => Tokens.Read(JsonNode.Parse(json)!, "朋友AB", "好", true);
        check(Price.Reference("openai/gpt-4o-mini-2024")?.Input == 1.08m && Price.Reference("gpt-4o")?.Input == 18 &&
            Price.Reference("kimi-k3.1-pro")?.Input == 13 && Price.Reference("MiniMax-M4")?.Output == 20 &&
            Price.Reference("grok-4.7")?.Input == 14.4m && Price.Reference("mistral-small-latest")?.Input == 1.08m &&
            Price.Reference("openrouter/free")?.Input == 0 && Price.Reference("deepseek/deepseek-r1:free")?.Output == 0 &&
            Price.Reference("unknown") == null, "shared rates, longest prefix, free routes and unpriced models");
        var baseline = new Tokens(80,20,20);
        check(Read("""{"usage":{"prompt_tokens":100,"completion_tokens":20,"prompt_tokens_details":{"cached_tokens":20}}}""") == baseline,"OpenAI cache");
        check(Read("""{"usage":{"input_tokens":75,"cache_creation_input_tokens":5,"cache_read_input_tokens":20,"output_tokens":20}}""") == baseline,"Claude cache write + read");
        check(Read("""{"usageMetadata":{"promptTokenCount":100,"cachedContentTokenCount":20,"candidatesTokenCount":15,"thoughtsTokenCount":5}}""") == baseline,"Gemini cache + thinking");
        check(Read("""{"usage":{"prompt_tokens":100,"completion_tokens":20,"prompt_cache_hit_tokens":20}}""") == baseline,"DeepSeek cache");
        check(Read("{}") == new Tokens(1027,1,0,true),"estimate text + image");
        var p = team.Pets[0]; var a = p.P; var ledger = team.Usage;
        var id = Profile.PriceId(a.Current); a.Prices[id] = new(1,3,.5m); p.Save();
        var rate = Profile.Load(p.FileName,p.Card.id).Rate(a.Current)!;
        check(rate.Cost(baseline) == .00015m, "saved per-model rates");
        ledger.Record("dragon",baseline,rate,Kind.Chat);
        ledger.Record("dragon",baseline,rate,Kind.Test);
        ledger.Record("gemini",Read("{}"),null,Kind.Chat);
        var totals = ledger.Totals("dragon");
        check(totals[0].Count == 120 && totals[1].Count == 240 && totals[2].Cost == .0003m && ledger.Totals(null)[3].Estimates == 1,"scope, periods, estimates and fees");
        var saved = new Ledger(Path.Combine(team.Root,"usage.json")).Totals("dragon");
        check(saved[2].Count == 0 && saved[3].Count == 240, "restart ledger");
        ledger.Reset("dragon");
        check(ledger.Totals(null)[3].Count == 1028 && a.Rate(a.Current) == rate,"reset keeps custom price");
        ledger.Reset(null); a.Prices.Remove(id);
        check(a.Rate(a.Current) == new Price(2.88m,11.52m,.72m),"restore longest-prefix rate");
        ledger.Record("dragon",new(18000,1800,250),a.Rate(a.Current),Kind.Chat);
        ledger.Record("dragon",new(150,58),a.Rate(a.Current),Kind.Test);
        var list = Service.Languages(JsonNode.Parse("""[{"id":"tts-1"},{"name":"models/test","supportedGenerationMethods":["generateContent"]},{"id":"image-1"}]""")!.AsArray());
        check(list.SequenceEqual(["test"]), "language catalog filters");
    }
}
