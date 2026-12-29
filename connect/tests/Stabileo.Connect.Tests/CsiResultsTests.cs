using System.Text.Json;
using Stabileo.Connect.Core;
using Stabileo.Connect.Csi;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Csi;
using Xunit;

namespace Stabileo.Connect.Tests;

public class CsiResultsTests
{
    [Fact]
    public void ETABS_results_come_as_its_tables_in_kN_and_m_objects_as_label_at_story_and_units_put_back()
    {
        var api = new FakeCsi();
        var s = CsiResultsReader.Read(api, Programs.Etabs);
        Assert.Equal(3, api.CurrentUnits);
        Assert.Equal(CsiResultsSchema.Name, s.Schema);
        Assert.Equal("KN, m, C", s.Units);
        var d = s.Tables["Joint Displacements"].Single();
        Assert.Equal(("2", "Story1", "Wind"), (d["Label"], d["Story"], d["OutputCase"]));
        Assert.False(d.ContainsKey("Joint"));
        Assert.Equal("0.012", d["U1"]);
        var f = s.Tables["Element Forces - Beams"];
        Assert.Equal(new[] { "B1@Story1:0", "B1@Story1:3" }, f.Select((r) => $"{r["Beam"]}@{r["Story"]}:{r["Station"]}"));
        Assert.Equal("24", f[1]["M3"]);
        Assert.Equal("0.004", s.Tables["Story Drifts"].Single()["Drift"]);
        Assert.Equal("-288", s.Tables["Base Reactions"].Single()["GlobalMY"]);
    }

    [Fact]
    public void Only_cases_that_ran_and_linear_add_combinations_are_asked_for_and_the_modal_case_apart()
    {
        var api = new FakeCsi();
        var s = CsiResultsReader.Read(api, Programs.Etabs);
        Assert.Equal(new[] { "Modal" }, api.Selected);
        var modes = s.Tables["Modal Participating Mass Ratios"];
        Assert.Equal(new[] { "0.42", "0.31" }, modes.Select((r) => r["Period"]));
        Assert.Equal("0.79", modes[1]["UY"]);
        Assert.Contains(s.Tables["Joint Reactions"], (r) => r["OutputCase"] == "ULS");
    }

    [Fact]
    public void SAP2000_results_name_joints_and_frames_by_their_names()
    {
        var s = CsiResultsReader.Read(new FakeCsi { Etabs = false }, Programs.Sap2000);
        Assert.Equal("3", s.Tables["Joint Displacements"].Single()["Joint"]);
        Assert.Equal("F3", s.Tables["Element Forces - Frames"][0]["Frame"]);
        Assert.False(s.Tables.ContainsKey("Story Drifts"));
    }

    [Fact]
    public void A_model_not_analysed_says_so()
    {
        var e = Assert.Throws<ConnectException>(() => CsiResultsReader.Read(new FakeCsi { Analysed = false }, Programs.Etabs));
        Assert.Equal(ErrorCodes.NoResults, e.Code);
    }

    [Fact]
    public void A_table_the_program_refuses_is_left_out_and_the_rest_come()
    {
        var s = CsiResultsReader.Read(new CsiTests.ThrowingCsi(), Programs.Sap2000);
        Assert.Equal("1", s.Tables["Joint Reactions"].Single()["F3"]);
        Assert.False(s.Tables.ContainsKey("Joint Displacements"));
    }

    [Fact]
    public async Task A_browser_asks_for_the_results_with_a_read_of_what_results()
    {
        var program = new FakeProgram(Programs.Etabs, new FakeCsi());
        using var adapter = new CsiAdapter(program, TimeSpan.Zero);
        await using var h = await Harness.Start(adapter, new DemoAdapter());
        using var b = await h.PairedBrowser();
        var sessions = (await b.Ask(new { type = "sessions" }))["sessions"]!.AsArray();
        Assert.True(sessions.Single((x) => x!["program"]!.GetValue<string>() == "etabs")!["can"]!["results"]!.GetValue<bool>());
        var read = await b.Ask(new { type = "read", session = "etabs:1", what = "results" });
        Assert.Equal(Formats.CsiResults, read["snapshot"]!["format"]!.GetValue<string>());
        var snap = read["snapshot"]!["data"].Deserialize<CsiSnapshot>(Json.Options)!;
        Assert.Contains("Joint Displacements", snap.Tables.Keys);
        Assert.Equal("csi", (await b.Ask(new { type = "read", session = "etabs:1" }))["snapshot"]!["format"]!.GetValue<string>());
        Assert.Equal(ErrorCodes.Protocol, Code(await b.Ask(new { type = "read", session = "demo:portal", what = "results" })));
        Assert.Equal(ErrorCodes.Protocol, Code(await b.Ask(new { type = "read", session = "etabs:1", what = "everything" })));
    }

    private static string? Code(System.Text.Json.Nodes.JsonNode n) => n["error"]?["code"]?.GetValue<string>();
}
