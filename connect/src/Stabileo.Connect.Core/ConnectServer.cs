using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Stabileo.Connect.Protocol;
using Endpoint = Stabileo.Connect.Protocol.Endpoint;

namespace Stabileo.Connect.Core;

public sealed class ConnectOptions
{
    public int[] Ports { get; init; } = Endpoint.Ports;
    public OriginPolicy Origins { get; init; } = new();
    public required string ProviderSecret { get; init; }
    public required Pairing Pairing { get; init; }
    public string Version { get; init; } = "0.1.0";
    public TimeSpan WorkTimeout { get; init; } = TimeSpan.FromMinutes(3);
}

public sealed class ConnectServer : IAsyncDisposable
{
    private readonly ConnectOptions _o;
    private readonly ConcurrentDictionary<string, IAdapter> _adapters = new();
    private readonly ConcurrentDictionary<Peer, byte> _browsers = new();
    private WebApplication? _app;
    private int _providers;

    public int Port { get; private set; }

    public event Action? SessionsChanged;

    public ConnectServer(ConnectOptions options) { _o = options; }

    public void Add(IAdapter adapter)
    {
        _adapters[adapter.Key] = adapter;
        adapter.Changed += Broadcast;
        Broadcast();
    }

    public void Remove(IAdapter adapter)
    {
        if (_adapters.TryRemove(adapter.Key, out _)) adapter.Changed -= Broadcast;
        Broadcast();
    }

    public IReadOnlyList<Session> Sessions() =>
        _adapters.Values.OrderBy((a) => a.Key, StringComparer.Ordinal).SelectMany((a) => SafeSessions(a).Select((s) => s.WithId($"{a.Key}:{s.Id}"))).ToList();

    private static IReadOnlyList<Session> SafeSessions(IAdapter a)
    {
        try { return a.Sessions(); } catch (Exception) { return Array.Empty<Session>(); }
    }

    public async Task<int> StartAsync(CancellationToken ct = default)
    {
        foreach (var port in _o.Ports)
        {
            if (!Free(port)) continue;
            var builder = WebApplication.CreateSlimBuilder();
            builder.Logging.ClearProviders();
            builder.WebHost.ConfigureKestrel((k) => k.Listen(IPAddress.Loopback, port));
            var app = builder.Build();
            app.UseWebSockets(new WebSocketOptions { KeepAliveInterval = TimeSpan.FromSeconds(20) });
            app.Map(Endpoint.Path, Accept);
            try { await app.StartAsync(ct); }
            catch (IOException) { await app.DisposeAsync(); continue; }
            _app = app;
            Port = port;
            return port;
        }
        throw new InvalidOperationException("ports 47821-47823 are taken: is Stabileo Connect already running?");
    }

    private static bool Free(int port)
    {
        try { using var l = new TcpListener(IPAddress.Loopback, port); l.Start(); l.Stop(); return true; }
        catch (SocketException) { return false; }
    }

    private async Task Accept(HttpContext http)
    {
        if (!http.WebSockets.IsWebSocketRequest) { http.Response.StatusCode = 400; return; }
        var origin = http.Request.Headers.Origin.ToString();
        if (origin.Length > 0 && !_o.Origins.Allows(origin)) { http.Response.StatusCode = 403; return; }
        var protocol = http.WebSockets.WebSocketRequestedProtocols.Contains(Endpoint.Subprotocol) ? Endpoint.Subprotocol : null;
        using var socket = await http.WebSockets.AcceptWebSocketAsync(protocol);
        var peer = new Peer(socket, origin.Length > 0);
        try { await Serve(peer, http.RequestAborted); }
        catch (WebSocketException) { }
        catch (OperationCanceledException) { }
        finally
        {
            _browsers.TryRemove(peer, out _);
            if (peer.Provider is { } p) { p.Fail(); Remove(p); }
        }
    }

    private async Task Serve(Peer peer, CancellationToken ct)
    {
        while (peer.Socket.State == WebSocketState.Open)
        {
            var (closed, doc) = await peer.Receive(peer.Paired || peer.Provider != null ? Peer.MaxMessage : Peer.MaxBeforeHello, ct);
            if (closed) return;
            if (doc == null) continue;
            using (doc)
            {
                var m = doc.RootElement;
                if (m.ValueKind != JsonValueKind.Object || !m.TryGetProperty("v", out var v) || v.ValueKind != JsonValueKind.Number || !v.TryGetInt32(out var version) || version != Json.Version) continue;
                if (m.TryGetProperty("re", out var re) && re.ValueKind == JsonValueKind.String) { peer.Provider?.Answer(m.Clone()); continue; }
                var id = Text(m, "id");
                var type = Text(m, "type");
                if (id == null || type == null) continue;
                var msg = m.Clone();
                if (type == "read" || type == "write") _ = Task.Run(() => Answer(peer, id, () => Handle(peer, type, msg, ct)), ct);
                else await Answer(peer, id, () => Handle(peer, type, msg, ct));
            }
        }
    }

    private async Task Answer(Peer peer, string id, Func<Task<object>> work)
    {
        object reply;
        try { reply = await work(); }
        catch (ConnectException e) { reply = Error(id, e.Code, e.Message); await peer.Send(reply); return; }
        catch (OperationCanceledException) { reply = Error(id, ErrorCodes.Timeout, "took too long"); await peer.Send(reply); return; }
        catch (Exception e) { reply = Error(id, ErrorCodes.Program, e.Message); await peer.Send(reply); return; }
        if (reply is Dictionary<string, object?> d) { d["v"] = Json.Version; d["re"] = id; d["ok"] = true; }
        await peer.Send(reply);
    }

    internal static string? Text(JsonElement m, string name) =>
        m.ValueKind == JsonValueKind.Object && m.TryGetProperty(name, out var e) && e.ValueKind == JsonValueKind.String ? e.GetString() : null;

    private static Dictionary<string, object?> Error(string id, string code, string message) =>
        new() { ["v"] = Json.Version, ["re"] = id, ["ok"] = false, ["error"] = new Dictionary<string, string> { ["code"] = code, ["message"] = message } };

    private async Task<object> Handle(Peer peer, string type, JsonElement m, CancellationToken ct)
    {
        if (type == "hello")
        {
            var client = Text(m, "client");
            if (client == "provider")
            {
                if (peer.Browser) throw new ConnectException(ErrorCodes.Protocol, "a page cannot be a provider");
                if (peer.Provider != null) throw new ConnectException(ErrorCodes.Protocol, "a provider says hello once");
                var secret = Text(m, "secret") ?? "";
                if (!CryptoEquals(secret, _o.ProviderSecret)) throw new ConnectException(ErrorCodes.Unpaired, "wrong secret");
                var program = Text(m, "program") ?? "";
                peer.Provider = new ProviderAdapter($"p{Interlocked.Increment(ref _providers)}", program, peer, _o.WorkTimeout);
                Add(peer.Provider);
                return new Dictionary<string, object?>();
            }
            if (!peer.Browser) throw new ConnectException(ErrorCodes.Protocol, "a browser sends its origin");
            var token = Text(m, "token");
            peer.Paired = _o.Pairing.Knows(token);
            if (peer.Paired) _browsers[peer] = 0; else _browsers.TryRemove(peer, out _);
            return new Dictionary<string, object?> { ["connect"] = new Dictionary<string, string> { ["version"] = _o.Version, ["os"] = RuntimeInformation.OSDescription }, ["paired"] = peer.Paired };
        }
        if (type == "provider.sessions" && peer.Provider != null)
        {
            if (!m.TryGetProperty("sessions", out var list) || list.ValueKind != JsonValueKind.Array) throw new ConnectException(ErrorCodes.Protocol, "sessions must be a list");
            peer.Provider.SetSessions(Json.Deserialize<List<Session>>(list).Where((x) => x != null && x.Id.Length > 0).ToList());
            return new Dictionary<string, object?>();
        }
        if (!peer.Browser) throw new ConnectException(ErrorCodes.Protocol, $"unknown {type}");
        if (type == "pair")
        {
            var token = _o.Pairing.Pair(Text(m, "code") ?? "");
            peer.Paired = true;
            _browsers[peer] = 0;
            return new Dictionary<string, object?> { ["token"] = token };
        }
        if (!peer.Paired) throw new ConnectException(ErrorCodes.Unpaired, "pair first");
        switch (type)
        {
            case "sessions":
                return new Dictionary<string, object?> { ["sessions"] = Sessions() };
            case "read":
            {
                var (adapter, local) = Resolve(m);
                var what = Text(m, "what") ?? "model";
                if (what != "model" && what != "results") throw new ConnectException(ErrorCodes.Protocol, $"unknown what: {what}");
                using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                cts.CancelAfter(_o.WorkTimeout);
                if (what == "results")
                {
                    if (adapter is not IResultsSource results) throw new ConnectException(ErrorCodes.Protocol, "this program gives no results");
                    return new Dictionary<string, object?> { ["snapshot"] = await results.ReadResults(local, cts.Token) };
                }
                return new Dictionary<string, object?> { ["snapshot"] = await adapter.Read(local, cts.Token) };
            }
            case "write":
            {
                var (adapter, local) = Resolve(m);
                if (!m.TryGetProperty("changes", out var raw) || raw.ValueKind != JsonValueKind.Object) throw new ConnectException(ErrorCodes.Protocol, "changes must be an object");
                var changes = Json.Deserialize<Snapshot>(raw);
                using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                cts.CancelAfter(_o.WorkTimeout);
                var r = await adapter.Write(local, changes, cts.Token);
                return new Dictionary<string, object?> { ["applied"] = r.Applied, ["report"] = r.Report };
            }
        }
        throw new ConnectException(ErrorCodes.Protocol, $"unknown {type}");
    }

    private (IAdapter, string) Resolve(JsonElement m)
    {
        var id = Text(m, "session") ?? "";
        var cut = id.IndexOf(':');
        if (cut <= 0 || !_adapters.TryGetValue(id[..cut], out var adapter)) throw new ConnectException(ErrorCodes.NoSession, "no such session");
        var local = id[(cut + 1)..];
        if (!SafeSessions(adapter).Any((x) => x.Id == local)) throw new ConnectException(ErrorCodes.NoSession, "no such session");
        return (adapter, local);
    }

    private static bool CryptoEquals(string a, string b) =>
        System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(a), Encoding.UTF8.GetBytes(b));

    private void Broadcast()
    {
        try { SessionsChanged?.Invoke(); } catch (Exception) { }
        var message = new Dictionary<string, object?> { ["v"] = Json.Version, ["type"] = "event.sessions", ["sessions"] = Sessions() };
        foreach (var b in _browsers.Keys) _ = b.Send(message);
    }

    public async ValueTask DisposeAsync()
    {
        if (_app != null) { await _app.StopAsync(); await _app.DisposeAsync(); }
    }
}

internal sealed class Peer
{
    private readonly SemaphoreSlim _send = new(1, 1);
    public WebSocket Socket { get; }
    public bool Browser { get; }
    public bool Paired { get; set; }
    public ProviderAdapter? Provider { get; set; }

    public Peer(WebSocket socket, bool browser) { Socket = socket; Browser = browser; }

    public async Task Send(object message)
    {
        var bytes = Encoding.UTF8.GetBytes(Json.Serialize(message));
        await _send.WaitAsync();
        try { if (Socket.State == WebSocketState.Open) await Socket.SendAsync(bytes, WebSocketMessageType.Text, true, CancellationToken.None); }
        catch (WebSocketException) { }
        catch (ObjectDisposedException) { }
        finally { _send.Release(); }
    }

    public const long MaxMessage = 256L * 1024 * 1024;
    public const long MaxBeforeHello = 64L * 1024;

    public async Task<(bool Closed, JsonDocument? Doc)> Receive(long max, CancellationToken ct)
    {
        var buffer = new byte[64 * 1024];
        using var ms = new MemoryStream();
        var tooLarge = false;
        while (true)
        {
            var r = await Socket.ReceiveAsync(buffer, ct);
            if (r.MessageType == WebSocketMessageType.Close) return (true, null);
            if (!tooLarge && ms.Length + r.Count <= max) ms.Write(buffer, 0, r.Count); else tooLarge = true;
            if (r.EndOfMessage) break;
        }
        if (tooLarge || ms.Length == 0) return (false, null);
        try { return (false, JsonDocument.Parse(ms.ToArray())); } catch (JsonException) { return (false, null); } catch (ArgumentException) { return (false, null); }
    }
}

internal sealed class ProviderAdapter : IAdapter
{
    private readonly Peer _peer;
    private readonly TimeSpan _timeout;
    private readonly ConcurrentDictionary<string, TaskCompletionSource<JsonElement>> _pending = new();
    private IReadOnlyList<Session> _sessions = Array.Empty<Session>();
    private int _next;

    public string Key { get; }
    public string Program { get; }
    public event Action? Changed;

    public ProviderAdapter(string key, string program, Peer peer, TimeSpan timeout) { Key = key; Program = program; _peer = peer; _timeout = timeout; }

    public IReadOnlyList<Session> Sessions() => _sessions;

    public void SetSessions(List<Session> sessions)
    {
        foreach (var s in sessions) s.Program = Program;
        _sessions = sessions;
        Changed?.Invoke();
    }

    public void Answer(JsonElement m)
    {
        var re = ConnectServer.Text(m, "re");
        if (re != null && _pending.TryRemove(re, out var tcs)) tcs.TrySetResult(m);
    }

    public void Fail()
    {
        foreach (var t in _pending.Values) t.TrySetException(new ConnectException(ErrorCodes.Program, $"{Program} disconnected"));
        _pending.Clear();
    }

    private async Task<JsonElement> Ask(Dictionary<string, object?> request, CancellationToken ct)
    {
        var id = $"c{Interlocked.Increment(ref _next)}";
        request["v"] = Json.Version; request["id"] = id;
        var tcs = new TaskCompletionSource<JsonElement>(TaskCreationOptions.RunContinuationsAsynchronously);
        _pending[id] = tcs;
        await _peer.Send(request);
        using var reg = ct.Register(() => { if (_pending.TryRemove(id, out var t)) t.TrySetCanceled(); });
        JsonElement m;
        try { m = await tcs.Task.WaitAsync(_timeout, ct); }
        catch (TimeoutException)
        {
            _pending.TryRemove(id, out _);
            throw new ConnectException(ErrorCodes.Timeout, $"{Program} did not answer in time");
        }
        if (m.TryGetProperty("ok", out var ok) && ok.ValueKind == JsonValueKind.True) return m;
        var err = m.TryGetProperty("error", out var e) && e.ValueKind == JsonValueKind.Object ? e : default;
        throw new ConnectException(err.ValueKind == JsonValueKind.Object ? ConnectServer.Text(err, "code") ?? ErrorCodes.Program : ErrorCodes.Program,
            err.ValueKind == JsonValueKind.Object ? ConnectServer.Text(err, "message") ?? "" : $"{Program} sent a malformed answer");
    }

    public async Task<Snapshot> Read(string session, CancellationToken ct)
    {
        var m = await Ask(new() { ["type"] = "read", ["session"] = session }, ct);
        if (!m.TryGetProperty("snapshot", out var snap) || snap.ValueKind != JsonValueKind.Object) throw new ConnectException(ErrorCodes.Program, $"{Program} sent no snapshot");
        return Json.Deserialize<Snapshot>(snap);
    }

    public async Task<WriteResult> Write(string session, Snapshot changes, CancellationToken ct)
    {
        var m = await Ask(new() { ["type"] = "write", ["session"] = session, ["changes"] = changes }, ct);
        var applied = m.TryGetProperty("applied", out var a) && a.ValueKind == JsonValueKind.Number && a.TryGetInt32(out var n) ? n : 0;
        var report = m.TryGetProperty("report", out var r) && r.ValueKind == JsonValueKind.Array ? Json.Deserialize<List<WriteReportItem>>(r) : new List<WriteReportItem>();
        return new WriteResult { Applied = applied, Report = report };
    }
}
