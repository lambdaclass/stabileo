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
            using var doc = await peer.Receive(ct);
            if (doc == null) return;
            var m = doc.RootElement;
            if (!m.TryGetProperty("v", out var v) || v.ValueKind != JsonValueKind.Number || v.GetInt32() != Json.Version) continue;
            if (m.TryGetProperty("re", out _)) { peer.Provider?.Answer(m.Clone()); continue; }
            var id = m.TryGetProperty("id", out var idEl) ? idEl.GetString() ?? "" : "";
            var type = m.TryGetProperty("type", out var t) ? t.GetString() ?? "" : "";
            var msg = m.Clone();
            if (type == "read" || type == "write") _ = Task.Run(() => Answer(peer, id, () => Handle(peer, type, msg, ct)), ct);
            else await Answer(peer, id, () => Handle(peer, type, msg, ct));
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

    private static Dictionary<string, object?> Error(string id, string code, string message) =>
        new() { ["v"] = Json.Version, ["re"] = id, ["ok"] = false, ["error"] = new Dictionary<string, string> { ["code"] = code, ["message"] = message } };

    private async Task<object> Handle(Peer peer, string type, JsonElement m, CancellationToken ct)
    {
        if (type == "hello")
        {
            var client = m.TryGetProperty("client", out var c) ? c.GetString() : null;
            if (client == "provider")
            {
                if (peer.Browser) throw new ConnectException(ErrorCodes.Protocol, "a page cannot be a provider");
                var secret = m.TryGetProperty("secret", out var s) ? s.GetString() ?? "" : "";
                if (!CryptoEquals(secret, _o.ProviderSecret)) throw new ConnectException(ErrorCodes.Unpaired, "wrong secret");
                var program = m.TryGetProperty("program", out var p) ? p.GetString() ?? "" : "";
                peer.Provider = new ProviderAdapter($"p{Interlocked.Increment(ref _providers)}", program, peer, _o.WorkTimeout);
                Add(peer.Provider);
                return new Dictionary<string, object?>();
            }
            if (!peer.Browser) throw new ConnectException(ErrorCodes.Protocol, "a browser sends its origin");
            var token = m.TryGetProperty("token", out var tk) ? tk.GetString() : null;
            peer.Paired = _o.Pairing.Knows(token);
            if (peer.Paired) _browsers[peer] = 0;
            return new Dictionary<string, object?> { ["connect"] = new Dictionary<string, string> { ["version"] = _o.Version, ["os"] = RuntimeInformation.OSDescription }, ["paired"] = peer.Paired };
        }
        if (type == "provider.sessions" && peer.Provider != null)
        {
            peer.Provider.SetSessions(Json.Deserialize<List<Session>>(m.GetProperty("sessions")));
            return new Dictionary<string, object?>();
        }
        if (!peer.Browser) throw new ConnectException(ErrorCodes.Protocol, $"unknown {type}");
        if (type == "pair")
        {
            var token = _o.Pairing.Pair(m.TryGetProperty("code", out var code) ? code.GetString() ?? "" : "");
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
                using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                cts.CancelAfter(_o.WorkTimeout);
                return new Dictionary<string, object?> { ["snapshot"] = await adapter.Read(local, cts.Token) };
            }
            case "write":
            {
                var (adapter, local) = Resolve(m);
                var changes = Json.Deserialize<Snapshot>(m.GetProperty("changes"));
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
        var id = m.TryGetProperty("session", out var s) ? s.GetString() ?? "" : "";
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
        SessionsChanged?.Invoke();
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
        finally { _send.Release(); }
    }

    public async Task<JsonDocument?> Receive(CancellationToken ct)
    {
        var buffer = new byte[64 * 1024];
        using var ms = new MemoryStream();
        while (true)
        {
            var r = await Socket.ReceiveAsync(buffer, ct);
            if (r.MessageType == WebSocketMessageType.Close) return null;
            ms.Write(buffer, 0, r.Count);
            if (ms.Length > 256L * 1024 * 1024) throw new ConnectException(ErrorCodes.Protocol, "message too large");
            if (r.EndOfMessage) break;
        }
        try { return JsonDocument.Parse(ms.ToArray()); } catch (JsonException) { return null; }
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
        var re = m.GetProperty("re").GetString() ?? "";
        if (_pending.TryRemove(re, out var tcs)) tcs.TrySetResult(m);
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
        var m = await tcs.Task.WaitAsync(_timeout, ct);
        if (m.TryGetProperty("ok", out var ok) && ok.GetBoolean()) return m;
        var err = m.GetProperty("error");
        throw new ConnectException(err.GetProperty("code").GetString() ?? ErrorCodes.Program, err.GetProperty("message").GetString() ?? "");
    }

    public async Task<Snapshot> Read(string session, CancellationToken ct)
    {
        var m = await Ask(new() { ["type"] = "read", ["session"] = session }, ct);
        return Json.Deserialize<Snapshot>(m.GetProperty("snapshot"));
    }

    public async Task<WriteResult> Write(string session, Snapshot changes, CancellationToken ct)
    {
        var m = await Ask(new() { ["type"] = "write", ["session"] = session, ["changes"] = changes }, ct);
        return new WriteResult { Applied = m.GetProperty("applied").GetInt32(), Report = Json.Deserialize<List<WriteReportItem>>(m.GetProperty("report")) };
    }
}
