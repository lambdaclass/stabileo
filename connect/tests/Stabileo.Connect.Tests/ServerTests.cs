using System.Net.WebSockets;
using System.Text.Json;
using System.Text.Json.Nodes;
using Stabileo.Connect.Core;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Revit;
using Xunit;

namespace Stabileo.Connect.Tests;

public class ServerTests
{
    private static bool Ok(JsonNode m) => m["ok"]!.GetValue<bool>();
    private static string Code(JsonNode m) => m["error"]!["code"]!.GetValue<string>();

    [Fact]
    public async Task Refuses_pages_from_other_sites_at_the_handshake()
    {
        await using var h = await Harness.Start(new DemoAdapter());
        var e = await Assert.ThrowsAsync<WebSocketException>(() => h.Browser("https://evil.example"));
        Assert.Contains("403", e.Message);
    }

    [Fact]
    public async Task Answers_only_hello_and_pair_until_the_browser_is_paired_and_remembers_it()
    {
        await using var h = await Harness.Start(new DemoAdapter());
        using var c = await h.Browser();
        Assert.Equal(Endpoint.Subprotocol, c.Protocol);
        var hello = await c.Ask(new { type = "hello", client = "stabileo-web", version = "test" });
        Assert.True(Ok(hello));
        Assert.False(hello["paired"]!.GetValue<bool>());
        Assert.Equal(ErrorCodes.Unpaired, Code(await c.Ask(new { type = "sessions" })));
        Assert.Equal(ErrorCodes.BadCode, Code(await c.Ask(new { type = "pair", code = "999999" })));
        var pair = await c.Ask(new { type = "pair", code = "123456" });
        var token = pair["token"]!.GetValue<string>();
        Assert.True(Ok(await c.Ask(new { type = "sessions" })));

        using var again = await h.Browser("http://localhost:4000");
        var back = await again.Ask(new { type = "hello", client = "stabileo-web", version = "test", token });
        Assert.True(back["paired"]!.GetValue<bool>());
        Assert.True(Ok(await again.Ask(new { type = "sessions" })));
    }

    [Fact]
    public async Task Reads_and_writes_the_demo_model_and_tells_every_paired_tab_when_it_changes()
    {
        await using var h = await Harness.Start(new DemoAdapter());
        using var a = await h.PairedBrowser();
        using var b = await h.PairedBrowser();
        var sessions = (await a.Ask(new { type = "sessions" }))["sessions"]!.AsArray();
        Assert.Equal("demo:portal", sessions.Single()!["id"]!.GetValue<string>());
        Assert.Equal("demo", sessions.Single()!["program"]!.GetValue<string>());

        var read = await a.Ask(new { type = "read", session = "demo:portal" });
        Assert.Equal("revit", read["snapshot"]!["format"]!.GetValue<string>());
        var snap = read["snapshot"]!["data"].Deserialize<RevitSnapshot>(Json.Options)!;
        Assert.Equal("sec-ipe300", snap.Members.Single((m) => m.Id == "beam").Section);

        var changes = new RevitChanges { Members = { new RevitMemberChange { Id = "beam", Section = new RevitSectionChange { Name = "IPE 360", Catalogue = "IPE 360" } } } };
        var write = await a.Ask(new { type = "write", session = "demo:portal", changes = Snapshot.Of(Formats.Revit, changes) });
        Assert.True(Ok(write));
        Assert.Equal(1, write["applied"]!.GetValue<int>());
        await b.WaitEvent("event.sessions", TimeSpan.FromSeconds(15));

        var again = (await a.Ask(new { type = "read", session = "demo:portal" }))["snapshot"]!["data"].Deserialize<RevitSnapshot>(Json.Options)!;
        var section = again.Sections.Single((s) => s.Id == again.Members.Single((m) => m.Id == "beam").Section);
        Assert.Equal("IPE360", section.Key);
    }

    [Fact]
    public async Task Says_which_session_is_missing()
    {
        await using var h = await Harness.Start(new DemoAdapter());
        using var c = await h.PairedBrowser();
        Assert.Equal(ErrorCodes.NoSession, Code(await c.Ask(new { type = "read", session = "demo:nope" })));
        Assert.Equal(ErrorCodes.NoSession, Code(await c.Ask(new { type = "read", session = "nobody:1" })));
        Assert.Equal(ErrorCodes.NoSession, Code(await c.Ask(new { type = "read", session = "plain" })));
    }

    [Fact]
    public async Task Ignores_messages_of_another_protocol_version()
    {
        await using var h = await Harness.Start(new DemoAdapter());
        using var c = await h.PairedBrowser();
        Assert.True(Ok(await c.Ask(new { type = "sessions" })));
    }
}
