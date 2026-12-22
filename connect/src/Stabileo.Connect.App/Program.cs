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
using Stabileo.Connect.Idea;
using Stabileo.Connect.Csi;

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
        var server = new ConnectServer(new ConnectOptions { Origins = new OriginPolicy(localDev: false), ProviderSecret = ProviderSecret.Create(), Pairing = pairing, Version = Application.ProductVersion });
        server.Add(new StaadAdapter(new ComOpenStaad()));
        server.Add(new CsiAdapter(new ComCsiProgram(Programs.Sap2000)));
        server.Add(new CsiAdapter(new ComCsiProgram(Programs.Etabs)));
        server.Add(new DemoAdapter());
        server.Add(new IdeaAdapter());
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
        menu.Items.Add(new ToolStripMenuItem("Run self-test (STAAD.Pro, SAP2000, ETABS, Tekla, IDEA StatiCa)", null, (_, _) => SelfTests(launcher)));
        menu.Items.Add(new ToolStripMenuItem("Open Stabileo", null, (_, _) => System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("https://stabileo.com/app") { UseShellExecute = true })));
        menu.Items.Add(new ToolStripMenuItem("Quit", null, (_, _) => Application.Exit()));
        _ = menu.Handle;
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

    private static void SelfTests(TeklaLauncher launcher)
    {
        var folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Stabileo");
        Directory.CreateDirectory(folder);
        var lines = new System.Collections.Generic.List<string>();
        var staad = new ComOpenStaad();
        if (staad.CurrentFile() != null)
        {
            var r = StaadSelfTest.Run(staad, Path.Combine(Path.GetTempPath(), "StabileoSelfTest"));
            var path = Path.Combine(folder, $"staad-selftest-{DateTime.Now:yyyyMMdd-HHmmss}.json");
            File.WriteAllText(path, Json.Serialize(r));
            lines.Add($"STAAD.Pro: {r.Summary()}\n{path}");
        }
        else lines.Add("STAAD.Pro: not open with a model, skipped.");
        foreach (var (key, name, progId) in new[] { (Programs.Sap2000, "SAP2000", "CSI.SAP2000.API.SapObject"), (Programs.Etabs, "ETABS", "CSI.ETABS.API.ETABSObject") })
        {
            if (Type.GetTypeFromProgID(progId) == null) { lines.Add($"{name}: not installed, skipped."); continue; }
            var r = CsiSelfTest.Run(new ComCsiProgram(key), Path.Combine(Path.GetTempPath(), "StabileoSelfTest"));
            var path = Path.Combine(folder, $"{key}-selftest-{DateTime.Now:yyyyMMdd-HHmmss}.json");
            File.WriteAllText(path, Json.Serialize(r));
            lines.Add($"{name}: {r.Summary()}\n{path}");
        }
        var teklaRan = false;
        foreach (var (version, exe) in launcher.Bridges())
        {
            teklaRan = true;
            var path = Path.Combine(folder, $"tekla-{version}-selftest-{DateTime.Now:yyyyMMdd-HHmmss}.json");
            using var p = System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(exe, $"--selftest \"{path}\"") { UseShellExecute = false, CreateNoWindow = true })!;
            p.WaitForExit(120_000);
            lines.Add(File.Exists(path) ? $"Tekla {version}: {Json.Deserialize<DiagnosticReport>(File.ReadAllText(path)).Summary()}\n{path}" : $"Tekla {version}: the self-test did not finish.");
        }
        if (!teklaRan) lines.Add("Tekla Structures: not open, skipped.");
        var idea = new IdeaApiConnections();
        if (idea.Available)
        {
            var r = IdeaSelfTest.Run(idea, IdeaSelfTest.Sample(), Path.Combine(Path.GetTempPath(), "StabileoSelfTest", "idea"));
            var path = Path.Combine(folder, $"idea-selftest-{DateTime.Now:yyyyMMdd-HHmmss}.json");
            File.WriteAllText(path, Json.Serialize(r));
            lines.Add($"IDEA StatiCa: {r.Summary()}\n{path}");
        }
        else lines.Add("IDEA StatiCa: not installed, skipped.");
        lines.Add("Revit: use the Self-test button on the Stabileo tab.");
        MessageBox.Show(string.Join("\n\n", lines), "Stabileo self-test");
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
