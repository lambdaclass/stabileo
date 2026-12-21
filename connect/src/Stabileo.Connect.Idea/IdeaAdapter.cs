using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using Stabileo.Connect.Core;
using Stabileo.Connect.Protocol;

namespace Stabileo.Connect.Idea;

public sealed class IdeaAdapter : IAdapter
{
    private readonly string _folder;
    private readonly Func<DateTime> _now;
    private readonly bool _open;

    public string Key => "idea";
    public event Action? Changed { add { } remove { } }

    public IdeaAdapter(string? folder = null, Func<DateTime>? now = null, bool openFolder = true)
    {
        _folder = folder ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Stabileo", "IDEA StatiCa");
        _now = now ?? (() => DateTime.Now);
        _open = openFolder && OperatingSystem.IsWindows();
    }

    public IReadOnlyList<Session> Sessions() => new[]
    {
        new Session
        {
            Id = "export", Program = "idea", ProgramVersion = "IOM",
            Document = new SessionDocument { Title = "IDEA StatiCa", Path = _folder },
            Can = new SessionCan { Read = false, Write = new List<string> { "connections" } },
        },
    };

    public Task<Snapshot> Read(string session, CancellationToken ct) => throw new ConnectException(ErrorCodes.Protocol, "IDEA StatiCa takes connections; it sends nothing back");

    public Task<WriteResult> Write(string session, Snapshot changes, CancellationToken ct)
    {
        if (session != "export") throw new ConnectException(ErrorCodes.NoSession, "no such session");
        if (changes.Format != "idea") throw new ConnectException(ErrorCodes.Protocol, "IDEA StatiCa takes an idea request");
        var r = Json.Deserialize<IdeaRequest>(changes.Data);
        var folder = Path.Combine(_folder, $"{_now():yyyyMMdd-HHmmss}");
        var (model, results) = IdeaExporter.Save(r, folder);
        if (_open) Process.Start(new ProcessStartInfo(folder) { UseShellExecute = true });
        return Task.FromResult(new WriteResult { Applied = r.Connections.Count, Report = { WriteReportItem.Applied("model", model), WriteReportItem.Applied("results", results) } });
    }
}
