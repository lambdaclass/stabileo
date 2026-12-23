using System;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using Stabileo.Connect.Core;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Staad;
using Stabileo.Connect.Idea;
using Stabileo.Connect.Csi;

if (args.Contains("--selftest-staad"))
{
    if (!OperatingSystem.IsWindows()) { Console.Error.WriteLine("STAAD.Pro runs on Windows only."); return 2; }
    var r = StaadSelfTest.Run(new ComOpenStaad(), Path.Combine(Path.GetTempPath(), "StabileoSelfTest"));
    Console.WriteLine(r.Summary());
    Console.WriteLine(Json.Serialize(r));
    return r.Ok ? 0 : 1;
}
foreach (var program in new[] { Programs.Sap2000, Programs.Etabs })
{
    if (!args.Contains($"--selftest-{program}")) continue;
    if (!OperatingSystem.IsWindows()) { Console.Error.WriteLine("SAP2000 and ETABS run on Windows only."); return 2; }
    var r = CsiSelfTest.Run(new ComCsiProgram(program), Path.Combine(Path.GetTempPath(), "StabileoSelfTest"));
    Console.WriteLine(r.Summary());
    Console.WriteLine(Json.Serialize(r));
    return r.Ok ? 0 : 1;
}
if (args.Contains("--selftest-idea"))
{
    var r = IdeaSelfTest.Run(new IdeaApiConnections(), IdeaSelfTest.Sample(), Path.Combine(Path.GetTempPath(), "StabileoSelfTest", "idea"));
    Console.WriteLine(r.Summary());
    Console.WriteLine(Json.Serialize(r));
    return r.Ok ? 0 : 1;
}
var demo = args.Contains("--demo");
var code = args.SkipWhile((a) => a != "--code").Skip(1).FirstOrDefault();
var tokens = args.Contains("--forget") ? (ITokenStore)new MemoryTokenStore() : new FileTokenStore(Path.Combine(Endpoint.Folder, "tokens.txt"));
var pairing = new Pairing(tokens, code == null ? null : () => code);
var server = new ConnectServer(new ConnectOptions { ProviderSecret = ProviderSecret.Create(), Pairing = pairing });
if (demo) server.Add(new DemoAdapter());
server.Add(new IdeaAdapter());
if (OperatingSystem.IsWindows())
{
    server.Add(new StaadAdapter(new ComOpenStaad()));
    server.Add(new CsiAdapter(new ComCsiProgram(Programs.Sap2000)));
    server.Add(new CsiAdapter(new ComCsiProgram(Programs.Etabs)));
}
var port = await server.StartAsync();
Console.WriteLine($"Stabileo Connect on 127.0.0.1:{port}. Pairing code: {pairing.Code}");
pairing.CodeChanged += (c) => Console.WriteLine($"New pairing code: {c}");
server.SessionsChanged += () => Console.WriteLine($"Sessions: {string.Join(", ", server.Sessions().Select((s) => $"{s.Program} {s.Document.Title}"))}");
var done = new TaskCompletionSource();
Console.CancelKeyPress += (_, e) => { e.Cancel = true; done.TrySetResult(); };
using var term = PosixSignalRegistration.Create(PosixSignal.SIGTERM, (ctx) => { ctx.Cancel = true; done.TrySetResult(); });
await done.Task;
await server.DisposeAsync();
return 0;
