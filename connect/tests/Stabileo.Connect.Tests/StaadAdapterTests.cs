using System.Text;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Staad;
using Xunit;

namespace Stabileo.Connect.Tests;

public class StaadAdapterTests : IDisposable
{
    private sealed class FakeStaad : IOpenStaad
    {
        public string? File { get; set; }
        public int Saves { get; private set; }
        public List<string> Reopened { get; } = new();
        public bool FailReopen { get; set; }
        public string? CurrentFile() => File;
        public string Version() => "24.0";
        public void Save() => Saves++;
        public void Reopen(string path) { if (FailReopen) throw new InvalidOperationException("STAAD is busy"); Reopened.Add(path); }
    }

    private readonly string _dir = Directory.CreateTempSubdirectory("stb-staad-").FullName;

    public void Dispose() => Directory.Delete(_dir, true);

    private (FakeStaad, StaadAdapter, string) Open(string text, bool bom = false)
    {
        var path = Path.Combine(_dir, "frame.std");
        File.WriteAllText(path, text, new UTF8Encoding(bom));
        var staad = new FakeStaad { File = path };
        return (staad, new StaadAdapter(staad, TimeSpan.Zero, () => new DateTime(2026, 12, 21, 10, 30, 0)), path);
    }

    [Fact]
    public void Shows_no_session_when_STAAD_has_nothing_open()
    {
        using var a = new StaadAdapter(new FakeStaad(), TimeSpan.Zero);
        Assert.Empty(a.Sessions());
    }

    [Fact]
    public void Shows_the_open_file_as_a_session()
    {
        var (_, a, path) = Open("STAAD SPACE\nFINISH\n");
        using (a)
        {
            var s = Assert.Single(a.Sessions());
            Assert.Equal("1", s.Id);
            Assert.Equal("frame.std", s.Document.Title);
            Assert.Equal(path, s.Document.Path);
            Assert.Equal(new[] { "std" }, s.Can.Write);
            Assert.Equal("24.0", s.ProgramVersion);
        }
    }

    [Fact]
    public async Task Reading_saves_the_model_first_and_sends_the_file()
    {
        var (staad, a, _) = Open("STAAD SPACE\nUNIT METER KN\nFINISH\n");
        using (a)
        {
            var snap = await a.Read("1", CancellationToken.None);
            Assert.Equal(1, staad.Saves);
            Assert.Equal(Formats.StaadStd, snap.Format);
            Assert.Contains("UNIT METER KN", snap.Data.GetString());
        }
    }

    [Fact]
    public async Task Writing_keeps_a_dated_copy_writes_the_text_with_the_same_byte_order_mark_and_reopens()
    {
        var (staad, a, path) = Open("STAAD SPACE\nFINISH\n", bom: true);
        using (a)
        {
            var r = await a.Write("1", Snapshot.Of(Formats.StaadStd, "STAAD SPACE\n* changed\nFINISH\n"), CancellationToken.None);
            Assert.Equal(1, r.Applied);
            var backup = $"{path}.20261221-103000.bak";
            Assert.Equal("STAAD SPACE\nFINISH\n", File.ReadAllText(backup));
            var bytes = File.ReadAllBytes(path);
            Assert.Equal(new byte[] { 0xEF, 0xBB, 0xBF }, bytes[..3]);
            Assert.Contains("* changed", File.ReadAllText(path));
            Assert.Equal(new[] { path }, staad.Reopened);
        }
    }

    [Fact]
    public async Task Refuses_anything_that_is_not_a_STAAD_input_file()
    {
        var (_, a, path) = Open("STAAD SPACE\nFINISH\n");
        using (a)
        {
            var e = await Assert.ThrowsAsync<ConnectException>(() => a.Write("1", Snapshot.Of(Formats.StaadStd, "rm -rf /"), CancellationToken.None));
            Assert.Equal(ErrorCodes.Protocol, e.Code);
            await Assert.ThrowsAsync<ConnectException>(() => a.Write("1", Snapshot.Of(Formats.Revit, new { }), CancellationToken.None));
            Assert.Equal("STAAD SPACE\nFINISH\n", File.ReadAllText(path));
        }
    }

    [Fact]
    public async Task Says_so_when_STAAD_could_not_reopen_the_written_file()
    {
        var (staad, a, _) = Open("STAAD SPACE\nFINISH\n");
        staad.FailReopen = true;
        using (a)
        {
            var r = await a.Write("1", Snapshot.Of(Formats.StaadStd, "STAAD SPACE\nFINISH\n"), CancellationToken.None);
            Assert.Contains(r.Report, (x) => x.Level == "failed" && x.Code == "reopen");
        }
    }

    [Fact]
    public async Task Tells_when_the_open_file_changes()
    {
        var (staad, a, _) = Open("STAAD SPACE\nFINISH\n");
        using (a)
        {
            var changes = 0;
            a.Changed += () => changes++;
            a.Check();
            staad.File = null;
            a.Check();
            a.Check();
            Assert.Equal(2, changes);
            await Assert.ThrowsAsync<ConnectException>(() => a.Read("1", CancellationToken.None));
        }
    }
}
