using System;
using System.Collections.Generic;
using System.IO;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace Stabileo.Connect.Protocol
{
    public static class Endpoint
    {
        public static readonly int[] Ports = { 47821, 47822, 47823 };
        public const string Path = "/stabileo";
        public const string Subprotocol = "stabileo-connect.v1";

        public static string Folder => System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Stabileo", "Connect");

        public static string SecretFile => System.IO.Path.Combine(Folder, "provider.key");

        public static string? ReadSecret(string? file = null)
        {
            try { return File.ReadAllText(file ?? SecretFile).Trim(); } catch (IOException) { return null; } catch (UnauthorizedAccessException) { return null; }
        }
    }

    public interface ISessionSource
    {
        IReadOnlyList<Session> Sessions();
        Task<Snapshot> Read(string session, CancellationToken ct);
        Task<WriteResult> Write(string session, Snapshot changes, CancellationToken ct);
    }

    public sealed class ProviderClient : IDisposable
    {
        private readonly string _program;
        private readonly string _version;
        private readonly Func<string?> _secret;
        private readonly ISessionSource _source;
        private readonly int[] _ports;
        private readonly string _host;
        private readonly SemaphoreSlim _sendLock = new SemaphoreSlim(1, 1);
        private ClientWebSocket? _socket;
        private int _next;

        public event Action<bool>? ConnectedChanged;

        public bool Connected { get; private set; }

        public ProviderClient(string program, string version, ISessionSource source, Func<string?>? secret = null, int[]? ports = null, string host = "127.0.0.1")
        {
            _program = program;
            _version = version;
            _source = source;
            _secret = secret ?? (() => Endpoint.ReadSecret());
            _ports = ports ?? Endpoint.Ports;
            _host = host;
        }

        public async Task RunAsync(CancellationToken ct, TimeSpan? retry = null)
        {
            var wait = retry ?? TimeSpan.FromSeconds(3);
            while (!ct.IsCancellationRequested)
            {
                try { await ConnectOnce(ct).ConfigureAwait(false); }
                catch (OperationCanceledException) when (ct.IsCancellationRequested) { break; }
                catch (WebSocketException) { }
                catch (IOException) { }
                catch (ConnectException) { }
                SetConnected(false);
                try { await Task.Delay(wait, ct).ConfigureAwait(false); } catch (OperationCanceledException) { break; }
            }
        }

        public Task PublishSessions(CancellationToken ct = default)
        {
            var socket = _socket;
            if (socket == null || socket.State != WebSocketState.Open) return Task.CompletedTask;
            return Send(socket, new Dictionary<string, object?> { ["v"] = Json.Version, ["id"] = $"p{Interlocked.Increment(ref _next)}", ["type"] = "provider.sessions", ["sessions"] = _source.Sessions() }, ct);
        }

        private async Task ConnectOnce(CancellationToken ct)
        {
            var secret = _secret() ?? throw new ConnectException(ErrorCodes.Unpaired, "Stabileo Connect is not running");
            foreach (var port in _ports)
            {
                var socket = new ClientWebSocket();
                socket.Options.AddSubProtocol(Endpoint.Subprotocol);
                try { await socket.ConnectAsync(new Uri($"ws://{_host}:{port}{Endpoint.Path}"), ct).ConfigureAwait(false); }
                catch (WebSocketException) { socket.Dispose(); continue; }
                _socket = socket;
                try
                {
                    await Send(socket, new Dictionary<string, object?> { ["v"] = Json.Version, ["id"] = "hello", ["type"] = "hello", ["client"] = "provider", ["program"] = _program, ["version"] = _version, ["secret"] = secret }, ct).ConfigureAwait(false);
                    var (_, hello) = await Receive(socket, ct).ConfigureAwait(false);
                    using (hello)
                    {
                        if (hello == null || hello.RootElement.ValueKind != JsonValueKind.Object || !hello.RootElement.TryGetProperty("ok", out var ok) || ok.ValueKind != JsonValueKind.True) { socket.Dispose(); continue; }
                    }
                    SetConnected(true);
                    await PublishSessions(ct).ConfigureAwait(false);
                    await Loop(socket, ct).ConfigureAwait(false);
                    return;
                }
                finally
                {
                    _socket = null;
                    socket.Dispose();
                }
            }
            throw new ConnectException(ErrorCodes.Protocol, "no port answered");
        }

        private async Task Loop(ClientWebSocket socket, CancellationToken ct)
        {
            while (socket.State == WebSocketState.Open && !ct.IsCancellationRequested)
            {
                var (closed, doc) = await Receive(socket, ct).ConfigureAwait(false);
                if (closed) return;
                if (doc == null) continue;
                var root = doc.RootElement;
                if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("type", out var type) || type.ValueKind != JsonValueKind.String
                    || !root.TryGetProperty("id", out var idEl) || idEl.ValueKind != JsonValueKind.String) { doc.Dispose(); continue; }
                var id = idEl.GetString() ?? "";
                var kind = type.GetString();
                _ = Task.Run(() => Handle(socket, id, kind, doc, ct), ct);
            }
        }

        private async Task Handle(ClientWebSocket socket, string id, string? kind, JsonDocument doc, CancellationToken ct)
        {
            using (doc)
            {
                var root = doc.RootElement;
                Dictionary<string, object?> answer;
                try
                {
                    var session = root.TryGetProperty("session", out var s) && s.ValueKind == JsonValueKind.String ? s.GetString() ?? "" : "";
                    if (kind == "read")
                    {
                        var snap = await _source.Read(session, ct).ConfigureAwait(false);
                        answer = Ok(id, new Dictionary<string, object?> { ["snapshot"] = snap });
                    }
                    else if (kind == "write")
                    {
                        if (!root.TryGetProperty("changes", out var raw) || raw.ValueKind != JsonValueKind.Object) throw new ConnectException(ErrorCodes.Protocol, "changes must be an object");
                        var changes = Json.Deserialize<Snapshot>(raw);
                        var result = await _source.Write(session, changes, ct).ConfigureAwait(false);
                        answer = Ok(id, new Dictionary<string, object?> { ["applied"] = result.Applied, ["report"] = result.Report });
                    }
                    else answer = Fail(id, ErrorCodes.Protocol, $"unknown {kind}");
                }
                catch (ConnectException e) { answer = Fail(id, e.Code, e.Message); }
                catch (Exception e) when (!(e is OperationCanceledException)) { answer = Fail(id, ErrorCodes.Program, e.Message); }
                await Send(socket, answer, ct).ConfigureAwait(false);
            }
        }

        private static Dictionary<string, object?> Ok(string id, Dictionary<string, object?> body)
        {
            body["v"] = Json.Version; body["re"] = id; body["ok"] = true;
            return body;
        }

        private static Dictionary<string, object?> Fail(string id, string code, string message) =>
            new Dictionary<string, object?> { ["v"] = Json.Version, ["re"] = id, ["ok"] = false, ["error"] = new Dictionary<string, string> { ["code"] = code, ["message"] = message } };

        private async Task Send(ClientWebSocket socket, object message, CancellationToken ct)
        {
            var bytes = Encoding.UTF8.GetBytes(Json.Serialize(message));
            await _sendLock.WaitAsync(ct).ConfigureAwait(false);
            try { await socket.SendAsync(new ArraySegment<byte>(bytes), WebSocketMessageType.Text, true, ct).ConfigureAwait(false); }
            finally { _sendLock.Release(); }
        }

        private static async Task<(bool Closed, JsonDocument? Doc)> Receive(ClientWebSocket socket, CancellationToken ct)
        {
            var buffer = new byte[64 * 1024];
            using (var ms = new MemoryStream())
            {
                while (true)
                {
                    var r = await socket.ReceiveAsync(new ArraySegment<byte>(buffer), ct).ConfigureAwait(false);
                    if (r.MessageType == WebSocketMessageType.Close) return (true, null);
                    if (ms.Length + r.Count <= 256L * 1024 * 1024) ms.Write(buffer, 0, r.Count);
                    if (r.EndOfMessage) break;
                }
                try { return (false, JsonDocument.Parse(ms.ToArray())); }
                catch (JsonException) { return (false, null); }
                catch (ArgumentException) { return (false, null); }
            }
        }

        private void SetConnected(bool on)
        {
            if (Connected == on) return;
            Connected = on;
            ConnectedChanged?.Invoke(on);
        }

        public void Dispose()
        {
            _socket?.Dispose();
            _sendLock.Dispose();
        }
    }
}
