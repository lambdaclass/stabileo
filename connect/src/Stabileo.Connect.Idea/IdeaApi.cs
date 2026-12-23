using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using IdeaRS.OpenModel;
using IdeaRS.OpenModel.Result;
using IdeaStatiCa.ConnectionApi;
using Stabileo.Connect.Protocol;

namespace Stabileo.Connect.Idea;

/// <summary>What Connect asks of IDEA StatiCa's connection service: a project from an open model, and a project's checks.</summary>
public interface IIdeaConnections
{
    bool Available { get; }
    Task CreateProject(string iomContainer, string ideaCon, CancellationToken ct);
    Task<IdeaCheckReport> Check(string ideaCon, CancellationToken ct);
}

/// <summary>The connection service of the IDEA StatiCa installed on this computer, started for each call and closed after.</summary>
public sealed class IdeaApiConnections : IIdeaConnections
{
    private readonly string? _setup;

    public IdeaApiConnections(string? setupDir = null) { _setup = setupDir ?? FindSetup(); }

    public bool Available => _setup != null;

    /// <summary>The newest IDEA StatiCa folder holding the connection service, under Program Files.</summary>
    public static string? FindSetup()
    {
        var root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "IDEA StatiCa");
        if (!Directory.Exists(root)) return null;
        return Directory.GetDirectories(root)
            .Where((d) => File.Exists(Path.Combine(d, "IdeaStatiCa.ConnectionRestApi.exe")))
            .OrderByDescending((d) => d, StringComparer.OrdinalIgnoreCase).FirstOrDefault();
    }

    private async Task<T> With<T>(Func<IConnectionApiClient, Task<T>> f)
    {
        if (_setup == null) throw new ConnectException(ErrorCodes.Program, "IDEA StatiCa is not installed on this computer");
        using var runner = new ConnectionApiServiceRunner(_setup, "Stabileo Connect", typeof(IdeaApiConnections).Assembly.GetName().Version?.ToString() ?? "", TimeSpan.FromMinutes(2));
        using var client = await runner.CreateApiClient();
        return await f(client);
    }

    public Task CreateProject(string iomContainer, string ideaCon, CancellationToken ct) => With(async (c) =>
    {
        var project = await c.Project.CreateProjectFromIomFileAsync(iomContainer, null!, ct);
        await c.Project.SaveProjectAsync(project.ProjectId, ideaCon, ct);
        await c.Project.CloseProjectAsync(project.ProjectId, 0, ct);
        return true;
    });

    public Task<IdeaCheckReport> Check(string ideaCon, CancellationToken ct) => With(async (c) =>
    {
        var project = await c.Project.OpenProjectAsync(ideaCon, ct);
        try
        {
            var connections = await c.Connection.GetConnectionsAsync(project.ProjectId, 0, ct);
            var report = new IdeaCheckReport { File = ideaCon, Project = project.ProjectInfo?.Name ?? Path.GetFileNameWithoutExtension(ideaCon) };
            var results = new Dictionary<int, IdeaStatiCa.Api.Connection.Model.ConResultSummary>();
            try
            {
                foreach (var r in await c.Calculation.CalculateAsync(project.ProjectId, connections.Select((x) => x.Id).ToList(), 0, ct)) results[r.Id] = r;
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                foreach (var x in connections)
                {
                    try { foreach (var r in await c.Calculation.CalculateAsync(project.ProjectId, new List<int> { x.Id }, 0, ct)) results[r.Id] = r; }
                    catch (Exception) when (!ct.IsCancellationRequested) { }
                }
            }
            foreach (var x in connections)
            {
                var item = new IdeaConnectionCheck { Name = x.Name ?? x.Identifier ?? x.Id.ToString(), Node = IdeaChecks.NodeOf(x.Name) };
                if (results.TryGetValue(x.Id, out var r))
                {
                    item.Passed = r.Passed;
                    item.Checks = (r.ResultSummary ?? new()).Select((s) => new IdeaCheck { Name = s.Name ?? "", Value = s.CheckValue, Passed = s.CheckStatus, Skipped = s.Skipped, Message = s.UnityCheckMessage ?? "" }).ToList();
                    if (item.Checks.Count == 0) item.Problem = "noChecks";
                }
                else item.Problem = "notCalculated";
                report.Connections.Add(item);
            }
            return report;
        }
        finally { await c.Project.CloseProjectAsync(project.ProjectId, 0, CancellationToken.None); }
    });
}

public static class IdeaChecks
{
    private static readonly Regex Node = new(@"^Node (.+)$", RegexOptions.CultureInvariant);

    /// <summary>The Stabileo node in a connection's name as Connect writes it ("Node 12"), or empty.</summary>
    public static string NodeOf(string? name)
    {
        var m = Node.Match(name?.Trim() ?? "");
        return m.Success ? m.Groups[1].Value : "";
    }

    /// <summary>The open model and its results in one container file, as IDEA's service creates a project from.</summary>
    public static string SaveContainer(OpenModel model, OpenModelResult results, string path)
    {
        Tools.OpenModelContainerToFile(new OpenModelContainer { OpenModel = model, OpenModelResult = results }, path);
        return path;
    }
}
