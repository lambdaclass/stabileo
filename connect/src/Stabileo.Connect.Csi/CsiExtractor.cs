using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Csi;

namespace Stabileo.Connect.Csi;

/// <summary>
/// The open model as SAP2000's tables, read through the API in kN, m and °C (the units set back
/// afterwards). Each object is its unique name in SAP2000 and <c>label@story</c> in ETABS, as an
/// .e2k file names it, so a file and the live model link the same way.
/// </summary>
public static class CsiExtractor
{
    public const int KnMC = 6;

    private static readonly string[] Dir = { "", "1", "2", "3", "X", "Y", "Z", "X Projected", "Y Projected", "Z Projected", "Gravity", "Gravity Projected" };
    private static readonly string[] DofKey = { "U1", "U2", "U3", "R1", "R2", "R3" };
    private static readonly string[] ReleaseKey = { "P", "V2", "V3", "T", "M2", "M3" };

    public static string F(double v) => double.IsFinite(v) ? v.ToString("R", CultureInfo.InvariantCulture) : "0";
    private static string Yes(bool b) => b ? "Yes" : "No";
    private static string DirName(int d) => d >= 1 && d < Dir.Length ? Dir[d] : d.ToString(CultureInfo.InvariantCulture);

    public static string PatternTypeName(int t) => t switch
    {
        1 => "Dead", 2 => "Super Dead", 3 => "Live", 4 => "Reduce Live", 5 => "Quake", 6 => "Wind", 7 => "Snow", 10 => "Temperature", 11 => "Roof Live", _ => "Other",
    };

    public static string ShapeName(int t) => t switch
    {
        1 => "I/Wide Flange", 2 => "Channel", 3 => "Tee", 4 => "Angle", 5 => "Double Angle", 6 => "Box/Tube", 7 => "Pipe", 8 => "Rectangular", 9 => "Circle",
        10 => "General", 12 => "Auto Select List", 13 => "SD Section", 14 => "Nonprismatic", 17 => "Cold Formed C", 29 => "Filled Steel Tube", 30 => "Filled Steel Pipe",
        35 => "Concrete Tee", _ => "General",
    };

    public static string MaterialTypeName(int t) => t switch { 1 => "Steel", 2 => "Concrete", 4 => "Aluminum", 5 => "ColdFormed", 6 => "Rebar", 7 => "Tendon", 8 => "Masonry", _ => "Other" };

    public static CsiSnapshot Extract(ICsiModel api, string program)
    {
        var units = api.Units();
        api.SetUnits(KnMC);
        try { return Read(api, program); }
        finally { try { api.SetUnits(units); } catch (Exception) { } }
    }

    private static CsiSnapshot Read(ICsiModel api, string program)
    {
        var etabs = program == Programs.Etabs;
        var snap = new CsiSnapshot { Program = program, ProgramVersion = Safe(api.Version, "") };
        var t = snap.Tables;
        List<Dictionary<string, string>> T(string name)
        {
            if (!t.TryGetValue(name, out var rows)) t[name] = rows = new List<Dictionary<string, string>>();
            return rows;
        }
        string Id(string name, Func<string, CsiLabel?> label)
        {
            if (!etabs) return name;
            var l = Safe(() => label(name), null);
            return l == null ? name : $"{l.Label}@{l.Story}";
        }

        T("PROGRAM CONTROL").Add(new() { ["ProgramName"] = etabs ? "ETABS" : "SAP2000", ["Version"] = snap.ProgramVersion, ["CurrUnits"] = snap.Units });

        foreach (var m in Safe(api.Materials, Array.Empty<string>()))
        {
            var type = Safe(() => api.MaterialType(m), 0);
            T("MATERIAL PROPERTIES 01 - GENERAL").Add(new() { ["Material"] = m, ["Type"] = MaterialTypeName(type) });
            var iso = Safe(() => api.MaterialIsotropic(m), null);
            var row = new Dictionary<string, string> { ["Material"] = m, ["UnitWeight"] = F(Safe(() => api.MaterialWeight(m), 0)) };
            if (iso is { Length: >= 3 }) { row["E1"] = F(iso[0]); row["U12"] = F(iso[1]); row["A1"] = F(iso[2]); }
            T("MATERIAL PROPERTIES 02 - BASIC MECHANICAL PROPERTIES").Add(row);
            if (type is 1 or 4 or 5 or 6 or 7 && Safe(() => api.MaterialSteel(m), null) is { Length: >= 2 } s) T("MATERIAL PROPERTIES 03A - STEEL DATA").Add(new() { ["Material"] = m, ["Fy"] = F(s[0]), ["Fu"] = F(s[1]) });
            if (type == 2 && Safe(() => api.MaterialConcrete(m), null) is double fc) T("MATERIAL PROPERTIES 03B - CONCRETE DATA").Add(new() { ["Material"] = m, ["Fc"] = F(fc) });
        }

        foreach (var p in Safe(api.FrameProps, Array.Empty<string>()))
        {
            var type = Safe(() => api.FramePropType(p), 10);
            var props = Safe(() => api.FramePropProperties(p), null);
            var row = new Dictionary<string, string> { ["SectionName"] = p, ["Material"] = Safe(() => api.FramePropMaterial(p), ""), ["Shape"] = ShapeName(type) };
            if (Safe(() => api.FramePropDimensions(p, type), null) is { } d)
            {
                string[] keys = { "t3", "t2", "tf", "tw" };
                for (var k = 0; k < Math.Min(d.Length, 4); k++) if (d[k] > 0) row[keys[k]] = F(d[k]);
            }
            if (props is { Length: >= 6 }) { row["Area"] = F(props[0]); row["AS2"] = F(props[1]); row["AS3"] = F(props[2]); row["TorsConst"] = F(props[3]); row["I22"] = F(props[4]); row["I33"] = F(props[5]); }
            if (Safe(() => api.FramePropModifiers(p), null) is { Length: >= 6 } mod) { row["AMod"] = F(mod[0]); row["A2Mod"] = F(mod[1]); row["A3Mod"] = F(mod[2]); row["JMod"] = F(mod[3]); row["I2Mod"] = F(mod[4]); row["I3Mod"] = F(mod[5]); }
            if (Safe(() => api.FramePropInFile(p), null) is { Length: > 0 } inFile) { row["FromFile"] = "Yes"; row["SectInFile"] = inFile; }
            T("FRAME SECTION PROPERTIES 01 - GENERAL").Add(row);
        }

        var pointId = new Dictionary<string, string>();
        foreach (var p in Safe(api.Points, Array.Empty<string>()))
        {
            var c = Safe(() => api.Coord(p), null);
            if (c is not { Length: 3 }) continue;
            var id = Id(p, api.PointLabel);
            pointId[p] = id;
            T("JOINT COORDINATES").Add(new() { ["Joint"] = id, ["CoordSys"] = "GLOBAL", ["CoordType"] = "Cartesian", ["GlobalX"] = F(c[0]), ["GlobalY"] = F(c[1]), ["GlobalZ"] = F(c[2]) });
            if (Safe(() => api.Restraint(p), null) is { Length: 6 } r && r.Any((b) => b))
                T("JOINT RESTRAINT ASSIGNMENTS").Add(Enumerable.Range(0, 6).ToDictionary((k) => DofKey[k], (k) => Yes(r[k])).With("Joint", id));
            if (Safe(() => api.Spring(p), null) is { Length: 6 } k6 && k6.Any((v) => v > 0))
                T("JOINT SPRING ASSIGNMENTS 1 - UNCOUPLED").Add(Enumerable.Range(0, 6).ToDictionary((k) => DofKey[k], (k) => F(k6[k])).With("Joint", id).With("CoordSys", "GLOBAL"));
            foreach (var l in Safe(() => api.PointLoads(p), Array.Empty<CsiForce>()))
            {
                var row = new Dictionary<string, string> { ["Joint"] = id, ["LoadPat"] = l.Pattern, ["CoordSys"] = l.CoordSys };
                string[] keys = { "F1", "F2", "F3", "M1", "M2", "M3" };
                for (var k = 0; k < 6 && k < l.Values.Length; k++) row[keys[k]] = F(l.Values[k]);
                T("JOINT LOADS - FORCE").Add(row);
            }
        }

        foreach (var f in Safe(api.Frames, Array.Empty<string>()))
        {
            var (i, j) = Safe(() => api.FramePoints(f), ("", ""));
            if (!pointId.TryGetValue(i, out var ii) || !pointId.TryGetValue(j, out var jj)) continue;
            var id = Id(f, api.FrameLabel);
            T("CONNECTIVITY - FRAME").Add(new() { ["Frame"] = id, ["JointI"] = ii, ["JointJ"] = jj });
            var mat = Safe(() => api.FrameMaterial(f), "");
            T("FRAME SECTION ASSIGNMENTS").Add(new() { ["Frame"] = id, ["AnalSect"] = Safe(() => api.FrameSection(f), ""), ["MatProp"] = string.IsNullOrEmpty(mat) || mat == "None" ? "Default" : mat });
            var (angle, advanced) = Safe(() => api.FrameAxes(f), (0.0, false));
            if (angle != 0 || advanced) T("FRAME LOCAL AXES ASSIGNMENTS 1 - TYPICAL").Add(new() { ["Frame"] = id, ["Angle"] = F(angle), ["AdvanceAxes"] = Yes(advanced) });
            var rel = Safe(() => api.FrameReleases(f), (Array.Empty<bool>(), Array.Empty<bool>(), Array.Empty<double>(), Array.Empty<double>()));
            if (rel.Item1.Length == 6 && rel.Item2.Length == 6 && (rel.Item1.Any((b) => b) || rel.Item2.Any((b) => b)))
            {
                var row = new Dictionary<string, string> { ["Frame"] = id };
                for (var k = 0; k < 6; k++) { row[$"{ReleaseKey[k]}I"] = Yes(rel.Item1[k]); row[$"{ReleaseKey[k]}J"] = Yes(rel.Item2[k]); }
                row["PartialFix"] = Yes(Enumerable.Range(0, 6).Any((k) => (rel.Item1[k] && rel.Item3.ElementAtOrDefault(k) > 0) || (rel.Item2[k] && rel.Item4.ElementAtOrDefault(k) > 0)));
                T("FRAME RELEASE ASSIGNMENTS 1 - GENERAL").Add(row);
            }
            var off = Safe(() => api.FrameOffsets(f), (false, 0.0, 0.0, 0.0));
            if (off.Item1 || off.Item2 > 0 || off.Item3 > 0)
                T("FRAME OFFSET ALONG LENGTH ASSIGNMENTS").Add(new() { ["Frame"] = id, ["Type"] = off.Item1 ? "Auto" : "User", ["LengthI"] = F(off.Item2), ["LengthJ"] = F(off.Item3), ["RigidFactor"] = F(off.Item4) });
            var ins = Safe(() => api.FrameInsertion(f), (10, new double[3], new double[3]));
            if (ins.Item1 != 10 || ins.Item2.Any((v) => v != 0) || ins.Item3.Any((v) => v != 0))
                T("FRAME INSERTION POINT ASSIGNMENTS").Add(new() { ["Frame"] = id, ["CardinalPt"] = ins.Item1.ToString(CultureInfo.InvariantCulture), ["JtOffsetX1"] = F(ins.Item2.ElementAtOrDefault(0)), ["JtOffsetY1"] = F(ins.Item2.ElementAtOrDefault(1)), ["JtOffsetZ1"] = F(ins.Item2.ElementAtOrDefault(2)), ["JtOffsetX2"] = F(ins.Item3.ElementAtOrDefault(0)), ["JtOffsetY2"] = F(ins.Item3.ElementAtOrDefault(1)), ["JtOffsetZ2"] = F(ins.Item3.ElementAtOrDefault(2)) });
            if (Safe(() => api.FrameModifiers(f), null) is { Length: >= 6 } m && (m[0] != 1 || m[3] != 1 || m[4] != 1 || m[5] != 1))
                T("FRAME PROPERTY MODIFIERS").Add(new() { ["Frame"] = id, ["AMod"] = F(m[0]), ["JMod"] = F(m[3]), ["I22Mod"] = F(m[4]), ["I33Mod"] = F(m[5]) });
            foreach (var l in Safe(() => api.FrameDistributed(f), Array.Empty<CsiDistLoad>()))
                T("FRAME LOADS - DISTRIBUTED").Add(new() { ["Frame"] = id, ["LoadPat"] = l.Pattern, ["CoordSys"] = l.CoordSys, ["Type"] = l.Type == 2 ? "Moment" : "Force", ["Dir"] = DirName(l.Dir), ["DistType"] = "AbsDist", ["RelDistA"] = F(l.Rd1), ["RelDistB"] = F(l.Rd2), ["AbsDistA"] = F(l.D1), ["AbsDistB"] = F(l.D2), ["FOverLA"] = F(l.V1), ["FOverLB"] = F(l.V2) });
            foreach (var l in Safe(() => api.FramePointLoads(f), Array.Empty<CsiPointLoad>()))
                T("FRAME LOADS - POINT").Add(new() { ["Frame"] = id, ["LoadPat"] = l.Pattern, ["CoordSys"] = l.CoordSys, ["Type"] = l.Type == 2 ? "Moment" : "Force", ["Dir"] = DirName(l.Dir), ["DistType"] = "AbsDist", ["RelDist"] = F(l.Rd), ["AbsDist"] = F(l.D), [l.Type == 2 ? "Moment" : "Force"] = F(l.V) });
            foreach (var l in Safe(() => api.FrameTemperature(f), Array.Empty<CsiTempLoad>()))
                T("FRAME LOADS - TEMPERATURE").Add(new() { ["Frame"] = id, ["LoadPat"] = l.Pattern, ["Type"] = l.Type == 1 ? "Temperature" : "Gradient", ["Temp"] = F(l.Value) });
        }

        var areaProps = new HashSet<string>();
        foreach (var a in Safe(api.Areas, Array.Empty<string>()))
        {
            var pts = Safe(() => api.AreaPoints(a), Array.Empty<string>());
            if (pts.Count < 3 || pts.Any((p) => !pointId.ContainsKey(p))) continue;
            var id = Id(a, api.AreaLabel);
            var row = new Dictionary<string, string> { ["Area"] = id, ["NumJoints"] = pts.Count.ToString(CultureInfo.InvariantCulture) };
            for (var k = 0; k < pts.Count; k++) row[$"Joint{k + 1}"] = pointId[pts[k]];
            T("CONNECTIVITY - AREA").Add(row);
            var prop = Safe(() => api.AreaProperty(a), "None");
            var isFloor = etabs && Safe(() => api.AreaIsFloor(a), false);
            var ap = prop == "None" ? null : Safe(() => api.AreaProp(prop), null);
            var oneWay = ap?.Kind == "Deck";
            var floor = isFloor && (ap == null || ap.Kind is "Deck" or "Membrane");
            T("AREA SECTION ASSIGNMENTS").Add(isFloor ? new() { ["Area"] = id, ["Section"] = ap == null ? "None" : prop, ["Floor"] = "Yes" } : new() { ["Area"] = id, ["Section"] = prop });
            if (ap != null && areaProps.Add(prop))
                T("AREA SECTION PROPERTIES").Add(new() { ["Section"] = prop, ["Material"] = ap.Material, ["AreaType"] = ap.Kind == "None" ? "None" : "Shell", ["Type"] = ap.Kind, ["Thickness"] = F(ap.Thickness) });
            foreach (var l in Safe(() => api.AreaUniform(a), Array.Empty<CsiAreaLoad>()))
            {
                if (floor) T("AREA LOADS - UNIFORM TO FRAME").Add(new() { ["Area"] = id, ["LoadPat"] = l.Pattern, ["CoordSys"] = l.CoordSys, ["Dir"] = DirName(l.Dir), ["UnifLoad"] = F(l.Value), ["DistType"] = oneWay ? "One way" : "Two way" });
                else T("AREA LOADS - UNIFORM").Add(new() { ["Area"] = id, ["LoadPat"] = l.Pattern, ["CoordSys"] = l.CoordSys, ["Dir"] = DirName(l.Dir), ["UnifLoad"] = F(l.Value) });
            }
            foreach (var l in Safe(() => api.AreaUniformToFrame(a), Array.Empty<CsiAreaLoad>()))
                T("AREA LOADS - UNIFORM TO FRAME").Add(new() { ["Area"] = id, ["LoadPat"] = l.Pattern, ["CoordSys"] = l.CoordSys, ["Dir"] = DirName(l.Dir), ["UnifLoad"] = F(l.Value), ["DistType"] = l.DistType == 1 ? "One way" : "Two way" });
        }

        foreach (var p in Safe(api.Patterns, Array.Empty<string>()))
            T("LOAD PATTERN DEFINITIONS").Add(new() { ["LoadPat"] = p, ["DesignType"] = PatternTypeName(Safe(() => api.PatternType(p), 8)), ["SelfWtMult"] = F(Safe(() => api.PatternSelfWeight(p), 0)) });
        foreach (var c in Safe(api.Cases, Array.Empty<string>()))
        {
            var type = Safe(() => api.CaseType(c), 0);
            T("LOAD CASE DEFINITIONS").Add(new() { ["Case"] = c, ["Type"] = type == 1 ? "LinStatic" : type == 2 ? "NonStatic" : $"Type{type}" });
            if (type is 1 or 2)
                foreach (var item in Safe(() => api.CaseLoads(c, type), Array.Empty<CsiItem>()))
                    T("CASE - STATIC 1 - LOAD ASSIGNMENTS").Add(new() { ["Case"] = c, ["LoadType"] = item.Type, ["LoadName"] = item.Name, ["LoadSF"] = F(item.Factor) });
        }
        foreach (var c in Safe(api.Combos, Array.Empty<string>()))
        {
            var type = Safe(() => api.ComboType(c), 0);
            var kind = type switch { 0 => "Linear Add", 1 => "Envelope", 2 => "Absolute Add", 3 => "SRSS", 4 => "Range Add", _ => $"Type{type}" };
            var first = true;
            foreach (var item in Safe(() => api.ComboItems(c), Array.Empty<CsiItem>()))
            {
                var row = new Dictionary<string, string> { ["ComboName"] = c, ["CaseType"] = item.Type, ["CaseName"] = item.Name, ["ScaleFactor"] = F(item.Factor) };
                if (first) row["ComboType"] = kind;
                first = false;
                T("COMBINATION DEFINITIONS").Add(row);
            }
        }

        foreach (var story in Safe(api.Stories, Array.Empty<CsiStory>()))
            T("STORY DEFINITIONS").Add(new() { ["Story"] = story.Name, ["Elevation"] = F(story.Elevation) });

        var rigid = Safe(api.Diaphragms, Array.Empty<(string Name, bool SemiRigid)>()).Where((d) => !d.SemiRigid).Select((d) => d.Name).ToHashSet();
        var held = new List<(string Joint, string Diaphragm)>();
        foreach (var (p, id) in pointId)
            foreach (var d in Safe(() => api.PointDiaphragms(p), Array.Empty<string>()))
                if (rigid.Contains(d)) held.Add((id, d));
        foreach (var a in Safe(api.Areas, Array.Empty<string>()))
        {
            var d = Safe(() => api.AreaDiaphragm(a), null);
            if (d == null || !rigid.Contains(d)) continue;
            foreach (var p in Safe(() => api.AreaPoints(a), Array.Empty<string>()))
                if (pointId.TryGetValue(p, out var id)) held.Add((id, d));
        }
        var named = new HashSet<string>();
        foreach (var (joint, d) in held.Distinct())
        {
            var name = etabs ? $"{d}@{joint[(joint.LastIndexOf('@') + 1)..]}" : d;
            if (named.Add(name)) T("CONSTRAINT DEFINITIONS - DIAPHRAGM").Add(new() { ["Name"] = name, ["CoordSys"] = "GLOBAL", ["Axis"] = "Z", ["MultiLevel"] = "No" });
            T("JOINT CONSTRAINT ASSIGNMENTS").Add(new() { ["Joint"] = joint, ["Constraint"] = name, ["Type"] = "Diaphragm" });
        }

        if (Safe(api.MassSource, null) is { } mass)
        {
            var head = new Dictionary<string, string> { ["MassSource"] = mass.Name, ["Elements"] = Yes(mass.Elements), ["Masses"] = Yes(mass.Masses), ["Loads"] = Yes(mass.Loads), ["IsDefault"] = "Yes" };
            if (!mass.Loads || mass.Patterns.Count == 0) T("MASS SOURCE").Add(head);
            else foreach (var l in mass.Patterns) T("MASS SOURCE").Add(new Dictionary<string, string>(head) { ["LoadPat"] = l.Name, ["Multiplier"] = F(l.Factor) });
        }
        return snap;
    }

    private static T Safe<T>(Func<T> f, T fallback)
    {
        try { return f(); } catch (Exception) { return fallback; }
    }

    private static Dictionary<string, string> With(this Dictionary<string, string> d, string key, string value)
    {
        d[key] = value;
        return d;
    }
}
