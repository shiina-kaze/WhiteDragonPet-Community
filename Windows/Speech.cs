using System.Diagnostics;
using System.Net.Http;
using System.Net.Http.Json;
using System.Speech.Synthesis;
using System.Text.RegularExpressions;

namespace Dragon;

sealed class VoiceOptions
{
    public static readonly string[] EdgeIds = ["zh-CN-YunxiaNeural", "zh-CN-YunxiNeural", "zh-CN-YunyangNeural", "zh-CN-XiaoyiNeural", "zh-CN-XiaoxiaoNeural"];
    public string Engine { get; set; } = "edge";
    public string Edge { get; set; } = EdgeIds[0];
    public int Volume { get; set; } = 100;
    public int Speed { get; set; } = 100;
    public Service Api { get; set; } = new("语音", Service.Templates[0].Root, "gpt-4o-mini-tts");
    public string Speaker { get; set; } = "ash";
    public Service Cosy { get; set; } = new("百炼", CosyRoot(""), "cosyvoice-v2");
    public string Timbre { get; set; } = "longze_v2";
    public static string CosyRoot(string workspace)
    {
        if (workspace == "") return "https://dashscope.aliyuncs.com";
        if (!Regex.IsMatch(workspace, @"\A[A-Za-z0-9-]+\z")) throw new InvalidOperationException("请填写百炼北京业务空间 ID，无需填网址。");
        return $"https://{workspace}.cn-beijing.maas.aliyuncs.com";
    }
}

sealed class Speech(Pet pet)
{
    static readonly HttpClient Client = new(new HttpClientHandler { AllowAutoRedirect = false });
    CancellationTokenSource? active;
    TaskCompletionSource? playback;
    int serial;
    public bool Busy => active != null;
    public string Engine { get; private set; } = "";
    public double Peak { get; private set; }
    public string Status { get; private set; } = "";
    public event Action? Changed;
    void Notify(string value) { Status = value; Changed?.Invoke(); }
    public void Stop()
    {
        if (active == null) return;
        active.Cancel(); active = null;
        playback?.TrySetCanceled(); playback = null;
        pet.Send("stopAudio"); Notify("");
    }
    public void Completed(JsonElement result)
    {
        if (result.GetProperty("id").GetInt32() != serial || playback == null) return;
        if (result.TryGetProperty("error", out var problem)) playback.TrySetException(new InvalidOperationException(problem.ToString()));
        else { Peak = result.GetProperty("peak").GetDouble(); playback.TrySetResult(); }
    }
    public async Task Read(string text)
    {
        Stop();
        using var session = active = new CancellationTokenSource();
        int id = ++serial;
        Engine = ""; Peak = 0;
        var o = pet.P.Voice;
        text = string.Concat(text.EnumerateRunes().Take(240));
        Notify("正在合成…");
        try
        {
            byte[] audio;
            if (o.Engine is "edge" or "auto")
            {
                try { audio = await Edge(text, o.Edge, session.Token); Engine = "Edge"; }
                catch (Exception e) when (o.Engine == "auto" && !session.IsCancellationRequested)
                {
                    pet.Team.Report("Edge", e);
                    audio = await Task.Run(() => Offline(text), session.Token); Engine = "SAPI";
                }
            }
            else if (o.Engine == "sapi") { audio = await Task.Run(() => Offline(text), session.Token); Engine = "SAPI"; }
            else
            {
                using var timeout = CancellationTokenSource.CreateLinkedTokenSource(session.Token);
                timeout.CancelAfter(TimeSpan.FromSeconds(25));
                audio = await Cloud(text, o, timeout.Token); Engine = o.Engine == "cosy" ? "CosyVoice" : "OpenAI";
            }
            session.Token.ThrowIfCancellationRequested();
            playback = new(TaskCreationOptions.RunContinuationsAsynchronously);
            Notify(Engine + " · 正在朗读");
            pet.Send("playAudio", id, Convert.ToBase64String(audio), o.Volume, o.Speed);
            await playback.Task.WaitAsync(TimeSpan.FromMinutes(3), session.Token);
            Notify("");
        }
        catch (OperationCanceledException) when (session.IsCancellationRequested) { return; }
        catch (Exception e)
        {
            if (active != session) return;
            pet.Send("stopAudio");
            Notify(e is OperationCanceledException ? "语音合成超时。" : e.Message);
            if (pet.Settings == null) pet.Say(Status);
        }
        finally
        {
            if (active == session) { active = null; playback = null; Changed?.Invoke(); }
        }
    }
    static async Task<byte[]> Edge(string text, string voice, CancellationToken stop)
    {
        var info = new ProcessStartInfo(Path.Combine(AppContext.BaseDirectory, "EdgeSpeech", "EdgeSpeech.exe"))
        {
            CreateNoWindow = true, UseShellExecute = false,
            RedirectStandardInput = true, StandardInputEncoding = new UTF8Encoding(false),
            RedirectStandardOutput = true, RedirectStandardError = true
        };
        info.ArgumentList.Add(voice);
        using var child = Process.Start(info)!;
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(stop);
        timeout.CancelAfter(TimeSpan.FromSeconds(10));
        using var registration = timeout.Token.Register(() => { if (!child.HasExited) child.Kill(true); });
        using var buffer = new MemoryStream();
        var output = child.StandardOutput.BaseStream.CopyToAsync(buffer);
        var errors = child.StandardError.BaseStream.CopyToAsync(Stream.Null);
        await child.StandardInput.WriteAsync(text); child.StandardInput.Close();
        await Task.WhenAll(child.WaitForExitAsync(), output, errors);
        stop.ThrowIfCancellationRequested();
        if (child.ExitCode != 0 || buffer.Length == 0) throw new InvalidOperationException("Edge 在线朗读暂不可用。");
        return buffer.ToArray();
    }
    static byte[] Offline(string text)
    {
        using var synth = new SpeechSynthesizer();
        var chinese = synth.GetInstalledVoices().FirstOrDefault(v => v.Enabled && v.VoiceInfo.Culture.Name == "zh-CN");
        if (chinese != null) synth.SelectVoice(chinese.VoiceInfo.Name);
        using var stream = new MemoryStream();
        synth.SetOutputToWaveStream(stream); synth.Speak(text); synth.SetOutputToNull();
        return stream.ToArray();
    }
    async Task<byte[]> Cloud(string text, VoiceOptions o, CancellationToken stop)
    {
        bool cosy = o.Engine == "cosy";
        var api = cosy ? o.Cosy : o.Api;
        Service.Origin(api.Root);
        var key = api.Key();
        if (!cosy && key == "" && api.Root == Service.Templates[0].Root)
            key = pet.P.Services.FirstOrDefault(s => s.Root == api.Root && s.Wire is "chat" or "responses")?.Key() ?? "";
        if (key == "") throw new InvalidOperationException("请为这个语音地址保存密钥。");
        var path = cosy ? "/api/v1/services/audio/tts/SpeechSynthesizer" : "/audio/speech";
        using var req = new HttpRequestMessage(HttpMethod.Post, api.Root + path);
        req.Headers.Authorization = new("Bearer", key);
        req.Content = cosy ? JsonContent.Create(new { model = api.Model, input = new { text, voice = o.Timbre, format = "wav", sample_rate = 24000 } }) :
            JsonContent.Create(new { model = api.Model, input = text, voice = o.Speaker, response_format = "mp3" });
        using var res = await Client.SendAsync(req, stop);
        res.EnsureSuccessStatusCode();
        if (!cosy) return await res.Content.ReadAsByteArrayAsync(stop);
        var audio = (await res.Content.ReadFromJsonAsync<JsonNode>(stop))?["output"]?["audio"];
        if (audio?["data"]?.ToString() is { Length: > 0 } data) return Convert.FromBase64String(data);
        if (!Uri.TryCreate(audio?["url"]?.ToString(), UriKind.Absolute, out var url) || url.Scheme != "https")
            throw new InvalidDataException("百炼没有返回可播放的语音。");
        return await Client.GetByteArrayAsync(url, stop);
    }
}
