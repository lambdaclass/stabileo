using System;
using System.Collections.Generic;
using System.Linq;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Csi;

namespace Stabileo.Connect.Csi;

public static class CsiApplier
{
    /// <summary>Each frame takes its section, defined first when the program has none of that name, in kN and m.</summary>
    public static WriteResult Apply(ICsiModel api, CsiChanges changes, string program)
    {
        var result = new WriteResult();
        var units = api.Units();
        api.SetUnits(CsiExtractor.KnMC);
        try
        {
            api.Unlock();
            var props = new HashSet<string>(api.FrameProps());
            foreach (var c in changes.Sections)
            {
                var frame = Resolve(api, c.Frame, program);
                if (frame == null) { result.Report.Add(new WriteReportItem { Level = "skipped", Code = "csi.noFrame", At = c.Frame }); continue; }
                if (!props.Contains(c.Name))
                {
                    var material = c.Material ?? Safe(() => api.FramePropMaterial(api.FrameSection(frame)), "");
                    if (!Safe(() => api.DefineSection(c, material), false)) { result.Report.Add(new WriteReportItem { Level = "failed", Code = "csi.defineSection", At = c.Frame, Params = new() { ["section"] = c.Name } }); continue; }
                    props.Add(c.Name);
                }
                if (Safe(() => api.SetFrameSection(frame, c.Name), false)) { result.Applied++; result.Report.Add(WriteReportItem.Applied("csi.section", c.Frame)); }
                else result.Report.Add(new WriteReportItem { Level = "failed", Code = "csi.setSection", At = c.Frame, Params = new() { ["section"] = c.Name } });
            }
            Safe(() => { api.Refresh(); return true; }, false);
        }
        finally { Safe(() => { api.SetUnits(units); return true; }, false); }
        return result;
    }

    private static string? Resolve(ICsiModel api, string id, string program)
    {
        if (program != Programs.Etabs) return api.Frames().Contains(id) ? id : null;
        var at = id.LastIndexOf('@');
        return at <= 0 ? null : Safe(() => api.FrameByLabel(id[..at], id[(at + 1)..]), null);
    }

    private static T Safe<T>(Func<T> f, T fallback)
    {
        try { return f(); } catch (Exception) { return fallback; }
    }
}
