using System.Windows.Controls.Primitives;
using System.Windows.Threading;
using Microsoft.Win32;

namespace Dragon;

sealed class Settings : PanelWindow
{
    readonly Pet pet;
    Profile P => pet.P;
    Ledger Usage => pet.Team.Usage;
    readonly TextBlock service = UI.Label("", 12, UI.Accent);
    readonly StackPanel body = new(), usage = new(), prices = new(), api = new(), voice = new();
    readonly UniformGrid tabs = new() { Rows = 1 };
    readonly ScrollViewer scroll;
    readonly DispatcherTimer clock = new() { Interval = TimeSpan.FromMinutes(1) };
    CancellationTokenSource? listing, testing;
    bool all;
    int page;
    readonly TextBlock message = Note("");
    readonly Button preview;
    readonly string[] wires = ["responses", "chat", "claude", "gemini"];
    public Settings(Pet p) : base(p.NameTag + "的设置 · 桌伴工坊", 480, 864)
    {
        pet = p;
        var head = UI.Across(UI.Row(UI.Button("‹", () => { p.Team.Contacts(); Close(); }), UI.Face(p,44),
            UI.Column(UI.Label(p.NameTag + "的设置", 18), service)), UI.Button("完成", Close));
        preview = UI.Button("试听台词", async () => { if (pet.Speech.Busy) pet.Speech.Stop(); else await pet.Speech.Read(pet.Card.greeting); });
        scroll = UI.Scroll(body);
        Content = UI.Frame(UI.Column(head, UI.Rule(), tabs), scroll, new Border());
        Usage.Changed += DrawUsage;
        p.Speech.Changed += VoiceStatus;
        clock.Tick += (_, _) => DrawUsage(); clock.Start();
        Closed += (_, _) =>
        {
            listing?.Cancel(); testing?.Cancel(); clock.Stop(); Usage.Changed -= DrawUsage;
            p.Speech.Changed -= VoiceStatus; p.Settings = null; p.Save();
        };
        Select(0);
    }
    static TextBlock Note(string text)
    {
        var block = UI.Label(text, 12, UI.Muted);
        block.TextWrapping = TextWrapping.Wrap; return block;
    }
    static ComboBox Pick(string[] items, int index, Action<int> change)
    {
        var combo = new ComboBox { ItemsSource = items, SelectedIndex = index, Padding = new Thickness(8,5,8,5),
            Foreground = UI.Ink, Margin = new Thickness(3), BorderBrush = UI.Line, Background = Brushes.White };
        combo.SelectionChanged += (_, _) => { if (combo.SelectedIndex >= 0) change(combo.SelectedIndex); };
        return combo;
    }
    static TextBox Field(string value, Action<string> change)
    {
        var b = UI.Input(value); b.TextChanged += (_, _) => change(b.Text); return b;
    }
    static DockPanel Pair(string name, UIElement value)
    {
        var label = UI.Label(name,13); label.Width = 94;
        var row = new DockPanel(); row.Children.Add(label); row.Children.Add(value); return row;
    }
    static DockPanel Toggle(string name, bool value, Action<bool> change)
    {
        var host = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
        void Draw()
        {
            host.Children.Clear();
            host.Children.Add(UI.Switch(value, () => { value = !value; Draw(); change(value); }));
        }
        Draw();
        var row = UI.Across(UI.Label(name,13),host); row.Margin = new Thickness(0,4,0,4); return row;
    }
    void Section(string title, UIElement content)
    {
        var label = UI.Label(title, 14); label.FontWeight = FontWeights.SemiBold; label.Margin = new Thickness(6,15,4,4);
        body.Children.Add(label); body.Children.Add(UI.Card(content));
    }
    public void Select(int index)
    {
        listing?.Cancel(); page = index; foreach (var card in body.Children.OfType<Border>()) card.Child = null;
        body.Children.Clear(); tabs.Children.Clear(); scroll.ScrollToTop();
        service.Text = P.Current.Name;
        foreach (var (name, n) in new[] { ("用量与接口",0), ("语音配音",1), ("陪伴与记忆",2) })
            tabs.Children.Add(UI.Button(name, () => Select(n), index == n));
        if (index == 0)
        {
            Section("用量与费用", usage); DrawUsage();
            Section("对话与接口", api); DrawApi();
        }
        else if (index == 1)
        {
            Section(pet.NameTag + "的声音", voice); DrawVoice();
            if (pet.Card.id == "dragon")
            {
                var wake = new StackPanel();
                void Draw()
                {
                    wake.Children.Clear();
                    wake.Children.Add(Toggle("本次运行时，听到「小白龙」后回应", pet.Chat?.Armed == true, enabled =>
                    {
                        pet.Chat ??= new(pet);
                        pet.Chat.Arm(enabled);
                    }));
                }
                Draw();
                Section("语音唤醒", UI.Column(wake, UI.Rule(), Note("普通话在本机识别。回答后 9 秒内可追问，说「结束对话」回到待命，说「关闭语音」关闭麦克风。")));
            }
        }
        else Companion();
    }
    void DrawUsage()
    {
        if (page != 0) return;
        var c = usage.Children; c.Clear();
        var (hour, basis) = Usage.Forecast(pet.Card.id, P.Rate(P.Current));
        c.Add(UI.Label($"约 {hour.Count / 1000.0:F1}k token/时 · {hour.Amount}/时",18,UI.Accent));
        c.Add(Note(pet.NameTag + " · " + basis)); c.Add(Note("按单价估算，以服务商账单为准")); c.Add(UI.Rule());
        var group = new UniformGrid { Rows = 1 };
        group.Children.Add(UI.Button(pet.NameTag, () => { all = false; DrawUsage(); }, !all));
        group.Children.Add(UI.Button("全部角色", () => { all = true; DrawUsage(); }, all)); c.Add(group); c.Add(UI.Rule());
        var table = new Grid();
        foreach (var weight in new[] { 1.1, 1.25, 1.2, .95 }) table.ColumnDefinitions.Add(new() { Width = new GridLength(weight, GridUnitType.Star) });
        void Row(params string[] cells)
        {
            int n = table.RowDefinitions.Count; table.RowDefinitions.Add(new());
            for (int i = 0; i < cells.Length; ++i)
            {
                var label = UI.Label(cells[i],13,n == 0 ? UI.Muted : UI.Ink);
                var view = new Viewbox { Child = label, StretchDirection = StretchDirection.DownOnly,
                    HorizontalAlignment = i == 0 ? HorizontalAlignment.Left : HorizontalAlignment.Right };
                Grid.SetColumn(view,i); Grid.SetRow(view,n); table.Children.Add(view);
            }
        }
        Row("范围","Token","费用","估算请求");
        string? scope = all ? null : pet.Card.id;
        var rows = Usage.Totals(scope);
        string[] names = ["本次对话","今日","本次启动","累计"];
        for (int i=0;i<4;i++) Row(names[i],rows[i].Count.ToString("N0"),rows[i].Amount,rows[i].Estimates + " 次");
        c.Add(table);
        c.Add(UI.Across(Note(rows[3].Unknown == 0 ? "" : rows[3].Unknown + " 次未定价"),UI.Button("重置统计", () =>
        {
            if (MessageBox.Show(this,"保留聊天、记忆和自定义单价。","重置" + (all ? "全部角色" : pet.NameTag) + "的用量统计？",
                MessageBoxButton.OKCancel) == MessageBoxResult.OK) Usage.Reset(scope);
        })));
        if (Usage.Error != "") c.Add(Note(Usage.Error));
    }
    void DrawPrices()
    {
        var c = prices.Children; c.Clear();
        var id = Profile.PriceId(P.Current);
        var rate = P.Rate(P.Current);
        var heading = new StackPanel();
        void Title()
        {
            heading.Children.Clear();
            heading.Children.Add(UI.Across(UI.Label("元 / 百万 Token",13), P.Prices.ContainsKey(id) ?
                UI.Button("恢复参考价", () => { P.Prices.Remove(id); DrawPrices(); DrawUsage(); }) :
                Note(rate == null ? "请填写单价" : "模型参考价")));
        }
        Title(); c.Add(heading);
        var grid = new UniformGrid { Rows = 1 }; c.Add(grid);
        var boxes = new[] { rate?.Input, rate?.Output, rate?.Cached }.Select(v => UI.Input(v?.ToString() ?? "0")).ToArray();
        var labels = new[] { "输入", "输出", "缓存读取" };
        for (int i=0;i<3;i++)
        {
            var box = boxes[i]; box.Name = "Price" + i; grid.Children.Add(UI.Column(Note(labels[i]),box));
            box.TextChanged += (_,_) =>
            {
                var values = new decimal[3];
                for (int k=0;k<3;k++)
                    if (!decimal.TryParse(boxes[k].Text, System.Globalization.NumberStyles.AllowDecimalPoint,
                        null, out values[k]) || values[k] < 0) { boxes[k].BorderBrush = Brushes.IndianRed; return; }
                box.BorderBrush = UI.Line;
                P.Prices[id] = new(values[0],values[1],values[2]); Title(); DrawUsage();
            };
        }
    }
    void Change(Service next)
    {
        bool reset = P.Current.Scope != next.Scope;
        P.Services[P.Selected] = next;
        P.VisionScope = null;
        if (reset) pet.Chat?.ResetScope();
        DrawPrices(); DrawUsage();
    }
    void DrawApi()
    {
        listing?.Cancel();
        var c = api.Children; c.Clear(); service.Text = P.Current.Name;
        c.Add(Pair("怎么称呼你",Field(P.Nickname,v => P.Nickname = v)));
        c.Add(Pair("当前使用",Pick(P.Services.Select(s => s.Name).ToArray(),P.Selected,i =>
        { P.Selected = i; P.VisionScope = null; pet.Chat?.ResetScope(); DrawApi(); DrawUsage(); })));
        var hint = Note("");
        var model = new ComboBox { IsEditable = true, IsTextSearchEnabled = false, Margin = new Thickness(3),
            Padding = new Thickness(6), Text = P.Current.Model, MinHeight = 31 };
        async void Refresh()
        {
            listing?.Cancel();
            using var token = listing = new CancellationTokenSource(TimeSpan.FromSeconds(15));
            var svc = P.Current; hint.Text = "正在获取语言模型…";
            try
            {
                var ids = await svc.Catalog(token.Token);
                if (listing != token || token.IsCancellationRequested) return;
                var selected = model.Text;
                model.ItemsSource = ids; model.Text = selected;
                hint.Text = $"可选 {ids.Length} 个语言模型";
            }
            catch (Exception e) { if (listing == token) hint.Text = token.IsCancellationRequested ? "获取模型已停止或超时。" : e.Message; }
            finally { if (listing == token) listing = null; }
        }
        if (P.Current.Wire != "codex")
        {
            model.AddHandler(TextBoxBase.TextChangedEvent, new TextChangedEventHandler((_,args) =>
            {
                if (args.OriginalSource is not TextBox input) return;
                var value = input.Text.Trim();
                if (P.Current.Model != value) Change(P.Current with { Model = value });
            }));
            c.Add(Pair("语言模型",UI.Across(model,UI.Button("刷新",Refresh))));
            c.Add(hint);
        }
        else c.Add(Note("使用本机已登录的 Codex 和对应额度。"));
        c.Add(UI.Rule()); c.Add(prices); DrawPrices(); c.Add(UI.Rule());
        var add = UI.Button("添加 API…", () =>
        {
            var menu = new ContextMenu();
            foreach (var template in Service.Templates.Where(x => x.Wire != "codex"))
            {
                var item = new MenuItem { Header = template.Name };
                item.Click += (_,_) =>
                {
                    string name = template.Name;
                    for (int i=2;P.Services.Any(s => s.Name == name);i++) name = template.Name + " " + i;
                    P.Services = [.. P.Services, template with { Name = name, Id = Guid.NewGuid().ToString("N") }];
                    P.Selected = P.Services.Length - 1; P.VisionScope = null; pet.Chat?.ResetScope(); DrawApi(); DrawUsage();
                };
                menu.Items.Add(item);
            }
            menu.IsOpen = true;
        });
        var actions = UI.Row(add); c.Add(actions);
        if (P.Selected >= 2 && P.Current.Wire != "codex" && P.Current.Name != pet.Card.platform)
            actions.Children.Add(UI.Button("移除配置", () =>
            {
                if (MessageBox.Show(this,"移除这套接口及其密钥。本机聊天记录保留。","移除「" + P.Current.Name + "」？",
                    MessageBoxButton.OKCancel) != MessageBoxResult.OK) return;
                P.Services = P.Services.Where((_,i) => i != P.Selected).ToArray(); P.Selected = 0; P.VisionScope = null;
                pet.Chat?.ResetScope(); DrawApi(); DrawUsage();
            }));
        if (P.Current.Wire == "codex") return;
        var key = new PasswordBox { Margin = new Thickness(3), Padding = new Thickness(6), BorderBrush = UI.Line };
        c.Add(Pair("协议",Pick(["OpenAI Responses","Chat Completions","Claude Messages","Gemini GenerateContent"],
            Array.IndexOf(wires,P.Current.Wire),i => { Change(P.Current with { Wire = wires[i] }); DrawApi(); })));
        c.Add(Pair("根地址",Field(P.Current.Root,v =>
        {
            listing?.Cancel(); key.Clear(); model.ItemsSource = null;
            Change(P.Current.Edit(v, P.Current.Model,P.Current.Vision,"",false)); hint.Text = "请为当前地址保存密钥。";
        })));
        c.Add(Pair("看图模型",Field(P.Current.Vision,v => Change(P.Current with { Vision = v.Trim() }))));
        c.Add(Note("看图模型留空时沿用语言模型。不同接口的聊天上下文相互独立。"));
        c.Add(Pair("API Key",key));
        var status = Note(P.Current.Secret == "" ? "密钥仅在本机加密保存。" : "已保存的密钥不回显。");
        void Store(bool clear)
        {
            try
            {
                if (!clear && string.IsNullOrWhiteSpace(key.Password)) { status.Text = "请输入 API 密钥。"; return; }
                if (!clear) Service.Origin(P.Current.Root);
                Change(P.Current.Edit(P.Current.Root,P.Current.Model,P.Current.Vision,key.Password,clear));
                key.Clear(); pet.Save(); status.Text = clear ? "已删除当前地址的密钥。" : "已加密保存。";
                if (!clear) Refresh();
            }
            catch (Exception e) { status.Text = e.Message; }
        }
        async void Test()
        {
            if (testing != null) return;
            if (key.Password != "") { status.Text = "请先保存密钥。"; return; }
            using var stop = testing = new CancellationTokenSource(TimeSpan.FromSeconds(90));
            var svc = P.Current; var rate = P.Rate(svc);
            status.Text = "测试中…";
            try
            {
                var answer = await svc.Ask(P.Prompt(pet.Card,"打个招呼，简短说一句你上线了。",true),null,stop.Token);
                Usage.Record(pet.Card.id,answer.Usage,rate,Kind.Test);
                status.Text = "连接成功 · " + string.Concat(Chat.Split(answer.Text).Text.EnumerateRunes().Take(45));
            }
            catch (Exception e) { status.Text = e.Message; }
            finally { testing = null; }
        }
        c.Add(UI.Row(UI.Button("保存密钥",()=>Store(false)),UI.Button("删除密钥",()=>Store(true)),UI.Button("测试连接",Test,true)));
        c.Add(status);
        if (!pet.Team.Testing && (P.Current.Secret != "" || P.Current.Key() != "")) Refresh();
    }
    public void WakeStatus()
    {
        if (page == 1) Select(1);
    }
    void VoiceStatus()
    {
        preview.Content = pet.Speech.Busy ? "停止" : "试听台词";
        message.Text = pet.Speech.Status == "" ? "“" + pet.Card.greeting + "”" : pet.Speech.Status;
    }
    void DrawVoice()
    {
        var o = P.Voice;
        if (preview.Parent is DockPanel previous) previous.Children.Clear();
        var c = voice.Children; c.Clear();
        c.Add(Toggle("自动朗读回复",P.ReadAloud,v => { P.ReadAloud = v; if (!v) pet.Speech.Stop(); }));
        c.Add(UI.Rule());
        string[] engines = ["auto","edge","openai","cosy","sapi"];
        c.Add(Pair("语音引擎",Pick(["自动 · 优先 Edge","Edge · 免费在线","OpenAI / 兼容 API","百炼 · CosyVoice","Windows 系统 · 离线 (SAPI)"],
            Array.IndexOf(engines,o.Engine),i => { pet.Speech.Stop(); o.Engine = engines[i]; DrawVoice(); })));
        if (o.Engine is "auto" or "edge")
        {
            c.Add(Pair("音色",Pick(["云夏 · 少年音","云希 · 清朗男声","云扬 · 稳重男声","晓伊 · 轻快女声","晓晓 · 温暖女声"],
                Array.IndexOf(VoiceOptions.EdgeIds,o.Edge),i => o.Edge = VoiceOptions.EdgeIds[i])));
            c.Add(Note(o.Engine == "auto" ? "优先使用免费微软神经语音，断网时自动切回 Windows 系统语音。" : "免费微软神经语音，无需配置密钥。"));
        }
        if (o.Engine is "openai" or "cosy")
        {
            bool cosy = o.Engine == "cosy";
            var key = new PasswordBox { Margin = new Thickness(3), Padding = new Thickness(6), BorderBrush = UI.Line };
            var status = Note("");
            if (cosy)
            {
                c.Add(Pair("音色",Pick(["龙泽 · 元气少年感","龙汪汪 · 台湾少年音"],o.Timbre=="longze_v2"?0:1,i => o.Timbre=i==0?"longze_v2":"longwangwang")));
                string workspace = o.Cosy.Root == VoiceOptions.CosyRoot("") ? "" : new Uri(o.Cosy.Root).Host.Split('.')[0];
                var field = Field(workspace,v =>
                {
                    key.Clear();
                    try { o.Cosy = o.Cosy.Edit(VoiceOptions.CosyRoot(v.Trim()),o.Cosy.Model,"","",false); status.Text = ""; preview.IsEnabled = true; }
                    catch (InvalidOperationException e) { status.Text = e.Message; preview.IsEnabled = false; }
                });
                c.Add(new Expander { Header = workspace == "" ? "专属接口（可选）" : "专属接口（使用中）", Margin = new Thickness(5),
                    Content = UI.Column(Pair("业务空间 ID",field),Note("仅使用百炼北京专属地址时填写。")) });
                c.Add(Note("使用阿里云百炼 CosyVoice 合成语音。"));
            }
            else
            {
                c.Add(Pair("根地址", Field(o.Api.Root,v => { key.Clear(); o.Api = o.Api.Edit(v,o.Api.Model,"","",false); })));
                c.Add(Pair("模型",Field(o.Api.Model,v => o.Api = o.Api with { Model = v.Trim() })));
                string[] names = ["ash","onyx","echo","coral","nova"];
                c.Add(Pair("音色",Pick(names, Array.IndexOf(names,o.Speaker), i=>o.Speaker=names[i])));
                c.Add(Note("支持 OpenAI 及兼容语音接口，默认复用 OpenAI 密钥，自定义地址可单独保存。"));
            }
            c.Add(Pair("语音密钥",key));
            void Store(bool clear)
            {
                try
                {
                    if (!preview.IsEnabled) return;
                    if (!clear && string.IsNullOrWhiteSpace(key.Password)) { status.Text = "请输入语音密钥。"; return; }
                    var svc = cosy ? o.Cosy : o.Api;
                    Service.Origin(svc.Root);
                    var edited = svc.Edit(svc.Root,svc.Model,"",key.Password,clear);
                    if (cosy) o.Cosy = edited; else o.Api = edited;
                    key.Clear(); pet.Save(); status.Text = clear ? "已删除" : "已加密保存";
                }
                catch (Exception e) { status.Text = e.Message; }
            }
            c.Add(UI.Row(UI.Button("保存密钥",()=>Store(false)),UI.Button("删除密钥",()=>Store(true)),status));
        }
        void SliderRow(string name,int min,int max,int value,Action<int> change)
        {
            var label = UI.Label(value + "%",13); label.Width = 48; label.TextAlignment = TextAlignment.Right;
            var slider = new Slider { Minimum = min, Maximum = max, TickFrequency = 5, IsSnapToTickEnabled = true,
                SmallChange = 5, LargeChange = 5, Value = value, Margin = new Thickness(3,8,3,8), Foreground = UI.Accent };
            slider.ValueChanged += (_,_) => { label.Text = slider.Value + "%"; change((int)slider.Value); };
            c.Add(UI.Rule()); c.Add(Pair(name,UI.Across(slider,label)));
        }
        SliderRow("音量",0,200,o.Volume,v=>o.Volume=v);
        SliderRow("语速",80,120,o.Speed,v=>o.Speed=v);
        c.Add(UI.Rule());
        preview.IsEnabled = true;
        var row = new DockPanel(); row.Children.Add(preview); row.Children.Add(message);
        c.Add(row); VoiceStatus();
    }
    void Companion()
    {
        var station = UI.Label(pet.AppId == "" ? "未绑定" : Path.GetFileNameWithoutExtension(pet.AppId));
        station.TextTrimming = TextTrimming.CharacterEllipsis;
        var work = UI.Column();
        if (pet.Card.id is "dragon" or "gemini") work.Children.Add(station);
        else work.Children.Add(UI.Across(station, UI.Row(UI.Button("选择应用…", () =>
        {
            var dialog = new OpenFileDialog { Filter = "Windows 应用程序|*.exe" };
            if (dialog.ShowDialog(this) == true)
            {
                P.App = dialog.FileName; P.Work = true; P.AlwaysShowDesk = true; station.Text = Path.GetFileNameWithoutExtension(P.App); pet.Team.Choose("none");
            }
        }), UI.Button("解除", () => { P.App = ""; P.AlwaysShowDesk = false; station.Text = "未绑定"; pet.Team.Choose("none"); }))));
        if (pet.Card.id == "dragon")
        {
            work.Children.Add(Toggle("有任务时自动显示办公桌", P.Work, v => { P.Work = v; pet.Team.Choose("none"); }));
            work.Children.Add(Toggle("工具打开即常驻办公桌", P.AlwaysShowDesk, v => { P.AlwaysShowDesk = v; pet.Team.Choose("none"); }));
            work.Children.Add(Note("默认只在有任务进行或待确认时显示办公桌；开启常驻后，只要应用打开就会显示。"));
        }
        else
        {
            work.Children.Add(Toggle("工具打开即常驻办公桌", P.Work && P.AlwaysShowDesk, v => { P.Work = true; P.AlwaysShowDesk = v; pet.Team.Choose("none"); }));
            work.Children.Add(Note("默认仅在通讯录显示运行状态，无任务时不打扰桌面；开启后只要该应用打开就会显示办公桌。"));
        }
        Section("专属工作站",work);
        if (pet.Card.id == "dragon")
        {
            Section("同屏伙伴",UI.Row(UI.Button("打开桌伴工坊通讯录",pet.Team.Contacts),UI.Button("集合到身边",pet.Team.Gather)));
            Section("Codex 任务",Toggle("显示任务状态和完成提醒",P.TaskAlerts,v=>P.TaskAlerts=v));
        }
        var daily = UI.Column(Toggle("靠近鼠标时回应",P.MouseResponse,v=>{ P.MouseResponse=v; if (!v) pet.Send("unfollow"); }),
            Toggle("空闲时自己散步",P.Wander,v=>P.Wander=v),
            Pair("空闲后出发",Pick(Enumerable.Range(1,30).Select(i=>i*10+" 秒").ToArray(),P.IdleSeconds/10-1,i=>P.IdleSeconds=(i+1)*10)),
            Toggle("听歌时偶尔轻轻摆动",P.Sway,v=>P.Sway=v),
            Toggle("播放音乐时自动进入听音室",P.Music,v=>{ P.Music=v; pet.Team.Coordinate(); }),
            Toggle("安静模式 · 仅保留主动互动",P.Quiet,v=>{ P.Quiet=v; pet.Play("idle"); pet.Send("unfollow"); pet.Team.Coordinate(); }));
        if (pet.Card.id == "dragon")
        {
            daily.Children.Add(Toggle("切换应用时回应",P.AppResponse,v=>P.AppResponse=v));
            var options = new StackPanel();
            void ScreenOptions()
            {
                options.Children.Clear();
                if (!P.Screen) return;
                options.Children.Add(Toggle("报错时自动发给当前模型分析",P.VisionScope == P.Current.Scope,v=>
                {
                    bool allowed = v && MessageBox.Show(this,$"仅截取新报错所在行发给「{P.Current.Name}」，至少间隔 2 分钟，切换接口自动关闭。",
                        "允许自动分析报错行？",MessageBoxButton.OKCancel) == MessageBoxResult.OK;
                    P.VisionScope = allowed ? P.Current.Scope : null; ScreenOptions();
                }));
                options.Children.Add(Note(P.VisionScope == null ? "每 15 秒在本机识别前台窗口，画面不落盘。" : "仅发送新报错所在行，自动过滤隐私和重复画面。"));
                options.Children.Add(Note(pet.Team.Observer.Status));
            }
            daily.Children.Add(Toggle("感知前台窗口（报错与完成提醒）",P.Screen,v=>{ P.Screen=v; if (!v) P.VisionScope=null; ScreenOptions(); }));
            daily.Children.Add(options); ScreenOptions();
        }
        Section("日常动作",daily);
        var memory = Field(P.Memory,v=>P.Memory=v);
        memory.AcceptsReturn = true; memory.TextWrapping = TextWrapping.Wrap; memory.MinHeight = 72;
        Section("本机记忆",UI.Column(Toggle("保留最近 80 条对话",P.History,v=> { P.History=v; pet.Save(); }),
            Note("关闭后清除本机聊天记录，图片仅在当次对话有效。"), UI.Rule(), UI.Label("长期记忆与偏好",13),memory,
            UI.Button("清空对话",()=>
            {
                if (MessageBox.Show(this,"清空这位伙伴的聊天记录？","清空对话",MessageBoxButton.OKCancel) != MessageBoxResult.OK) return;
                P.Lines.Clear(); Usage.ClearConversation(pet.Card.id); pet.Chat?.ResetScope(); pet.Save();
            })));
    }
}
