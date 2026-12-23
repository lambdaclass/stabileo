using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.Versioning;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Csi;

namespace Stabileo.Connect.Csi;

/// <summary>
/// Builds a small model with known values in a new, hidden SAP2000 or ETABS (never the engineer's),
/// reads it back the way the link does, sends a section, and opens a file Stabileo wrote.
/// </summary>
[SupportedOSPlatform("windows")]
public static class CsiSelfTest
{
    public const int FileFrames = 10;

    public static DiagnosticReport Run(ComCsiProgram program, string folder)
    {
        var etabs = program.Key == Programs.Etabs;
        var report = new DiagnosticReport { Program = program.Key, Time = DateTime.UtcNow.ToString("o") };
        var o = new CsiObservations { FileFramesExpected = FileFrames };
        ComCsi m;
        Action exit;
        try { (m, exit) = program.StartNew(); }
        catch (Exception e) { report.Error = e.Message; return report; }
        try
        {
            report.Version = Safe(m.Version, "");
            Build(m);
            m.SetUnits(3);
            o.UnitsBefore = m.Units();
            var snap = CsiExtractor.Extract(m, program.Key);
            o.UnitsAfter = m.Units();
            report.Snapshot = Json.ToElement(snap);
            Observe(snap, o);
            var frame = snap.Tables["CONNECTIVITY - FRAME"].First()["Frame"];
            CsiApplier.Apply(m, new CsiChanges { Sections = { new CsiSectionChange { Frame = frame, Name = "STB_TEST", Shape = "Rectangular", T3 = 0.6, T2 = 0.3, Area = 0.18, I33 = 0.0054, I22 = 0.00135, J = 0.0037 } } }, program.Key);
            var after = CsiExtractor.Extract(m, program.Key);
            o.SectionAfterWrite = after.Tables["FRAME SECTION ASSIGNMENTS"].FirstOrDefault((r) => r["Frame"] == frame)?["AnalSect"] ?? "";
            Directory.CreateDirectory(folder);
            var file = Path.Combine(folder, etabs ? "stabileo-portal.e2k" : "stabileo-portal.s2k");
            using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(etabs ? "Stabileo.Connect.Csi.stabileo-portal.e2k" : "Stabileo.Connect.Csi.stabileo-portal.s2k")!)
            using (var f = File.Create(file)) s.CopyTo(f);
            try
            {
                var ret = ComCsi.Call(m.Raw("File"), "OpenFile", new object?[] { file });
                if (ret is int code && code != 0) o.FileError = $"OpenFile returned {code}";
                else o.FileFrames = m.Frames().Count;
            }
            catch (Exception e) { o.FileError = e.InnerException?.Message ?? e.Message; }
        }
        catch (Exception e) { report.Error = e.InnerException?.Message ?? e.Message; }
        finally { exit(); }
        report.Checks = Diagnostics.Csi(o, etabs);
        return report;
    }

    private static void Build(ComCsi m)
    {
        object P(string part) => m.Raw(part);
        void Ok(object? ret, string what) { if (ret is int code && code != 0) throw new InvalidOperationException($"{what} returned {code}"); }
        Ok(ComCsi.Call(P("PropMaterial"), "SetMaterial", new object?[] { "STB_STEEL", 1 }), "SetMaterial");
        Ok(ComCsi.Call(P("PropMaterial"), "SetMPIsotropic", new object?[] { "STB_STEEL", 200e6, 0.3, 1.2e-5 }), "SetMPIsotropic");
        Ok(ComCsi.Call(P("PropFrame"), "SetRectangle", new object?[] { "STB_R", "STB_STEEL", 0.5, 0.3 }), "SetRectangle");
        string Point(double x, double y, double z)
        {
            var args = new object?[] { x, y, z, "", "", "Global" };
            Ok(ComCsi.Call(P("PointObj"), "AddCartesian", args, new[] { false, false, false, true, false, false }), "AddCartesian");
            return args[3] as string ?? "";
        }
        string Frame(string a, string b)
        {
            var args = new object?[] { a, b, "", "STB_R", "" };
            Ok(ComCsi.Call(P("FrameObj"), "AddByPoint", args, new[] { false, false, true, false, false }), "AddByPoint");
            return args[2] as string ?? "";
        }
        var p1 = Point(0, 0, 0); var p2 = Point(0, 0, 3); var p3 = Point(6, 0, 3); var p4 = Point(6, 0, 0);
        var c1 = Frame(p1, p2); var beam = Frame(p2, p3); Frame(p4, p3);
        Ok(ComCsi.Call(P("FrameObj"), "SetLocalAxes", new object?[] { beam, 30.0 }), "SetLocalAxes");
        var ii = new bool[6]; var jj = new bool[] { false, false, false, false, false, true };
        Ok(ComCsi.Call(P("FrameObj"), "SetReleases", new object?[] { beam, ii, jj, new double[6], new double[6] }, new[] { false, true, true, true, true }), "SetReleases");
        foreach (var p in new[] { p1, p4 }) Ok(ComCsi.Call(P("PointObj"), "SetRestraint", new object?[] { p, new[] { true, true, true, true, true, true } }, new[] { false, true }), "SetRestraint");
        try { ComCsi.Call(P("LoadPatterns"), "Add", new object?[] { "DEAD", 1, 1.0, true }); } catch (Exception) { }
        Ok(ComCsi.Call(P("LoadPatterns"), "SetSelfWTMultiplier", new object?[] { "DEAD", 1.0 }), "SetSelfWTMultiplier");
        Ok(ComCsi.Call(P("FrameObj"), "SetLoadDistributed", new object?[] { beam, "DEAD", 1, 10, 0.0, 1.0, 10.0, 10.0, "Global", true, true, 0 }), "SetLoadDistributed");
        Ok(ComCsi.Call(P("RespCombo"), "Add", new object?[] { "STB_C", 0 }), "RespCombo.Add");
        Ok(ComCsi.Call(P("RespCombo"), "SetCaseList", new object?[] { "STB_C", 0, "DEAD", 1.2 }, new[] { false, true, false, false }), "SetCaseList");
        _ = c1;
    }

    private static void Observe(CsiSnapshot s, CsiObservations o)
    {
        var t = s.Tables;
        double N(System.Collections.Generic.Dictionary<string, string>? r, string k) => r != null && r.TryGetValue(k, out var v) && double.TryParse(v, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var d) ? d : double.NaN;
        var joint = t.GetValueOrDefault("JOINT COORDINATES")?.FirstOrDefault((r) => Math.Abs(N(r, "GlobalX") - 6) < 1e-6 && Math.Abs(N(r, "GlobalZ") - 3) < 1e-6);
        o.Joint = joint == null ? new[] { double.NaN, double.NaN, double.NaN } : new[] { N(joint, "GlobalX"), N(joint, "GlobalY"), N(joint, "GlobalZ") };
        var sec = t.GetValueOrDefault("FRAME SECTION PROPERTIES 01 - GENERAL")?.FirstOrDefault((r) => r["SectionName"] == "STB_R");
        o.I33 = N(sec, "I33"); o.I22 = N(sec, "I22");
        o.Angle = N(t.GetValueOrDefault("FRAME LOCAL AXES ASSIGNMENTS 1 - TYPICAL")?.FirstOrDefault(), "Angle");
        var rel = t.GetValueOrDefault("FRAME RELEASE ASSIGNMENTS 1 - GENERAL")?.FirstOrDefault();
        o.ReleaseJ = new[] { "PJ", "V2J", "V3J", "TJ", "M2J", "M3J" }.Select((k) => rel != null && rel.TryGetValue(k, out var v) && v == "Yes").ToArray();
        var res = t.GetValueOrDefault("JOINT RESTRAINT ASSIGNMENTS")?.FirstOrDefault();
        o.Restraint = new[] { "U1", "U2", "U3", "R1", "R2", "R3" }.Select((k) => res != null && res.TryGetValue(k, out var v) && v == "Yes").ToArray();
        var load = t.GetValueOrDefault("FRAME LOADS - DISTRIBUTED")?.FirstOrDefault();
        o.LoadDir = load?.GetValueOrDefault("Dir") ?? ""; o.LoadValue = N(load, "FOverLA");
        var pat = t.GetValueOrDefault("LOAD PATTERN DEFINITIONS")?.FirstOrDefault((r) => r["LoadPat"] == "DEAD");
        o.PatternType = pat?.GetValueOrDefault("DesignType") ?? ""; o.SelfWeight = N(pat, "SelfWtMult");
        o.ComboFactor = N(t.GetValueOrDefault("COMBINATION DEFINITIONS")?.FirstOrDefault((r) => r["ComboName"] == "STB_C"), "ScaleFactor");
        o.FrameId = t.GetValueOrDefault("CONNECTIVITY - FRAME")?.FirstOrDefault()?["Frame"] ?? "";
    }

    private static T Safe<T>(Func<T> f, T fallback)
    {
        try { return f(); } catch (Exception) { return fallback; }
    }
}
