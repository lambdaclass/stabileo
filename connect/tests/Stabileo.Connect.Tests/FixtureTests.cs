using System.Text.Json.Nodes;
using Stabileo.Connect.Core;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Revit;
using Stabileo.Connect.Protocol.Tekla;
using Xunit;

namespace Stabileo.Connect.Tests;

public class FixtureTests
{
    private static string Dir([System.Runtime.CompilerServices.CallerFilePath] string here = "") => Path.GetFullPath(Path.Combine(Path.GetDirectoryName(here)!, "../../fixtures"));

    private static void Matches(string name, object value)
    {
        var path = Path.Combine(Dir(), name);
        var text = JsonNode.Parse(Json.Serialize(value))!.ToJsonString(new System.Text.Json.JsonSerializerOptions { WriteIndented = true }) + "\n";
        if (Environment.GetEnvironmentVariable("UPDATE_FIXTURES") == "1") File.WriteAllText(path, text);
        Assert.True(File.Exists(path), $"{name} missing: run with UPDATE_FIXTURES=1");
        Assert.Equal(File.ReadAllText(path).ReplaceLineEndings("\n"), text);
    }

    private static T RoundTrip<T>(T value) => Json.Deserialize<T>(Json.Serialize(value));

    [Fact]
    public void The_demo_Revit_model_is_the_fixture_the_web_app_reads()
    {
        Matches("revit-demo.json", DemoAdapter.Portal());
    }

    [Fact]
    public void A_Tekla_model_with_its_analysis_model_is_the_fixture_the_web_app_reads()
    {
        Matches("tekla-portal.json", TeklaPortal());
    }

    [Fact]
    public void An_ETABS_model_read_through_the_API_is_the_fixture_the_web_app_reads()
    {
        Matches("csi-etabs.json", CsiTests.Etabs());
    }

    [Fact]
    public void ETABS_results_read_through_the_API_are_the_fixture_the_web_app_reads()
    {
        Matches("csi-results-etabs.json", Stabileo.Connect.Csi.CsiResultsReader.Read(new FakeCsi(), Programs.Etabs));
    }

    [Fact]
    public async Task IDEA_checks_are_the_fixture_the_web_app_reads()
    {
        Matches("idea-checks.json", await new FakeIdea().Check(@"C:\Users\eng\Documents\Stabileo\IDEA StatiCa\20261221-090000\Portal.ideaCon", CancellationToken.None));
    }

    [Fact]
    public void An_IDEA_request_is_the_fixture_the_web_app_writes_against()
    {
        Matches("idea-portal.json", IdeaTests.Portal());
    }

    [Fact]
    public void Changes_round_trip_with_every_field()
    {
        var r = new RevitChanges { Members = { new RevitMemberChange { Id = "a", Section = new RevitSectionChange { Name = "IPE 360", Catalogue = "IPE 360", Family = "IPE" }, Forces = new RevitForces { Start = new EndAction { F = new[] { -1.0, 2, 3 }, M = new[] { 4.0, 5, 6 } }, Combination = "ULS" } } } };
        Assert.Equal(Json.Serialize(r), Json.Serialize(RoundTrip(r)));
        Assert.Contains("\"schema\":\"stabileo.revit-changes\"", Json.Serialize(r));
        var t = new TeklaChanges { Parts = { new TeklaPartChange { Id = "g", Profile = "IPE360", EndForces = new TeklaEndForces { Shear = new[] { 40.5, 38 }, Axial = new[] { -12.0, -12 }, Moment = new[] { 0, 55.25 }, Combination = "ULS" } } } };
        Assert.Equal(Json.Serialize(t), Json.Serialize(RoundTrip(t)));
        Assert.Contains("\"endForces\":{\"shear\":[40.5,38]", Json.Serialize(t));
    }

    private static TeklaEnd End(bool support, params string[] dofs) => new() { Dofs = dofs.Length == 6 ? dofs : Enumerable.Repeat("fixed", 6).ToArray(), Support = support };

    private static TeklaPart Part(string id, string kind, double[] a, double[] b, string profile, double[] axisY) => new()
    {
        Id = id, Kind = kind, Name = kind.ToUpperInvariant(), Profile = profile, Material = "S355JR", MaterialType = "STEEL", Start = a, End = b, AxisY = axisY, ProfileType = "I",
    };

    public static TeklaSnapshot TeklaPortal() => new()
    {
        Tekla = "2026.0",
        Model = new TeklaModelInfo { Name = "Portal", Path = @"C:\TeklaStructuresModels\Portal" },
        Parts =
        {
            Part("ID-C1", "column", new[] { 0.0, 0, 0 }, new[] { 0.0, 0, 4 }, "HEB200", new[] { 1.0, 0, 0 }),
            Part("ID-C2", "column", new[] { 6.0, 0, 0 }, new[] { 6.0, 0, 4 }, "HE200B", new[] { 1.0, 0, 0 }),
            Part("ID-G", "beam", new[] { 0.0, 0, 4 }, new[] { 6.0, 0, 4 }, "IPE300", new[] { 0.0, 0, 1 }),
        },
        Materials = { new TeklaMaterial { Name = "S355JR", Type = "STEEL", E = 210000, Nu = 0.3, Density = 78.5 } },
        Analysis = new TeklaAnalysis
        {
            Name = "Portal AM",
            Nodes = { new TeklaAnalysisNode { Id = "1", At = new[] { 0.0, 0, 0 } }, new TeklaAnalysisNode { Id = "2", At = new[] { 0.0, 0, 4 } }, new TeklaAnalysisNode { Id = "3", At = new[] { 6.0, 0, 0 } }, new TeklaAnalysisNode { Id = "4", At = new[] { 6.0, 0, 4 } } },
            Members =
            {
                new TeklaAnalysisMember { Part = "ID-C1", Nodes = { "1", "2" }, Start = End(true), End = End(false) },
                new TeklaAnalysisMember { Part = "ID-C2", Nodes = { "3", "4" }, Start = End(true, "fixed", "fixed", "fixed", "free", "free", "free"), End = End(false) },
                new TeklaAnalysisMember { Part = "ID-G", Nodes = { "2", "4" }, Start = End(false), End = End(false, "fixed", "fixed", "fixed", "fixed", "free", "fixed") },
            },
            Combinations = { new TeklaCombination { Id = "C1", Name = "ULS", Factors = { new TeklaGroupFactor { Group = "G1", Factor = 1.35 }, new TeklaGroupFactor { Group = "G2", Factor = 1.5 } } } },
        },
        LoadGroups = { new TeklaLoadGroup { Id = "G1", Name = "DEAD", Type = "EUROCODE_PERMANENT_LOAD" }, new TeklaLoadGroup { Id = "G2", Name = "LIVE", Type = "EUROCODE_LIVE_LOAD_HOUSING" } },
        Loads =
        {
            new TeklaLoad { Id = "L1", Group = "G1", Kind = "line", Part = "ID-G", Points = { new[] { 0.0, 0, 4 }, new[] { 6.0, 0, 4 } }, Forces = { new[] { 0.0, 0, -8 }, new[] { 0.0, 0, -8 } }, Moments = { new double[3], new double[3] } },
            new TeklaLoad { Id = "L2", Group = "G2", Kind = "point", Part = "ID-G", Points = { new[] { 2.0, 0, 4 } }, Forces = { new[] { 0.0, 0, -20 } }, Moments = { new double[3] } },
        },
    };
}
