using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Stabileo.Connect.Core;
using Stabileo.Connect.Protocol;

namespace Stabileo.Connect.Staad;

public interface IOpenStaad
{
    string? CurrentFile();
    string Version();
    void Save();
    void Reopen(string path);
}

public sealed class StaadAdapter : IAdapter, IDisposable
{
    private readonly IOpenStaad _staad;
    private readonly Func<DateTime> _now;
    private readonly Timer? _poll;
    private readonly SemaphoreSlim _busy = new(1, 1);
    private string? _last;

    public string Key => "staad";
    public event Action? Changed;

    public StaadAdapter(IOpenStaad staad, TimeSpan? poll = null, Func<DateTime>? now = null)
    {
        _staad = staad;
        _now = now ?? (() => DateTime.Now);
        if (poll != TimeSpan.Zero) _poll = new Timer((_) => Check(), null, TimeSpan.Zero, poll ?? TimeSpan.FromSeconds(3));
    }

    public void Check()
    {
        var file = SafeFile();
        if (file == _last) return;
        _last = file;
        Changed?.Invoke();
    }

    private string? SafeFile()
    {
        try { return _staad.CurrentFile(); } catch (Exception) { return null; }
    }

    public IReadOnlyList<Session> Sessions()
    {
        var file = SafeFile();
        if (string.IsNullOrEmpty(file)) return Array.Empty<Session>();
        string version;
        try { version = _staad.Version(); } catch (Exception) { version = ""; }
        return new[]
        {
            new Session
            {
                Id = "1", Program = Programs.Staad, ProgramVersion = version,
                Document = new SessionDocument { Title = Path.GetFileName(file), Path = file },
                Can = new SessionCan { Read = true, Write = new List<string> { "std" } },
            },
        };
    }

    private string File(string session)
    {
        var file = SafeFile();
        if (session != "1" || string.IsNullOrEmpty(file)) throw new ConnectException(ErrorCodes.NoSession, "STAAD.Pro has no model open");
        return file;
    }

    public async Task<Snapshot> Read(string session, CancellationToken ct)
    {
        await _busy.WaitAsync(ct);
        try
        {
            var file = File(session);
            try { _staad.Save(); }
            catch (Exception e) { throw new ConnectException(ErrorCodes.Program, $"STAAD.Pro could not save the model: {e.Message}"); }
            return Snapshot.Of(Formats.StaadStd, await System.IO.File.ReadAllTextAsync(file, ct));
        }
        finally { _busy.Release(); }
    }

    public async Task<WriteResult> Write(string session, Snapshot changes, CancellationToken ct)
    {
        if (changes.Format != Formats.StaadStd) throw new ConnectException(ErrorCodes.Protocol, "STAAD.Pro takes a .std file");
        var text = changes.Data.GetString() ?? throw new ConnectException(ErrorCodes.Protocol, "no .std text");
        if (!text.TrimStart().StartsWith("STAAD", StringComparison.OrdinalIgnoreCase)) throw new ConnectException(ErrorCodes.Protocol, "not a STAAD input file");
        await _busy.WaitAsync(ct);
        try
        {
            var file = File(session);
            try { _staad.Save(); }
            catch (Exception e) { throw new ConnectException(ErrorCodes.Program, $"STAAD.Pro could not save the model before writing: {e.Message}"); }
            var original = await System.IO.File.ReadAllBytesAsync(file, ct);
            var backup = $"{file}.{_now():yyyyMMdd-HHmmss}.bak";
            await System.IO.File.WriteAllBytesAsync(backup, original, ct);
            var bom = original.Length >= 3 && original[0] == 0xEF && original[1] == 0xBB && original[2] == 0xBF;
            await System.IO.File.WriteAllTextAsync(file, text, new UTF8Encoding(bom), ct);
            try { _staad.Reopen(file); }
            catch (Exception e)
            {
                return new WriteResult { Applied = 1, Report = { WriteReportItem.Applied("written", file), WriteReportItem.Failed("reopen", e.Message) } };
            }
            return new WriteResult { Applied = 1, Report = { WriteReportItem.Applied("written", file), WriteReportItem.Applied("backup", backup) } };
        }
        finally { _busy.Release(); }
    }

    public void Dispose()
    {
        _poll?.Dispose();
        _busy.Dispose();
    }
}
