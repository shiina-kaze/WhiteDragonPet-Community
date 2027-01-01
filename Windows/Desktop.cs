using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Interop;
using Microsoft.Data.Sqlite;
using Windows.Media.Control;
using Windows.Storage.Streams;

namespace Dragon;

static class Desktop
{
    [DllImport("user32")] public static extern bool GetWindowRect(nint hwnd, out Rect rect);
    [StructLayout(LayoutKind.Sequential)]
    public struct Rect { public int Left, Top, Right, Bottom; }
    [DllImport("user32")] static extern bool SetWindowPos(nint h, nint order, int x, int y, int w, int b, uint flags);
    [DllImport("user32")] static extern bool GetLastInputInfo(ref Input info);
    [StructLayout(LayoutKind.Sequential)] struct Input { public uint Size, Tick; }
    [DllImport("user32")] static extern bool SetForegroundWindow(nint hwnd);
    [DllImport("user32")] static extern bool ShowWindowAsync(nint hwnd, int command);
    [DllImport("user32")] static extern bool IsIconic(nint hwnd);
    [DllImport("user32")] public static extern nint GetForegroundWindow();
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(nint hwnd, out int pid);
    public static nint LastExternal { get; private set; }
    public static void TrackForeground()
    {
        var window = GetForegroundWindow();
        if (window != LastExternal && GetWindowThreadProcessId(window, out var pid) != 0 && pid != Environment.ProcessId)
            LastExternal = window;
    }
    [DllImport("user32")] static extern int GetWindowLong(nint hwnd, int index);
    [DllImport("user32")] static extern int SetWindowLong(nint hwnd, int index, int value);
    public static nint Handle(this Window w) => new WindowInteropHelper(w).Handle;
    public static Drawing.Rectangle Bounds(this Window w)
    {
        if (!GetWindowRect(w.Handle(), out var r)) throw new InvalidOperationException("窗口位置不可用");
        return Drawing.Rectangle.FromLTRB(r.Left, r.Top, r.Right, r.Bottom);
    }
    public static void Move(this Window w, int x, int y) => SetWindowPos(w.Handle(), 0, x, y, 0, 0, 0x15);
    public static void PassThrough(Window w, bool pass)
    {
        int flags = GetWindowLong(w.Handle(), -20);
        SetWindowLong(w.Handle(), -20, pass ? flags | 32 : flags & ~32);
    }
    public static double Idle
    {
        get { var i = new Input { Size = 8 }; return GetLastInputInfo(ref i) ? unchecked((uint)Environment.TickCount - i.Tick) / 1000.0 : 0; }
    }
    public static (nint Window, string? File) Find(string station)
    {
        string? path = null; nint window = 0;
        string[] processes = station == "Codex" ? ["Codex", "ChatGPT"] : [Path.GetFileNameWithoutExtension(station)];
        foreach (var p in processes.SelectMany(Process.GetProcessesByName))
            using (p)
            {
                try
                {
                    var exe = p.MainModule?.FileName;
                    if (exe == null || Path.IsPathFullyQualified(station) && !station.Equals(exe, StringComparison.OrdinalIgnoreCase)) continue;
                    // Codex CLI and the desktop app share a process name.
                    if (station == "Codex")
                    {
                        bool packaged = exe.Contains(@"\OpenAI.Codex_", StringComparison.OrdinalIgnoreCase) &&
                            Path.GetFileName(Path.GetDirectoryName(exe))?.Equals("app", StringComparison.OrdinalIgnoreCase) == true;
                        if (!packaged && (p.MainWindowHandle == 0 || p.ProcessName.Equals("ChatGPT", StringComparison.OrdinalIgnoreCase))) continue;
                    }
                    path = exe;
                    if (p.MainWindowHandle != 0) window = p.MainWindowHandle;
                }
                catch (Exception e) when (e is InvalidOperationException or System.ComponentModel.Win32Exception)
                { Debug.WriteLine(e.Message); } // A process can exit or deny access during enumeration.
            }
        return (window, path);
    }
    public static void Activate(string app, string? thread)
    {
        var (window, exe) = Find(app);
        if (app == "Codex" && (thread != null || window == 0))
        {
            Process.Start(new ProcessStartInfo(thread == null ? "codex://" : "codex://threads/" + thread) { UseShellExecute = true }); return;
        }
        if (window != 0)
        {
            if (IsIconic(window)) ShowWindowAsync(window, 9);
            SetForegroundWindow(window); return;
        }
        if (Path.IsPathFullyQualified(app)) exe = app;
        if (exe == null && app == "Antigravity")
        {
            var link = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Antigravity.lnk");
            if (File.Exists(link)) { Process.Start(new ProcessStartInfo(link) { UseShellExecute = true }); return; }
            exe = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\Antigravity\Antigravity.exe");
        }
        if (exe == null || !File.Exists(exe)) throw new FileNotFoundException("请先启动 " + Path.GetFileNameWithoutExtension(app));
        Process.Start(new ProcessStartInfo(exe) { UseShellExecute = false });
    }
}

record Jobs(int Count = 0, string? Thread = null, bool Review = false, string? Error = null)
{
    public static string Home => Environment.GetEnvironmentVariable("CODEX_HOME") ??
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".codex");
    public static void Mark(string root, string input)
    {
        var id = JsonNode.Parse(input)?["session_id"]?.ToString();
        if (!Guid.TryParse(id, out var guid)) return;
        Directory.CreateDirectory(root);
        var file = Path.Combine(root, "permission-event");
        var tmp = file + "." + Guid.NewGuid().ToString("N");
        File.WriteAllText(tmp, guid.ToString()); File.Move(tmp, file, true);
    }
    public static Jobs Read(string root, string? home = null)
    {
        home ??= Home;
        var marker = Path.Combine(root, "permission-event");
        string? thread = null; int count = 0;
        if (DateTime.UtcNow - File.GetLastWriteTimeUtc(marker) < TimeSpan.FromSeconds(10) &&
           Guid.TryParse(File.ReadAllText(marker), out var id)) thread = id.ToString();
        bool review = thread != null;
        var history = Path.Combine(home, "thread_history_1.sqlite"); var state = Path.Combine(home, "state_5.sqlite");
        if (!File.Exists(history) || !File.Exists(state)) return new(0, thread, review, "未找到 Codex 桌面索引");
        try
        {
            // Open both indexes explicitly read-only. The Windows SQLite provider does
            // not enable URI filenames for ATTACH on every supported Windows build.
            static SqliteConnection Open(string path)
            {
                var db = new SqliteConnection(new SqliteConnectionStringBuilder
                {
                    DataSource = path,
                    Mode = SqliteOpenMode.ReadOnly,
                    Pooling = false,
                    DefaultTimeout = 1
                }.ToString());
                db.Open(); return db;
            }
            using var catalog = Open(state);
            using var ids = catalog.CreateCommand();
            ids.CommandText = "SELECT id FROM threads WHERE archived=0 AND thread_source='user' " +
                "AND originator='Codex Desktop' ORDER BY updated_at_ms DESC LIMIT 40";
            using var rows = ids.ExecuteReader();
            using var db = Open(history);
            using var cmd = db.CreateCommand();
            var parameters = new List<string>();
            while (rows.Read())
            {
                var key = "$p" + parameters.Count;
                parameters.Add(key); cmd.Parameters.AddWithValue(key, rows.GetString(0));
            }
            if (parameters.Count == 0) return new(0, thread, review);
            cmd.CommandText = $"""
                WITH recent(id) AS (VALUES {string.Join(",", parameters.Select(x => "(" + x + ")"))})
                SELECT h.thread_id FROM recent d
                JOIN thread_turns h ON h.thread_id=d.id AND h.rollout_ordinal=
                    (SELECT max(t.rollout_ordinal) FROM thread_turns t WHERE t.thread_id=d.id)
                WHERE h.status='inProgress' ORDER BY h.started_at DESC
                """;
            using var r = cmd.ExecuteReader();
            while (r.Read()) if (Guid.TryParse(r.GetString(0), out var active)) { count++; thread ??= active.ToString(); }
            return new(count, thread, review);
        }
        catch (SqliteException e) { return new(0, thread, review, "Codex 索引不可用 · " + e.SqliteErrorCode); }
    }
}

record Track(bool Playing = false, string Name = "", string Artist = "", string Album = "", string Art = "")
{
    public string Caption => string.IsNullOrEmpty(Name) ? "听音室" : Name;
}
sealed class Media
{
    GlobalSystemMediaTransportControlsSessionManager? manager;
    public async Task<Track> Read()
    {
        manager ??= await GlobalSystemMediaTransportControlsSessionManager.RequestAsync();
        var session = manager.GetCurrentSession();
        if (session == null) return new();
        var info = await session.TryGetMediaPropertiesAsync();
        var playing = session.GetPlaybackInfo()?.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
        if (info == null) return new(playing);
        string art = "";
        if (info.Thumbnail != null)
        {
            using var s = await info.Thumbnail.OpenReadAsync();
            if (s.Size is > 0 and <= 16777216)
            {
                using var reader = new DataReader(s);
                var bytes = new byte[await reader.LoadAsync((uint)s.Size)]; reader.ReadBytes(bytes);
                if (bytes.Length > 0)
                {
                    using var stream = new MemoryStream(bytes);
                    var image = new BitmapImage(); image.BeginInit(); image.CacheOption = BitmapCacheOption.OnLoad;
                    image.StreamSource = stream; image.DecodePixelWidth = 400; image.EndInit();
                    art = "data:image/jpeg;base64," + Convert.ToBase64String(Pictures.Encode(image));
                }
            }
        }
        return new(playing, info.Title, info.Artist, info.AlbumTitle, art);
    }
    public async Task Control(string action, string? testTitle = null)
    {
        var session = manager?.GetCurrentSession() ?? throw new InvalidOperationException("请先在播放器打开一首歌。");
        if (testTitle != null && (await session.TryGetMediaPropertiesAsync())?.Title != testTitle)
            throw new InvalidOperationException("媒体会话已经改变。");
        bool result = action switch
        {
            "prev" => await session.TrySkipPreviousAsync(),
            "next" => await session.TrySkipNextAsync(),
            "toggle" => await session.TryTogglePlayPauseAsync(),
            _ => throw new ArgumentException(action)
        };
        if (!result) throw new InvalidOperationException("播放器没有接受此操作。");
    }
}