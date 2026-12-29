using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Tekla;
using Tekla.Structures.Model;

namespace Stabileo.Connect.Tekla
{
    internal sealed class TeklaSource : ISessionSource
    {
        private readonly string _version;
        private readonly SemaphoreSlim _gate = new SemaphoreSlim(1, 1);

        public TeklaSource(string version) { _version = version; }

        public static Model? Connected()
        {
            try { var m = new Model(); return m.GetConnectionStatus() ? m : null; }
            catch (Exception) { return null; }
        }

        public IReadOnlyList<Session> Sessions()
        {
            var m = Connected();
            if (m == null) return Array.Empty<Session>();
            var info = m.GetInfo();
            if (string.IsNullOrEmpty(info.ModelName)) return Array.Empty<Session>();
            return new[]
            {
                new Session
                {
                    Id = "1", Program = Programs.Tekla, ProgramVersion = _version,
                    Document = new SessionDocument { Title = info.ModelName, Path = info.ModelPath },
                    Can = new SessionCan { Read = true, Write = new List<string> { "profiles", "forces" } },
                },
            };
        }

        private static Model Model(string session)
        {
            var m = Connected();
            if (session != "1" || m == null) throw new ConnectException(ErrorCodes.NoSession, "Tekla Structures has no model open");
            return m;
        }

        public async Task<Snapshot> Read(string session, CancellationToken ct)
        {
            await _gate.WaitAsync(ct).ConfigureAwait(false);
            try { return Snapshot.Of(Formats.Tekla, Extractor.Extract(Model(session), _version)); }
            finally { _gate.Release(); }
        }

        public async Task<WriteResult> Write(string session, Snapshot changes, CancellationToken ct)
        {
            if (changes.Format != Formats.Tekla) throw new ConnectException(ErrorCodes.Protocol, "Tekla takes Tekla changes");
            var c = Json.Deserialize<TeklaChanges>(changes.Data);
            await _gate.WaitAsync(ct).ConfigureAwait(false);
            try { return Applier.Apply(Model(session), c); }
            finally { _gate.Release(); }
        }
    }
}
