namespace Dragon;

record Tokens(long Input, long Output, long Cached = 0, bool Estimated = false)
{
    public long Count => Input + Output + Cached;
    static long Estimate(string text)
    {
        long units = 0;
        foreach (var rune in text.EnumerateRunes())
            units += rune.Value is 0x3006 or 0x3007 or >= 0x3021 and <= 0x3029 or >= 0x3038 and <= 0x303A
                or >= 0x3400 and <= 0x4DBF or >= 0x4E00 and <= 0x9FFF or >= 0xF900 and <= 0xFAFF
                or >= 0x17000 and <= 0x18DFF or >= 0x20000 and <= 0x3347F ? 2 : 1;
        return (units + 1) / 2;
    }
    public static Tokens Read(JsonNode body, string prompt, string answer, bool image)
    {
        var u = body["usage"] ?? body["usageMetadata"];
        var details = u?["prompt_tokens_details"] ?? u?["input_tokens_details"];
        long hit = (long?)(details?["cached_tokens"] ?? u?["cache_read_input_tokens"] ?? u?["cachedContentTokenCount"] ?? u?["prompt_cache_hit_tokens"]) ?? 0;
        long? input = (long?)(u?["prompt_tokens"] ?? u?["input_tokens"] ?? u?["promptTokenCount"]);
        long? output = (long?)(u?["completion_tokens"] ?? u?["output_tokens"] ?? u?["candidatesTokenCount"]);
        bool separate = u?["cache_read_input_tokens"] != null || u?["cache_creation_input_tokens"] != null;
        long gross = input ?? Estimate(prompt) + (image ? 1024 : 0);
        long cached = separate ? hit : Math.Min(gross, hit);
        return new(gross + ((long?)u?["cache_creation_input_tokens"] ?? 0) - (separate ? 0 : cached),
            (output ?? Estimate(answer)) + ((long?)u?["thoughtsTokenCount"] ?? 0), cached, input == null || output == null);
    }
}

record Price(decimal Input, decimal Output, decimal Cached)
{
    public decimal Cost(Tokens t) => (Input * t.Input + Output * t.Output + Cached * t.Cached) / 1_000_000;
    static readonly Dictionary<string, Price> Rates = JsonSerializer.Deserialize<Dictionary<string, Price>>(
        File.ReadAllBytes(Path.Combine(Pack.Assets, "rates.json")))!;
    public static Price? Reference(string model)
    {
        string lower = model.Trim().ToLowerInvariant();
        if (lower.EndsWith(":free", StringComparison.Ordinal) || lower is "openrouter/free" or "free") return new(0,0,0);
        string name = lower.Split('/',StringSplitOptions.RemoveEmptyEntries).LastOrDefault()?.Split(':')[0] ?? "";
        return Rates.Where(x => name.StartsWith(x.Key, StringComparison.Ordinal))
            .OrderByDescending(x => x.Key.Length).FirstOrDefault().Value;
    }
}

readonly record struct Total(long Count, decimal Cost, int Estimates, int Unknown)
{
    public static Total operator +(Total a, Total b) =>
        new(a.Count + b.Count, a.Cost + b.Cost, a.Estimates + b.Estimates, a.Unknown + b.Unknown);
    public string Amount => Unknown > 0 && Cost == 0 ? "未定价" :
        "¥" + Cost.ToString(Cost is > 0 and < .01m ? "F5" : "F2") + (Unknown > 0 ? "+" : "");
    public static Total Of(Tokens t, Price? price) => new(t.Count, price?.Cost(t) ?? 0, t.Estimated ? 1 : 0, price == null ? 1 : 0);
}

enum Kind { Chat, Screen, Test }

sealed class Ledger
{
    record Account(DateTime Day, Total Conversation, Total Today, Total Lifetime);
    readonly Dictionary<string, Account> accounts = [];
    readonly Dictionary<string, Total> launch = [];
    readonly List<(DateTime At, string Id, Kind Kind, Tokens Tokens)> recent = [];
    readonly string file;
    public string Error { get; private set; } = "";
    public event Action? Changed;
    public Ledger(string path)
    {
        file = path;
        if (!File.Exists(file)) return;
        try { accounts = JsonSerializer.Deserialize<Dictionary<string, Account>>(File.ReadAllText(file)) ?? throw new JsonException(); }
        catch (Exception e) when (e is JsonException or IOException or UnauthorizedAccessException)
        { Error = "用量记录读取失败，原文件已保留。"; }
    }
    void Save()
    {
        if (Error == "")
        {
            try
            {
                File.WriteAllText(file + ".tmp", JsonSerializer.Serialize(accounts));
                File.Move(file + ".tmp", file, true);
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { Error = "用量记录写入失败，" + e.Message; }
        }
        Changed?.Invoke();
    }
    public void Record(string id, Tokens tokens, Price? price, Kind kind, bool image = false)
    {
        var now = DateTime.Now;
        var delta = Total.Of(tokens, price);
        var a = accounts.GetValueOrDefault(id) ?? new(now.Date, default, default, default);
        accounts[id] = new(now.Date, kind == Kind.Chat ? a.Conversation + delta : a.Conversation,
            a.Day == now.Date ? a.Today + delta : delta, a.Lifetime + delta);
        launch[id] = launch.GetValueOrDefault(id) + delta;
        recent.RemoveAll(t => t.At <= now.AddHours(-1));
        if (kind != Kind.Test) recent.Add((now, id, image ? Kind.Screen : kind, tokens));
        Save();
    }
    public void ClearConversation(string id)
    {
        if (accounts.TryGetValue(id, out var a)) { accounts[id] = a with { Conversation = default }; Save(); }
    }
    public void Reset(string? id)
    {
        if (id == null) { accounts.Clear(); launch.Clear(); recent.Clear(); }
        else { accounts.Remove(id); launch.Remove(id); recent.RemoveAll(t => t.Id == id); }
        Save();
    }
    public Total[] Totals(string? id)
    {
        var rows = new Total[4];
        foreach (var (key, a) in accounts.Where(x => id == null || x.Key == id))
        {
            rows[0] += a.Conversation;
            if (a.Day == DateTime.Today) rows[1] += a.Today;
            rows[2] += launch.GetValueOrDefault(key);
            rows[3] += a.Lifetime;
        }
        return rows;
    }
    public (Total Hour, string Basis) Forecast(string id, Price? price)
    {
        var items = recent.Where(t => t.Id == id && t.At > DateTime.Now.AddHours(-1)).ToList();
        int images = items.Count(t => t.Kind == Kind.Screen);
        var samples = items.Count == 0 ? Enumerable.Repeat(new Tokens(700, 100), 6) : items.Select(t => t.Tokens);
        return (samples.Aggregate(default(Total), (sum, t) => sum + Total.Of(t, price)),
            (items.Count == 0 ? "示例" : "近 1 小时") + $" · 聊天 {samples.Count() - images} 次 · 看图 {images} 次");
    }
}
