using Stabileo.Connect.Csi;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Csi;
using Xunit;

namespace Stabileo.Connect.Tests;

/// <summary>An ETABS-like model behind the API: a two-story frame on stories, in kN and m, kip and inch until units are set.</summary>
public sealed class FakeCsi : ICsiModel
{
    public bool Etabs { get; init; } = true;
    public bool DeckFloor { get; init; }
    public int CurrentUnits = 3;
    public readonly Dictionary<string, string> Assigned = new() { ["F1"] = "W1", ["F2"] = "W1", ["F3"] = "B1", ["F4"] = "W1" };
    public readonly List<string> Defined = new();
    public bool Locked = true;
    public int UnitsSeenWhileReading;

    private static readonly Dictionary<string, (double[] At, string Label, string Story)> P = new()
    {
        ["1"] = (new[] { 0.0, 0, 0 }, "1", "Base"), ["2"] = (new[] { 0.0, 0, 3 }, "1", "Story1"),
        ["3"] = (new[] { 6.0, 0, 3 }, "2", "Story1"), ["4"] = (new[] { 6.0, 0, 0 }, "2", "Base"),
        ["5"] = (new[] { 0.0, 5, 3 }, "3", "Story1"), ["6"] = (new[] { 6.0, 5, 3 }, "4", "Story1"),
        ["7"] = (new[] { 0.0, 5, 0 }, "3", "Base"),
    };
    private static readonly Dictionary<string, (string I, string J, string Label, string Story)> Fr = new()
    {
        ["F1"] = ("1", "2", "C1", "Story1"), ["F2"] = ("4", "3", "C2", "Story1"), ["F3"] = ("2", "3", "B1", "Story1"), ["F4"] = ("7", "5", "C3", "Story1"),
    };

    public string ModelPath() => @"C:\models\tower.EDB";
    public string Version() => "21.1.0";
    public int Units() => CurrentUnits;
    public void SetUnits(int units) => CurrentUnits = units;
    private void Si() { if (CurrentUnits != CsiExtractor.KnMC) throw new InvalidOperationException("read in other units"); UnitsSeenWhileReading = CurrentUnits; }

    public IReadOnlyList<string> Points() => P.Keys.ToList();
    public double[] Coord(string point) { Si(); return P[point].At; }
    public bool[] Restraint(string point) => point == "7" ? new[] { true, true, false, true, true, true } : P[point].Story == "Base" ? new[] { true, true, true, point != "4", point != "4", point != "4" } : new bool[6];
    public double[] Spring(string point) => point == "7" ? new[] { 0, 0, 5000.0, 0, 0, 0 } : new double[6];
    public CsiLabel? PointLabel(string point) => Etabs ? new CsiLabel(P[point].Label, P[point].Story) : null;
    public IReadOnlyList<CsiForce> PointLoads(string point) => point == "3" ? new[] { new CsiForce("Wind", "GLOBAL", new[] { 12.5, 0, 0, 0, 0, 0 }) } : Array.Empty<CsiForce>();

    public IReadOnlyList<string> Frames() => Fr.Keys.ToList();
    public (string I, string J) FramePoints(string frame) => (Fr[frame].I, Fr[frame].J);
    public string FrameSection(string frame) => Assigned[frame];
    public string FrameMaterial(string frame) => "None";
    public (double Angle, bool Advanced) FrameAxes(string frame) => frame == "F2" ? (90, false) : (0, false);
    public (bool[] I, bool[] J, double[] Si, double[] Sj) FrameReleases(string frame) => frame == "F3" ? (new bool[6], new[] { false, false, false, false, false, true }, new double[6], new double[6]) : (new bool[6], new bool[6], new double[6], new double[6]);
    public (bool Auto, double L1, double L2, double Rigid) FrameOffsets(string frame) => (false, 0, 0, 0);
    public (int Cardinal, double[] Offset1, double[] Offset2) FrameInsertion(string frame) => (10, new double[3], new double[3]);
    public double[] FrameModifiers(string frame) => new double[] { 1, 1, 1, 1, 1, 1, 1, 1 };
    public CsiLabel? FrameLabel(string frame) => Etabs ? new CsiLabel(Fr[frame].Label, Fr[frame].Story) : null;
    public IReadOnlyList<CsiDistLoad> FrameDistributed(string frame) => frame == "F3" ? new[] { new CsiDistLoad("Dead", "GLOBAL", 1, 10, 0, 1, 0, 6, 8, 8), new CsiDistLoad("Live", "Local", 1, 2, 0.25, 0.75, 1.5, 4.5, -3, -5) } : Array.Empty<CsiDistLoad>();
    public IReadOnlyList<CsiPointLoad> FramePointLoads(string frame) => frame == "F3" ? new[] { new CsiPointLoad("Live", "GLOBAL", 1, 10, 0.5, 3, 20) } : Array.Empty<CsiPointLoad>();
    public IReadOnlyList<CsiTempLoad> FrameTemperature(string frame) => Array.Empty<CsiTempLoad>();

    public IReadOnlyList<string> FrameProps() => new[] { "W1", "B1" }.Concat(Defined).ToList();
    public int FramePropType(string prop) => prop == "W1" ? 1 : 8;
    public string FramePropMaterial(string prop) => prop == "W1" ? "A992Fy50" : "4000Psi";
    public double[] FramePropProperties(string prop) => prop == "W1" ? new[] { 0.0171, 0.005, 0.009, 1.69e-6, 1.51e-4, 4.16e-4 } : new[] { 0.15, 0.125, 0.125, 2.35e-3, 1.125e-3, 3.125e-3 };
    public double[] FramePropModifiers(string prop) => new double[] { 1, 1, 1, 1, 1, prop == "B1" ? 0.35 : 1, 1, 1 };
    public string? FramePropInFile(string prop) => prop == "W1" ? "W14X90" : null;
    public double[]? FramePropDimensions(string prop, int type) => type == 1 ? new[] { 0.356, 0.369, 0.018, 0.0112 } : new[] { 0.5, 0.3, 0, 0 };

    public IReadOnlyList<string> Materials() => new[] { "A992Fy50", "4000Psi" };
    public int MaterialType(string material) => material == "A992Fy50" ? 1 : 2;
    public double[] MaterialIsotropic(string material) => material == "A992Fy50" ? new[] { 199947979.0, 0.3, 1.17e-5 } : new[] { 24855578.0, 0.2, 9.9e-6 };
    public double MaterialWeight(string material) => material == "A992Fy50" ? 76.97 : 23.56;
    public double[]? MaterialSteel(string material) => new[] { 344737.9, 448159.3 };
    public double? MaterialConcrete(string material) => 27579.0;

    public IReadOnlyList<string> Patterns() => new[] { "Dead", "Live", "Wind" };
    public int PatternType(string pattern) => pattern switch { "Dead" => 1, "Live" => 3, _ => 6 };
    public double PatternSelfWeight(string pattern) => pattern == "Dead" ? 1 : 0;
    public IReadOnlyList<string> Cases() => new[] { "Dead", "Live", "Wind", "Modal" };
    public int CaseType(string loadCase) => loadCase == "Modal" ? 3 : 1;
    public IReadOnlyList<CsiItem> CaseLoads(string loadCase, int caseType) => new[] { new CsiItem("Load pattern", loadCase, 1) };
    public IReadOnlyList<string> Combos() => new[] { "ULS", "ULS-W" };
    public int ComboType(string combo) => 0;
    public IReadOnlyList<CsiItem> ComboItems(string combo) => combo == "ULS" ? new[] { new CsiItem("Linear Static", "Dead", 1.2), new CsiItem("Linear Static", "Live", 1.6) } : new[] { new CsiItem("Response Combo", "ULS", 1), new CsiItem("Linear Static", "Wind", 0.5) };

    public IReadOnlyList<string> Areas() => new[] { "A1", "A2" };
    public IReadOnlyList<string> AreaPoints(string area) => area == "A1" ? new[] { "2", "3", "6", "5" } : new[] { "7", "1", "2", "5" };
    public string AreaProperty(string area) => area == "A1" ? "Slab1" : "Wall1";
    public CsiLabel? AreaLabel(string area) => Etabs ? new CsiLabel(area == "A1" ? "F1" : "W1", "Story1") : null;
    public bool AreaIsFloor(string area) => area == "A1";
    public CsiAreaProp? AreaProp(string prop) => prop == "Slab1" ? (DeckFloor ? new CsiAreaProp("Deck", "", 0) : new CsiAreaProp("Shell-Thin", "4000Psi", 0.2)) : new CsiAreaProp("Shell-Thin", "4000Psi", 0.25);
    public IReadOnlyList<CsiAreaLoad> AreaUniform(string area) => area == "A1" ? new[] { new CsiAreaLoad("Live", "GLOBAL", 10, 2.5, 0) } : new[] { new CsiAreaLoad("Wind", "GLOBAL", 5, 0.8, 0) };
    public IReadOnlyList<CsiAreaLoad> AreaUniformToFrame(string area) => Array.Empty<CsiAreaLoad>();

    public IReadOnlyList<CsiStory> Stories() => Etabs ? new[] { new CsiStory("Base", 0), new CsiStory("Story1", 3) } : Array.Empty<CsiStory>();
    public IReadOnlyList<(string Name, bool SemiRigid)> Diaphragms() => new[] { ("D1", false), ("D2", true) };
    public IReadOnlyList<string> PointDiaphragms(string point) => !Etabs && P[point].Story == "Story1" ? new[] { "D1" } : Array.Empty<string>();
    public string? AreaDiaphragm(string area) => Etabs && area == "A1" ? "D1" : null;
    public CsiMassSource? MassSource() => new("MsSrc1", true, false, true, new[] { new CsiItem("Load pattern", "Live", 0.25) });

    public bool Analysed { get; init; } = true;
    public readonly List<string> Selected = new();
    public IReadOnlyList<(string Case, bool Done)> CaseStatus() => Cases().Select((c) => (c, Analysed && c != "Live")).ToList();
    public void SelectOutput(IReadOnlyList<string> cases, IReadOnlyList<string> combos) { Selected.Clear(); Selected.AddRange(cases); Selected.AddRange(combos); }
    private bool On(string c) => Selected.Contains(c);
    public IReadOnlyList<CsiNodeResult> JointDisplacements() { Si(); return On("Wind") ? new[] { new CsiNodeResult("3", "Wind", "", new[] { 0.012, 0, -0.001, 0, 0.002, 0 }) } : Array.Empty<CsiNodeResult>(); }
    public IReadOnlyList<CsiNodeResult> JointReactions() { Si(); return On("Dead") ? new[] { new CsiNodeResult("1", "Dead", "", new[] { 0, 0, 48.0, 0, 0, 0 }), new CsiNodeResult("1", "ULS", "", new[] { 0, 0, 57.6, 0, 0, 0 }) } : Array.Empty<CsiNodeResult>(); }
    public IReadOnlyList<CsiFrameResult> FrameForces() { Si(); return On("Dead") ? new[] { new CsiFrameResult("F3", 0, "Dead", "", new[] { 0, -24.0, 0, 0, 0, -12 }), new CsiFrameResult("F3", 3, "Dead", "", new[] { 0, 0, 0, 0, 0, 24.0 }) } : Array.Empty<CsiFrameResult>(); }
    public IReadOnlyList<CsiBaseResult> BaseReactions() { Si(); return On("Dead") ? new[] { new CsiBaseResult("Dead", "", new[] { 0, 0, 96.0, 0, -288, 0 }, new double[3]) } : Array.Empty<CsiBaseResult>(); }
    public IReadOnlyList<CsiModeResult> ModalRatios() => On("Modal") && Selected.Count == 1 ? new[] { new CsiModeResult("Modal", 1, 0.42, new[] { 0.81, 0.0, 0, 0.01 }), new CsiModeResult("Modal", 2, 0.31, new[] { 0.0, 0.79, 0, 0.02 }) } : Array.Empty<CsiModeResult>();
    public IReadOnlyList<CsiDriftResult> StoryDrifts() => Etabs && On("Wind") ? new[] { new CsiDriftResult("Story1", "Wind", "", "X", 0.004, "2") } : Array.Empty<CsiDriftResult>();

    public void Unlock() => Locked = false;
    public string? FrameByLabel(string label, string story) => Fr.FirstOrDefault((f) => f.Value.Label == label && f.Value.Story == story).Key;
    public bool DefineSection(CsiSectionChange s, string material) { if (CurrentUnits != CsiExtractor.KnMC || Locked) return false; Defined.Add(s.Name); return true; }
    public bool SetFrameSection(string frame, string prop) { if (!FrameProps().Contains(prop)) return false; Assigned[frame] = prop; return true; }
    public void Refresh() { }
}

public sealed class FakeProgram(string key, ICsiModel? model) : ICsiProgram
{
    public string Key => key;
    public ICsiModel? Model { get; set; } = model;
    public ICsiModel? Attach() => Model;
}

public class CsiTests
{
    public static CsiSnapshot Etabs() => CsiExtractor.Extract(new FakeCsi(), Programs.Etabs);

    [Fact]
    public void The_model_is_read_in_kN_and_m_and_the_engineers_units_are_put_back()
    {
        var api = new FakeCsi();
        var s = CsiExtractor.Extract(api, Programs.Etabs);
        Assert.Equal(3, api.CurrentUnits);
        Assert.Equal(CsiExtractor.KnMC, api.UnitsSeenWhileReading);
        Assert.Equal("KN, m, C", s.Units);
        Assert.Equal("21.1.0", s.ProgramVersion);
    }

    [Fact]
    public void Stories_rigid_floors_mass_source_and_shear_areas_come_with_the_model()
    {
        var t = Etabs().Tables;
        Assert.Equal(new[] { "Base:0", "Story1:3" }, t["STORY DEFINITIONS"].Select((r) => $"{r["Story"]}:{r["Elevation"]}"));
        Assert.Equal(new[] { "1@Story1", "2@Story1", "4@Story1", "3@Story1" }, t["JOINT CONSTRAINT ASSIGNMENTS"].Select((r) => r["Joint"]));
        Assert.All(t["JOINT CONSTRAINT ASSIGNMENTS"], (r) => Assert.Equal("D1@Story1", r["Constraint"]));
        Assert.Equal("Z", t["CONSTRAINT DEFINITIONS - DIAPHRAGM"].Single()["Axis"]);
        var mass = t["MASS SOURCE"].Single();
        Assert.Equal(("Yes", "Yes", "Live", "0.25"), (mass["Elements"], mass["Loads"], mass["LoadPat"], mass["Multiplier"]));
        var w = t["FRAME SECTION PROPERTIES 01 - GENERAL"].Single((r) => r["SectionName"] == "W1");
        Assert.Equal(("0.005", "0.009"), (w["AS2"], w["AS3"]));
        var sap = CsiExtractor.Extract(new FakeCsi { Etabs = false }, Programs.Sap2000).Tables;
        Assert.False(sap.ContainsKey("STORY DEFINITIONS"));
        Assert.All(sap["JOINT CONSTRAINT ASSIGNMENTS"], (r) => Assert.Equal("D1", r["Constraint"]));
    }

    [Fact]
    public void ETABS_objects_are_label_at_story_and_SAP2000_objects_their_names()
    {
        var e = Etabs();
        Assert.Contains(e.Tables["CONNECTIVITY - FRAME"], (r) => r["Frame"] == "B1@Story1" && r["JointI"] == "1@Story1" && r["JointJ"] == "2@Story1");
        var sap = CsiExtractor.Extract(new FakeCsi { Etabs = false }, Programs.Sap2000);
        Assert.Contains(sap.Tables["CONNECTIVITY - FRAME"], (r) => r["Frame"] == "F3" && r["JointI"] == "2");
    }

    [Fact]
    public void Sections_releases_axes_loads_and_combinations_become_the_tables_the_web_app_reads()
    {
        var t = Etabs().Tables;
        var w = t["FRAME SECTION PROPERTIES 01 - GENERAL"].Single((r) => r["SectionName"] == "W1");
        Assert.Equal("I/Wide Flange", w["Shape"]);
        Assert.Equal("W14X90", w["SectInFile"]);
        Assert.Equal("0.000416", w["I33"]);
        Assert.Equal("0.35", t["FRAME SECTION PROPERTIES 01 - GENERAL"].Single((r) => r["SectionName"] == "B1")["I3Mod"]);
        Assert.Equal("90", t["FRAME LOCAL AXES ASSIGNMENTS 1 - TYPICAL"].Single()["Angle"]);
        var rel = t["FRAME RELEASE ASSIGNMENTS 1 - GENERAL"].Single();
        Assert.Equal(("Yes", "No", "No"), (rel["M3J"], rel["M2J"], rel["TJ"]));
        var dist = t["FRAME LOADS - DISTRIBUTED"];
        Assert.Equal("Gravity", dist[0]["Dir"]);
        Assert.Equal(("2", "Local", "1.5", "4.5"), (dist[1]["Dir"], dist[1]["CoordSys"], dist[1]["AbsDistA"], dist[1]["AbsDistB"]));
        Assert.Equal("20", t["FRAME LOADS - POINT"].Single()["Force"]);
        Assert.Equal("12.5", t["JOINT LOADS - FORCE"].Single()["F1"]);
        Assert.Equal("5000", t["JOINT SPRING ASSIGNMENTS 1 - UNCOUPLED"].Single()["U3"]);
        Assert.DoesNotContain(t["CASE - STATIC 1 - LOAD ASSIGNMENTS"], (r) => r["Case"] == "Modal");
        Assert.Contains(t["COMBINATION DEFINITIONS"], (r) => r["ComboName"] == "ULS-W" && r["CaseType"] == "Response Combo" && r["ComboType"] == "Linear Add");
    }

    [Fact]
    public void An_ETABS_slab_floor_goes_with_its_slab_a_deck_floor_as_the_load_it_carries_and_a_wall_as_a_shell()
    {
        var t = Etabs().Tables;
        Assert.Contains(t["AREA SECTION ASSIGNMENTS"], (r) => r["Area"] == "F1@Story1" && r["Section"] == "Slab1" && r["Floor"] == "Yes");
        Assert.Contains(t["AREA LOADS - UNIFORM"], (r) => r["Area"] == "F1@Story1" && r["Dir"] == "Gravity");
        var deck = CsiExtractor.Extract(new FakeCsi { DeckFloor = true }, Programs.Etabs).Tables;
        Assert.Contains(deck["AREA SECTION ASSIGNMENTS"], (r) => r["Area"] == "F1@Story1" && r["Section"] == "Slab1" && r["Floor"] == "Yes");
        Assert.Contains(deck["AREA LOADS - UNIFORM TO FRAME"], (r) => r["Area"] == "F1@Story1" && r["Dir"] == "Gravity" && r["DistType"] == "One way");
        Assert.Contains(t["AREA SECTION PROPERTIES"], (r) => r["Section"] == "Wall1" && r["Thickness"] == "0.25");
        Assert.Contains(t["AREA LOADS - UNIFORM"], (r) => r["Area"] == "W1@Story1" && r["Dir"] == "Y");
    }

    [Fact]
    public void A_section_change_defines_the_section_once_unlocked_in_kN_and_m_and_assigns_it_by_label()
    {
        var api = new FakeCsi();
        var ch = new CsiChanges { Sections = { new CsiSectionChange { Frame = "B1@Story1", Name = "IPE400", Shape = "I/Wide Flange", T3 = 0.4, T2 = 0.18, Tf = 0.0135, Tw = 0.0086, Area = 0.00845, I33 = 2.31e-4, I22 = 1.32e-5, J = 5.1e-7 }, new CsiSectionChange { Frame = "C1@Story1", Name = "IPE400" }, new CsiSectionChange { Frame = "X@Nowhere", Name = "IPE400" } } };
        var r = CsiApplier.Apply(api, ch, Programs.Etabs);
        Assert.Equal(2, r.Applied);
        Assert.Equal(new[] { "IPE400" }, api.Defined);
        Assert.Equal("IPE400", api.Assigned["F3"]);
        Assert.Equal("IPE400", api.Assigned["F1"]);
        Assert.Contains(r.Report, (i) => i.Level == "skipped" && i.At == "X@Nowhere");
        Assert.Equal(3, api.CurrentUnits);
    }

    [Fact]
    public async Task The_adapter_offers_a_session_while_the_program_runs_and_reads_and_writes_through_it()
    {
        var program = new FakeProgram(Programs.Etabs, null);
        using var a = new CsiAdapter(program, TimeSpan.Zero);
        Assert.Empty(a.Sessions());
        program.Model = new FakeCsi();
        var s = Assert.Single(a.Sessions());
        Assert.Equal(("tower.EDB", Programs.Etabs, true), (s.Document.Title, s.Program, s.Can.Read));
        Assert.Equal(new[] { "sections" }, s.Can.Write);
        var snap = await a.Read("1", CancellationToken.None);
        Assert.Equal(Formats.Csi, snap.Format);
        var w = await a.Write("1", Snapshot.Of(Formats.Csi, new CsiChanges { Sections = { new CsiSectionChange { Frame = "B1@Story1", Name = "W1" } } }), CancellationToken.None);
        Assert.Equal(1, w.Applied);
        await Assert.ThrowsAsync<ConnectException>(() => a.Write("1", Snapshot.Of("revit", new { }), CancellationToken.None));
        await Assert.ThrowsAsync<ConnectException>(() => a.Read("2", CancellationToken.None));
    }

    [Fact]
    public void An_API_call_that_throws_leaves_its_part_out_and_the_rest_reads()
    {
        var s = CsiExtractor.Extract(new ThrowingCsi(), Programs.Sap2000);
        Assert.NotEmpty(s.Tables["JOINT COORDINATES"]);
        Assert.False(s.Tables.ContainsKey("FRAME LOADS - DISTRIBUTED"));
    }

    internal sealed class ThrowingCsi : ICsiModel
    {
        private readonly FakeCsi _f = new() { Etabs = false };
        public string ModelPath() => _f.ModelPath(); public string Version() => throw new InvalidOperationException(); public int Units() => _f.Units(); public void SetUnits(int u) => _f.SetUnits(u);
        public IReadOnlyList<string> Points() => _f.Points(); public double[] Coord(string p) => _f.Coord(p); public bool[] Restraint(string p) => throw new InvalidOperationException(); public double[] Spring(string p) => throw new InvalidOperationException();
        public CsiLabel? PointLabel(string p) => null; public IReadOnlyList<CsiForce> PointLoads(string p) => throw new InvalidOperationException();
        public IReadOnlyList<string> Frames() => _f.Frames(); public (string I, string J) FramePoints(string f) => _f.FramePoints(f); public string FrameSection(string f) => _f.FrameSection(f); public string FrameMaterial(string f) => throw new InvalidOperationException();
        public (double Angle, bool Advanced) FrameAxes(string f) => throw new InvalidOperationException(); public (bool[] I, bool[] J, double[] Si, double[] Sj) FrameReleases(string f) => throw new InvalidOperationException();
        public (bool Auto, double L1, double L2, double Rigid) FrameOffsets(string f) => throw new InvalidOperationException(); public (int Cardinal, double[] Offset1, double[] Offset2) FrameInsertion(string f) => throw new InvalidOperationException();
        public double[] FrameModifiers(string f) => throw new InvalidOperationException(); public CsiLabel? FrameLabel(string f) => null; public IReadOnlyList<CsiDistLoad> FrameDistributed(string f) => throw new InvalidOperationException();
        public IReadOnlyList<CsiPointLoad> FramePointLoads(string f) => throw new InvalidOperationException(); public IReadOnlyList<CsiTempLoad> FrameTemperature(string f) => throw new InvalidOperationException();
        public IReadOnlyList<string> FrameProps() => throw new InvalidOperationException(); public int FramePropType(string p) => 0; public string FramePropMaterial(string p) => ""; public double[] FramePropProperties(string p) => Array.Empty<double>();
        public double[] FramePropModifiers(string p) => Array.Empty<double>(); public string? FramePropInFile(string p) => null; public double[]? FramePropDimensions(string p, int t) => null;
        public IReadOnlyList<string> Materials() => throw new InvalidOperationException(); public int MaterialType(string m) => 0; public double[] MaterialIsotropic(string m) => Array.Empty<double>(); public double MaterialWeight(string m) => 0; public double[]? MaterialSteel(string m) => null; public double? MaterialConcrete(string m) => null;
        public IReadOnlyList<string> Patterns() => throw new InvalidOperationException(); public int PatternType(string p) => 0; public double PatternSelfWeight(string p) => 0;
        public IReadOnlyList<string> Cases() => throw new InvalidOperationException(); public int CaseType(string c) => 1; public IReadOnlyList<CsiItem> CaseLoads(string c, int t) => Array.Empty<CsiItem>();
        public IReadOnlyList<string> Combos() => throw new InvalidOperationException(); public int ComboType(string c) => 0; public IReadOnlyList<CsiItem> ComboItems(string c) => Array.Empty<CsiItem>();
        public IReadOnlyList<string> Areas() => throw new InvalidOperationException(); public IReadOnlyList<string> AreaPoints(string a) => Array.Empty<string>(); public string AreaProperty(string a) => ""; public CsiLabel? AreaLabel(string a) => null; public bool AreaIsFloor(string a) => false;
        public CsiAreaProp? AreaProp(string p) => null; public IReadOnlyList<CsiAreaLoad> AreaUniform(string a) => Array.Empty<CsiAreaLoad>(); public IReadOnlyList<CsiAreaLoad> AreaUniformToFrame(string a) => Array.Empty<CsiAreaLoad>();
        public void Unlock() { } public string? FrameByLabel(string l, string s) => null; public bool DefineSection(CsiSectionChange s, string m) => false; public bool SetFrameSection(string f, string p) => false; public void Refresh() { }
        public IReadOnlyList<CsiStory> Stories() => throw new InvalidOperationException(); public IReadOnlyList<(string Name, bool SemiRigid)> Diaphragms() => throw new InvalidOperationException();
        public IReadOnlyList<string> PointDiaphragms(string p) => throw new InvalidOperationException(); public string? AreaDiaphragm(string a) => throw new InvalidOperationException(); public CsiMassSource? MassSource() => throw new InvalidOperationException();
        public IReadOnlyList<(string Case, bool Done)> CaseStatus() => new[] { ("Dead", true) }; public void SelectOutput(IReadOnlyList<string> c, IReadOnlyList<string> k) { }
        public IReadOnlyList<CsiNodeResult> JointDisplacements() => throw new InvalidOperationException(); public IReadOnlyList<CsiNodeResult> JointReactions() => new[] { new CsiNodeResult("1", "Dead", "", new double[] { 0, 0, 1, 0, 0, 0 }) };
        public IReadOnlyList<CsiFrameResult> FrameForces() => throw new InvalidOperationException(); public IReadOnlyList<CsiBaseResult> BaseReactions() => throw new InvalidOperationException();
        public IReadOnlyList<CsiModeResult> ModalRatios() => throw new InvalidOperationException(); public IReadOnlyList<CsiDriftResult> StoryDrifts() => throw new InvalidOperationException();
    }
}
