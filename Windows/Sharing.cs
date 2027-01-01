using System.Diagnostics;
using System.Text.RegularExpressions;

namespace Dragon;

static class Sharing
{
    public static void Open(string url) => Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });

    public static async Task Publish(Window owner, Pack pack)
    {
        var card = pack.Card;
        string repo = Microsoft.VisualBasic.Interaction.InputBox("填写已有仓库的「用户名/仓库名」。仅上传角色 ZIP。", "发布「" + card.name + "」到 GitHub").Trim();
        if (repo == "") return;
        if (!Regex.IsMatch(repo, @"\A[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_][A-Za-z0-9_.-]{0,99}\z"))
        { MessageBox.Show(owner, "请用「用户名/仓库名」填写已有仓库。"); return; }
        if (MessageBox.Show(owner, $"会在 {repo} 创建新的 GitHub Release，附带 {card.id}.zip。若仓库公开，任何人都能下载。",
            "确认发布 " + card.version + "？", MessageBoxButton.OKCancel) != MessageBoxResult.OK) return;
        var folder = Directory.CreateTempSubdirectory("PetStudio-");
        try
        {
            var zip = Path.Combine(folder.FullName, card.id + ".zip");
            await File.WriteAllBytesAsync(zip, pack.Archive);
            string tag = $"pet-{card.id}-v{card.version}";
            var cmd = new ProcessStartInfo("gh.exe") { UseShellExecute = false, CreateNoWindow = true, RedirectStandardError = true };
            cmd.Environment["GH_PROMPT_DISABLED"] = "1";
            foreach (var arg in new[] { "release","create",tag,zip,"--repo",repo,"--latest=false","--title=" + card.name + " · " + card.version,
                "--notes","桌伴工坊角色包。下载 ZIP 后，在通讯录中点「导入」。" }) cmd.ArgumentList.Add(arg);
            using var child = Process.Start(cmd)!;
            var message = await child.StandardError.ReadToEndAsync();
            await child.WaitForExitAsync();
            if (child.ExitCode != 0) throw new InvalidOperationException(message);
            Open($"https://github.com/{repo}/releases/tag/{tag}");
        }
        catch (System.ComponentModel.Win32Exception) { MessageBox.Show(owner, "需安装 GitHub CLI 并登录，也可以用「导出并投稿」。"); }
        catch (Exception e) { UI.Error(e); }
        finally { folder.Delete(true); }
    }

    const string Skill = "layered-pet-rig";
    public static void Creator()
    {
        try
        {
            var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            var tool = Path.Combine(AppContext.BaseDirectory, "Skills", Skill);
            var slot = new DirectoryInfo(Path.Combine(home, ".agents", "skills", Skill));
            if (string.Equals(slot.LinkTarget, tool, StringComparison.OrdinalIgnoreCase))
            {
                if (MessageBox.Show("在 Codex 新对话中输入 $layered-pet-rig 就能开始。要断开链接吗？",
                    "Codex 角色制作已启用", MessageBoxButton.YesNo, MessageBoxImage.Question, MessageBoxResult.No) == MessageBoxResult.Yes)
                    slot.Delete();
                return;
            }
            if (slot.Exists || slot.LinkTarget != null || Directory.Exists(Path.Combine(home, ".codex", "skills", Skill)))
            { MessageBox.Show("已保留独立安装的同名 Skill。", "Codex 角色制作"); return; }
            if (MessageBox.Show("在个人技能目录中链接工坊内置工具。以后输入 $layered-pet-rig 就能制作角色，更新工坊时一起更新。",
                "启用 Codex 角色制作？", MessageBoxButton.OKCancel) != MessageBoxResult.OK) return;
            Connect(slot, tool);
            MessageBox.Show("在 Codex 新对话中输入 $layered-pet-rig 就能开始。", "已启用角色制作");
        }
        catch (Exception e) { UI.Error(e); }
    }
    public static void Connect(DirectoryInfo slot, string tool)
    {
        foreach (var file in new[] { "SKILL.md","scripts/pet.py","scripts/reel.py","assets/starter.zip","assets/player.js","assets/gait.js","assets/peers.json" })
            if (!File.Exists(Path.Combine(tool, file))) throw new FileNotFoundException("内置制作工具缺少 " + file);
        slot.Parent!.Create();
        var cmd = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe"))
        { UseShellExecute = false, CreateNoWindow = true, RedirectStandardError = true };
        cmd.Environment["PETSTUDIO_TOOL"] = tool;
        cmd.Environment["PETSTUDIO_LINK"] = slot.FullName;
        cmd.ArgumentList.Add("-NoProfile"); cmd.ArgumentList.Add("-NonInteractive"); cmd.ArgumentList.Add("-Command");
        cmd.ArgumentList.Add("New-Item -ItemType Junction -Path $env:PETSTUDIO_LINK -Target $env:PETSTUDIO_TOOL -ErrorAction Stop | Out-Null");
        using var child = Process.Start(cmd)!;
        var message = child.StandardError.ReadToEnd();
        child.WaitForExit();
        if (child.ExitCode != 0) throw new IOException(message);
    }
}
