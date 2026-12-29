using System;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Stabileo.Connect.Protocol;

namespace Stabileo.Connect.Tekla
{
    internal static class Program
    {
        private static string Version()
        {
#if TEKLA2024
            return "2024";
#elif TEKLA2025
            return "2025";
#else
            return "2026";
#endif
        }

        [STAThread]
        private static int Main(string[] args)
        {
            var selftest = Array.IndexOf(args, "--selftest");
            if (selftest >= 0)
            {
                var report = SelfTest.Run(Version());
                SelfTest.Save(report, selftest + 1 < args.Length ? args[selftest + 1] : null);
                return report.Ok ? 0 : 1;
            }
            var export = Array.IndexOf(args, "--export");
            if (export >= 0 && export + 1 < args.Length)
            {
                var model = TeklaSource.Connected();
                if (model == null) { Console.Error.WriteLine("Tekla Structures is not running with a model open."); return 2; }
                File.WriteAllText(args[export + 1], Json.Serialize(Extractor.Extract(model, Version())));
                return 0;
            }
            var source = new TeklaSource(Version());
            using (var stop = new CancellationTokenSource())
            using (var client = new ProviderClient(Programs.Tekla, Version(), source))
            {
                var run = Task.Run(() => client.RunAsync(stop.Token));
                var last = "";
                var gone = 0;
                while (!stop.IsCancellationRequested)
                {
                    Thread.Sleep(3000);
                    var now = string.Join("|", source.Sessions().Select((s) => s.Document.Path));
                    gone = TeklaSource.Connected() == null ? gone + 1 : 0;
                    if (gone >= 10) stop.Cancel();
                    if (now != last) { last = now; client.PublishSessions().Wait(); }
                }
                try { run.Wait(); } catch (AggregateException) { }
            }
            return 0;
        }
    }
}
