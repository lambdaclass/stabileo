using System;
using System.Collections.Generic;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Revit;
using Stabileo.Connect.Protocol.Tekla;
using Tekla.Structures;
using Tekla.Structures.Model;

namespace Stabileo.Connect.Tekla
{
    internal static class Applier
    {
        public static WriteResult Apply(Model model, TeklaChanges changes)
        {
            var result = new WriteResult();
            try
            {
                foreach (var change in changes.Parts)
                {
                    if (!Guid.TryParse(change.Id, out var guid) || !(model.SelectModelObject(new Identifier(guid)) is Part part)) { result.Report.Add(WriteReportItem.Skipped("noPart", change.Id)); continue; }
                    var touched = false;
                    if (change.Profile != null) touched |= SetProfile(part, change.Profile, result);
                    if (change.EndForces != null) touched |= SetForces(part, change.EndForces, result);
                    if (touched) result.Applied++;
                }
            }
            finally
            {
                if (result.Applied > 0) model.CommitChanges("Stabileo: changes from Stabileo");
            }
            return result;
        }

        private static bool SetProfile(Part part, string wanted, WriteResult result)
        {
            var old = part.Profile.ProfileString;
            foreach (var name in RevitNames.Spellings(wanted))
            {
                part.Profile.ProfileString = name;
                if (!part.Modify()) continue;
                var h = 0.0;
                if (part.GetReportProperty("PROFILE.HEIGHT", ref h) && h > 0)
                {
                    result.Report.Add(WriteReportItem.Applied("profile", part.Identifier.GUID.ToString()));
                    return true;
                }
            }
            part.Profile.ProfileString = old;
            part.Modify();
            result.Report.Add(new WriteReportItem { Level = "skipped", Code = "profileNotInCatalog", At = part.Identifier.GUID.ToString(), Params = new Dictionary<string, object> { ["name"] = wanted } });
            return false;
        }

        private static bool SetForces(Part part, TeklaEndForces f, WriteResult result)
        {
            var ok = part.SetUserProperty("shear1", f.Shear[0] * 1e3) & part.SetUserProperty("shear2", f.Shear[1] * 1e3)
                & part.SetUserProperty("axial1", f.Axial[0] * 1e3) & part.SetUserProperty("axial2", f.Axial[1] * 1e3)
                & part.SetUserProperty("moment1", f.Moment[0] * 1e6) & part.SetUserProperty("moment2", f.Moment[1] * 1e6);
            result.Report.Add(ok ? WriteReportItem.Applied("endForces", part.Identifier.GUID.ToString()) : WriteReportItem.Failed("endForces", part.Identifier.GUID.ToString()));
            return ok;
        }
    }
}
