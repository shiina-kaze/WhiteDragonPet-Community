global using System;
global using System.Collections.Generic;
global using System.IO;
global using System.Linq;
global using System.Text;
global using System.Text.Json;
global using System.Text.Json.Nodes;
global using System.Threading;
global using System.Threading.Tasks;
global using System.Windows;
global using System.Windows.Controls;
global using System.Windows.Media;
global using System.Windows.Media.Imaging;
global using Forms = System.Windows.Forms;
global using Drawing = System.Drawing;
using System.IO.Compression;
using System.Text.RegularExpressions;

namespace Dragon;

record Card(int schema, string id, string name, string author, string platform, string version,
            string rigProfile, string identity, string greeting, Dictionary<string, string[]> lines)
{
    public string Line(string key) => lines[key][Random.Shared.Next(lines[key].Length)];
    public void Validate()
    {
        static bool Text(string s, int max) => !string.IsNullOrWhiteSpace(s) &&
            s.EnumerateRunes().Count() <= max && !s.Any(char.IsControl);
        var keys = "head horn cheek hand wing tail charm body shoe repeat landing work music third meet reply walk run fly idle wave sleep park quiet remember finish review song idea picture time";
        if (schema != 1 || !Regex.IsMatch(id, @"\A[a-z][a-z0-9-]{2,39}\z") ||
           !Regex.IsMatch(version, @"\A[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}\z") ||
           rigProfile is not ("dragon" or "gemini" or "deepseek") ||
           !Text(name, 24) || !Text(author, 48) || !Text(platform, 24) || !Text(identity, 600) ||
           !Text(greeting, 160) || !lines.Keys.ToHashSet().SetEquals(keys.Split(' ')))
            throw new InvalidDataException("角色资料不符合第 1 版规范。");
        foreach (var (key, list) in lines)
            if (list.Length is < 1 or > 12 || list.Any(s => !Text(s, 120) ||
                key == "meet" && !s.Contains("{name}") || key == "time" && !s.Contains("{time}")))
                throw new InvalidDataException("请检查台词 " + key);
    }
}

// Keep the original, validated archive for export. Profiles and history never enter this object.
sealed record Pack(Card Card, BitmapSource Avatar, byte[] Archive, string Payload)
{
    public static readonly string Assets = Path.Combine(AppContext.BaseDirectory, "Player");
    static readonly JsonNode Spec = JsonNode.Parse(File.ReadAllBytes(Path.Combine(Assets, "contract.json")))!;
    static readonly HashSet<string> Parts = Spec["layers"]!.AsArray().Select(p => p!["id"]!.ToString()).ToHashSet();
    const int MB = 1024 * 1024;
    static void Require(bool ok)
    {
        if (!ok) throw new InvalidDataException("角色包中的文件、骨骼或图层与模板不匹配。");
    }
    public static Pack Read(string file, bool probe = false)
    {
        using var input = File.OpenRead(file);
        Require(input.Length is > 0 and <= 32 * MB);
        var raw = new byte[input.Length]; input.ReadExactly(raw);
        using var zip = new ZipArchive(new MemoryStream(raw), ZipArchiveMode.Read);
        var expected = Parts.Select(id => "parts/" + id + ".png").Concat(
            ["manifest.json", "rig.json", "skeleton.json", "avatar.png", "room.png", "props.png"]).ToHashSet();
        var files = new Dictionary<string, byte[]>();
        long total = 0;
        foreach (var e in zip.Entries)
        {
            Require((expected.Remove(e.FullName) || e.FullName == "forearm.png" && !files.ContainsKey(e.FullName)) && (e.ExternalAttributes >> 16 & 0xf000) is 0 or 0x8000 &&
                    e.Length > 0 && e.Length <= (e.FullName.EndsWith(".png") ? 8 * MB : MB / 4) && (total += e.Length) <= 32 * MB);
            using var stream = e.Open();
            var bytes = new byte[e.Length]; stream.ReadExactly(bytes); Require(stream.ReadByte() == -1);
            files.Add(e.FullName, bytes);
        }
        Require(expected.Count == 0);
        BitmapSource Png(string key, int w, int h)
        {
            using var stream = new MemoryStream(files[key]);
            var decoder = new PngBitmapDecoder(stream, BitmapCreateOptions.IgnoreColorProfile, BitmapCacheOption.None);
            var img = decoder.Frames[0];
            Require(decoder.Frames.Count == 1 && img.PixelWidth == w && img.PixelHeight == h);
            var copy = new WriteableBitmap(img); copy.Freeze(); return copy;
        }
        string Src(string key) => "data:image/png;base64," + Convert.ToBase64String(files[key]);
        JsonObject Object(string key, string names)
        {
            var obj = JsonNode.Parse(files[key])!.AsObject();
            Require(names.Split(' ').ToHashSet().SetEquals(obj.Select(kv => kv.Key))); return obj;
        }
        var card = Object("manifest.json", "schema id name author platform version rigProfile identity greeting lines").Deserialize<Card>()!;
        card.Validate();
        var rig = Object("rig.json", "schema modelName version canvasWidth canvasHeight parts headPivot neckPivot eyeLCenter eyeRCenter mouthCenter");
        var skin = JsonNode.Parse(files["skeleton.json"])!.AsObject();
        Require(skin.All(kv => kv.Key is "schema" or "bones" or "bindings" or "trailingTip"));
        if (skin["trailingTip"] is { } tip) Point(tip);
        var bones = skin["bones"]!.AsObject(); var bind = skin["bindings"]!.AsObject();
        var layers = rig["parts"]!.AsArray();
        Require((int)rig["schema"]! == 2 && (int)skin["schema"]! == 1 &&
                (int)rig["canvasWidth"]! == 1122 && (int)rig["canvasHeight"]! == 1402 &&
                bones.Count == 33 && bind.Count == 42 && layers.Count == 42);
        static double Num(JsonNode? n) => n!.GetValue<double>();
        static void Point(JsonNode p, int offset = 0)
        {
            Require(p.AsArray().Count == offset + 2 && Num(p[offset]) is >= 0 and <= 1122 &&
                    Num(p[offset + 1]) is >= 0 and <= 1402);
        }
        foreach (var key in "headPivot neckPivot eyeLCenter eyeRCenter mouthCenter".Split(' ')) Point(rig[key]!);
        foreach (var (id, b) in bones)
        {
            Require(Spec["bones"]!.AsObject().ContainsKey(id) && JsonNode.DeepEquals(b![0], Spec["bones"]![id]![0]));
            Point(b!, 1);
            if (Regex.IsMatch(id, "^(elbow|wrist|knee|shoe)"))
            {
                var parent = bones[b![0]!.ToString()]!;
                Require(double.Hypot(Num(b[1]) - Num(parent[1]), Num(b[2]) - Num(parent[2])) >= 5);
            }
        }
        var seen = new HashSet<string>(); int area = 0;
        foreach (var node in layers)
        {
            var l = node!; var id = (string)l["id"]!; var src = "parts/" + id + ".png";
            Require(Parts.Contains(id) && l["src"]!.ToString() == src && (int)l["zIndex"]! == seen.Count &&
                (int)l["meshCols"]! is >= 1 and <= 48 && (int)l["meshRows"]! is >= 1 and <= 48 &&
                l["group"]!.ToString() is "body" or "face" or "head" or "hair" or "accessory" &&
                Num(l["opacity"]) is >= 0 and <= 1 && (!l.AsObject().ContainsKey("clipBy") || seen.Contains((string)l["clipBy"]!)) &&
                seen.Add(id));
            var binding = bind[id]!; var joint = bones[binding["bone"]!.ToString()]!;
            var pivot = l["pivot"]!; Point(pivot);
            Require(Num(pivot[0]) == Num(joint[1]) && Num(pivot[1]) == Num(joint[2]));
            if (binding.AsObject().ContainsKey("bareForearm"))
            {
                Require(id is "arm_R_sleeve" or "arm_L_sleeve" && binding["bareForearm"] is JsonArray palette && palette.Count == 3);
                foreach (var rgb in (JsonArray)binding["bareForearm"]!)
                {
                    Require(rgb is JsonArray arr && arr.Count == 3 &&
                            arr.All(c => c is JsonValue v && v.TryGetValue(out int n) && n is >= 0 and <= 255));
                }
            }
            if (binding["blend"] is { } blend)
            {
                var axis = blend["axis"]!; var joints = blend["joints"]!.AsArray();
                Require(axis.AsArray().Count == 2 && double.Hypot(Num(axis[0]), Num(axis[1])) > 0 && joints.Count is >= 1 and <= 33);
                foreach (var j in joints) Require(j!.AsArray().Count == 3 && bones.ContainsKey(j[0]!.ToString()) && Num(j[2]) > Num(j[1]));
            }
            var bounds = l["bounds"]!;
            int w = (int)bounds["w"]!, h = (int)bounds["h"]!, x = (int)bounds["x"]!, y = (int)bounds["y"]!;
            Require(w is > 0 and <= 1122 && h is > 0 and <= 1402 && x >= 0 && x <= 1122 - w && y >= 0 && y <= 1402 - h &&
                    (area += w * h) <= 12000000);
            Png(src, w, h); l["src"] = Src(src);
        }
        rig["modelName"] = card.rigProfile;
        Png("room.png", 1254, 1254); Png("props.png", 1254, 1254);
        string? forearm = null;
        if (files.ContainsKey("forearm.png")) { Png("forearm.png", 312, 492); forearm = Src("forearm.png"); }
        var payload = JsonSerializer.Serialize(new { card.id, forearm, rig, skin, art = new[] { Src("room.png"), Src("props.png") }, probe });
        return new(card, Png("avatar.png", 1122, 1402), raw, payload);
    }
}