using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;
using Stabileo.Connect.Core;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Staad;

namespace Stabileo.Connect.App;

internal static class Program
{
    private const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";

    [STAThread]
    private static void Main()
    {
        using var single = new Mutex(true, @"Local\StabileoConnect", out var first);
        if (!first) return;
        ApplicationConfiguration.Initialize();
        var pairing = new Pairing(new FileTokenStore(Path.Combine(Endpoint.Folder, "tokens.txt")));
        var server = new ConnectServer(new ConnectOptions { ProviderSecret = ProviderSecret.Create(), Pairing = pairing, Version = Application.ProductVersion });
        server.Add(new StaadAdapter(new ComOpenStaad()));
        server.Add(new DemoAdapter());
        int port;
        try { port = server.StartAsync().GetAwaiter().GetResult(); }
        catch (InvalidOperationException e) { MessageBox.Show(e.Message, "Stabileo Connect"); return; }
        var launcher = new TeklaLauncher(Path.Combine(AppContext.BaseDirectory, "tekla"));

        var code = new ToolStripMenuItem($"Pairing code: {pairing.Code}") { Enabled = false };
        var sessions = new ToolStripMenuItem("No program open") { Enabled = false };
        var autostart = new ToolStripMenuItem("Start with Windows") { Checked = Autostart(), CheckOnClick = true };
        autostart.CheckedChanged += (_, _) => SetAutostart(autostart.Checked);
        var menu = new ContextMenuStrip();
        menu.Items.Add(code);
        menu.Items.Add(new ToolStripMenuItem("New pairing code", null, (_, _) => pairing.NewCode()));
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(sessions);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(autostart);
        menu.Items.Add(new ToolStripMenuItem("Open Stabileo", null, (_, _) => System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("https://stabileo.com/app") { UseShellExecute = true })));
        menu.Items.Add(new ToolStripMenuItem("Quit", null, (_, _) => Application.Exit()));
        using var icon = new NotifyIcon { Icon = SystemIcons.Application, Text = $"Stabileo Connect · {port}", ContextMenuStrip = menu, Visible = true };
        icon.ShowBalloonTip(8000, "Stabileo Connect", $"Running. Pairing code for the browser: {pairing.Code}", ToolTipIcon.Info);
        icon.DoubleClick += (_, _) => MessageBox.Show($"Pairing code: {pairing.Code}\n\nIn Stabileo: Project > Connect to programs.", "Stabileo Connect");
        pairing.CodeChanged += (c) => menu.BeginInvoke(() => { code.Text = $"Pairing code: {c}"; icon.ShowBalloonTip(8000, "Stabileo Connect", $"New pairing code: {c}", ToolTipIcon.Info); });
        server.SessionsChanged += () => menu.BeginInvoke(() =>
        {
            var list = server.Sessions().Where((s) => s.Program != Programs.Demo).ToList();
            sessions.Text = list.Count == 0 ? "No program open" : string.Join("  ·  ", list.Select((s) => $"{s.Program}: {s.Document.Title}"));
        });
        using var timer = new System.Windows.Forms.Timer { Interval = 5000 };
        timer.Tick += (_, _) => launcher.Tick();
        timer.Start();
        Application.Run();
        server.DisposeAsync().AsTask().GetAwaiter().GetResult();
    }

    private static bool Autostart()
    {
        using var key = Registry.CurrentUser.OpenSubKey(RunKey);
        return key?.GetValue("StabileoConnect") != null;
    }

    private static void SetAutostart(bool on)
    {
        using var key = Registry.CurrentUser.CreateSubKey(RunKey);
        if (on) key.SetValue("StabileoConnect", $"\"{Application.ExecutablePath}\"");
        else key.DeleteValue("StabileoConnect", false);
    }
}
