using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Autodesk.Revit.DB;
using Autodesk.Revit.UI;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Revit;

namespace Stabileo.Connect.Revit
{
    internal sealed class RevitSource : ISessionSource
    {
        private readonly ApiQueue _queue;
        private readonly string _version;
        private readonly object _gate = new object();
        private List<(string Id, string Title, string Path)> _docs = new List<(string, string, string)>();
        private readonly Dictionary<string, string> _ids = new Dictionary<string, string>();
        private int _next;

        public RevitSource(ApiQueue queue, string version) { _queue = queue; _version = version; }

        public void Refresh(UIApplication app)
        {
            var docs = new List<(string, string, string)>();
            foreach (Document d in app.Application.Documents)
            {
                if (d.IsFamilyDocument || d.IsLinked) continue;
                var key = string.IsNullOrEmpty(d.PathName) ? $"title:{d.Title}" : d.PathName ?? "";
                if (!_ids.TryGetValue(key, out var id)) _ids[key] = id = $"d{++_next}";
                docs.Add((id, d.Title, d.PathName ?? ""));
            }
            lock (_gate) _docs = docs;
        }

        public IReadOnlyList<Session> Sessions()
        {
            lock (_gate)
            {
                return _docs.Select((d) => new Session
                {
                    Id = d.Id, Program = Programs.Revit, ProgramVersion = _version,
                    Document = new SessionDocument { Title = d.Title, Path = d.Path },
                    Can = new SessionCan { Read = true, Write = new List<string> { "sections", "forces" } },
                }).ToList();
            }
        }

        private Document Find(UIApplication app, string session)
        {
            string? key;
            lock (_gate) key = _ids.FirstOrDefault((kv) => kv.Value == session).Key;
            foreach (Document d in app.Application.Documents)
            {
                var k = string.IsNullOrEmpty(d.PathName) ? $"title:{d.Title}" : d.PathName ?? "";
                if (k == key) return d;
            }
            throw new ConnectException(ErrorCodes.NoSession, "that model is no longer open in Revit");
        }

        public Task<Snapshot> Read(string session, CancellationToken ct) =>
            _queue.Run((app) => Snapshot.Of(Formats.Revit, Extractor.Extract(Find(app, session), _version)));

        public Task<WriteResult> Write(string session, Snapshot changes, CancellationToken ct)
        {
            if (changes.Format != Formats.Revit) throw new ConnectException(ErrorCodes.Protocol, "Revit takes Revit changes");
            var c = Json.Deserialize<RevitChanges>(changes.Data);
            return _queue.Run((app) => Applier.Apply(Find(app, session), c));
        }
    }
}
