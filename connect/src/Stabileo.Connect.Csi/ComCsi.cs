using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.Versioning;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Csi;

namespace Stabileo.Connect.Csi;

/// <summary>SAP2000 or ETABS as running on this computer, found through COM by its API's ProgID.</summary>
[SupportedOSPlatform("windows")]
public sealed class ComCsiProgram : ICsiProgram
{
    public string Key { get; }
    private readonly string _progId;

    public ComCsiProgram(string key)
    {
        Key = key;
        _progId = key == Programs.Etabs ? "CSI.ETABS.API.ETABSObject" : "CSI.SAP2000.API.SapObject";
    }

    [DllImport("ole32.dll", CharSet = CharSet.Unicode)]
    private static extern int CLSIDFromProgID(string progId, out Guid clsid);

    [DllImport("oleaut32.dll")]
    private static extern int GetActiveObject(ref Guid clsid, IntPtr reserved, [MarshalAs(UnmanagedType.IUnknown)] out object? unknown);

    public ICsiModel? Attach()
    {
        if (CLSIDFromProgID(_progId, out var clsid) != 0) return null;
        if (GetActiveObject(ref clsid, IntPtr.Zero, out var app) != 0 || app == null) return null;
        return new ComCsi(app, Key == Programs.Etabs);
    }

    /// <summary>A new, hidden instance with a blank model, for the self-test: never the engineer's.</summary>
    public (ComCsi Model, Action Exit) StartNew()
    {
        var type = Type.GetTypeFromProgID(_progId) ?? throw new InvalidOperationException($"{_progId} is not registered: install the program, or run its RegisterSAP2000/RegisterETABS tool");
        var app = Activator.CreateInstance(type) ?? throw new InvalidOperationException($"{_progId} did not start");
        if (Key == Programs.Etabs) ComCsi.Call(app, "ApplicationStart", Array.Empty<object?>());
        else ComCsi.Call(app, "ApplicationStart", new object?[] { CsiExtractor.KnMC, false, "" });
        var model = new ComCsi(app, Key == Programs.Etabs);
        model.NewBlank();
        return (model, () => { try { ComCsi.Call(app, "ApplicationExit", new object?[] { false }); } catch (Exception) { } });
    }
}

[SupportedOSPlatform("windows")]
public sealed class ComCsi : ICsiModel
{
    private readonly object _app;
    private readonly bool _etabs;

    public ComCsi(object app, bool etabs) { _app = app; _etabs = etabs; }

    public static object? Call(object target, string name, object?[] args, bool[]? byRef = null)
    {
        var mods = byRef == null || byRef.Length == 0 ? null : new[] { Modifier(byRef) };
        return target.GetType().InvokeMember(name, BindingFlags.InvokeMethod, null, target, args, mods, null, null);
    }

    private static object Get(object target, string name) =>
        target.GetType().InvokeMember(name, BindingFlags.GetProperty, null, target, null) ?? throw new InvalidOperationException($"{name} is null");

    private static ParameterModifier Modifier(bool[] byRef)
    {
        var m = new ParameterModifier(byRef.Length);
        for (var k = 0; k < byRef.Length; k++) m[k] = byRef[k];
        return m;
    }

    private object Model => Get(_app, "SapModel");
    private object Of(string part) => Get(Model, part);

    /// <summary>Calls a CSI function whose arguments from <paramref name="firstRef"/> on are by reference; its return code 0 means it worked.</summary>
    private object?[] Ref(object target, string name, int firstRef, params object?[] args)
    {
        var byRef = args.Select((_, k) => k >= firstRef).ToArray();
        var ret = Call(target, name, args, byRef);
        if (ret is int code && code != 0) throw new InvalidOperationException($"{name} returned {code}");
        return args;
    }

    private object?[] RefAt(object target, string name, int[] refs, params object?[] args)
    {
        var byRef = args.Select((_, k) => refs.Contains(k)).ToArray();
        var ret = Call(target, name, args, byRef);
        if (ret is int code && code != 0) throw new InvalidOperationException($"{name} returned {code}");
        return args;
    }

    private static string[] Strings(object? v) => v is Array a ? a.Cast<object?>().Select((x) => x?.ToString() ?? "").ToArray() : Array.Empty<string>();
    private static double[] Doubles(object? v) => v is Array a ? a.Cast<object?>().Select((x) => Convert.ToDouble(x ?? 0.0, System.Globalization.CultureInfo.InvariantCulture)).ToArray() : Array.Empty<double>();
    private static bool[] Bools(object? v) => v is Array a ? a.Cast<object?>().Select((x) => Convert.ToBoolean(x ?? false)).ToArray() : Array.Empty<bool>();
    private static int[] Ints(object? v) => v is Array a ? a.Cast<object?>().Select((x) => Convert.ToInt32(x ?? 0)).ToArray() : Array.Empty<int>();
    private static double D(object? v) => Convert.ToDouble(v ?? 0.0, System.Globalization.CultureInfo.InvariantCulture);
    private static int I(object? v) => Convert.ToInt32(v ?? 0);

    private IReadOnlyList<string> Names(string part)
    {
        var r = Ref(Of(part), "GetNameList", 0, 0, Array.Empty<string>());
        return Strings(r[1]);
    }

    public void NewBlank()
    {
        Call(Model, "InitializeNewModel", new object?[] { CsiExtractor.KnMC });
        Call(Of("File"), "NewBlank", Array.Empty<object?>());
    }

    public string ModelPath() => Call(Model, "GetModelFilename", new object?[] { true }) as string ?? "";

    public string Version()
    {
        var r = Ref(Model, "GetVersion", 0, "", 0.0);
        return r[0] as string ?? "";
    }

    public int Units() => I(Call(Model, "GetPresentUnits", Array.Empty<object?>()));
    public void SetUnits(int units) => Call(Model, "SetPresentUnits", new object?[] { units });

    public IReadOnlyList<string> Points() => Names("PointObj");
    public double[] Coord(string point) { var r = Ref(Of("PointObj"), "GetCoordCartesian", 1, point, 0.0, 0.0, 0.0); return new[] { D(r[1]), D(r[2]), D(r[3]) }; }
    public bool[] Restraint(string point) => Bools(Ref(Of("PointObj"), "GetRestraint", 1, point, new bool[6])[1]);
    public double[] Spring(string point) => Doubles(Ref(Of("PointObj"), "GetSpring", 1, point, new double[6])[1]);

    public CsiLabel? PointLabel(string point)
    {
        if (!_etabs) return null;
        var r = Ref(Of("PointObj"), "GetLabelFromName", 1, point, "", "");
        return new CsiLabel(r[1] as string ?? point, r[2] as string ?? "");
    }

    public IReadOnlyList<CsiForce> PointLoads(string point)
    {
        object?[] r;
        try { r = RefAt(Of("PointObj"), "GetLoadForce", new[] { 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 }, point, 0, Array.Empty<string>(), Array.Empty<string>(), Array.Empty<int>(), Array.Empty<string>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), 0); }
        catch (Exception) { return Array.Empty<CsiForce>(); }
        var n = I(r[1]);
        var pat = Strings(r[3]); var cs = Strings(r[5]);
        var v = Enumerable.Range(6, 6).Select((k) => Doubles(r[k])).ToArray();
        return Enumerable.Range(0, n).Select((k) => new CsiForce(pat[k], cs[k], v.Select((a) => a[k]).ToArray())).ToList();
    }

    public IReadOnlyList<string> Frames() => Names("FrameObj");
    public (string I, string J) FramePoints(string frame) { var r = Ref(Of("FrameObj"), "GetPoints", 1, frame, "", ""); return (r[1] as string ?? "", r[2] as string ?? ""); }
    public string FrameSection(string frame) => Ref(Of("FrameObj"), "GetSection", 1, frame, "", "")[1] as string ?? "";
    public string FrameMaterial(string frame) => Ref(Of("FrameObj"), "GetMaterialOverwrite", 1, frame, "")[1] as string ?? "";
    public (double Angle, bool Advanced) FrameAxes(string frame) { var r = Ref(Of("FrameObj"), "GetLocalAxes", 1, frame, 0.0, false); return (D(r[1]), Convert.ToBoolean(r[2])); }

    public (bool[] I, bool[] J, double[] Si, double[] Sj) FrameReleases(string frame)
    {
        var r = Ref(Of("FrameObj"), "GetReleases", 1, frame, new bool[6], new bool[6], new double[6], new double[6]);
        return (Bools(r[1]), Bools(r[2]), Doubles(r[3]), Doubles(r[4]));
    }

    public (bool Auto, double L1, double L2, double Rigid) FrameOffsets(string frame)
    {
        var r = Ref(Of("FrameObj"), "GetEndLengthOffset", 1, frame, false, 0.0, 0.0, 0.0);
        return (Convert.ToBoolean(r[1]), D(r[2]), D(r[3]), D(r[4]));
    }

    public (int Cardinal, double[] Offset1, double[] Offset2) FrameInsertion(string frame)
    {
        var r = Ref(Of("FrameObj"), "GetInsertionPoint", 1, frame, 0, false, false, new double[3], new double[3], "");
        return (I(r[1]), Doubles(r[4]), Doubles(r[5]));
    }

    public double[] FrameModifiers(string frame) => Doubles(Ref(Of("FrameObj"), "GetModifiers", 1, frame, new double[8])[1]);

    public CsiLabel? FrameLabel(string frame)
    {
        if (!_etabs) return null;
        var r = Ref(Of("FrameObj"), "GetLabelFromName", 1, frame, "", "");
        return new CsiLabel(r[1] as string ?? frame, r[2] as string ?? "");
    }

    public IReadOnlyList<CsiDistLoad> FrameDistributed(string frame)
    {
        object?[] r;
        try { r = RefAt(Of("FrameObj"), "GetLoadDistributed", Enumerable.Range(1, 13).ToArray(), frame, 0, Array.Empty<string>(), Array.Empty<string>(), Array.Empty<int>(), Array.Empty<string>(), Array.Empty<int>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), 0); }
        catch (Exception) { return Array.Empty<CsiDistLoad>(); }
        var n = I(r[1]);
        var pat = Strings(r[3]); var type = Ints(r[4]); var cs = Strings(r[5]); var dir = Ints(r[6]);
        var rd1 = Doubles(r[7]); var rd2 = Doubles(r[8]); var d1 = Doubles(r[9]); var d2 = Doubles(r[10]); var v1 = Doubles(r[11]); var v2 = Doubles(r[12]);
        return Enumerable.Range(0, n).Select((k) => new CsiDistLoad(pat[k], cs[k], type[k], dir[k], rd1[k], rd2[k], d1[k], d2[k], v1[k], v2[k])).ToList();
    }

    public IReadOnlyList<CsiPointLoad> FramePointLoads(string frame)
    {
        object?[] r;
        try { r = RefAt(Of("FrameObj"), "GetLoadPoint", Enumerable.Range(1, 10).ToArray(), frame, 0, Array.Empty<string>(), Array.Empty<string>(), Array.Empty<int>(), Array.Empty<string>(), Array.Empty<int>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), 0); }
        catch (Exception) { return Array.Empty<CsiPointLoad>(); }
        var n = I(r[1]);
        var pat = Strings(r[3]); var type = Ints(r[4]); var cs = Strings(r[5]); var dir = Ints(r[6]);
        var rd = Doubles(r[7]); var d = Doubles(r[8]); var v = Doubles(r[9]);
        return Enumerable.Range(0, n).Select((k) => new CsiPointLoad(pat[k], cs[k], type[k], dir[k], rd[k], d[k], v[k])).ToList();
    }

    public IReadOnlyList<CsiTempLoad> FrameTemperature(string frame)
    {
        object?[] r;
        try { r = RefAt(Of("FrameObj"), "GetLoadTemperature", Enumerable.Range(1, 6).ToArray(), frame, 0, Array.Empty<string>(), Array.Empty<string>(), Array.Empty<int>(), Array.Empty<double>(), Array.Empty<string>(), 0); }
        catch (Exception) { return Array.Empty<CsiTempLoad>(); }
        var n = I(r[1]);
        var pat = Strings(r[3]); var type = Ints(r[4]); var v = Doubles(r[5]);
        return Enumerable.Range(0, n).Select((k) => new CsiTempLoad(pat[k], type[k], v[k])).ToList();
    }

    public IReadOnlyList<string> FrameProps() => Names("PropFrame");
    public int FramePropType(string prop) => I(Ref(Of("PropFrame"), "GetTypeOAPI", 1, prop, 0)[1]);
    public string FramePropMaterial(string prop) => Ref(Of("PropFrame"), "GetMaterial", 1, prop, "")[1] as string ?? "";

    public double[] FramePropProperties(string prop)
    {
        var r = Ref(Of("PropFrame"), "GetSectProps", 1, prop, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
        return Enumerable.Range(1, 6).Select((k) => D(r[k])).ToArray();
    }

    public double[] FramePropModifiers(string prop) => Doubles(Ref(Of("PropFrame"), "GetModifiers", 1, prop, new double[8])[1]);

    public string? FramePropInFile(string prop)
    {
        var r = Ref(Of("PropFrame"), "GetNameInPropFile", 1, prop, "", "", "", 0);
        var name = r[1] as string;
        return string.IsNullOrWhiteSpace(name) ? null : name;
    }

    public double[]? FramePropDimensions(string prop, int type)
    {
        var p = Of("PropFrame");
        object?[] r;
        switch (type)
        {
            case 1: r = Ref(p, "GetISection", 1, prop, "", "", 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0, "", ""); return new[] { D(r[3]), D(r[4]), D(r[5]), D(r[6]) };
            case 6: r = Ref(p, "GetTube", 1, prop, "", "", 0.0, 0.0, 0.0, 0.0, 0, "", ""); return new[] { D(r[3]), D(r[4]), D(r[5]), D(r[6]) };
            case 7: r = Ref(p, "GetPipe", 1, prop, "", "", 0.0, 0.0, 0, "", ""); return new[] { D(r[3]), 0, 0, D(r[4]) };
            case 8: r = Ref(p, "GetRectangle", 1, prop, "", "", 0.0, 0.0, 0, "", ""); return new[] { D(r[3]), D(r[4]), 0, 0 };
            case 9: r = Ref(p, "GetCircle", 1, prop, "", "", 0.0, 0, "", ""); return new[] { D(r[3]), 0, 0, 0 };
            default: return null;
        }
    }

    public IReadOnlyList<string> Materials() => Names("PropMaterial");
    public int MaterialType(string material) => I(Ref(Of("PropMaterial"), "GetMaterial", 1, material, 0, 0, "", "")[1]);
    public double[] MaterialIsotropic(string material) { var r = Ref(Of("PropMaterial"), "GetMPIsotropic", 1, material, 0.0, 0.0, 0.0, 0.0); return new[] { D(r[1]), D(r[2]), D(r[3]) }; }
    public double MaterialWeight(string material) => D(Ref(Of("PropMaterial"), "GetWeightAndMass", 1, material, 0.0, 0.0)[1]);

    public double[]? MaterialSteel(string material)
    {
        var r = Ref(Of("PropMaterial"), "GetOSteel_1", 1, material, 0.0, 0.0, 0.0, 0.0, 0, 0, 0.0, 0.0, 0.0, 0.0);
        return new[] { D(r[1]), D(r[2]) };
    }

    public double? MaterialConcrete(string material) => D(Ref(Of("PropMaterial"), "GetOConcrete_1", 1, material, 0.0, false, 0.0, 0, 0, 0.0, 0.0, 0.0, 0.0, 0.0)[1]);

    public IReadOnlyList<string> Patterns() => Names("LoadPatterns");
    public int PatternType(string pattern) => I(Ref(Of("LoadPatterns"), "GetLoadType", 1, pattern, 0)[1]);
    public double PatternSelfWeight(string pattern) => D(Ref(Of("LoadPatterns"), "GetSelfWTMultiplier", 1, pattern, 0.0)[1]);
    public IReadOnlyList<string> Cases() => Names("LoadCases");
    public int CaseType(string loadCase) => I(Ref(Of("LoadCases"), "GetTypeOAPI", 1, loadCase, 0, 0)[1]);

    public IReadOnlyList<CsiItem> CaseLoads(string loadCase, int caseType)
    {
        var part = Get(Of("LoadCases"), caseType == 2 ? "StaticNonlinear" : "StaticLinear");
        var r = Ref(part, "GetLoads", 1, loadCase, 0, Array.Empty<string>(), Array.Empty<string>(), Array.Empty<double>());
        var n = I(r[1]); var type = Strings(r[2]); var name = Strings(r[3]); var sf = Doubles(r[4]);
        return Enumerable.Range(0, n).Select((k) => new CsiItem(type[k] == "Load" ? "Load pattern" : type[k], name[k], sf[k])).ToList();
    }

    public IReadOnlyList<string> Combos() => Names("RespCombo");
    public int ComboType(string combo) => I(Ref(Of("RespCombo"), "GetTypeOAPI", 1, combo, 0)[1]);

    public IReadOnlyList<CsiItem> ComboItems(string combo)
    {
        var r = Ref(Of("RespCombo"), "GetCaseList", 1, combo, 0, Array.Empty<int>(), Array.Empty<string>(), Array.Empty<double>());
        var n = I(r[1]); var type = Ints(r[2]); var name = Strings(r[3]); var sf = Doubles(r[4]);
        return Enumerable.Range(0, n).Select((k) => new CsiItem(type[k] == 1 ? "Response Combo" : "Linear Static", name[k], sf[k])).ToList();
    }

    public IReadOnlyList<CsiStory> Stories()
    {
        if (!_etabs) return Array.Empty<CsiStory>();
        var r = Ref(Of("Story"), "GetStories_2", 0, 0.0, 0, Array.Empty<string>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<bool>(), Array.Empty<string>(), Array.Empty<bool>(), Array.Empty<double>(), Array.Empty<int>());
        var n = I(r[1]); var name = Strings(r[2]); var elev = Doubles(r[3]);
        return new[] { new CsiStory("Base", D(r[0])) }.Concat(Enumerable.Range(0, n).Select((k) => new CsiStory(name[k], elev[k]))).OrderBy((s) => s.Elevation).ToList();
    }

    public IReadOnlyList<(string Name, bool SemiRigid)> Diaphragms()
    {
        if (_etabs)
        {
            var names = Strings(Ref(Of("Diaphragm"), "GetNameList", 0, 0, Array.Empty<string>())[1]);
            return names.Select((d) => (d, Convert.ToBoolean(Ref(Of("Diaphragm"), "GetDiaphragm", 1, d, false)[1] ?? false))).ToList();
        }
        var all = Strings(Ref(Of("ConstraintDef"), "GetNameList", 0, 0, Array.Empty<string>())[1]);
        return all.Where((c) => I(Ref(Of("ConstraintDef"), "GetConstraintType", 1, c, 0)[1]) == 2 && I(Ref(Of("ConstraintDef"), "GetDiaphragm", 1, c, 0, "")[1]) is 3 or 4).Select((c) => (c, false)).ToList();
    }

    public IReadOnlyList<string> PointDiaphragms(string point)
    {
        if (_etabs)
        {
            var r = Ref(Of("PointObj"), "GetDiaphragm", 1, point, 0, "");
            return I(r[1]) == 3 && r[2] is string d && d.Length > 0 ? new[] { d } : Array.Empty<string>();
        }
        var c = Ref(Of("PointObj"), "GetConstraint", 1, point, 0, Array.Empty<string>(), Array.Empty<string>(), 0);
        return Strings(c[3]);
    }

    public string? AreaDiaphragm(string area)
    {
        if (!_etabs) return null;
        var d = Ref(Of("AreaObj"), "GetDiaphragm", 1, area, "")[1] as string;
        return string.IsNullOrEmpty(d) || d == "None" ? null : d;
    }

    public CsiMassSource? MassSource()
    {
        var mass = Of("SourceMass");
        var name = Ref(mass, "GetDefault", 0, "")[0] as string ?? "";
        var r = Ref(mass, "GetMassSource", 1, name, false, false, false, false, 0, Array.Empty<string>(), Array.Empty<double>());
        var n = I(r[5]); var pat = Strings(r[6]); var sf = Doubles(r[7]);
        return new CsiMassSource(name, Convert.ToBoolean(r[1]), Convert.ToBoolean(r[2]), Convert.ToBoolean(r[3]), Enumerable.Range(0, n).Select((k) => new CsiItem("Load pattern", pat[k], sf[k])).ToList());
    }

    private object Results => Of("Results");

    public IReadOnlyList<(string Case, bool Done)> CaseStatus()
    {
        var r = Ref(Of("Analyze"), "GetCaseStatus", 0, 0, Array.Empty<string>(), Array.Empty<int>());
        var n = I(r[0]); var name = Strings(r[1]); var status = Ints(r[2]);
        return Enumerable.Range(0, n).Select((k) => (name[k], status[k] == 4)).ToList();
    }

    public void SelectOutput(IReadOnlyList<string> cases, IReadOnlyList<string> combos)
    {
        var setup = Get(Results, "Setup");
        Call(setup, "DeselectAllCasesAndCombosForOutput", Array.Empty<object?>());
        foreach (var c in cases) Call(setup, "SetCaseSelectedForOutput", new object?[] { c, true });
        foreach (var c in combos) Call(setup, "SetComboSelectedForOutput", new object?[] { c, true });
    }

    private IReadOnlyList<CsiNodeResult> NodeResults(string fn)
    {
        var r = Ref(Results, fn, 2, "All", 2, 0, Array.Empty<string>(), Array.Empty<string>(), Array.Empty<string>(), Array.Empty<string>(), Array.Empty<double>(),
            Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>());
        var n = I(r[2]); var obj = Strings(r[3]); var lc = Strings(r[5]); var st = Strings(r[6]);
        var v = Enumerable.Range(8, 6).Select((k) => Doubles(r[k])).ToArray();
        return Enumerable.Range(0, n).Select((k) => new CsiNodeResult(obj[k], lc[k], st[k], v.Select((a) => a[k]).ToArray())).ToList();
    }

    public IReadOnlyList<CsiNodeResult> JointDisplacements() => NodeResults("JointDispl");
    public IReadOnlyList<CsiNodeResult> JointReactions() => NodeResults("JointReact");

    public IReadOnlyList<CsiFrameResult> FrameForces()
    {
        var r = Ref(Results, "FrameForce", 2, "All", 2, 0, Array.Empty<string>(), Array.Empty<double>(), Array.Empty<string>(), Array.Empty<double>(), Array.Empty<string>(), Array.Empty<string>(), Array.Empty<double>(),
            Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>());
        var n = I(r[2]); var obj = Strings(r[3]); var sta = Doubles(r[4]); var lc = Strings(r[7]); var st = Strings(r[8]);
        var v = Enumerable.Range(10, 6).Select((k) => Doubles(r[k])).ToArray();
        return Enumerable.Range(0, n).Select((k) => new CsiFrameResult(obj[k], sta[k], lc[k], st[k], v.Select((a) => a[k]).ToArray())).ToList();
    }

    public IReadOnlyList<CsiBaseResult> BaseReactions()
    {
        var r = Ref(Results, "BaseReact", 0, 0, Array.Empty<string>(), Array.Empty<string>(), Array.Empty<double>(),
            Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), 0.0, 0.0, 0.0);
        var n = I(r[0]); var lc = Strings(r[1]); var st = Strings(r[2]);
        var v = Enumerable.Range(4, 6).Select((k) => Doubles(r[k])).ToArray();
        var at = new[] { D(r[10]), D(r[11]), D(r[12]) };
        return Enumerable.Range(0, n).Select((k) => new CsiBaseResult(lc[k], st[k], v.Select((a) => a[k]).ToArray(), at)).ToList();
    }

    public IReadOnlyList<CsiModeResult> ModalRatios()
    {
        var r = Ref(Results, "ModalParticipatingMassRatios", 0, 0, Array.Empty<string>(), Array.Empty<string>(), Array.Empty<double>(), Array.Empty<double>(),
            Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(),
            Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>());
        var n = I(r[0]); var lc = Strings(r[1]); var mode = Doubles(r[3]); var period = Doubles(r[4]);
        var ux = Doubles(r[5]); var uy = Doubles(r[6]); var uz = Doubles(r[7]); var rz = Doubles(r[13]);
        return Enumerable.Range(0, n).Select((k) => new CsiModeResult(lc[k], mode[k], period[k], new[] { ux[k], uy[k], uz[k], rz[k] })).ToList();
    }

    public IReadOnlyList<CsiDriftResult> StoryDrifts()
    {
        if (!_etabs) return Array.Empty<CsiDriftResult>();
        var r = Ref(Results, "StoryDrifts", 0, 0, Array.Empty<string>(), Array.Empty<string>(), Array.Empty<string>(), Array.Empty<double>(),
            Array.Empty<string>(), Array.Empty<double>(), Array.Empty<string>(), Array.Empty<double>(), Array.Empty<double>(), Array.Empty<double>());
        var n = I(r[0]); var story = Strings(r[1]); var lc = Strings(r[2]); var st = Strings(r[3]); var dir = Strings(r[5]); var drift = Doubles(r[6]); var label = Strings(r[7]);
        return Enumerable.Range(0, n).Select((k) => new CsiDriftResult(story[k], lc[k], st[k], dir[k], drift[k], label[k])).ToList();
    }

    public IReadOnlyList<string> Areas() => Names("AreaObj");
    public IReadOnlyList<string> AreaPoints(string area) => Strings(Ref(Of("AreaObj"), "GetPoints", 1, area, 0, Array.Empty<string>())[2]);
    public string AreaProperty(string area) => Ref(Of("AreaObj"), "GetProperty", 1, area, "")[1] as string ?? "None";

    public CsiLabel? AreaLabel(string area)
    {
        if (!_etabs) return null;
        var r = Ref(Of("AreaObj"), "GetLabelFromName", 1, area, "", "");
        return new CsiLabel(r[1] as string ?? area, r[2] as string ?? "");
    }

    public bool AreaIsFloor(string area) => _etabs && I(Ref(Of("AreaObj"), "GetDesignOrientation", 1, area, 0)[1]) == 2;

    public CsiAreaProp? AreaProp(string prop)
    {
        var p = Of("PropArea");
        if (_etabs)
        {
            var type = I(Ref(p, "GetTypeOAPI", 1, prop, 0)[1]);
            if (type == 2) return new CsiAreaProp("Deck", "", 0);
            var r = type == 3 ? Ref(p, "GetWall", 1, prop, 0, 0, "", 0.0, 0, "", "") : Ref(p, "GetSlab", 1, prop, 0, 0, "", 0.0, 0, "", "");
            return new CsiAreaProp(ShellKind(I(r[2])), r[3] as string ?? "", D(r[4]));
        }
        var s = Ref(p, "GetShell_1", 1, prop, 0, false, "", 0.0, 0.0, 0.0, 0, "", "");
        return new CsiAreaProp(ShellKind(I(s[1])), s[3] as string ?? "", D(s[5]));
    }

    private static string ShellKind(int t) => t switch { 1 => "Shell-Thin", 2 => "Shell-Thick", 3 => "Plate-Thin", 4 => "Plate-Thick", 5 => "Membrane", 6 => "Shell-Layered", _ => "Shell-Thin" };

    public IReadOnlyList<CsiAreaLoad> AreaUniform(string area)
    {
        object?[] r;
        try { r = RefAt(Of("AreaObj"), "GetLoadUniform", Enumerable.Range(1, 6).ToArray(), area, 0, Array.Empty<string>(), Array.Empty<string>(), Array.Empty<string>(), Array.Empty<int>(), Array.Empty<double>(), 0); }
        catch (Exception) { return Array.Empty<CsiAreaLoad>(); }
        var n = I(r[1]); var pat = Strings(r[3]); var cs = Strings(r[4]); var dir = Ints(r[5]); var v = Doubles(r[6]);
        return Enumerable.Range(0, n).Select((k) => new CsiAreaLoad(pat[k], cs[k], dir[k], v[k], 0)).ToList();
    }

    public IReadOnlyList<CsiAreaLoad> AreaUniformToFrame(string area)
    {
        object?[] r;
        try { r = RefAt(Of("AreaObj"), "GetLoadUniformToFrame", Enumerable.Range(1, 7).ToArray(), area, 0, Array.Empty<string>(), Array.Empty<string>(), Array.Empty<string>(), Array.Empty<int>(), Array.Empty<double>(), Array.Empty<int>(), 0); }
        catch (Exception) { return Array.Empty<CsiAreaLoad>(); }
        var n = I(r[1]); var pat = Strings(r[3]); var cs = Strings(r[4]); var dir = Ints(r[5]); var v = Doubles(r[6]); var dist = Ints(r[7]);
        return Enumerable.Range(0, n).Select((k) => new CsiAreaLoad(pat[k], cs[k], dir[k], v[k], dist[k])).ToList();
    }

    public void Unlock() => Call(Model, "SetModelIsLocked", new object?[] { false });

    public string? FrameByLabel(string label, string story)
    {
        var r = Ref(Of("FrameObj"), "GetNameFromLabel", 2, label, story, "");
        return r[2] as string;
    }

    public bool DefineSection(CsiSectionChange s, string material)
    {
        var p = Of("PropFrame");
        object? ret = s.Shape switch
        {
            "I/Wide Flange" when s.T3 is double t3 && s.T2 is double t2 && s.Tf is double tf && s.Tw is double tw => Call(p, "SetISection", new object?[] { s.Name, material, t3, t2, tf, tw, t2, tf }),
            "Box/Tube" when s.T3 is double t3 && s.T2 is double t2 && s.Tf is double tf && s.Tw is double tw => Call(p, "SetTube", new object?[] { s.Name, material, t3, t2, tf, tw }),
            "Pipe" when s.T3 is double t3 && s.Tw is double tw => Call(p, "SetPipe", new object?[] { s.Name, material, t3, tw }),
            "Rectangular" when s.T3 is double t3 && s.T2 is double t2 => Call(p, "SetRectangle", new object?[] { s.Name, material, t3, t2 }),
            "Circle" when s.T3 is double t3 => Call(p, "SetCircle", new object?[] { s.Name, material, t3 }),
            _ => General(p, s, material),
        };
        return ret is int code && code == 0;
    }

    private static object? General(object p, CsiSectionChange s, string material)
    {
        if (!(s.Area > 0 && s.I33 > 0 && s.I22 > 0) || !double.IsFinite(s.J)) return null;
        var t3 = s.T3 ?? Math.Sqrt(12 * s.I33 / s.Area);
        var t2 = s.T2 ?? Math.Sqrt(12 * s.I22 / s.Area);
        if (!(t3 > 0 && t2 > 0) || !double.IsFinite(t3) || !double.IsFinite(t2)) return null;
        var s33 = s.I33 / (t3 / 2); var s22 = s.I22 / (t2 / 2);
        return Call(p, "SetGeneral", new object?[] { s.Name, material, t3, t2, s.Area, 0.0, 0.0, s.J, s.I22, s.I33, s22, s33, 1.12 * s22, 1.12 * s33, Math.Sqrt(s.I22 / s.Area), Math.Sqrt(s.I33 / s.Area) });
    }

    public bool SetFrameSection(string frame, string prop) => Call(Of("FrameObj"), "SetSection", new object?[] { frame, prop }) is int code && code == 0;

    public void Refresh() => Call(Of("View"), "RefreshView", new object?[] { 0, false });

    public object Raw(string part) => Of(part);
}
