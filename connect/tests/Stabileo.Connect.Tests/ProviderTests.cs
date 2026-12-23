using System.Text.Json;
using System.Text.Json.Nodes;
using Stabileo.Connect.Protocol;
using Xunit;

namespace Stabileo.Connect.Tests;

public class ProviderTests
{
    private sealed class FakeRevit : ISessionSource
    {
        public List<Snapshot> Written { get; } = new();
        public List<Session> List { get; } = new()
        {
            new Session { Id = "doc1", ProgramVersion = "2026", Document = new SessionDocument { Title = "Tower", Path = @"C:\p\tower.rvt" }, Can = new SessionCan { Write = { "sections", "forces" } } },
        };

        public IReadOnlyList<Session> Sessions() => List;

        public Task<Snapshot> Read(string session, CancellationToken ct) =>
            session == "doc1" ? Task.FromResult(Snapshot.Of(Formats.Revit, new { schema = "stabileo.revit", version = 1, members = Array.Empty<object>() }))
                : throw new ConnectException(ErrorCodes.NoSession, "gone");

        public Task<WriteResult> Write(string session, Snapshot changes, CancellationToken ct)
        {
            Written.Add(changes);
            if (changes.Data.GetProperty("members").GetArrayLength() == 0) throw new InvalidOperationException("Revit refused the transaction");
            return Task.FromResult(new WriteResult { Applied = 2, Report = { WriteReportItem.Applied("section", "m1") } });
        }
    }

    private static async Task<T> Eventually<T>(Func<Task<T?>> probe) where T : class
    {
        for (var k = 0; k < 400; k++) { var v = await probe(); if (v != null) return v; await Task.Delay(50); }
        throw new TimeoutException();
    }

    [Fact]
    public async Task A_provider_with_the_secret_shows_its_sessions_and_answers_reads_and_writes()
    {
        await using var h = await Harness.Start();
        var revit = new FakeRevit();
        using var cts = new CancellationTokenSource();
        using var provider = new ProviderClient(Programs.Revit, "2026", revit, () => h.Secret, new[] { h.Port });
        var run = provider.RunAsync(cts.Token, TimeSpan.FromMilliseconds(100));
        using var browser = await h.PairedBrowser();

        var session = await Eventually(async () => (await browser.Ask(new { type = "sessions" }))["sessions"]!.AsArray().FirstOrDefault());
        var id = session!["id"]!.GetValue<string>();
        Assert.StartsWith("p", id);
        Assert.EndsWith(":doc1", id);
        Assert.Equal("revit", session["program"]!.GetValue<string>());
        Assert.Equal("Tower", session["document"]!["title"]!.GetValue<string>());

        var read = await browser.Ask(new { type = "read", session = id });
        Assert.Equal("stabileo.revit", read["snapshot"]!["data"]!["schema"]!.GetValue<string>());

        var write = await browser.Ask(new { type = "write", session = id, changes = Snapshot.Of(Formats.Revit, new { members = new[] { new { id = "m1" } } }) });
        Assert.Equal(2, write["applied"]!.GetValue<int>());
        Assert.Equal("section", write["report"]![0]!["code"]!.GetValue<string>());

        var failed = await browser.Ask(new { type = "write", session = id, changes = Snapshot.Of(Formats.Revit, new { members = Array.Empty<object>() }) });
        Assert.False(failed["ok"]!.GetValue<bool>());
        Assert.Equal(ErrorCodes.Program, failed["error"]!["code"]!.GetValue<string>());
        Assert.Contains("refused", failed["error"]!["message"]!.GetValue<string>());

        cts.Cancel();
        await run;
        await browser.WaitEvent("event.sessions", TimeSpan.FromSeconds(15));
        Assert.Empty((await browser.Ask(new { type = "sessions" }))["sessions"]!.AsArray());
    }

    [Fact]
    public async Task A_provider_publishes_a_new_session_when_a_document_opens()
    {
        await using var h = await Harness.Start();
        var revit = new FakeRevit();
        using var cts = new CancellationTokenSource();
        using var provider = new ProviderClient(Programs.Revit, "2026", revit, () => h.Secret, new[] { h.Port });
        var run = provider.RunAsync(cts.Token, TimeSpan.FromMilliseconds(100));
        using var browser = await h.PairedBrowser();
        await Eventually(async () => (await browser.Ask(new { type = "sessions" }))["sessions"]!.AsArray().FirstOrDefault());
        revit.List.Add(new Session { Id = "doc2", Document = new SessionDocument { Title = "Shed" } });
        await provider.PublishSessions();
        var two = await Eventually(async () => { var s = (await browser.Ask(new { type = "sessions" }))["sessions"]!.AsArray(); return s.Count == 2 ? s : null; });
        Assert.Equal("Shed", two[1]!["document"]!["title"]!.GetValue<string>());
        cts.Cancel();
        await run;
    }

    [Fact]
    public async Task A_provider_without_the_secret_is_refused()
    {
        await using var h = await Harness.Start();
        using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(1));
        using var provider = new ProviderClient(Programs.Revit, "2026", new FakeRevit(), () => "wrong", new[] { h.Port });
        await provider.RunAsync(cts.Token, TimeSpan.FromMilliseconds(100));
        Assert.Empty(h.Server.Sessions());
    }

    [Fact]
    public async Task A_page_cannot_pretend_to_be_a_provider()
    {
        await using var h = await Harness.Start();
        using var page = await h.Browser();
        var m = await page.Ask(new { type = "hello", client = "provider", program = "revit", version = "x", secret = h.Secret });
        Assert.False(m["ok"]!.GetValue<bool>());
        Assert.Empty(h.Server.Sessions());
    }
}
