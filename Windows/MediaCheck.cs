using Windows.Media;
using MediaPlayer = Windows.Media.Playback.MediaPlayer;
using Windows.Storage.Streams;
using Windows.Media.Control;

namespace Dragon;

// A private, silent Windows media session. Never dispatch controls to an unrelated player.
static class MediaCheck
{
    public static async Task Run(Team team, Action<string> log)
    {
        var manager = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync();
        if (manager.GetCurrentSession() != null) { log("SMTC controls skipped: another session is active"); return; }
        using var player = new MediaPlayer { IsMuted = true };
        player.CommandManager.IsEnabled = false;
        var control = player.SystemMediaTransportControls;
        control.IsEnabled = true;
        control.IsPauseEnabled = control.IsPlayEnabled = control.IsNextEnabled = control.IsPreviousEnabled = true;
        var buttons = new System.Collections.Concurrent.ConcurrentQueue<SystemMediaTransportControlsButton>();
        control.ButtonPressed += (_, e) => buttons.Enqueue(e.Button);
        var display = control.DisplayUpdater;
        display.Type = MediaPlaybackType.Music;
        var title = "WhiteDragonPet-" + Guid.NewGuid().ToString("N");
        display.MusicProperties.Title = title;
        display.MusicProperties.Artist = "桌面伙伴";
        using var image = new InMemoryRandomAccessStream();
        using (var writer = new DataWriter(image))
        {
            writer.WriteBytes(Pictures.Encode(team.Pets[2].Pack.Avatar)); await writer.StoreAsync(); writer.DetachStream();
        }
        image.Seek(0);
        display.Thumbnail = RandomAccessStreamReference.CreateFromStream(image);
        display.Update();
        control.PlaybackStatus = MediaPlaybackStatus.Playing;
        try
        {
            var limit = DateTime.UtcNow.AddSeconds(5);
            Track track;
            do { await Task.Delay(160); track = await team.Media.Read(); } while (track.Name != title && DateTime.UtcNow < limit);
            if (track.Name != title) { log("SMTC test session unavailable"); return; }
            if (!track.Playing || track.Art == "") throw new InvalidDataException("SMTC metadata or thumbnail");
            log("PASS SMTC track and cover");
            team.Track = track; team.Coordinate(); await Task.Delay(450);
            var dj = team.Pets.First(p => p.Scene == "listen");
            if (await dj.Web.CoreWebView2.ExecuteScriptAsync("dragon.status.cover") != "true")
                throw new InvalidDataException("Album cover not rendered");
            log("PASS cover on easel");
            foreach (var pair in new[]{("prev",SystemMediaTransportControlsButton.Previous),
                ("toggle",SystemMediaTransportControlsButton.Pause),("next",SystemMediaTransportControlsButton.Next)})
            {
                await team.Media.Control(pair.Item1, title);
                limit = DateTime.UtcNow.AddSeconds(3);
                while (buttons.IsEmpty && DateTime.UtcNow < limit) await Task.Delay(50);
                if (!buttons.TryDequeue(out var button) || button != pair.Item2) throw new InvalidDataException("SMTC button " + pair.Item1 + " got " + button);
                log("PASS SMTC " + pair.Item1);
            }
        }
        finally { control.PlaybackStatus = MediaPlaybackStatus.Closed; control.IsEnabled = false; }
    }
}