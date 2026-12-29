using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Revit;

namespace Stabileo.Connect.Core;

public sealed class DemoAdapter : IAdapter
{
    private readonly object _gate = new();
    private readonly RevitSnapshot _model = Portal();

    public string Key => "demo";
    public event Action? Changed;

    public IReadOnlyList<Session> Sessions() => new[]
    {
        new Session
        {
            Id = "portal", Program = Programs.Demo, ProgramVersion = "1",
            Document = new SessionDocument { Title = "Demo portal", Path = "demo://portal" },
            Can = new SessionCan { Read = true, Write = new List<string> { "sections", "forces" } },
        },
    };

    public Task<Snapshot> Read(string session, CancellationToken ct)
    {
        lock (_gate) return Task.FromResult(Snapshot.Of(Formats.Revit, _model));
    }

    public Task<WriteResult> Write(string session, Snapshot changes, CancellationToken ct)
    {
        if (changes.Format != Formats.Revit) throw new ConnectException(ErrorCodes.Protocol, "the demo takes Revit changes");
        var c = Json.Deserialize<RevitChanges>(changes.Data);
        var result = new WriteResult();
        lock (_gate)
        {
            foreach (var m in c.Members)
            {
                var member = _model.Members.FirstOrDefault((x) => x.Id == m.Id);
                if (member == null) { result.Report.Add(WriteReportItem.Skipped("noMember", m.Id)); continue; }
                if (m.Section != null)
                {
                    var key = m.Section.Name.Replace(" ", "").ToUpperInvariant();
                    var section = _model.Sections.FirstOrDefault((s) => (s.Key ?? s.Type).Replace(" ", "").ToUpperInvariant() == key);
                    if (section == null)
                    {
                        section = new RevitSection { Id = $"sec-{key.ToLowerInvariant()}", Family = "Demo", Type = key, Key = key };
                        _model.Sections.Add(section);
                    }
                    member.Section = section.Id;
                    result.Report.Add(WriteReportItem.Applied("section", m.Id));
                }
                if (m.Forces != null) result.Report.Add(WriteReportItem.Applied("forces", m.Id));
                result.Applied++;
            }
        }
        Changed?.Invoke();
        return Task.FromResult(result);
    }

    private static RevitMember Member(string id, double[] a, double[] b, string section, double[] ey, double[] ez) => new()
    {
        Id = id, Role = a[2] == b[2] ? "beam" : "column", Start = a, End = b, Ey = ey, Ez = ez, Section = section, Material = "mat-s355",
    };

    public static RevitSnapshot Portal() => new()
    {
        Revit = "demo",
        Document = new SessionDocument { Title = "Demo portal", Path = "demo://portal" },
        Members =
        {
            Member("col-a", new[] { 0.0, 0, 0 }, new[] { 0.0, 0, 4 }, "sec-heb200", new[] { 0.0, -1, 0 }, new[] { 1.0, 0, 0 }),
            Member("col-b", new[] { 6.0, 0, 0 }, new[] { 6.0, 0, 4 }, "sec-heb200", new[] { 0.0, -1, 0 }, new[] { 1.0, 0, 0 }),
            Member("beam", new[] { 0.0, 0, 4 }, new[] { 6.0, 0, 4 }, "sec-ipe300", new[] { 0.0, 1, 0 }, new[] { 0.0, 0, 1 }),
        },
        Sections =
        {
            new RevitSection { Id = "sec-heb200", Family = "HE", Type = "HEB200", Key = "HEB200" },
            new RevitSection { Id = "sec-ipe300", Family = "IPE", Type = "IPE300", Key = "IPE300" },
        },
        Materials = { new RevitMaterial { Id = "mat-s355", Name = "S355", Class = "Steel", E = 210000, Nu = 0.3, Density = 78.5, Fy = 355 } },
        Supports =
        {
            new RevitSupport { Id = "bc-a", At = new[] { 0.0, 0, 0 }, Dofs = Enumerable.Repeat("fixed", 6).ToArray() },
            new RevitSupport { Id = "bc-b", At = new[] { 6.0, 0, 0 }, Dofs = Enumerable.Repeat("fixed", 6).ToArray() },
        },
        LoadCases = { new RevitLoadCase { Id = "lc-dead", Name = "DEAD", Number = 1, Nature = "Dead", Category = "dead" } },
        Loads =
        {
            new RevitLoad
            {
                Id = "l1", Case = "lc-dead", Kind = "line", Host = "beam",
                Points = { new[] { 0.0, 0, 4 }, new[] { 6.0, 0, 4 } }, Forces = { new[] { 0.0, 0, -10 }, new[] { 0.0, 0, -10 } }, Moments = { new double[3], new double[3] },
            },
        },
    };
}
