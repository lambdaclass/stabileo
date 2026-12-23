using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Stabileo.Connect.Core;
using Stabileo.Connect.Protocol;

namespace Stabileo.Connect.Tests;

public sealed class Harness : IAsyncDisposable
{
    private static int _base = 48100;
    public ConnectServer Server { get; }
    public Pairing Pairing { get; }
    public string Secret { get; } = "test-secret";
    public int Port { get; private set; }

    private Harness(ConnectServer server, Pairing pairing) { Server = server; Pairing = pairing; }

    public static Task<Harness> Start(params IAdapter[] adapters) => Start(TimeSpan.FromSeconds(10), adapters);

    public static async Task<Harness> Start(TimeSpan workTimeout, params IAdapter[] adapters)
    {
        var first = Interlocked.Add(ref _base, 3) + Environment.ProcessId % 200 * 3;
        var pairing = new Pairing(new MemoryTokenStore(), () => "123456");
        var server = new ConnectServer(new ConnectOptions { Ports = new[] { first, first + 1, first + 2 }, ProviderSecret = "test-secret", Pairing = pairing, WorkTimeout = workTimeout });
        foreach (var a in adapters) server.Add(a);
        var h = new Harness(server, pairing);
        h.Port = await server.StartAsync();
        return h;
    }

    public async Task<Client> Browser(string origin = "https://stabileo.com")
    {
        var ws = new ClientWebSocket();
        ws.Options.AddSubProtocol(Endpoint.Subprotocol);
        ws.Options.SetRequestHeader("Origin", origin);
        await ws.ConnectAsync(new Uri($"ws://127.0.0.1:{Port}{Endpoint.Path}"), CancellationToken.None);
        return new Client(ws);
    }

    public async Task<Client> PairedBrowser()
    {
        var c = await Browser();
        await c.Ask(new { type = "hello", client = "stabileo-web", version = "test" });
        await c.Ask(new { type = "pair", code = "123456" });
        return c;
    }

    public async ValueTask DisposeAsync() => await Server.DisposeAsync();
}

public sealed class Client : IDisposable
{
    private readonly ClientWebSocket _ws;
    private int _next;
    public List<JsonNode> Events { get; } = new();

    public Client(ClientWebSocket ws) { _ws = ws; }

    public string? Protocol => _ws.SubProtocol;

    public async Task<JsonNode> Ask(object request)
    {
        var node = JsonSerializer.SerializeToNode(request, Json.Options)!.AsObject();
        var id = $"t{++_next}";
        node["v"] = 1;
        node["id"] = id;
        await _ws.SendAsync(Encoding.UTF8.GetBytes(node.ToJsonString()), WebSocketMessageType.Text, true, CancellationToken.None);
        while (true)
        {
            var m = await Next(TimeSpan.FromSeconds(15)) ?? throw new InvalidOperationException("closed");
            if (m["re"]?.GetValue<string>() == id) return m;
            Events.Add(m);
        }
    }

    public Task SendRaw(string text) => _ws.SendAsync(Encoding.UTF8.GetBytes(text), WebSocketMessageType.Text, true, CancellationToken.None);

    private readonly SemaphoreSlim _sendGate = new(1, 1);
    private readonly Dictionary<string, TaskCompletionSource<JsonNode>> _waiting = new();
    private Task? _pump;

    public async Task<JsonNode> AskConcurrent(object request)
    {
        var node = JsonSerializer.SerializeToNode(request, Json.Options)!.AsObject();
        var id = $"c{Interlocked.Increment(ref _next)}";
        node["v"] = 1;
        node["id"] = id;
        var tcs = new TaskCompletionSource<JsonNode>(TaskCreationOptions.RunContinuationsAsynchronously);
        lock (_waiting) _waiting[id] = tcs;
        lock (_waiting) _pump ??= Task.Run(async () =>
        {
            while (true)
            {
                var m = await Next(TimeSpan.FromSeconds(30));
                if (m == null) return;
                var re = m["re"]?.GetValue<string>();
                TaskCompletionSource<JsonNode>? t = null;
                lock (_waiting) if (re != null && _waiting.Remove(re, out var w)) t = w;
                t?.TrySetResult(m);
            }
        });
        await _sendGate.WaitAsync();
        try { await _ws.SendAsync(Encoding.UTF8.GetBytes(node.ToJsonString()), WebSocketMessageType.Text, true, CancellationToken.None); }
        finally { _sendGate.Release(); }
        return await tcs.Task.WaitAsync(TimeSpan.FromSeconds(30));
    }

    public async Task<JsonNode?> Next(TimeSpan timeout)
    {
        using var cts = new CancellationTokenSource(timeout);
        var buffer = new byte[1 << 16];
        using var ms = new MemoryStream();
        while (true)
        {
            var r = await _ws.ReceiveAsync(buffer, cts.Token);
            if (r.MessageType == WebSocketMessageType.Close) return null;
            ms.Write(buffer, 0, r.Count);
            if (r.EndOfMessage) return JsonNode.Parse(ms.ToArray());
        }
    }

    public async Task<JsonNode> WaitEvent(string type, TimeSpan timeout)
    {
        var hit = Events.FirstOrDefault((e) => e["type"]?.GetValue<string>() == type);
        if (hit != null) { Events.Remove(hit); return hit; }
        var until = DateTime.UtcNow + timeout;
        while (DateTime.UtcNow < until)
        {
            var m = await Next(until - DateTime.UtcNow);
            if (m?["type"]?.GetValue<string>() == type) return m;
            if (m != null) Events.Add(m);
        }
        throw new TimeoutException(type);
    }

    public void Dispose() => _ws.Dispose();
}
