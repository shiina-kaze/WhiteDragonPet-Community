using System.Diagnostics;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;

namespace Dragon;

sealed class Team(string root, bool testing)
{
    public readonly string Root = root;
    public readonly bool Testing = testing;
    public static readonly string[] BuiltIn = ["dragon", "gemini", "deepseek", "claude"];
    public readonly Ledger Usage = new(Path.Combine(root, "usage.json"));
    public string Preferred => preferred;
    public readonly List<Pet> Pets = [];
    public CoreWebView2Environment Environment = null!;
    public readonly Observer Observer = new();
    public Jobs Jobs = new();
    public Track Track = new();
    public readonly HashSet<string> Running = new(StringComparer.OrdinalIgnoreCase);
    readonly HashSet<string> closed = new(StringComparer.OrdinalIgnoreCase);
    public readonly Media Media = new();
    readonly Window mini = UI.Float();
    public Pet? MiniOwner;
    public string MiniType = "";
    string miniStation = "", preferred = "none";
    Pet? lead;
    ContactsWindow? contacts;
    readonly DispatcherTimer ticker = new() { Interval = TimeSpan.FromMilliseconds(33) };
    readonly DispatcherTimer poll = new() { Interval = TimeSpan.FromSeconds(3) };
    public readonly Forms.NotifyIcon Tray = new();
    bool working, quitting;
    public bool Quitting => quitting;
    public Exception? Failure;
    string Packs => Path.Combine(Root, "Packs");

    public async Task Start()
    {
        Directory.CreateDirectory(Path.Combine(Root, "profiles")); Directory.CreateDirectory(Packs);
        SQLitePCL.raw.SetProvider(new SQLitePCL.SQLite3Provider_winsqlite3());
        Environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Root, "WebView2"),
            new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required"));
        foreach (var id in BuiltIn)
            Add(await Task.Run(() => Pack.Read(Path.Combine(Pack.Assets, id + ".zip"), Testing)));
        foreach (var file in Directory.GetFiles(Packs, "*.zip"))
        {
            try
            {
                var pack = await Task.Run(() => Pack.Read(file, Testing));
                if (Path.GetFileNameWithoutExtension(file) != pack.Card.id) throw new InvalidDataException("文件名与 ID 不一致");
                Add(pack);
            }
            catch (Exception e) { UI.Error(e); }
        }
        await Task.WhenAll(Pets.Select(p => p.Ready.Task)).WaitAsync(TimeSpan.FromSeconds(55));
        if (Pets.All(p => p.P.X == null)) Gather();
        using (var iconStream = Application.GetResourceStream(new Uri("pack://application:,,,/petstudio.ico"))!.Stream)
            Tray.Icon = new Drawing.Icon(iconStream, Forms.SystemInformation.SmallIconSize);
        Tray.Text = "桌伴工坊 · PetStudio"; Tray.DoubleClick += (_, _) => Contacts();
        Tray.ContextMenuStrip = new Forms.ContextMenuStrip();
        Tray.ContextMenuStrip.Opening += (_, e) => { BuildTray(); e.Cancel = false; }; BuildTray(); Tray.Visible = true;
        if (Testing) { Coordinate(); return; }
        ticker.Tick += (_, _) => { Desktop.TrackForeground(); double idle = Desktop.Idle; foreach (var p in Pets) p.Tick(idle); }; ticker.Start();
        poll.Tick += async (_, _) => await Refresh(); poll.Start();
        Contacts(); await Refresh();
    }
    public void BuildTray()
    {
        var items = Tray.ContextMenuStrip!.Items;
        while (items.Count > 0) items[0].Dispose();
        items.Add("桌伴工坊 · 通讯录", null, (_, _) => Contacts());
        foreach (var p in Pets)
        {
            var row = new Forms.ToolStripMenuItem(p.NameTag) { Checked = p.P.Visible };
            row.DropDownItems.Add(p.P.Visible ? "收起" : "显示", null, (_, _) => Toggle(p, !p.P.Visible));
            row.DropDownItems.Add("聊天", null, (_, _) => p.OpenChat());
            row.DropDownItems.Add("设置", null, (_, _) => p.Configure()); items.Add(row);
        }
        items.Add("Codex 角色制作…", null, (_, _) => Sharing.Creator());
        items.Add("集合", null, (_, _) => Gather()); items.Add("自动分工", null, (_, _) => Choose("none"));
        items.Add(Jobs.Error ?? (Jobs.Review ? "Codex · 待确认" : $"Codex · {Jobs.Count} 项任务"), null, (_, _) => Activate("Codex"));
        items.Add("上一首", null, (_, _) => Transport("prev")); items.Add("播放 / 暂停", null, (_, _) => Transport("toggle"));
        items.Add("下一首", null, (_, _) => Transport("next")); items.Add("退出", null, (_, _) => Quit());
    }
    public void Contacts()
    {
        if (contacts == null)
        {
            contacts = new(this);
            contacts.Closed += (_, _) => contacts = null;
        }
        contacts.Draw();
        UI.Present(contacts);
    }
    public void Redraw() => contacts?.Draw();
    public void Check(Pack pack)
    {
        if (Pets.Any(p => p.Card.id == pack.Card.id || p.NameTag == pack.Card.name))
            throw new InvalidDataException("已有同名或相同 ID 的伙伴。");
    }
    Pet Add(Pack pack)
    {
        Check(pack);
        var p = new Pet(this, pack); Pets.Add(p); p.Show();
        var r = Forms.Screen.PrimaryScreen!.WorkingArea; var b = p.Bounds();
        p.Move(p.P.X ?? r.Right - b.Width * Pets.Count, p.P.Y ?? r.Bottom - b.Height); p.KeepVisible(); return p;
    }
    public async Task<Pet> Import(Pack pack)
    {
        Check(pack);
        string path = Path.Combine(Packs, pack.Card.id + ".zip");
        using (var output = new FileStream(path, FileMode.CreateNew)) output.Write(pack.Archive);
        var p = Add(pack);
        try { await p.Ready.Task.WaitAsync(TimeSpan.FromSeconds(45)); }
        catch { Pets.Remove(p); p.Close(); File.Delete(path); throw; }
        Toggle(p, true); Gather(); return p;
    }
    public void Remove(Pet p)
    {
        if (BuiltIn.Contains(p.Card.id)) return;
        Microsoft.VisualBasic.FileIO.FileSystem.DeleteFile(Path.Combine(Packs, p.Card.id + ".zip"),
            Microsoft.VisualBasic.FileIO.UIOption.OnlyErrorDialogs, Microsoft.VisualBasic.FileIO.RecycleOption.SendToRecycleBin);
        p.Save(); Pets.Remove(p); p.Close(); Choose("none"); Redraw();
    }
    public void Toggle(Pet p, bool show)
    {
        p.Display(show); p.Save(); if (!show && lead == p) { lead = null; preferred = "none"; }
        Coordinate(); Redraw();
    }
    public void Gather()
    {
        var crew = Pets.Where(p => p.IsVisible).ToArray(); if (crew.Length == 0) return;
        var r = Forms.Screen.PrimaryScreen!.WorkingArea;
        int width = crew.Max(p => p.Bounds().Width), height = crew.Max(p => p.Bounds().Height);
        var n = Math.Max(1, Math.Min(crew.Length, r.Width / (width + 6)));
        for (int i = 0; i < crew.Length; i++)
        {
            var pet = crew[i]; var b = pet.Bounds();
            pet.Move(r.Right - (n - i % n) * (width + 6) + (width - b.Width) / 2, Math.Max(r.Top, r.Bottom - b.Height - i / n * height));
            pet.KeepVisible();
        }
    }
    public async Task Refresh()
    {
        if (working || quitting) return;
        working = true;
        try
        {
            var stations = Pets.Select(p => p.AppId).Where(a => a != "").Distinct().ToList();
            var monitor = Pets[0].P.TaskAlerts;
            var result = await Task.Run(() => (monitor ? Jobs.Read(Root) : new Jobs(), stations.Where(a => Desktop.Find(a).File != null).ToArray()));
            if (quitting) return;
            var prev = Jobs; Jobs = result.Item1; Running.Clear(); Running.UnionWith(result.Item2);
            try { Track = await Media.Read(); }
            catch (Exception e) { Track = new(); Report("SMTC", e); }
            if (quitting) return;
            Coordinate();
            Observer.Poll(Pets[0]); Meet();
            var actor = Pets.FirstOrDefault(p => p.Station == "Codex" && p.IsVisible);
            if (Pets[0].P.TaskAlerts && actor != null && (Jobs.Review && !prev.Review || prev.Count > Jobs.Count && Jobs.Error == null))
                actor.Say(actor.Card.Line(Jobs.Review ? "review" : "finish"), () => Activate("Codex"));
        }
        finally { working = false; }
    }
    long lastMeeting = System.Environment.TickCount64;
    HashSet<(Pet,Pet)> nearby = [];
    void Meet()
    {
        var seen = new HashSet<(Pet,Pet)>();
        var crew = Pets.Where(p => p.IsVisible && p.Scene == "none").ToArray();
        for (int i=0;i<crew.Length;i++)
        foreach (var b in crew.Skip(i+1))
        {
            var a = crew[i]; var x = a.Bounds(); var y = b.Bounds();
            double distance = double.Hypot(x.Left + x.Width/2 - y.Left - y.Width/2, x.Bottom-y.Bottom);
            if (distance >= (x.Width+y.Width)*.42 + (nearby.Contains((a,b)) ? 28 : 0)) continue;
            seen.Add((a,b));
            if (nearby.Contains((a,b)) || distance < 100 || !a.Free || !b.Free || System.Environment.TickCount64-lastMeeting < 70000) continue;
            lastMeeting = System.Environment.TickCount64;
            a.Send("react","wave"); b.Send("react","tail"); a.Say(a.Card.Line("meet").Replace("{name}",b.NameTag));
            Reply(b);
        }
        nearby = seen;
    }
    static async void Reply(Pet p)
    {
        await Task.Delay(3250);
        if (p.IsVisible && p.Free && p.Scene == "none") { p.Send("react","cheek"); p.Say(p.Card.Line("reply")); }
    }
    public void Choose(string scene, Pet? actor = null, string station = "")
    {
        preferred = scene; lead = actor; requested = station; closed.Clear();
        if (scene != "none")
        {
            var p = actor ?? Pets.FirstOrDefault(p => p.P.Visible);
            if (p != null) { p.Play("idle"); p.P.Quiet = false; p.Save(); }
        }
        Coordinate();
    }
    string requested = "";
    public void Coordinate()
    {
        if (quitting || Pets.Count == 0) return;
        var crew = Pets.Where(p => p.Available).OrderByDescending(p => p == lead).ToList();
        var active = Pets.Where(p => p.P.Work && p.AppId != "" &&
            (p.AppId == "Codex" ? Jobs.Count > 0 || Jobs.Review || p.P.AlwaysShowDesk && Running.Contains(p.AppId) :
                p.P.AlwaysShowDesk && Running.Contains(p.AppId))).Select(p => p.AppId).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (Track.Playing) active.Add("listen");
        closed.IntersectWith(active); active.RemoveAll(closed.Contains);
        bool music = active.Remove("listen") && crew.Any(p => p.P.Music);
        var plan = new Dictionary<Pet, string>();
        void Give(Pet p, string job) { plan[p] = job; crew.Remove(p); active.Remove(job); }
        if (crew.Count > 0 && preferred == "listen") { Give(crew[0], "listen"); music = false; }
        if (crew.Count > 0 && preferred == "work")
        {
            var key = requested != "" ? requested : crew[0].AppId;
            Give(crew[0], key != "" ? key : active.FirstOrDefault() ?? "Codex");
        }
        foreach (var station in active.ToArray())
            if (crew.FirstOrDefault(p => p.AppId == station) is { } owner) Give(owner, station);
        while (active.Count > 0 && crew.Count > 0) Give(crew[0], active[0]);
        if (music && crew.FirstOrDefault(p => p.P.Music) is { } dj) { Give(dj, "listen"); music = false; }
        foreach (var p in Pets)
        {
            var job = plan.GetValueOrDefault(p, "");
            p.Assign(job switch { "" => "none", "listen" => "listen", _ => "work" }, job == "listen" ? "" : job);
        }
        var actor = plan.Keys.FirstOrDefault(p => p == lead) ?? plan.Keys.FirstOrDefault();
        MiniOwner = actor; MiniType = actor == null ? "" : music ? "listen" : active.Count > 0 ? "work" : "";
        miniStation = active.FirstOrDefault() ?? "";
        if (MiniType == "") mini.Hide();
        else
        {
            var row = UI.Row();
            if (MiniType == "listen")
            {
                var song = UI.Label(Track.Caption); song.MaxWidth = 132; song.TextTrimming = TextTrimming.CharacterEllipsis;
                song.ToolTip = Track.Caption + " · " + Track.Artist; row.Children.Add(song);
                row.Children.Add(UI.Button("◀", () => Transport("prev")));
                row.Children.Add(UI.Button(Track.Playing ? "Ⅱ" : "▶", () => Transport("toggle")));
                row.Children.Add(UI.Button("▶|", () => Transport("next")));
            }
            else row.Children.Add(UI.Button(Path.GetFileNameWithoutExtension(miniStation) +
                (miniStation == "Codex" ? (Jobs.Review ? " · 待确认" : $" · {Jobs.Count} 项") : " · 运行中"), () => Activate(miniStation)));
            row.Children.Add(UI.Button("⇄", Swap, true));
            mini.Content = UI.Card(row); mini.Show(); mini.UpdateLayout(); PlaceMini(actor!);
        }
        contacts?.Status();
    }
    public void Swap() => Choose(MiniType, MiniOwner, miniStation);
    public void PlaceMini(Pet p)
    {
        if (MiniOwner != p || !mini.IsVisible) return;
        var b = p.Bounds(); var r = Forms.Screen.FromRectangle(b).WorkingArea; var a = mini.Bounds();
        mini.Move(Math.Clamp(b.X + (b.Width - a.Width) / 2, r.X, Math.Max(r.X, r.Right - a.Width)), Math.Max(r.Top, b.Top - a.Height - 3));
    }
    public void Action(Pet p, string action)
    {
        switch (action)
        {
            case "station": Activate(p.Station); break;
            case "close":
                closed.Add(p.Scene == "listen" ? "listen" : p.Station);
                if (preferred == p.Scene) { lead = null; preferred = "none"; }
                Coordinate(); break;
            case "listen": Choose("listen", p); break;
            case "info": MessageBox.Show($"{Track.Caption}\n{Track.Artist}\n{Track.Album}", "听音室"); break;
            default: Transport(action); break;
        }
    }
    public void Activate(string app)
    {
        try { Desktop.Activate(app, app == "Codex" ? Jobs.Thread : null); } catch (Exception e) { UI.Error(e); }
    }
    public async void Transport(string cmd)
    {
        try { await Media.Control(cmd); await Task.Delay(200); await Refresh(); } catch (Exception e) { UI.Error(e); }
    }
    public void Report(string source, Exception e) => File.AppendAllText(Path.Combine(Root, "events.log"),
        $"{DateTime.Now:s} {source} {e.GetType().Name} {e.HResult:X}\n");
    public void Fail(Exception e)
    {
        if (quitting) return; Failure = e;
        if (Testing) { File.AppendAllText(Path.Combine(Root, "failure.txt"), e.ToString()); Quit(1); }
        else { Report("host", e); UI.Error(e); Quit(1); }
    }
    public void Quit() => Quit(0);
    public void Quit(int code)
    {
        if (quitting) return; quitting = true; ticker.Stop(); poll.Stop(); Tray.Visible = false; Tray.Dispose();
        foreach (var p in Pets) { if (code == 0) p.Save(); p.Close(); }
        mini.Close(); Application.Current.Shutdown(code);
    }
}

static class Program
{
    [STAThread]
    public static int Main(string[] args)
    {
        Forms.Application.SetHighDpiMode(Forms.HighDpiMode.PerMonitorV2);
        var root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "WhiteDragonPet");
        if (args.FirstOrDefault() == "--permission-event") { Jobs.Mark(root, Console.In.ReadToEnd()); return 0; }
        bool test = args.FirstOrDefault() == "--verify";
        if (test)
        {
            if (args.Length != 3 || Directory.Exists(args[1]) || !File.Exists(args[2])) return 2;
            root = Path.GetFullPath(args[1]);
        }
        Directory.CreateDirectory(root);
        using var mutex = new Mutex(true, test ? null : @"Local\WhiteDragonPet.2.4", out bool first);
        using var signal = new EventWaitHandle(false, EventResetMode.AutoReset, test ? null : @"Local\WhiteDragonPet.Open");
        if (!first) { signal.Set(); return 0; }
        var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
        var team = new Team(root, test);
        var registration = ThreadPool.RegisterWaitForSingleObject(signal, (_, _) => app.Dispatcher.BeginInvoke(team.Contacts), null, -1, false);
        app.DispatcherUnhandledException += (_, e) => { e.Handled = true; team.Fail(e.Exception); };
        app.Startup += async (_, _) =>
        {
            try
            {
                await team.Start();
                if (test) { await Verify.Run(team, args[2]); team.Quit(); }
            }
            catch (Exception e) { team.Fail(e); }
        };
        int result = app.Run(); registration.Unregister(null); return result;
    }
}