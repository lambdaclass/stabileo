using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Stabileo.Connect.Core;
using Stabileo.Connect.Protocol;

namespace Stabileo.Connect.Idea;

/// <summary>
/// IDEA StatiCa as a session: writing takes the model's connections and forces and leaves the open
/// model, and with IDEA installed a connection project (.ideaCon) made from it, in a folder of its
/// own; reading calculates the newest such project, once the engineer has designed its
/// connections and saved it, and sends each connection's checks back.
/// </summary>
public sealed class IdeaAdapter : IAdapter
{
    private readonly string _folder;
    private readonly Func<DateTime> _now;
    private readonly bool _open;
    private readonly IIdeaConnections _idea;

    public string Key => "idea";
    public event Action? Changed;

    public IdeaAdapter(string? folder = null, Func<DateTime>? now = null, bool openFolder = true, IIdeaConnections? idea = null)
    {
        _folder = folder ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Stabileo", "IDEA StatiCa");
        _now = now ?? (() => DateTime.Now);
        _open = openFolder && OperatingSystem.IsWindows();
        _idea = idea ?? new IdeaApiConnections();
    }

    /// <summary>The newest connection project in the folder, by when it was last saved.</summary>
    public string? Latest() =>
        Directory.Exists(_folder) ? Directory.EnumerateFiles(_folder, "*.ideaCon", SearchOption.AllDirectories).OrderByDescending(File.GetLastWriteTimeUtc).FirstOrDefault() : null;

    public IReadOnlyList<Session> Sessions()
    {
        var latest = _idea.Available ? Latest() : null;
        return new[]
        {
            new Session
            {
                Id = "export", Program = "idea", ProgramVersion = _idea.Available ? "API" : "IOM",
                Document = new SessionDocument { Title = latest == null ? "IDEA StatiCa" : Path.GetFileName(latest), Path = latest ?? _folder },
                Can = new SessionCan { Read = latest != null, Write = new List<string> { "connections" } },
            },
        };
    }

    public async Task<Snapshot> Read(string session, CancellationToken ct)
    {
        if (session != "export") throw new ConnectException(ErrorCodes.NoSession, "no such session");
        if (!_idea.Available) throw new ConnectException(ErrorCodes.Program, "IDEA StatiCa is not installed on this computer");
        var latest = Latest() ?? throw new ConnectException(ErrorCodes.NoSession, "no IDEA StatiCa project yet: send the connections first");
        try { return Snapshot.Of("idea", await _idea.Check(latest, ct)); }
        catch (Exception e) when (e is not ConnectException && e is not OperationCanceledException) { throw new ConnectException(ErrorCodes.Program, $"IDEA StatiCa did not calculate {Path.GetFileName(latest)}: {e.Message}"); }
    }

    public async Task<WriteResult> Write(string session, Snapshot changes, CancellationToken ct)
    {
        if (session != "export") throw new ConnectException(ErrorCodes.NoSession, "no such session");
        if (changes.Format != "idea") throw new ConnectException(ErrorCodes.Protocol, "IDEA StatiCa takes an idea request");
        var r = Json.Deserialize<IdeaRequest>(changes.Data);
        var folder = Path.Combine(_folder, $"{_now():yyyyMMdd-HHmmss}");
        var (model, results, container) = IdeaExporter.Save(r, folder);
        var result = new WriteResult { Applied = r.Connections.Count, Report = { WriteReportItem.Applied("model", model), WriteReportItem.Applied("results", results) } };
        if (_idea.Available)
        {
            var project = Path.Combine(folder, $"{IdeaExporter.FileName(r.Project)}.ideaCon");
            try { await _idea.CreateProject(container, project, ct); result.Report.Add(WriteReportItem.Applied("project", project)); }
            catch (Exception e) when (e is not OperationCanceledException) { result.Report.Add(new WriteReportItem { Level = "failed", Code = "idea.project", Params = new() { ["message"] = e.Message } }); }
        }
        if (_open) Process.Start(new ProcessStartInfo(folder) { UseShellExecute = true });
        Changed?.Invoke();
        return result;
    }
}
