using System.Net.WebSockets;
using System.Text;
using System.Text.Json.Nodes;
using FsCheck;
using FsCheck.Fluent;
using FsCheck.Xunit;
using Stabileo.Connect.Core;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Revit;
using Stabileo.Connect.Staad;
using Xunit;

namespace Stabileo.Connect.Tests;

public class SoundnessTests
{
    [Property(MaxTest = 2000)]
    public bool Pairing_never_accepts_a_code_that_is_not_the_one_shown(int shown, int typed)
    {
        var code = Math.Abs(shown % 1_000_000).ToString("D6");
        var guess = Math.Abs(typed % 1_000_000).ToString("D6");
        var p = new Pairing(new MemoryTokenStore(), () => code);
        if (guess == code) return p.Knows(p.Pair(guess));
        try { p.Pair(guess); return false; } catch (ConnectException e) { return e.Code == ErrorCodes.BadCode; }
    }

    [Property(MaxTest = 500)]
    public bool Pairing_reads_the_code_whatever_is_typed_around_its_digits(NonNegativeInt shown, string? noise)
    {
        var code = (shown.Get % 1_000_000).ToString("D6");
        var junk = new string((noise ?? "").Where((c) => !char.IsDigit(c)).ToArray());
        var typed = string.Concat(code.Select((c, k) => k % 2 == 0 ? junk + c : c.ToString()));
        return new Pairing(new MemoryTokenStore(), () => code).Pair(typed).Length > 20;
    }

    [Property(MaxTest = 300)]
    public bool Every_token_is_new_and_known_only_by_the_store_that_issued_it(PositiveInt count)
    {
        var a = new Pairing(new MemoryTokenStore(), () => "111111");
        var b = new Pairing(new MemoryTokenStore(), () => "111111");
        var tokens = Enumerable.Range(0, Math.Min(count.Get, 20)).Select((_) => a.Pair("111111")).ToList();
        return tokens.Distinct().Count() == tokens.Count && tokens.All(a.Knows) && !tokens.Any(b.Knows);
    }

    [Property(MaxTest = 3000)]
    public bool Only_Stabileo_and_local_roots_pass_the_origin_check(string? origin)
    {
        var o = origin ?? "";
        var allowed = new OriginPolicy().Allows(o);
        var expected = OriginPolicy.Production.Contains(o.TrimEnd('/'))
            || (Uri.TryCreate(o, UriKind.Absolute, out var u) && u.Scheme == "http" && (u.Host == "localhost" || u.Host == "127.0.0.1") && u.AbsolutePath == "/");
        return allowed == expected;
    }

    [Property(MaxTest = 300)]
    public bool Origins_that_only_look_like_Stabileo_are_refused(NonEmptyString prefix, NonEmptyString suffix)
    {
        var p = new OriginPolicy();
        var s = suffix.Get.Replace("/", "");
        return !p.Allows($"https://stabileo.com.{s}") && !p.Allows($"https://{s}stabileo.com.evil") && !p.Allows($"https://{prefix.Get}@evil.example")
            && !p.Allows($"http://localhost.{s}");
    }

    [Property(MaxTest = 500)]
    public bool A_name_is_always_the_same_section_as_itself_and_normalizing_is_stable(NonEmptyString name)
    {
        var n = RevitNames.Normalize(name.Get);
        return RevitNames.SameSection(name.Get, name.Get) && RevitNames.Normalize(n) == n;
    }

    [Property(MaxTest = 200)]
    public bool Revit_changes_survive_the_wire_with_every_value(NonEmptyString id, NonEmptyString name, NormalFloat f, NormalFloat m)
    {
        var c = new RevitChanges { Members = { new RevitMemberChange { Id = id.Get, Section = new RevitSectionChange { Name = name.Get }, Forces = new RevitForces { Start = new EndAction { F = new[] { f.Get, -f.Get, 0 }, M = new[] { m.Get, 0, -m.Get } }, Combination = name.Get } } } };
        var back = Json.Deserialize<RevitChanges>(Json.Serialize(c));
        return Json.Serialize(back) == Json.Serialize(c) && back.Members[0].Forces!.Start.F[0] == f.Get;
    }

    [Fact]
    public async Task The_server_answers_after_any_amount_of_garbage_and_never_lists_sessions_to_an_unpaired_tab()
    {
        await using var h = await Harness.Start(new DemoAdapter());
        var rng = new System.Random(20261221);
        var junk = new[] { "", "{", "null", "[]", "{\"v\":1}", "{\"v\":1,\"id\":\"x\"}", "{\"v\":1,\"id\":\"x\",\"type\":\"read\"}", "{\"v\":1,\"id\":\"x\",\"type\":\"read\",\"session\":5}", "{\"v\":1,\"id\":7,\"type\":\"sessions\"}", "{\"v\":1,\"re\":\"1\",\"ok\":true}", "\u0000\u0001", new string('[', 5000) };
        for (var round = 0; round < 30; round++)
        {
            using var c = await h.Browser();
            for (var k = 0; k < 20; k++)
            {
                var text = rng.Next(3) == 0 ? new string(Enumerable.Range(0, rng.Next(0, 200)).Select((_) => (char)rng.Next(1, 0x2FFF)).ToArray()) : junk[rng.Next(junk.Length)];
                await c.SendRaw(text);
            }
            var s = await c.Ask(new { type = "sessions" });
            Assert.False(s["ok"]!.GetValue<bool>());
            Assert.Equal(ErrorCodes.Unpaired, s["error"]!["code"]!.GetValue<string>());
        }
        using var paired = await h.PairedBrowser();
        Assert.True((await paired.Ask(new { type = "sessions" }))["ok"]!.GetValue<bool>());
    }

    [Fact]
    public async Task Many_reads_and_writes_at_once_each_get_their_own_answer()
    {
        await using var h = await Harness.Start(new DemoAdapter());
        using var c = await h.PairedBrowser();
        var tasks = Enumerable.Range(0, 40).Select((k) => k % 3 == 0
            ? c.AskConcurrent(new { type = "write", session = "demo:portal", changes = Snapshot.Of(Formats.Revit, new RevitChanges { Members = { new RevitMemberChange { Id = "beam", Section = new RevitSectionChange { Name = k % 2 == 0 ? "IPE 360" : "IPE 300" } } } }) })
            : c.AskConcurrent(new { type = k % 3 == 1 ? "read" : "sessions", session = "demo:portal" })).ToList();
        var answers = await Task.WhenAll(tasks);
        Assert.All(answers, (a) => Assert.True(a["ok"]!.GetValue<bool>()));
        Assert.Equal(answers.Length, answers.Select((a) => a["re"]!.GetValue<string>()).Distinct().Count());
    }

    [Property(MaxTest = 100)]
    public bool STAAD_writes_keep_the_previous_file_and_never_take_anything_but_a_STAAD_file(NonEmptyString body, bool staad)
    {
        var dir = Directory.CreateTempSubdirectory("stb-p-").FullName;
        try
        {
            var path = Path.Combine(dir, "m.std");
            File.WriteAllText(path, "STAAD SPACE\nFINISH\n");
            var fake = new FakeOpenStaad(path);
            using var a = new StaadAdapter(fake, TimeSpan.Zero, () => new DateTime(2026, 1, 1));
            var text = (staad ? "STAAD SPACE\n" : "") + body.Get.Replace("\r", "");
            var isStaad = text.TrimStart().StartsWith("STAAD", StringComparison.OrdinalIgnoreCase);
            try
            {
                a.Write("1", Snapshot.Of(Formats.StaadStd, text), CancellationToken.None).GetAwaiter().GetResult();
                return isStaad && File.ReadAllText(path) == text && File.ReadAllText($"{path}.20260101-000000.bak") == "STAAD SPACE\nFINISH\n";
            }
            catch (ConnectException) { return !isStaad && File.ReadAllText(path) == "STAAD SPACE\nFINISH\n"; }
        }
        finally { Directory.Delete(dir, true); }
    }

    private sealed class FakeOpenStaad : IOpenStaad
    {
        private readonly string _path;
        public FakeOpenStaad(string path) { _path = path; }
        public string? CurrentFile() => _path;
        public string Version() => "1";
        public void Save() { }
        public void Reopen(string path) { }
    }
}

public class MisbehavingProviderTests
{
    private static async Task<ClientWebSocket> RawProvider(Harness h)
    {
        var ws = new ClientWebSocket();
        ws.Options.AddSubProtocol(Endpoint.Subprotocol);
        await ws.ConnectAsync(new Uri($"ws://127.0.0.1:{h.Port}{Endpoint.Path}"), CancellationToken.None);
        async Task Send(string t) => await ws.SendAsync(Encoding.UTF8.GetBytes(t), WebSocketMessageType.Text, true, CancellationToken.None);
        await Send($"{{\"v\":1,\"id\":\"h\",\"type\":\"hello\",\"client\":\"provider\",\"program\":\"revit\",\"version\":\"x\",\"secret\":\"{h.Secret}\"}}");
        await Receive(ws);
        await Send("{\"v\":1,\"id\":\"s\",\"type\":\"provider.sessions\",\"sessions\":[{\"id\":\"d\",\"programVersion\":\"1\",\"document\":{\"title\":\"T\",\"path\":\"p\"},\"can\":{\"read\":true,\"write\":[\"sections\"]}}]}");
        await Receive(ws);
        return ws;
    }

    private static async Task<JsonNode?> Receive(ClientWebSocket ws)
    {
        var buffer = new byte[1 << 16];
        using var ms = new MemoryStream();
        while (true)
        {
            var r = await ws.ReceiveAsync(buffer, CancellationToken.None);
            if (r.MessageType == WebSocketMessageType.Close) return null;
            ms.Write(buffer, 0, r.Count);
            if (r.EndOfMessage) return JsonNode.Parse(ms.ToArray());
        }
    }

    [Theory]
    [InlineData("{{\"v\":1,\"re\":\"{0}\",\"ok\":true}}")]
    [InlineData("{{\"v\":1,\"re\":\"{0}\",\"ok\":true,\"snapshot\":5}}")]
    [InlineData("{{\"v\":1,\"re\":\"{0}\",\"ok\":false}}")]
    [InlineData("{{\"v\":1,\"re\":\"{0}\",\"ok\":false,\"error\":7}}")]
    [InlineData("{{\"v\":1,\"re\":\"{0}\",\"ok\":\"yes\"}}")]
    public async Task A_provider_answering_nonsense_gives_the_browser_an_error_and_breaks_nothing(string answer)
    {
        await using var h = await Harness.Start();
        using var provider = await RawProvider(h);
        using var browser = await h.PairedBrowser();
        var id = (await browser.Ask(new { type = "sessions" }))["sessions"]![0]!["id"]!.GetValue<string>();
        var ask = browser.Ask(new { type = "read", session = id });
        var request = (await Receive(provider))!;
        await provider.SendAsync(Encoding.UTF8.GetBytes("garbage{"), WebSocketMessageType.Text, true, CancellationToken.None);
        await provider.SendAsync(Encoding.UTF8.GetBytes(string.Format(answer, request["id"]!.GetValue<string>())), WebSocketMessageType.Text, true, CancellationToken.None);
        var reply = await ask;
        Assert.False(reply["ok"]!.GetValue<bool>());
        Assert.Equal(ErrorCodes.Program, reply["error"]!["code"]!.GetValue<string>());
        Assert.True((await browser.Ask(new { type = "sessions" }))["ok"]!.GetValue<bool>());
    }
}
