using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;

namespace Stabileo.Connect.Protocol
{
    public sealed class Check
    {
        public string Name { get; set; } = "";
        public bool Ok { get; set; }
        public string Expected { get; set; } = "";
        public string Actual { get; set; } = "";
        public string Fix { get; set; } = "";
    }

    public sealed class DiagnosticReport
    {
        public string Program { get; set; } = "";
        public string Version { get; set; } = "";
        public string Time { get; set; } = "";
        public List<Check> Checks { get; set; } = new List<Check>();
        public JsonElement? Snapshot { get; set; }
        public string? Error { get; set; }

        public bool Ok => Error == null && Checks.Count > 0 && Checks.All((c) => c.Ok);

        public string Summary() =>
            Error != null ? $"The self-test could not run: {Error}"
            : $"{Checks.Count(c => c.Ok)} of {Checks.Count} checks passed." + string.Concat(Checks.Where((c) => !c.Ok).Select((c) => $"\n- {c.Name}: expected {c.Expected}, got {c.Actual}"));
    }

    public static class Vectors
    {
        public static double Dot(double[] a, double[] b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        public static double Norm(double[] a) => Math.Sqrt(Dot(a, a));
        public static double AngleDeg(double[] a, double[] b)
        {
            var n = Norm(a) * Norm(b);
            return n <= 0 ? double.NaN : Math.Acos(Math.Max(-1, Math.Min(1, Dot(a, b) / n))) * 180 / Math.PI;
        }
        public static bool Near(double[] a, double[] b, double tol = 1e-6) => a.Length == 3 && b.Length == 3 && Math.Abs(a[0] - b[0]) < tol && Math.Abs(a[1] - b[1]) < tol && Math.Abs(a[2] - b[2]) < tol;
        public static string Show(double[]? v) => v == null ? "none" : $"({string.Join("; ", v.Select((c) => c.ToString("0.###", System.Globalization.CultureInfo.InvariantCulture)))})";
    }

    public sealed class RevitObservations
    {
        public double[] BeamEz0 { get; set; } = new double[3];
        public double[] BeamEz90 { get; set; } = new double[3];
        public double[] ColumnEz0 { get; set; } = new double[3];
        public double[] ColumnEz90 { get; set; } = new double[3];
        public bool[] PinnedStart { get; set; } = new bool[6];
        public bool[] FixedEnd { get; set; } = new bool[6];
        public int[] FixedStates { get; set; } = new int[6];
        public int[] PinnedStates { get; set; } = new int[6];
        public int[] SpringStates { get; set; } = new int[6];
        public double SpringRead { get; set; }
        public double PointLoadFz { get; set; }
        public double LineLoadFz { get; set; }
        public string DeadCaseCategory { get; set; } = "";
    }

    public sealed class TeklaObservations
    {
        public double[] BeamAxisY { get; set; } = new double[3];
        public double BeamHeightAlongY { get; set; }
        public double BeamWidthAlongZ { get; set; }
        public double ProfileHeight { get; set; }
        public double ProfileWidth { get; set; }
        public double[] ColumnAxisY { get; set; } = new double[3];
        public double CenterLineToSolidCentre { get; set; }
        public double PointLoadFz { get; set; }
        public double LineLoadFz { get; set; }
        public bool UdasWritten { get; set; }
        public double UdaReadBack { get; set; }
        public double ChangedProfileHeight { get; set; }
    }

    public sealed class CsiObservations
    {
        public double[] Joint { get; set; } = new double[3];
        public double I33 { get; set; }
        public double I22 { get; set; }
        public double Angle { get; set; }
        public bool[] ReleaseJ { get; set; } = new bool[6];
        public bool[] Restraint { get; set; } = new bool[6];
        public string LoadDir { get; set; } = "";
        public double LoadValue { get; set; }
        public double SelfWeight { get; set; }
        public string PatternType { get; set; } = "";
        public double ComboFactor { get; set; }
        public string FrameId { get; set; } = "";
        public string SectionAfterWrite { get; set; } = "";
        public int UnitsBefore { get; set; }
        public int UnitsAfter { get; set; }
        public int FileFrames { get; set; } = -1;
        public int FileFramesExpected { get; set; }
        public string FileError { get; set; } = "";
    }

    public sealed class IdeaObservations
    {
        public bool Installed { get; set; }
        public bool ProjectMade { get; set; }
        public string[] Nodes { get; set; } = new string[0];
        public bool Calculated { get; set; }
        public string Error { get; set; } = "";
    }

    public sealed class StaadObservations
    {
        public bool CurrentFileWorks { get; set; }
        public bool OpenWorks { get; set; }
        public bool SaveWorks { get; set; }
        public bool ReopenShowsNewText { get; set; }
        public bool PreviousFileRestored { get; set; }
        public string Version { get; set; } = "";
    }

    public static class Diagnostics
    {
        private static Check C(string name, bool ok, string expected, string actual, string fix) => new Check { Name = name, Ok = ok, Expected = expected, Actual = actual, Fix = fix };

        public static List<Check> Revit(RevitObservations o) => new List<Check>
        {
            C("transform carries the cross-section rotation", Math.Abs(Vectors.AngleDeg(o.BeamEz0, o.BeamEz90) - 90) < 1e-3, "90° between z at rotation 0 and at 90°", $"{Vectors.AngleDeg(o.BeamEz0, o.BeamEz90):0.###}°",
                "revit/read.ts: add CrossSectionRotation to the roll read from the transform"),
            C("a horizontal member's local z points up", Vectors.Near(o.BeamEz0, new[] { 0.0, 0, 1 }, 1e-6), "(0; 0; 1)", Vectors.Show(o.BeamEz0),
                "revit/read.ts: the section's depth is not the transform's z; map the axes that Revit gives"),
            C("a vertical member turns with its rotation too", Math.Abs(Vectors.AngleDeg(o.ColumnEz0, o.ColumnEz90) - 90) < 1e-3, "90°", $"{Vectors.AngleDeg(o.ColumnEz0, o.ColumnEz90):0.###}°",
                "revit/read.ts: columns need the rotation added as beams do"),
            C("release flags are true where released", o.PinnedStart.Length == 6 && !o.PinnedStart[0] && !o.PinnedStart[1] && !o.PinnedStart[2] && o.PinnedStart[4] && o.PinnedStart[5],
                "pinned start reads Fx Fy Fz fixed, My Mz released", string.Join(" ", o.PinnedStart.Select((b) => b ? "1" : "0")), "Extractor.Release: invert the flags"),
            C("a fixed end reads no release", o.FixedEnd.All((b) => !b), "0 0 0 0 0 0", string.Join(" ", o.FixedEnd.Select((b) => b ? "1" : "0")), "Extractor.Release: invert the flags"),
            C("boundary state 0 is fixed", o.FixedStates.All((s) => s == 0), "0 0 0 0 0 0", string.Join(" ", o.FixedStates), "RevitNames.Dof: remap the states"),
            C("boundary state 1 is released", o.PinnedStates.SequenceEqual(new[] { 0, 0, 0, 1, 1, 1 }), "0 0 0 1 1 1", string.Join(" ", o.PinnedStates), "RevitNames.Dof: remap the states"),
            C("boundary state 2 is a spring, read in kN/m", o.SpringStates[2] == 2 && Math.Abs(o.SpringRead - 5000) < 1e-3, "Z state 2, 5000 kN/m", $"Z state {o.SpringStates[2]}, {o.SpringRead:0.###} kN/m", "RevitNames.Dof or the spring unit"),
            C("point loads read in kN", Math.Abs(o.PointLoadFz + 10) < 1e-6, "-10 kN", $"{o.PointLoadFz:0.######} kN", "Extractor.Load: the force unit"),
            C("line loads read in kN/m", Math.Abs(o.LineLoadFz + 5) < 1e-6, "-5 kN/m", $"{o.LineLoadFz:0.######} kN/m", "Extractor.Load: the line load unit"),
            C("a Dead case reads as dead", o.DeadCaseCategory == "dead", "dead", o.DeadCaseCategory, "Extractor: the load case subcategory lookup"),
        };

        public static List<Check> Tekla(TeklaObservations o) => new List<Check>
        {
            C("the part's y is the profile's height", Math.Abs(o.BeamHeightAlongY - o.ProfileHeight) < 1e-3 && Math.Abs(o.BeamWidthAlongZ - o.ProfileWidth) < 1e-3,
                $"{o.ProfileHeight:0.###} along y, {o.ProfileWidth:0.###} along z", $"{o.BeamHeightAlongY:0.###} along y, {o.BeamWidthAlongZ:0.###} along z", "tekla/read.ts: take the height from the part's z, not y"),
            C("a beam drawn in plan stands up", Vectors.Near(o.BeamAxisY, new[] { 0.0, 0, 1 }, 1e-6), "(0; 0; 1)", Vectors.Show(o.BeamAxisY), "tekla/read.ts: the default rotation reads otherwise"),
            C("the centre line passes through the middle of the part's solid", o.CenterLineToSolidCentre < 1e-3, "under 1 mm", $"{o.CenterLineToSolidCentre * 1000:0.###} mm", "Extractor: GetCenterLine is not the profile's centre line"),
            C("point loads read in kN", Math.Abs(o.PointLoadFz + 10) < 1e-6, "-10 kN", $"{o.PointLoadFz:0.######} kN", "Extractor.LoadOf: the force unit"),
            C("line loads read in kN/m", Math.Abs(o.LineLoadFz + 5) < 1e-6, "-5 kN/m", $"{o.LineLoadFz:0.######} kN/m", "Extractor.LoadOf: the line load unit"),
            C("End conditions attributes take the forces", o.UdasWritten && Math.Abs(o.UdaReadBack - 12345) < 1e-6, "written and read back 12345", o.UdasWritten ? $"read back {o.UdaReadBack}" : "not written", "Applier.SetForces: the attribute names"),
            C("a profile change takes", Math.Abs(o.ChangedProfileHeight - 0.36) < 1e-6, "IPE360: 0.36 m high", $"{o.ChangedProfileHeight:0.###} m", "Applier.SetProfile: the catalogue spelling"),
        };

        public static List<Check> Csi(CsiObservations o, bool etabs)
        {
            var list = new List<Check>
            {
                C("coordinates come in kN, m: a joint at (6, 0, 3)", Vectors.Near(o.Joint, new[] { 6.0, 0, 3 }), "(6; 0; 3)", Vectors.Show(o.Joint), "ComCsi.Coord or CsiExtractor's SetUnits(6)"),
                C("I33 is about local 3, the strong axis of a section 0.5 deep along local 2", Math.Abs(o.I33 - 0.003125) < 1e-9 && Math.Abs(o.I22 - 0.001125) < 1e-9, "I33 0.003125, I22 0.001125", $"I33 {o.I33}, I22 {o.I22}", "ComCsi.FramePropProperties: the order of GetSectProps's results"),
                C("a frame's local axes angle is read", Math.Abs(o.Angle - 30) < 1e-9, "30", o.Angle.ToString(System.Globalization.CultureInfo.InvariantCulture), "ComCsi.FrameAxes: GetLocalAxes"),
                C("releases are read in the order U1 U2 U3 R1 R2 R3", o.ReleaseJ.Length == 6 && o.ReleaseJ[5] && !o.ReleaseJ.Take(5).Any((b) => b), "only M3 at J", string.Join(",", o.ReleaseJ), "ComCsi.FrameReleases and CsiExtractor's ReleaseKey"),
                C("restraints are read", o.Restraint.Length == 6 && o.Restraint.All((b) => b), "all six", string.Join(",", o.Restraint), "ComCsi.Restraint: GetRestraint"),
                C("a gravity line load reads as direction 10, 10 kN/m", o.LoadDir == "Gravity" && Math.Abs(o.LoadValue - 10) < 1e-9, "Gravity 10", $"{o.LoadDir} {o.LoadValue}", "ComCsi.FrameDistributed: GetLoadDistributed's arguments, or CsiExtractor's Dir table"),
                C("load patterns give their type and self-weight", o.PatternType == "Dead" && Math.Abs(o.SelfWeight - 1) < 1e-9, "Dead, 1", $"{o.PatternType}, {o.SelfWeight}", "ComCsi.PatternType and PatternSelfWeight"),
                C("combinations give their cases and factors", Math.Abs(o.ComboFactor - 1.2) < 1e-9, "1.2", o.ComboFactor.ToString(System.Globalization.CultureInfo.InvariantCulture), "ComCsi.ComboItems: GetCaseList"),
                C("a section sent from Stabileo is defined and assigned", o.SectionAfterWrite == "STB_TEST", "STB_TEST", o.SectionAfterWrite, "ComCsi.DefineSection or SetFrameSection"),
                C("the engineer's units are put back", o.UnitsBefore == o.UnitsAfter, o.UnitsBefore.ToString(System.Globalization.CultureInfo.InvariantCulture), o.UnitsAfter.ToString(System.Globalization.CultureInfo.InvariantCulture), "CsiExtractor.Extract: SetUnits in finally"),
                C(etabs ? "ETABS opens an .e2k Stabileo wrote" : "SAP2000 opens an .s2k Stabileo wrote", o.FileFrames == o.FileFramesExpected, $"{o.FileFramesExpected} frames", o.FileFrames < 0 ? $"not opened: {o.FileError}" : $"{o.FileFrames} frames", etabs ? "web/src/lib/interop/etabs/write.ts, against the syntax ETABS reports" : "web/src/lib/interop/csi/write.ts, against the table SAP2000 reports"),
            };
            if (etabs) list.Add(C("ETABS objects are named label@story", o.FrameId.Contains('@'), "label@story", o.FrameId, "ComCsi.FrameLabel: GetLabelFromName"));
            return list;
        }

        public static List<Check> Idea(IdeaObservations o) => new List<Check>
        {
            C("IDEA StatiCa's connection service is found", o.Installed, "a folder under Program Files\\IDEA StatiCa with IdeaStatiCa.ConnectionRestApi.exe", o.Installed ? "found" : "not found", "IdeaApiConnections.FindSetup: where this version installs the service"),
            C("a connection project is made from Stabileo's open model", o.ProjectMade, "an .ideaCon saved", o.ProjectMade ? "saved" : $"not saved: {o.Error}", "IdeaApiConnections.CreateProject: CreateProjectFromIomFileAsync and SaveProjectAsync"),
            C("each joint becomes a connection named after its node", o.Nodes.OrderBy((n) => n).SequenceEqual(new[] { "2", "3" }), "nodes 2 and 3", string.Join(", ", o.Nodes), "IdeaExporter's ConnectionPoint names, or IdeaChecks.NodeOf"),
            C("the project opens and calculates, with or without designed connections", o.Calculated, "a report", o.Calculated ? "a report" : $"no report: {o.Error}", "IdeaApiConnections.Check: OpenProjectAsync, GetConnectionsAsync, CalculateAsync"),
        };

        public static List<Check> Staad(StaadObservations o) => new List<Check>
        {
            C("GetSTAADFile names the open file", o.CurrentFileWorks, "the path of the open model", o.CurrentFileWorks ? "it does" : "it does not", "ComOpenStaad.CurrentFile: the call or its arguments"),
            C("OpenSTAADFile opens a file", o.OpenWorks, "opens", o.OpenWorks ? "opens" : "fails", "ComOpenStaad.Reopen: the call"),
            C("SaveModel saves", o.SaveWorks, "saves", o.SaveWorks ? "saves" : "fails", "ComOpenStaad.Save: the call or its argument"),
            C("a written file is what STAAD shows after reopening", o.ReopenShowsNewText, "the new text", o.ReopenShowsNewText ? "the new text" : "the old one", "ComOpenStaad.Reopen: close and open"),
            C("the engineer's model is back open at the end", o.PreviousFileRestored, "restored", o.PreviousFileRestored ? "restored" : "not restored", "StaadSelfTest: reopen the previous file"),
        };
    }
}
