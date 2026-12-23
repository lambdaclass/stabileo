using Stabileo.Connect.Protocol;
using Stabileo.Connect.Staad;
using Xunit;

namespace Stabileo.Connect.Tests;

public class DiagnosticsTests
{
    private sealed class SimStaad : IOpenStaad
    {
        public string? Open { get; private set; }
        private string _memory = "";
        public bool Reloads { get; set; } = true;
        public SimStaad(string? open) { Open = open; if (open != null) _memory = File.ReadAllText(open); }
        public string? CurrentFile() => Open;
        public string Version() => "24.0";
        public void Save() { if (Open != null) File.WriteAllText(Open, _memory); }
        public void Reopen(string path) { if (Open != path || Reloads) _memory = File.ReadAllText(path); Open = path; }
    }

    [Fact]
    public void STAAD_self_test_passes_against_a_STAAD_that_behaves_and_gives_back_the_engineers_model()
    {
        var dir = Directory.CreateTempSubdirectory("stb-st-").FullName;
        try
        {
            var mine = Path.Combine(dir, "mine.std");
            File.WriteAllText(mine, "STAAD SPACE\n* mine\nFINISH\n");
            var staad = new SimStaad(mine);
            var r = StaadSelfTest.Run(staad, Path.Combine(dir, "t"));
            Assert.True(r.Ok, r.Summary());
            Assert.Equal(mine, staad.Open);
            Assert.Contains("* mine", File.ReadAllText(mine));
        }
        finally { Directory.Delete(dir, true); }
    }

    [Fact]
    public void STAAD_self_test_names_the_call_to_fix_when_reopening_keeps_the_old_model()
    {
        var dir = Directory.CreateTempSubdirectory("stb-st-").FullName;
        try
        {
            var r = StaadSelfTest.Run(new SimStaad(null) { Reloads = false }, dir);
            var bad = Assert.Single(r.Checks, (c) => !c.Ok);
            Assert.Contains("reopening", bad.Name);
            Assert.Contains("ComOpenStaad.Reopen", bad.Fix);
        }
        finally { Directory.Delete(dir, true); }
    }

    private static RevitObservations GoodRevit() => new()
    {
        BeamEz0 = new[] { 0.0, 0, 1 }, BeamEz90 = new[] { 0.0, -1, 0 }, ColumnEz0 = new[] { 1.0, 0, 0 }, ColumnEz90 = new[] { 0.0, 1, 0 },
        PinnedStart = new[] { false, false, false, false, true, true }, FixedEnd = new bool[6],
        FixedStates = new int[6], PinnedStates = new[] { 0, 0, 0, 1, 1, 1 }, SpringStates = new[] { 0, 0, 2, 0, 0, 0 }, SpringRead = 5000,
        PointLoadFz = -10, LineLoadFz = -5, DeadCaseCategory = "dead",
    };

    [Fact]
    public void Revit_checks_pass_when_Revit_behaves_as_the_reader_assumes()
    {
        Assert.All(Diagnostics.Revit(GoodRevit()), (c) => Assert.True(c.Ok, c.Name));
    }

    [Theory]
    [InlineData("rotation")]
    [InlineData("flags")]
    [InlineData("states")]
    [InlineData("units")]
    public void Revit_checks_point_at_what_to_change_when_an_assumption_is_wrong(string wrong)
    {
        var o = GoodRevit();
        switch (wrong)
        {
            case "rotation": o.BeamEz90 = o.BeamEz0; break;
            case "flags": o.PinnedStart = new[] { true, true, true, true, false, false }; break;
            case "states": o.PinnedStates = new[] { 1, 1, 1, 0, 0, 0 }; break;
            case "units": o.PointLoadFz = -10000; break;
        }
        var failed = Diagnostics.Revit(o).Where((c) => !c.Ok).ToList();
        Assert.NotEmpty(failed);
        Assert.All(failed, (c) => Assert.False(string.IsNullOrEmpty(c.Fix)));
    }

    [Fact]
    public void Tekla_checks_pass_for_a_beam_whose_height_lies_along_its_y()
    {
        var o = new TeklaObservations
        {
            BeamAxisY = new[] { 0.0, 0, 1 }, BeamHeightAlongY = 0.3, BeamWidthAlongZ = 0.15, ProfileHeight = 0.3, ProfileWidth = 0.15,
            CenterLineToSolidCentre = 0.0002, PointLoadFz = -10, LineLoadFz = -5, UdasWritten = true, UdaReadBack = 12345, ChangedProfileHeight = 0.36,
        };
        Assert.All(Diagnostics.Tekla(o), (c) => Assert.True(c.Ok, c.Name));
        o.BeamHeightAlongY = 0.15; o.BeamWidthAlongZ = 0.3;
        Assert.Contains(Diagnostics.Tekla(o), (c) => !c.Ok && c.Fix.Contains("tekla/read.ts"));
    }

    [Fact]
    public void A_report_says_what_failed_in_one_line_each()
    {
        var r = new DiagnosticReport { Checks = Diagnostics.Revit(new RevitObservations()) };
        Assert.False(r.Ok);
        Assert.Contains("checks passed", r.Summary());
        Assert.Contains("\n- ", r.Summary());
        Assert.False(new DiagnosticReport { Error = "STAAD.Pro is not running" }.Ok);
    }
}
