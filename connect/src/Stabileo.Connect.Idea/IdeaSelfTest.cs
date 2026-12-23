using System;
using System.IO;
using System.Linq;
using System.Threading;
using Stabileo.Connect.Protocol;

namespace Stabileo.Connect.Idea;

/// <summary>Makes a connection project from a small frame in a scratch folder, through the IDEA StatiCa installed here, and reads it back.</summary>
public static class IdeaSelfTest
{
    /// <summary>A portal: two columns and a beam, joints at the beam's ends, two combinations of end forces.</summary>
    public static IdeaRequest Sample() => new()
    {
        Project = "Stabileo self-test", Code = "ECEN",
        Nodes = { new IdeaNode { Id = "1", At = new[] { 0.0, 0, 0 } }, new IdeaNode { Id = "2", At = new[] { 0.0, 0, 4 } }, new IdeaNode { Id = "3", At = new[] { 6.0, 0, 4 } }, new IdeaNode { Id = "4", At = new[] { 6.0, 0, 0 } } },
        Materials = { new IdeaMaterial { Id = "S355", Name = "S355", E = 210000, Nu = 0.3, Rho = 78.5, Fy = 355, Fu = 510 } },
        Sections = { new IdeaSection { Id = "HEB300", Name = "HEB 300", Catalogue = "HEB300", Material = "S355" }, new IdeaSection { Id = "IPE360", Name = "IPE 360", Catalogue = "IPE360", Material = "S355" } },
        Members =
        {
            new IdeaMember { Id = "c1", Name = "C1", I = "1", J = "2", Section = "HEB300", Ey = new[] { 0.0, -1, 0 }, Ez = new[] { 1.0, 0, 0 } },
            new IdeaMember { Id = "b1", Name = "B1", I = "2", J = "3", Section = "IPE360", Ey = new[] { 0.0, 1, 0 }, Ez = new[] { 0.0, 0, 1 } },
            new IdeaMember { Id = "c2", Name = "C2", I = "4", J = "3", Section = "HEB300", Ey = new[] { 0.0, -1, 0 }, Ez = new[] { 1.0, 0, 0 } },
        },
        Connections = { "2", "3" },
        Combinations = { new IdeaCombination { Name = "ULS", Forces = { new IdeaForces { Member = "b1", Start = new[] { -12.0, 0, 40, 0, -55, 0 }, End = new[] { -12.0, 0, -38, 0, -60, 0 } }, new IdeaForces { Member = "c1", Start = new[] { -80.0, 0, 3, 0, 10, 0 }, End = new[] { -80.0, 0, 3, 0, -2, 0 } }, new IdeaForces { Member = "c2", Start = new[] { -80.0, 0, -3, 0, -10, 0 }, End = new[] { -80.0, 0, -3, 0, 2, 0 } } } } },
    };

    public static DiagnosticReport Run(IIdeaConnections idea, IdeaRequest portal, string folder)
    {
        var report = new DiagnosticReport { Program = "idea", Time = DateTime.UtcNow.ToString("o") };
        var o = new IdeaObservations { Installed = idea.Available };
        if (idea.Available)
        {
            try
            {
                var (_, _, container) = IdeaExporter.Save(portal, folder);
                var project = Path.Combine(folder, "stabileo-selftest.ideaCon");
                idea.CreateProject(container, project, CancellationToken.None).GetAwaiter().GetResult();
                o.ProjectMade = File.Exists(project);
                var checks = idea.Check(project, CancellationToken.None).GetAwaiter().GetResult();
                o.Nodes = checks.Connections.Select((c) => c.Node).ToArray();
                o.Calculated = true;
                report.Snapshot = Json.ToElement(checks);
            }
            catch (Exception e) { o.Error = e.InnerException?.Message ?? e.Message; }
        }
        report.Checks = Diagnostics.Idea(o);
        return report;
    }
}
