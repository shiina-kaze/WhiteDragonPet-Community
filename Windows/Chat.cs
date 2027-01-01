using System.Speech.Recognition;
using System.Text.RegularExpressions;
using System.Windows.Input;
using Microsoft.Win32;

namespace Dragon;

static class Pictures
{
    public static byte[] Encode(BitmapSource src)
    {
        double scale = Math.Min(1, 1600.0 / Math.Max(src.PixelWidth, src.PixelHeight));
        if (scale < 1) src = new TransformedBitmap(src, new ScaleTransform(scale, scale));
        var enc = new JpegBitmapEncoder { QualityLevel = 86 }; enc.Frames.Add(BitmapFrame.Create(src));
        using var ms = new MemoryStream(); enc.Save(ms); return ms.ToArray();
    }
    public static BitmapSource Load(Stream stream) => BitmapFrame.Create(stream, BitmapCreateOptions.None, BitmapCacheOption.OnLoad);
    public static Drawing.Bitmap Capture(Drawing.Rectangle r)
    {
        var bmp = new Drawing.Bitmap(r.Width, r.Height, System.Drawing.Imaging.PixelFormat.Format24bppRgb);
        using var g = Drawing.Graphics.FromImage(bmp);
        g.CopyFromScreen(r.Location, Drawing.Point.Empty, r.Size); return bmp;
    }
    public static BitmapSource? Snip()
    {
        using var f = new Forms.Form
        {
            FormBorderStyle = Forms.FormBorderStyle.None,
            ShowInTaskbar = false,
            TopMost = true,
            BackColor = Drawing.Color.Black,
            Opacity = .24,
            Cursor = Forms.Cursors.Cross,
            StartPosition = Forms.FormStartPosition.Manual,
            Bounds = Forms.SystemInformation.VirtualScreen
        };
        Drawing.Point? start = null; Drawing.Rectangle rect = default;
        f.KeyDown += (_, e) => { if (e.KeyCode == Forms.Keys.Escape) f.Close(); };
        f.MouseDown += (_, e) => { if (e.Button == Forms.MouseButtons.Right) f.Close(); else start = Forms.Cursor.Position; };
        f.MouseMove += (_, _) =>
        {
            if (start is not { } a) return; var b = Forms.Cursor.Position;
            rect = Drawing.Rectangle.FromLTRB(Math.Min(a.X, b.X), Math.Min(a.Y, b.Y), Math.Max(a.X, b.X), Math.Max(a.Y, b.Y));
            f.Invalidate();
        };
        f.Paint += (_, e) => { if (!rect.IsEmpty) e.Graphics.FillRectangle(Drawing.Brushes.White, f.RectangleToClient(rect)); };
        f.MouseUp += (_, _) => { if (rect.Width > 2 && rect.Height > 2) f.DialogResult = Forms.DialogResult.OK; else f.Close(); };
        if (f.ShowDialog() != Forms.DialogResult.OK) return null;
        using var bmp = Capture(rect); using var stream = new MemoryStream();
        bmp.Save(stream, System.Drawing.Imaging.ImageFormat.Bmp); stream.Position = 0; return Load(stream);
    }
}

sealed class Chat : PanelWindow
{
    readonly Pet pet;
    readonly TextBox input = UI.Input();
    readonly StackPanel rows = new();
    readonly ScrollViewer scroll;
    readonly TextBlock provider = UI.Label("", 12, UI.Muted), status = UI.Label("", 12, UI.Muted);
    readonly Image preview = new() { Height = 68, MaxWidth = 180, Stretch = Stretch.Uniform };
    readonly StackPanel attachment;
    readonly Button send, mic;
    readonly CheckBox automatic = UI.Check("随消息附屏", false);
    CancellationTokenSource? pending;
    SpeechRecognitionEngine? recognizer;
    public bool Busy => pending != null || recognizer != null;
    public bool Armed { get; private set; }
    bool spoken;
    byte[]? photo;
    bool closed;
    public Chat(Pet p) : base(p.NameTag + " · 对话", 486, 664)
    {
        pet = p; scroll = UI.Scroll(rows);
        var heading = new StackPanel(); heading.Children.Add(UI.Label(p.NameTag, 18)); heading.Children.Add(provider);
        var top = UI.Across(UI.Row(UI.Button("‹ 通讯录", () => { p.Team.Contacts(); Hide(); }), UI.Face(p, 40), heading), UI.Button("设置", p.Configure));
        var foot = new StackPanel(); var items = foot.Children;
        status.TextWrapping = TextWrapping.Wrap; items.Add(status);
        attachment = UI.Row(preview, UI.Button("移除图片", () => Attach(null))); items.Add(attachment);
        items.Add(UI.Row(UI.Button("附图", Pick), UI.Button("框选", () => Capture(true)), UI.Button("截屏", () => Capture(false)),
            mic = UI.Button("语音输入", () => Listen()), automatic));
        automatic.Checked += (_, _) =>
        {
            if (MessageBox.Show(this, "之后每次手动发送将附上伙伴所在屏幕。切换接口或关闭聊天后停止。", "随消息附屏", MessageBoxButton.OKCancel) != MessageBoxResult.OK)
                automatic.IsChecked = false;
        };
        input.AcceptsReturn = true; input.TextWrapping = TextWrapping.Wrap; input.MinHeight = 60; input.MaxHeight = 125;
        input.VerticalScrollBarVisibility = ScrollBarVisibility.Auto;
        input.PreviewKeyDown += (_, e) =>
        {
            if (e.Key == Key.Enter && !Keyboard.Modifiers.HasFlag(ModifierKeys.Shift)) { e.Handled = true; Send(); }
            if (e.Key == Key.V && Keyboard.Modifiers == ModifierKeys.Control && Clipboard.ContainsImage())
            { e.Handled = true; Attach(Clipboard.GetImage()); }
        };
        items.Add(UI.Across(input, send = UI.Button("发送", Send, true)));
        Content = UI.Frame(top, scroll, foot); ResetScope();
        Closed += (_, _) => { closed = true; pending?.Cancel(); Arm(false); StopVoice(); pet.Chat = null; };
        IsVisibleChanged += (_, _) => { if (!IsVisible) { if (!Armed) { StopMic(); StopVoice(); } automatic.IsChecked = false; } };
    }
    public void ResetScope()
    {
        automatic.IsChecked = false; pending?.Cancel(); StopVoice(); Attach(null); input.Clear();
        provider.Text = pet.P.Current.Name; rows.Children.Clear(); Add(false, pet.Card.greeting);
        foreach (var line in pet.P.Lines.Where(x => x.Scope == pet.P.Current.Scope)) Add(line.Mine, line.Text);
        status.Text = "Enter 发送，Shift + Enter 换行。可粘贴图片。";
    }
    void Add(bool mine, string text)
    {
        var label = UI.Label(text); label.TextWrapping = TextWrapping.Wrap; label.MaxWidth = 335;
        var b = UI.Card(label); b.HorizontalAlignment = mine ? HorizontalAlignment.Right : HorizontalAlignment.Left;
        if (mine) b.Background = UI.Tint;
        var menu = new ContextMenu(); var copy = new MenuItem { Header = "复制" }; copy.Click += (_, _) => Clipboard.SetText(text);
        menu.Items.Add(copy); b.ContextMenu = menu; rows.Children.Add(b); scroll.ScrollToEnd();
    }
    public void Attach(BitmapSource? source)
    {
        photo = source == null ? null : Pictures.Encode(source);
        preview.Source = source; attachment.Visibility = source == null ? Visibility.Collapsed : Visibility.Visible;
    }
    void Pick()
    {
        var open = new OpenFileDialog { Filter = "图片|*.png;*.jpg;*.jpeg;*.bmp;*.gif" };
        if (open.ShowDialog(this) != true) return;
        try { using var stream = File.OpenRead(open.FileName); Attach(Pictures.Load(stream)); }
        catch (Exception e) { status.Text = e.Message; }
    }
    async Task<BitmapSource?> Picture(bool snip)
    {
        var r = Forms.Screen.FromHandle(pet.Handle()).Bounds;
        var windows = Application.Current.Windows.Cast<Window>().Where(w => w.IsVisible).ToArray();
        try
        {
            foreach (var w in windows) w.Opacity = 0;
            await Task.Delay(180);
            if (snip) return Pictures.Snip();
            using var bmp = Pictures.Capture(r); using var ms = new MemoryStream();
            bmp.Save(ms, System.Drawing.Imaging.ImageFormat.Bmp); ms.Position = 0; return Pictures.Load(ms);
        }
        finally { foreach (var w in windows) w.Opacity = 1; }
    }
    async void Capture(bool snip)
    {
        try { if (await Picture(snip) is { } image) Attach(image); } catch (Exception e) { status.Text = e.Message; }
    }
    async void Send()
    {
        if (pending != null) { pending.Cancel(); StopVoice(); return; }
        string q = input.Text.Trim(); if (q == "" && photo == null) return;
        if (q == "") q = "看看这张图。";
        var p = pet.P; var svc = p.Current; var scope = svc.Scope;
        StopVoice(); StopMic(); var cts = pending = new CancellationTokenSource(TimeSpan.FromSeconds(100));
        send.Content = "停止"; input.IsReadOnly = true; status.Text = "正在等回复…";
        try
        {
            string reply;
            if (photo == null && Command(q) is { } local) reply = local;
            else
            {
                var jpg = photo;
                if (jpg == null && automatic.IsChecked == true) jpg = Pictures.Encode((await Picture(false))!);
                cts.Token.ThrowIfCancellationRequested();
                var rated = jpg != null && svc.Vision != "" ? svc with { Model = svc.Vision } : svc;
                var price = p.Rate(rated);
                var result = await svc.Ask(p.Prompt(pet.Card, q), jpg, cts.Token);
                pet.Team.Usage.Record(pet.Card.id, result.Usage, price, Kind.Chat, jpg != null);
                var action = Split(result.Text);
                reply = action.Text;
                if (reply == "") throw new InvalidDataException("模型没有返回文字。");
                pet.Send("react", action.Gesture);
            }
            if (cts.IsCancellationRequested || p.Current.Scope != scope || closed) return;
            Add(true, q); Add(false, reply); p.Lines.Add(new(scope, true, q)); p.Lines.Add(new(scope, false, reply));
            pet.Save(); Attach(null); input.Clear(); status.Text = "已回复";
            pet.Say(reply);
            if (spoken) await pet.Speech.Read(reply);
            else if (p.ReadAloud) _ = pet.Speech.Read(reply);
        }
        catch (OperationCanceledException) { status.Text = "已停止或超时。"; }
        catch (Exception e) { status.Text = e.Message; }
        finally { pending = null; cts.Dispose(); send.Content = "发送"; input.IsReadOnly = false; input.Focus();
            if (Armed && !closed) Listen(spoken);
            spoken = false;
        }
    }
    public static (string Gesture, string Text) Split(string text)
    {
        text = text.Trim();
        var tags = new Dictionary<string, string> { ["微笑"]="cheek", ["得意"]="tail", ["挥手"]="wave", ["思考"]="charm",
            ["开心"]="wing", ["害羞"]="pat", ["惊讶"]="horn", ["难过"]="body" };
        foreach (var (tag, gesture) in tags)
            if (text.StartsWith($"[{tag}]") || text.StartsWith($"【{tag}】")) return (gesture, text[4..].Trim());
        return ("cheek", text);
    }
    string? Command(string text)
    {
        var q = text.Trim("，。！？!?~～ ".ToCharArray());
        if (text.StartsWith("记住：") || text.StartsWith("记住:"))
        {
            if (text[3..].Trim() == "") return "想让我记住什么？";
            pet.P.Memory = (pet.P.Memory + "\n" + text[3..]).Trim();
            return pet.Card.Line("remember");
        }
        switch (q)
        {
            case "几点了": case "现在几点": return pet.Card.Line("time").Replace("{time}", DateTime.Now.ToString("HH:mm"));
            case "坐在窗口上": pet.Perch(); return pet.Card.Line("park");
            case "电量": case "看看电量": case "还剩多少电":
                var power = Forms.SystemInformation.PowerStatus;
                return power.BatteryChargeStatus.HasFlag(Forms.BatteryChargeStatus.NoSystemBattery) ? "这台电脑没有报告电池电量。" :
                    $"还剩 {power.BatteryLifePercent:P0}，" + (power.PowerLineStatus == Forms.PowerLineStatus.Online ? "接着电源呢。" : "正在用电池。");
            case "打开下载": case "打开下载文件夹":
                Sharing.Open("shell:Downloads"); return "下载文件夹打开啦。";
            case "挥手": pet.Send("react", "wave"); return pet.Card.Line("wave");
            case "播放音乐": case "放音乐": case "暂停音乐":
                if (pet.Team.Track.Playing != (q != "暂停音乐")) pet.Team.Transport("toggle");
                return pet.Card.Line(q == "暂停音乐" ? "quiet" : "song");
            case "上一首": case "下一首": pet.Team.Transport(q == "上一首" ? "prev" : "next"); return pet.Card.Line("song");
            case "正在播放": return pet.Team.Track.Caption;
            case "安静": case "安静模式": case "恢复陪伴":
                pet.P.Quiet = q != "恢复陪伴"; pet.Play("idle"); pet.Team.Coordinate(); return pet.Card.Line(pet.P.Quiet ? "quiet" : "idle");
        }
        string? mode = q switch { "散步"=>"walk", "跑步"=>"run", "飞起来" or "飞行"=>"fly", "回来" or "待机"=>"idle",
            "睡觉"=>"sleep", "坐在任务栏上"=>"park", _=>null };
        if (mode == null) return null;
        pet.Play(mode); pet.Team.Coordinate(); return pet.Card.Line(mode);
    }
    void StopVoice() => pet.Speech.Stop();
    public void Arm(bool enabled)
    {
        StopMic(); Armed = enabled; pet.Settings?.WakeStatus();
        if (enabled) Listen(false);
    }
    void StopMic()
    {
        var active = recognizer; recognizer = null; active?.RecognizeAsyncCancel(); active?.Dispose(); mic.Content = "语音输入";
    }
    void Listen(bool follow = false)
    {
        if (recognizer != null) { Arm(false); return; }
        if (pending != null) return;
        try
        {
            StopVoice();
            var language = SpeechRecognitionEngine.InstalledRecognizers().FirstOrDefault(r => r.Culture.Name == "zh-CN")
                ?? throw new InvalidOperationException("请先安装 Windows 中文语音识别。");
            var r = recognizer = new SpeechRecognitionEngine(language);
            r.LoadGrammar(new DictationGrammar()); r.SetInputToDefaultAudioDevice();
            r.InitialSilenceTimeout = TimeSpan.FromSeconds(Armed && !follow ? 48 : 9);
            r.RecognizeCompleted += (_, e) => Dispatcher.InvokeAsync(() =>
            {
                if (recognizer != r) return;
                recognizer = null; r.Dispose(); mic.Content = "语音输入";
                if (e.Error != null) { Arm(false); status.Text = e.Error.Message; return; }
                string words = e.Cancelled ? "" : e.Result?.Text.Trim() ?? "";
                if (!Armed)
                {
                    if (words != "") { input.AppendText(words); input.Focus(); status.Text = "请核对后发送。"; }
                    else status.Text = "没听清，请再试一次。";
                    return;
                }
                var matches = Regex.Matches(words, @"小\s*白\s*[龙龍隆笼]");
                if (matches.Count > 0) words = words[(matches[^1].Index + matches[^1].Length)..].Trim("，。！？!? ".ToCharArray());
                else if (!follow) { Listen(false); return; }
                if (words == "") { if (matches.Count > 0) pet.Say("嗯？我在。"); Listen(matches.Count > 0); return; }
                if (words is "停止聆听" or "关闭语音") { Arm(false); pet.Say("麦克风已关闭。"); return; }
                if (words is "结束对话" or "先这样" or "不用了" or "再见") { pet.Say("好，我在这儿。"); Listen(false); return; }
                if (input.Text != "" || photo != null) { Arm(false); pet.Say("聊天框里还有内容。先处理它，再叫我吧。"); return; }
                spoken = true; input.Text = words; Send();
            });
            r.RecognizeAsync(RecognizeMode.Single); status.Text = Armed && !follow ? "等待「小白龙」" : "正在听普通话…"; mic.Content = "结束录音";
        }
        catch (Exception e) { Arm(false); status.Text = e.Message; pet.Say(e.Message); }
    }
}
