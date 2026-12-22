using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Stabileo.Connect.Core;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Csi;

namespace Stabileo.Connect.Csi;

/// <summary>The program a <see cref="CsiAdapter"/> attaches to: null while it is not running.</summary>
public interface ICsiProgram
{
    string Key { get; }
    ICsiModel? Attach();
}

public sealed class CsiAdapter : IAdapter, IResultsSource, IDisposable
{
    private readonly ICsiProgram _program;
    private readonly Timer? _poll;
    private readonly SemaphoreSlim _busy = new(1, 1);
    private string? _last;

    public string Key => _program.Key;
    public event Action? Changed;

    public CsiAdapter(ICsiProgram program, TimeSpan? poll = null)
    {
        _program = program;
        if (poll != TimeSpan.Zero) _poll = new Timer((_) => Check(), null, TimeSpan.Zero, poll ?? TimeSpan.FromSeconds(3));
    }

    private string Name => _program.Key == Programs.Etabs ? "ETABS" : "SAP2000";

    public void Check()
    {
        var path = Path();
        if (path == _last) return;
        _last = path;
        Changed?.Invoke();
    }

    private string? Path()
    {
        try { var m = _program.Attach(); var p = m?.ModelPath(); return string.IsNullOrWhiteSpace(p) ? (m == null ? null : "") : p; }
        catch (Exception) { return null; }
    }

    public IReadOnlyList<Session> Sessions()
    {
        ICsiModel? m;
        try { m = _program.Attach(); } catch (Exception) { m = null; }
        if (m == null) return Array.Empty<Session>();
        string path, version;
        try { path = m.ModelPath(); } catch (Exception) { path = ""; }
        try { version = m.Version(); } catch (Exception) { version = ""; }
        return new[]
        {
            new Session
            {
                Id = "1", Program = _program.Key, ProgramVersion = version,
                Document = new SessionDocument { Title = string.IsNullOrEmpty(path) ? $"{Name} (unsaved)" : path.Split('\\', '/').Last(), Path = path },
                Can = new SessionCan { Read = true, Write = new List<string> { "sections" }, Results = true },
            },
        };
    }

    private ICsiModel Model(string session)
    {
        if (session != "1") throw new ConnectException(ErrorCodes.NoSession, "no such session");
        return _program.Attach() ?? throw new ConnectException(ErrorCodes.NoSession, $"{Name} is not running");
    }

    public async Task<Snapshot> Read(string session, CancellationToken ct)
    {
        await _busy.WaitAsync(ct);
        try
        {
            var m = Model(session);
            try { return Snapshot.Of(Formats.Csi, CsiExtractor.Extract(m, _program.Key)); }
            catch (Exception e) when (e is not ConnectException) { throw new ConnectException(ErrorCodes.Program, $"{Name} did not give its model: {e.Message}"); }
        }
        finally { _busy.Release(); }
    }

    public async Task<Snapshot> ReadResults(string session, CancellationToken ct)
    {
        await _busy.WaitAsync(ct);
        try
        {
            var m = Model(session);
            try { return Snapshot.Of(Formats.CsiResults, CsiResultsReader.Read(m, _program.Key)); }
            catch (Exception e) when (e is not ConnectException) { throw new ConnectException(ErrorCodes.Program, $"{Name} did not give its results: {e.Message}"); }
        }
        finally { _busy.Release(); }
    }

    public async Task<WriteResult> Write(string session, Snapshot changes, CancellationToken ct)
    {
        if (changes.Format != Formats.Csi) throw new ConnectException(ErrorCodes.Protocol, $"{Name} takes csi changes");
        var ch = Json.Deserialize<CsiChanges>(changes.Data);
        await _busy.WaitAsync(ct);
        try
        {
            var m = Model(session);
            try { return CsiApplier.Apply(m, ch, _program.Key); }
            catch (Exception e) when (e is not ConnectException) { throw new ConnectException(ErrorCodes.Program, $"{Name} did not take the changes: {e.Message}"); }
        }
        finally { _busy.Release(); }
    }

    public void Dispose() => _poll?.Dispose();
}
