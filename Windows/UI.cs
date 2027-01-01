using System.Windows.Input;
using System.Windows.Markup;
using Microsoft.Win32;

namespace Dragon;

static class UI
{
    public static readonly BitmapFrame Icon = new IconBitmapDecoder(
        new Uri("pack://application:,,,/petstudio.ico"), BitmapCreateOptions.None, BitmapCacheOption.OnLoad)
        .Frames.MaxBy(frame => frame.PixelWidth)!;
    public static StackPanel Column(params UIElement[] children)
    {
        var box = new StackPanel();
        foreach (var child in children) box.Children.Add(child);
        return box;
    }
    public static FrameworkElement Rule() => new Border { Background = Line, Height = 1, Margin = new Thickness(4,5,4,5) };
    public static Button Switch(bool on, Action click)
    {
        var dot = new Border { Background = Brushes.White, Width = 16, Height = 16, CornerRadius = new CornerRadius(8),
            HorizontalAlignment = on ? HorizontalAlignment.Right : HorizontalAlignment.Left };
        var b = Button(new Grid { Width = 37, Children = { dot } }, click);
        b.Padding = new Thickness(3); b.MinHeight = 22; b.Height = 22;
        b.Background = on ? Accent : Color("#C6C2CB");
        b.ToolTip = on ? "已开启" : "已关闭";
        return b;
    }
    public static FrameworkElement Face(Pet p, int size)
    {
        var brush = new ImageBrush(p.Pack.Avatar) { Viewbox = new Rect(.18,.06,.64,.52), Stretch = Stretch.UniformToFill };
        var ring = new Grid { Width = size, Height = size, Margin = new Thickness(4,2,9,2) };
        ring.Children.Add(new System.Windows.Shapes.Ellipse { Fill = Tint });
        ring.Children.Add(new System.Windows.Shapes.Ellipse { Fill = brush });
        ring.Children.Add(new System.Windows.Shapes.Ellipse { Fill = p.P.Visible ? Color("#35B585") : Muted, Width = 13, Height = 13,
            Stroke = Brushes.White, StrokeThickness = 2, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Bottom });
        return ring;
    }
    static SolidColorBrush Color(string value) => new((Color)ColorConverter.ConvertFromString(value));
    public static readonly Brush Ink = Color("#33264F"), Muted = Color("#756B88"), Paper = Color("#FCF9F6"),
        Accent = Color("#6745A5"), Tint = Color("#F2ECFD"), Line = Color("#E4DFEB");
    static readonly ControlTemplate ButtonTemplate = (ControlTemplate)XamlReader.Parse("""
        <ControlTemplate xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" TargetType="Button">
          <Border x:Name="surface" xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
                  Background="{TemplateBinding Background}" Padding="{TemplateBinding Padding}" CornerRadius="10">
            <ContentPresenter VerticalAlignment="Center" HorizontalAlignment="Center"/>
          </Border>
          <ControlTemplate.Triggers>
            <Trigger Property="IsMouseOver" Value="True"><Setter TargetName="surface" Property="Opacity" Value=".82"/></Trigger>
            <Trigger Property="IsPressed" Value="True"><Setter TargetName="surface" Property="Opacity" Value=".62"/></Trigger>
            <Trigger Property="IsEnabled" Value="False"><Setter TargetName="surface" Property="Opacity" Value=".45"/></Trigger>
          </ControlTemplate.Triggers>
        </ControlTemplate>
        """);
    public static Button Button(object text, Action click, bool primary = false)
    {
        var button = new Button
        {
            Content = text,
            Padding = new Thickness(11, 8, 11, 8),
            MinHeight = 34,
            Margin = new Thickness(2),
            Cursor = Cursors.Hand,
            Template = ButtonTemplate,
            Foreground = primary ? Brushes.White : Ink,
            Background = primary ? Accent : Color("#F0E9FE"),
            FontWeight = FontWeights.Medium
        };
        button.Click += (_, _) => click(); return button;
    }
    public static TextBlock Label(string text, double size = 14, Brush? color = null) => new()
    {
        Text = text,
        FontSize = size,
        Foreground = color ?? Ink,
        VerticalAlignment = VerticalAlignment.Center,
        FontWeight = size >= 17 ? FontWeights.SemiBold : FontWeights.Normal,
        Margin = new Thickness(4, 3, 4, 3)
    };
    public static Border Card(UIElement el) => new()
    {
        Background = Brushes.White,
        BorderBrush = Line,
        BorderThickness = new Thickness(1),
        CornerRadius = new CornerRadius(15),
        Padding = new Thickness(9),
        Child = el,
        Margin = new Thickness(1, 4, 1, 4)
    };
    public static StackPanel Row(params UIElement[] children)
    {
        var row = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
        foreach (var c in children) row.Children.Add(c); return row;
    }
    public static DockPanel Across(UIElement left, UIElement right)
    {
        var row = new DockPanel(); DockPanel.SetDock(right, Dock.Right); row.Children.Add(right); row.Children.Add(left); return row;
    }
    public static DockPanel Frame(UIElement top, UIElement middle, UIElement bottom)
    {
        var panel = new DockPanel { Margin = new Thickness(17, 13, 17, 16) };
        DockPanel.SetDock(top, Dock.Top); DockPanel.SetDock(bottom, Dock.Bottom);
        panel.Children.Add(top); panel.Children.Add(bottom); panel.Children.Add(middle); return panel;
    }
    public static ScrollViewer Scroll(UIElement content) => new() { Content = content, VerticalScrollBarVisibility = ScrollBarVisibility.Auto };
    public static Window Float() => new()
    {
        AllowsTransparency = true,
        Background = Brushes.Transparent,
        WindowStyle = WindowStyle.None,
        SizeToContent = SizeToContent.WidthAndHeight,
        ShowInTaskbar = false,
        ShowActivated = false,
        Topmost = true,
        ResizeMode = ResizeMode.NoResize,
        FontFamily = new FontFamily("Microsoft YaHei UI"),
        FontSize = 14
    };
    public static void Present(Window w)
    {
        w.Show(); if (w.WindowState == WindowState.Minimized) w.WindowState = WindowState.Normal; w.Activate();
    }
    public static void Error(Exception e) => MessageBox.Show(e.Message, "桌伴工坊", MessageBoxButton.OK, MessageBoxImage.Information);
    public static Image Portrait(Pet p, int width = 55) => new() { Source = p.Pack.Avatar, Width = width, Height = width * 1.12, Stretch = Stretch.Uniform };
    public static TextBox Input(string text = "") => new() { Text = text, Margin = new Thickness(3), Padding = new Thickness(8, 6, 8, 6), BorderBrush = Line, Foreground = Ink, VerticalContentAlignment = VerticalAlignment.Center };
    public static CheckBox Check(string title, bool value) => new() { Content = title, IsChecked = value, Margin = new Thickness(5, 7, 4, 7), VerticalContentAlignment = VerticalAlignment.Center, Foreground = Ink };
}

class PanelWindow : Window
{
    public PanelWindow(string title, int width = 462, int height = 642)
    {
        Title = title; Icon = UI.Icon; Width = width; MinWidth = width; Height = Math.Min(height, SystemParameters.WorkArea.Height - 35);
        MinHeight = 380; FontFamily = new FontFamily("Microsoft YaHei UI"); FontSize = 14;
        Background = UI.Paper; Foreground = UI.Ink; WindowStartupLocation = WindowStartupLocation.CenterScreen;
        RenderOptions.SetBitmapScalingMode(this, BitmapScalingMode.HighQuality);
        UseLayoutRounding = true; Topmost = true; KeyDown += (_, e) => { if (e.Key == Key.Escape) Close(); };
    }
}

sealed class ContactsWindow : PanelWindow
{
    readonly Team team;
    readonly StackPanel list = new();
    readonly TextBlock count = UI.Label("", 11, UI.Accent), song = UI.Label("", 13), jobs = UI.Label("", 12, UI.Muted), anti = UI.Label("", 12, UI.Muted);
    readonly StackPanel scenes = new();
    readonly Dictionary<Pet, TextBlock> states = [];
    public ContactsWindow(Team t) : base("桌伴工坊 · PetStudio", 458, 752)
    {
        team = t;
        var logo = new Image { Width = 48, Height = 48, Source = UI.Icon, Margin = new Thickness(5,0,6,0) };
        var header = UI.Column(UI.Across(UI.Row(logo, UI.Column(UI.Label("桌伴工坊", 21), count)),
            UI.Row(UI.Button("＋ 导入", Import), UI.Button("集合", t.Gather))),
            UI.Across(UI.Label("通讯录", 13, UI.Accent), UI.Label("桌面显示", 13, UI.Accent)));
        header.Children[1].SetValue(MarginProperty, new Thickness(3,13,3,4));
        song.TextTrimming = TextTrimming.CharacterEllipsis;
        var track = UI.Button(song, () => team.Action(team.Pets[0], "info"));
        track.Background = Brushes.White; track.ToolTip = "唱片详情";
        song.MaxWidth = 192; song.HorizontalAlignment = HorizontalAlignment.Left;
        var foot = UI.Column(UI.Label("桌面场景", 13, UI.Accent), UI.Card(UI.Column(scenes, UI.Rule(),
            UI.Across(track, UI.Row(UI.Button("◀", () => team.Transport("prev")), UI.Button("▶ / Ⅱ", () => team.Transport("toggle")),
                UI.Button("▶▶", () => team.Transport("next")))), UI.Rule(),
            UI.Across(UI.Label("Codex"), UI.Row(jobs, UI.Button("↗", () => t.Activate("Codex")))),
            UI.Across(UI.Label("Antigravity"), UI.Row(anti, UI.Button("↗", () => t.Activate("Antigravity")))))),
            UI.Label("播放音乐、运行任务时，伙伴会自动分工。", 12, UI.Muted));
        foot.Margin = new Thickness(0,12,0,0);
        Content = UI.Frame(header, UI.Scroll(new StackPanel { Children = { UI.Card(list) } }), foot);
    }
    string? previous;
    public void Status()
    {
        song.Text = "♫  " + (team.Track.Name == "" ? "Windows 媒体" : team.Track.Caption);
        song.ToolTip = team.Track.Caption + " · " + team.Track.Artist;
        jobs.Text = team.Jobs.Review ? "等你确认" : team.Jobs.Count > 0 ? $"{team.Jobs.Count} 项任务" : team.Running.Contains("Codex") ? "运行中" : "未运行";
        anti.Text = team.Running.Contains("Antigravity") ? "运行中" : "未运行";
        foreach (var (p, label) in states)
            label.Text = p.Card.platform + " · " + (!p.P.Visible ? "已收起" : p.Scene switch { "work"=>"办公桌", "listen"=>"听音室", _=>"自由活动" });
        if (previous == team.Preferred) return;
        previous = team.Preferred;
        var bar = new System.Windows.Controls.Primitives.UniformGrid { Rows = 1 };
        foreach (var (key, label) in new[] { ("none","自动"), ("listen","听音室"), ("work","办公桌") })
            bar.Children.Add(UI.Button(label, () => team.Choose(key), previous == key));
        scenes.Children.Clear(); scenes.Children.Add(bar);
    }
    public void Draw()
    {
        list.Children.Clear(); states.Clear();
        count.Text = $"PetStudio · {team.Pets.Count(p => p.P.Visible)} 位在桌面";
        foreach (var p in team.Pets)
        {
            if (list.Children.Count > 0) list.Children.Add(UI.Rule());
            var title = UI.Label(p.NameTag, 17); title.TextTrimming = TextTrimming.CharacterEllipsis; title.ToolTip = p.NameTag;
            var subtitle = states[p] = UI.Label("", 12, UI.Muted); subtitle.TextTrimming = TextTrimming.CharacterEllipsis;
            var desc = UI.Column(title, subtitle); desc.VerticalAlignment = VerticalAlignment.Center; desc.MaxWidth = 145;
            var open = UI.Button(UI.Row(UI.Face(p, 55), desc), p.OpenChat); open.Padding = new Thickness(2); open.Background = Brushes.White;
            open.HorizontalAlignment = HorizontalAlignment.Left;
            var gear = UI.Button("⚙", p.Configure); gear.FontSize = 19; gear.ToolTip = "陪伴设置";
            var more = UI.Button("···", () => More(p)); more.ToolTip = "导出与管理";
            foreach (var b in new[] { gear, more }) { b.Background = Brushes.White; b.Foreground = UI.Accent; b.Padding = new Thickness(7); }
            var toggle = UI.Switch(p.P.Visible, () => team.Toggle(p, !p.P.Visible)); toggle.ToolTip = p.P.Visible ? "收起" : "显示";
            list.Children.Add(UI.Across(open, UI.Row(gear, more, toggle)));
        }
        Status();
    }
    async void Import()
    {
        var dialog = new OpenFileDialog { Filter = "单个角色包|*.zip" };
        if (dialog.ShowDialog(this) != true) return;
        try
        {
            var pack = await Task.Run(() => Pack.Read(dialog.FileName, team.Testing)); team.Check(pack);
            var c = pack.Card;
            if (MessageBox.Show(this, $"{c.author} · {c.version}\n{c.identity}\n\n“{c.greeting}”",
                $"添加「{c.name}」到桌面？", MessageBoxButton.OKCancel) == MessageBoxResult.OK) await team.Import(pack);
        }
        catch (Exception e) { UI.Error(e); }
    }
    void More(Pet p)
    {
        var menu = new ContextMenu { PlacementTarget = this };
        void Export(bool submit)
        {
            var dialog = new SaveFileDialog { FileName = p.Card.id + ".zip", Filter = "角色包|*.zip" };
            try
            {
                if (dialog.ShowDialog(this) != true) return;
                File.WriteAllBytes(dialog.FileName, p.Pack.Archive);
                if (submit) Sharing.Open("https://github.com/shiina-kaze/WhiteDragonPet-Community/issues/new?template=character.md");
            }
            catch (Exception e) { UI.Error(e); }
        }
        var export = new MenuItem { Header = "导出角色包…" };
        export.Click += (_, _) => Export(false); menu.Items.Add(export);
        var submit = new MenuItem { Header = "导出并投稿…" };
        submit.Click += (_, _) => Export(true); menu.Items.Add(submit);
        var publish = new MenuItem { Header = "发布到 GitHub…" };
        publish.Click += async (_, _) => await Sharing.Publish(this, p.Pack); menu.Items.Add(publish);
        if (!Team.BuiltIn.Contains(p.Card.id))
        {
            var remove = new MenuItem { Header = "移到回收站" };
            remove.Click += (_, _) =>
            {
                if (MessageBox.Show(this, "保留本机记录和设置。", "移除" + p.NameTag + "？", MessageBoxButton.OKCancel) == MessageBoxResult.OK)
                    try { team.Remove(p); } catch (Exception e) { UI.Error(e); }
            };
            menu.Items.Add(remove);
        }
        menu.IsOpen = true;
    }
}
