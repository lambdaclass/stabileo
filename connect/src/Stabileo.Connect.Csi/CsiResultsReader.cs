using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Csi;

namespace Stabileo.Connect.Csi;

/// <summary>
/// The analysis results the open SAP2000 or ETABS model has, as the program's own result tables, in
/// kN and m: the linear static cases and linear-add combinations that have run, the first modal case
/// that has, and ETABS's story drifts. ETABS objects are named `label@story`, as the model snapshot
/// names them. The program's units are put back as they were.
/// </summary>
public static class CsiResultsReader
{
    private const int LinearStatic = 1, NonlinearStatic = 2, Modal = 3, LinearAdd = 0;

    public static CsiSnapshot Read(ICsiModel m, string program)
    {
        var units = m.Units();
        m.SetUnits(CsiExtractor.KnMC);
        try { return Tables(m, program); }
        finally { try { m.SetUnits(units); } catch (Exception) { } }
    }

    private static CsiSnapshot Tables(ICsiModel m, string program)
    {
        var etabs = program == Programs.Etabs;
        var done = m.CaseStatus().Where((c) => c.Done).Select((c) => c.Case).ToHashSet();
        if (done.Count == 0) throw new ConnectException(ErrorCodes.NoResults, "the model has not been analysed");
        var type = done.ToDictionary((c) => c, (c) => Safe(() => m.CaseType(c), -1));
        var statics = done.Where((c) => type[c] == LinearStatic || type[c] == NonlinearStatic).ToList();
        var modal = done.Where((c) => type[c] == Modal).OrderBy((c) => c, StringComparer.Ordinal).Take(1).ToList();
        var combos = Safe(() => m.Combos(), Array.Empty<string>()).Where((c) => Safe(() => m.ComboType(c), -1) == LinearAdd).ToList();
        var snap = new CsiSnapshot { Schema = CsiResultsSchema.Name, Program = program, ProgramVersion = Safe(() => m.Version(), ""), Units = "KN, m, C" };
        var t = snap.Tables;
        var points = new Dictionary<string, CsiLabel?>();
        var frames = new Dictionary<string, CsiLabel?>();
        CsiLabel? Point(string p) => points.TryGetValue(p, out var l) ? l : points[p] = etabs ? Safe(() => m.PointLabel(p), null) : null;
        CsiLabel? Frame(string f) => frames.TryGetValue(f, out var l) ? l : frames[f] = etabs ? Safe(() => m.FrameLabel(f), null) : null;
        string N(double v) => v.ToString("R", CultureInfo.InvariantCulture);
        Dictionary<string, string> Joint(string point, string c, string st)
        {
            var l = Point(point);
            var row = l == null ? new Dictionary<string, string> { ["Joint"] = point } : new Dictionary<string, string> { ["Story"] = l.Story, ["Label"] = l.Label };
            row["OutputCase"] = c;
            if (st.Length > 0) row["StepType"] = st;
            return row;
        }
        void Add(string table, Dictionary<string, string> row) { if (!t.TryGetValue(table, out var rows)) t[table] = rows = new List<Dictionary<string, string>>(); rows.Add(row); }

        if (statics.Count > 0 || combos.Count > 0)
        {
            m.SelectOutput(statics, combos);
            foreach (var r in Safe(() => m.JointDisplacements(), Array.Empty<CsiNodeResult>()))
            {
                var row = Joint(r.Point, r.Case, r.StepType);
                foreach (var (k, i) in new[] { "U1", "U2", "U3", "R1", "R2", "R3" }.Select((k, i) => (k, i))) row[k] = N(r.Values[i]);
                Add("Joint Displacements", row);
            }
            foreach (var r in Safe(() => m.JointReactions(), Array.Empty<CsiNodeResult>()))
            {
                var row = Joint(r.Point, r.Case, r.StepType);
                foreach (var (k, i) in new[] { "F1", "F2", "F3", "M1", "M2", "M3" }.Select((k, i) => (k, i))) row[k] = N(r.Values[i]);
                Add("Joint Reactions", row);
            }
            foreach (var r in Safe(() => m.FrameForces(), Array.Empty<CsiFrameResult>()))
            {
                var l = Frame(r.Frame);
                var row = l == null ? new Dictionary<string, string> { ["Frame"] = r.Frame } : new Dictionary<string, string> { ["Story"] = l.Story, ["Beam"] = l.Label };
                row["Station"] = N(r.Station);
                row["OutputCase"] = r.Case;
                if (r.StepType.Length > 0) row["StepType"] = r.StepType;
                foreach (var (k, i) in new[] { "P", "V2", "V3", "T", "M2", "M3" }.Select((k, i) => (k, i))) row[k] = N(r.Values[i]);
                Add(l == null ? "Element Forces - Frames" : "Element Forces - Beams", row);
            }
            foreach (var r in Safe(() => m.BaseReactions(), Array.Empty<CsiBaseResult>()))
            {
                var row = new Dictionary<string, string> { ["OutputCase"] = r.Case };
                if (r.StepType.Length > 0) row["StepType"] = r.StepType;
                foreach (var (k, i) in new[] { "GlobalFX", "GlobalFY", "GlobalFZ", "GlobalMX", "GlobalMY", "GlobalMZ" }.Select((k, i) => (k, i))) row[k] = N(r.Values[i]);
                foreach (var (k, i) in new[] { "GlobalX", "GlobalY", "GlobalZ" }.Select((k, i) => (k, i))) row[k] = N(r.At[i]);
                Add("Base Reactions", row);
            }
            foreach (var r in Safe(() => m.StoryDrifts(), Array.Empty<CsiDriftResult>()))
            {
                var row = new Dictionary<string, string> { ["Story"] = r.Story, ["OutputCase"] = r.Case, ["Direction"] = r.Direction, ["Drift"] = N(r.Drift), ["Label"] = r.Label };
                if (r.StepType.Length > 0) row["StepType"] = r.StepType;
                Add("Story Drifts", row);
            }
        }
        if (modal.Count > 0)
        {
            m.SelectOutput(modal, Array.Empty<string>());
            foreach (var r in Safe(() => m.ModalRatios(), Array.Empty<CsiModeResult>()))
            {
                Add("Modal Participating Mass Ratios", new Dictionary<string, string>
                {
                    ["OutputCase"] = r.Case, ["StepNum"] = N(r.Mode), ["Period"] = N(r.Period),
                    ["UX"] = N(r.Ratios[0]), ["UY"] = N(r.Ratios[1]), ["UZ"] = N(r.Ratios[2]), ["RZ"] = N(r.Ratios[3]),
                });
            }
        }
        return snap;
    }

    private static T Safe<T>(Func<T> f, T fallback)
    {
        try { return f(); } catch (Exception) { return fallback; }
    }
}
