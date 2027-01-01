using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using System.Windows.Input;
using System.Windows.Threading;

namespace Dragon;

sealed class Pet : Window
{
    public readonly Team Team;
    public readonly Pack Pack;
    public Card Card => Pack.Card;
    public readonly Profile P;
    public string AppId => Card.id switch { "dragon" => "Codex", "gemini" => "Antigravity", _ => P.App };
    public string NameTag => Card.name;
    public string Scene { get; private set; } = "none";
    public string Station { get; private set; } = "";
    public string Mode { get; private set; } = "idle";
    public string LastZone = "";
    public bool Free => Available && !held && !bubble.IsVisible && !Speech.Busy && Chat?.Busy != true && Now-lastTap>6;
    public bool Available => P.Visible && !paused && !P.Quiet && (Mode == "idle" || automatic);
    public readonly WebView2CompositionControl Web = new() { DefaultBackgroundColor = Drawing.Color.Transparent, IsHitTestVisible = false };
    public readonly TaskCompletionSource Ready = new(TaskCreationOptions.RunContinuationsAsynchronously);
    public readonly string FileName;
    public readonly Speech Speech;
    public Chat? Chat;
    public Settings? Settings;
    readonly Window bubble = UI.Float();
    readonly DispatcherTimer dismissal = new() { Interval = TimeSpan.FromSeconds(4) };
    readonly Dictionary<string, int> lines = [];
    bool paused, skeleton;
    nint perch;
    bool hit, held, dragging, roomDrag, right, automatic, sway;
    int repeats, idleCount;
    double hover;
    double lastTap, turn, until, nextIdle, nextBeat, travelRemainder;
    Drawing.Point origin, anchor, lastCursor;
    Point lastLocal;
    string? lastRoom;
    static double Now => Environment.TickCount64 / 1000.0;

    public Pet(Team team, Pack pack)
    {
        Team = team; Pack = pack; FileName = Path.Combine(team.Root, "profiles", Card.id + ".json");
        P = Profile.Load(FileName, Card.id);
        Title = NameTag + " · 桌伴工坊"; Icon = UI.Icon;
        Speech = new(this);
        WindowStyle = WindowStyle.None; ResizeMode = ResizeMode.NoResize; AllowsTransparency = true;
        Background = Brushes.Transparent; ShowInTaskbar = false; ShowActivated = false; Topmost = true;
        Width = Height = P.Size; WindowStartupLocation = WindowStartupLocation.Manual;
        Content = new Grid { Background = Brushes.Transparent, Children = { Web } };
        MouseLeftButtonDown += (_, e) =>
        {
            if (e.ClickCount == 2) { OpenChat(); return; }
            CaptureMouse(); Press(Forms.Cursor.Position);
        };
        MouseMove += (_, _) => { if (held) Drag(Forms.Cursor.Position); };
        MouseLeftButtonUp += (_, e) =>
        {
            if (!held) return;
            Release(e.GetPosition(this)); ReleaseMouseCapture();
        };
        LostMouseCapture += (_, _) => { if (held) ReleaseDrag(); };
        MouseRightButtonUp += (_, _) => Menu().IsOpen = true;
        MouseWheel += (_, e) => Zoom(e.Delta);
        Closing += (_, e) =>
        {
            if (!Team.Quitting && Team.Pets.Contains(this)) { e.Cancel = true; Team.Toggle(this, false); }
        };
        LocationChanged += (_, _) => { if (bubble.IsVisible) PlaceBubble(); Team.PlaceMini(this); };
        dismissal.Tick += (_, _) => { bubble.Hide(); dismissal.Stop(); };
        Closed += (_, _) => { dismissal.Stop(); bubble.Close(); Chat?.Close(); Settings?.Close(); Speech.Stop(); Web.Dispose(); };
        Loaded += async (_, _) =>
        {
            try { await Start(); } catch (Exception e) { Fail(e); }
        };
    }
    async Task Start()
    {
        Desktop.PassThrough(this, true);
        await Web.EnsureCoreWebView2Async(Team.Environment);
        var core = Web.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled = false; core.Settings.AreDevToolsEnabled = false;
        core.Settings.AreBrowserAcceleratorKeysEnabled = false; core.Settings.IsZoomControlEnabled = false;
        core.Settings.AreHostObjectsAllowed = false;
        core.SetVirtualHostNameToFolderMapping("pet.local", Pack.Assets, CoreWebView2HostResourceAccessKind.Deny);
        const string page = "https://pet.local/host.html";
        core.NavigationStarting += (_, e) => e.Cancel = e.Uri != page;
        core.NavigationCompleted += (_, e) => { if (!e.IsSuccess) Fail(new Exception(e.WebErrorStatus.ToString())); };
        core.NewWindowRequested += (_, e) => e.Handled = true;
        core.ProcessFailed += (_, e) => Fail(new Exception("WebView2 " + e.ProcessFailedKind));
        core.WebMessageReceived += (sender, e) =>
        {
            if (e.Source != page) return;
            using var json = JsonDocument.Parse(e.WebMessageAsJson); var m = json.RootElement;
            if (m.TryGetProperty("boot", out _)) core.PostWebMessageAsJson(Pack.Payload);
            else if (m.TryGetProperty("error", out var error)) Fail(new Exception(error.ToString()));
            else if (m.TryGetProperty("ready", out _))
            {
                Ready.TrySetResult(); Send("play", "idle"); Display(P.Visible); Team.Coordinate();
            }
            else if (m.TryGetProperty("audio", out var audio)) Speech.Completed(audio);
            else if (m.TryGetProperty("hit", out var h)) { hit = h.GetBoolean(); if (!held) Desktop.PassThrough(this, !hit); }
            else if (m.TryGetProperty("travel", out var dist)) Travel(dist.GetDouble());
            else if (m.TryGetProperty("roomAction", out var a)) Team.Action(this, a.ToString());
            else if (m.TryGetProperty("touch", out var z)) Touch(z.ToString());
        };
        core.Navigate(page);
    }
    void Fail(Exception e)
    {
        if (!Ready.TrySetException(e)) Team.Fail(e);
    }
    public void Send(string method, params object[] args)
    {
        if (Ready.Task.IsCompletedSuccessfully && IsLoaded)
            Web.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new[] { args.Prepend(method) }));
    }
    public void OpenChat() { Chat ??= new(this); UI.Present(Chat); }
    public void Configure() { Settings ??= new(this); UI.Present(Settings); }
    public void Display(bool show)
    {
        P.Visible = show;
        if (show) { Show(); Send("pause", paused); KeepVisible(); }
        else { Send("pause", true); Hide(); bubble.Hide(); }
    }
    public void Save()
    {
        if (IsVisible) { var b = this.Bounds(); P.X = b.X; P.Y = b.Y; }
        P.Save(FileName);
    }
    public void Assign(string scene, string station)
    {
        if (!Ready.Task.IsCompletedSuccessfully || !IsVisible) return;
        var t = Team.Track; var j = Team.Jobs;
        var stamp = JsonSerializer.Serialize(new
        {
            kind = scene,
            playing = t.Playing,
            name = t.Caption,
            artist = string.IsNullOrEmpty(t.Artist) && string.IsNullOrEmpty(t.Album) ? "Windows 媒体" : t.Artist,
            album = t.Album,
            art = scene == "listen" ? t.Art : "",
            count = station == "Codex" ? j.Count : 0,
            request = station == "Codex" && j.Review,
            station = Path.GetFileNameWithoutExtension(station),
            open = Team.Running.Contains(station)
        });
        if (lastRoom == stamp) return;
        if (scene != "none" && automatic) Play("idle");
        if (scene != "none" && dragging && !roomDrag) { roomDrag = true; Send("carry", false, 0); }
        Scene = scene; Station = station; lastRoom = stamp;
        Web.CoreWebView2.PostWebMessageAsJson("[[\"room\"," + stamp + "]]");
    }
    public void Press(Drawing.Point point)
    {
        anchor = point; origin = this.Bounds().Location; held = true; dragging = false; roomDrag = Scene != "none";
        if (automatic) Play("idle");
        if (sway) { sway = false; nextBeat = 0; Send("music", 0); }
    }
    public void Drag(Drawing.Point point)
    {
        int dx = point.X - anchor.X, dy = point.Y - anchor.Y;
        if (!dragging && Math.Abs(dx) + Math.Abs(dy) < 4) return;
        if (!dragging && !roomDrag) { Play("idle"); bubble.Hide(); }
        dragging = true;
        if (!roomDrag) Send("carry", true, Math.Tanh((origin.X + dx - this.Bounds().Left) / 16.0));
        this.Move(origin.X + dx, origin.Y + dy);
    }
    void Release(Point local)
    {
        if (!dragging) Send("tap", local.X, local.Y);
        ReleaseDrag();
    }
    public void ReleaseDrag()
    {
        held = false;
        if (dragging)
        {
            if (!roomDrag) { Send("carry", false, 0); Send("react", "body"); Say(Card.Line("landing")); }
            dragging = false; KeepVisible(); Save();
        }
        Desktop.PassThrough(this, !hit);
    }
    public void Zoom(int delta) => ResizePet(Math.Clamp(P.Size + Math.Sign(delta) * 24, 160, 720));
    void ResizePet(double value)
    {
        var b = this.Bounds(); var scale = VisualTreeHelper.GetDpi(this).DpiScaleX;
        P.Size = Width = Height = value;
        var size = (int)Math.Round(P.Size * scale);
        this.Move(b.Left + (b.Width - size) / 2, b.Bottom - size);
        Dispatcher.InvokeAsync(() => { KeepVisible(); Save(); }, DispatcherPriority.Loaded);
    }
    public void KeepVisible()
    {
        var b = this.Bounds(); var r = Forms.Screen.FromRectangle(b).WorkingArea;
        this.Move(Math.Clamp(b.X, r.X, Math.Max(r.X, r.Right - b.Width)), Math.Clamp(b.Y, r.Y, Math.Max(r.Y, r.Bottom - b.Height)));
    }
    void Touch(string zone)
    {
        var list = Card.lines[zone]; var index = lines.GetValueOrDefault(zone);
        lines[zone] = (index + 1) % list.Length;
        repeats = zone == LastZone && Now - lastTap < 1.2 ? repeats + 1 : 1;
        LastZone = zone; lastTap = Now;
        if (Mode == "sleep") Play("idle");
        if (zone == "shoe" && Scene == "none") { Play("walk"); until = Now + 6; }
        var text = repeats >= 4 ? Card.Line("repeat") : list[index];
        Say(text);
        if (P.ReadAloud && Chat?.Busy != true && !Speech.Busy) _ = Speech.Read(text);
    }
    public void Say(string text, Action? click = null)
    {
        if (!IsVisible) return;
        var brief = text.EnumerateRunes().Take(47).ToArray();
        var label = UI.Label(brief.Length > 46 ? string.Concat(brief.Take(45)) + "…" : text); label.MaxWidth = 238; label.TextWrapping = TextWrapping.Wrap;
        var b = UI.Button(label, click ?? OpenChat);
        bubble.Content = b; bubble.Show(); bubble.UpdateLayout(); PlaceBubble();
        dismissal.Stop(); dismissal.Start();
    }
    void PlaceBubble()
    {
        var b = this.Bounds(); var r = Forms.Screen.FromRectangle(b).WorkingArea; var a = bubble.Bounds();
        bubble.Move(Math.Clamp(b.X + (b.Width - a.Width) / 2, r.X, Math.Max(r.X, r.Right - a.Width)),
            Math.Max(r.Top, b.Top - a.Height + (Scene == "none" ? b.Height / 7 : 0)));
    }
    public void Play(string mode, bool auto = false)
    {
        perch = 0; paused = false;
        Mode = mode; turn = until = 0; automatic = auto; nextIdle = Now + 15;
        Send("rest", mode == "park", mode == "sleep");
        if (mode == "park")
        {
            var b = this.Bounds(); var r = Forms.Screen.FromRectangle(b).WorkingArea;
            this.Move(b.X, r.Bottom - b.Height + (int)(b.Height * .06));
        }
        if (mode == "demo") right = false;
        Send("direction", right);
        Send("play", mode is "park" or "sleep" ? "idle" : mode);
    }
    void Travel(double distance)
    {
        if (paused || held || turn > 0 || Scene != "none" || Mode is not ("walk" or "run" or "fly")) return;
        var b = this.Bounds(); var r = Forms.Screen.FromRectangle(b).WorkingArea;
        var min = r.Left - b.Width / 10; var max = r.Right - b.Width * 9 / 10;
        if (automatic) foreach (var other in Team.Pets.Where(p => p != this && p.IsVisible && p.Scene != "none"))
        {
            var o = other.Bounds(); if (o.Bottom <= b.Top || o.Top >= b.Bottom) continue;
            if (o.Left < b.Left) min = Math.Max(min, o.Right - b.Width / 5); else max = Math.Min(max, o.Left - b.Width * 4 / 5);
        }
        if (min >= max) { Play("idle"); return; }
        travelRemainder += distance * VisualTreeHelper.GetDpi(this).DpiScaleX;
        int step = (int)travelRemainder; travelRemainder -= step;
        int x = Math.Clamp(b.X + (right ? step : -step), min, max);
        this.Move(x, b.Y);
        if (right ? x >= max : x <= min)
        {
            if (automatic) Play("idle");
            else { Send("play", "idle"); turn = Now + 1; }
        }
    }
    public void Tick(double idle)
    {
        if (!IsVisible || !Ready.Task.IsCompletedSuccessfully) return;
        var pos = Forms.Cursor.Position; var local = PointFromScreen(new Point(pos.X, pos.Y));
        if (local != lastLocal || pos != lastCursor)
        {
            Send("cursor", local.X, local.Y, P.MouseResponse && !P.Quiet && pos != lastCursor);
            lastLocal = local; lastCursor = pos;
        }
        if (held || paused) return;
        if (perch != 0)
        {
            if (!Desktop.GetWindowRect(perch,out var box) || box.Left <= -30000) { Play("idle"); KeepVisible(); }
            else
            {
                var b = this.Bounds();
                var area = Forms.Screen.FromHandle(perch).WorkingArea;
                int x = Math.Clamp(box.Right-(int)(b.Width*.73), area.Left, Math.Max(area.Left,area.Right-b.Width));
                int y = Math.Clamp(box.Top-(int)(b.Height*.75), area.Top, Math.Max(area.Top,area.Bottom-b.Height));
                if (x!=b.X || y!=b.Y) this.Move(x,y);
            }
        }
        if (!hit) hover = 0;
        else if (hover == 0) hover = Now;
        else if (P.MouseResponse && Free && Scene == "none" && Now - hover > 1.5) { Send("react","cheek"); hover = Now + 30; }
        if (turn > 0 && Now >= turn) { turn = 0; right = !right; Send("direction", right); Send("play", Mode); }
        if (until > 0 && Now >= until || automatic && (idle < P.IdleSeconds || P.Quiet || !P.Wander)) Play("idle");
        bool music = Team.Track.Playing && P.Sway && Available && !automatic && Now - lastTap > 3;
        if (!music) { if (sway) Send("music", 0); sway = false; nextBeat = 0; }
        else if (nextBeat == 0) nextBeat = Now + Random.Shared.Next(3, 13);
        else if (Now >= nextBeat)
        {
            sway = !sway; Send("music", sway ? 96 : 0); nextBeat = Now + (sway ? Random.Shared.Next(18, 36) : Random.Shared.Next(60, 151));
        }
        if (Mode == "idle" && !P.Quiet && P.Wander && !hit && !sway && Scene == "none" &&
            idle >= P.IdleSeconds && Now >= nextIdle && !bubble.IsVisible)
        {
            switch (++idleCount % 4)
            {
                case 2: Send("react", Card.rigProfile == "gemini" ? "charm" : "wing"); nextIdle = Now + 15; break;
                case 0: Send("react", "tail"); nextIdle = Now + 25; break;
                default: Play("walk", true); until = Now + Random.Shared.Next(4, 8); break;
            }
        }
    }
    public void Perch()
    {
        Play("park"); perch = Desktop.LastExternal; Team.Coordinate();
    }
    public ContextMenu Menu()
    {
        var m = new ContextMenu { PlacementTarget = this };
        void Add(string label, Action action, bool check = false)
        {
            var item = new MenuItem { Header = label, IsChecked = check }; item.Click += (_, _) => action(); m.Items.Add(item);
        }
        Add("通讯录", Team.Contacts); Add("和" + NameTag + "聊天", OpenChat); Add("陪伴设置", Configure);
        m.Items.Add(new Separator());
        foreach (var (label, mode) in new[] { ("自由活动", "idle"), ("散步", "walk"), ("跑步", "run"), ("飞行", "fly"), ("停靠任务栏", "park"), ("打盹", "sleep"), ("原地演示", "demo") })
            Add(label, () => { Play(mode); Team.Coordinate(); }, Mode == mode);
        Add("坐到前台窗口边", Perch, perch != 0);
        Add("换个方向", () => { right = !right; Send("direction",right); });
        Add("摸摸头", () => { Send("react","pat"); Say(Card.Line("head")); });
        var display = new MenuItem { Header = "大小与骨骼" };
        foreach (var (label, size) in new[] { ("小号",290),("标准",410),("大号",560),("特大",720) })
        {
            var option = new MenuItem { Header = label, IsChecked = P.Size == size };
            option.Click += (_,_) => ResizePet(size); display.Items.Add(option);
        }
        var bones = new MenuItem { Header = "显示骨骼", IsChecked = skeleton };
        bones.Click += (_,_) => Send("toggle", skeleton = !skeleton); display.Items.Add(bones); m.Items.Add(display);
        Add(paused ? "继续播放" : "暂停动作", () => { paused = !paused; Team.Coordinate(); Send("pause",paused); });
        Add("回到屏幕右下角", () =>
        {
            Play("idle"); var r = Forms.Screen.PrimaryScreen!.WorkingArea; var b = this.Bounds();
            this.Move(r.Right-b.Width,r.Bottom-b.Height); Save();
        });
        Add("挥手", () => { Send("react", "wave"); Say(Card.Line("wave")); });
        Add("安静模式", () => { P.Quiet = !P.Quiet; Play("idle"); Send("unfollow"); Team.Coordinate(); Save(); }, P.Quiet);
        m.Items.Add(new Separator());
        Add("自动分工", () => Team.Choose("none")); Add("办公桌", () => Team.Choose("work", this)); Add("听音室", () => Team.Choose("listen", this));
        if (Scene != "none") Add("收起这个场景", () => Team.Action(this,"close"));
        if (Card.id == "dragon")
        {
            Add(Chat?.Armed == true ? "关闭语音唤醒" : "开启语音唤醒", () => { Chat ??= new(this); Chat.Arm(!Chat.Armed); });
            Add("Codex 角色制作…",Sharing.Creator);
        }
        Add("集合", Team.Gather); Add("收起" + NameTag, () => Team.Toggle(this, false)); Add("退出", Team.Quit);
        return m;
    }
}