using System.Collections.Generic;
using System.Linq;
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Structure;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Revit;

namespace Stabileo.Connect.Revit
{
    internal static class Applier
    {
        public static WriteResult Apply(Document doc, RevitChanges changes)
        {
            var result = new WriteResult();
            var symbols = new FilteredElementCollector(doc).OfClass(typeof(FamilySymbol)).Cast<FamilySymbol>()
                .Where((s) => s.Category != null && (s.Category.Id.Value == (long)BuiltInCategory.OST_StructuralFraming || s.Category.Id.Value == (long)BuiltInCategory.OST_StructuralColumns))
                .ToList();
            var association = AnalyticalToPhysicalAssociationManager.GetAnalyticalToPhysicalAssociationManager(doc);
            using (var t = new Transaction(doc, "Stabileo: changes from Stabileo"))
            {
                t.Start();
                foreach (var change in changes.Members)
                {
                    if (!(doc.GetElement(change.Id) is AnalyticalMember m)) { result.Report.Add(WriteReportItem.Skipped("noMember", change.Id)); continue; }
                    var touched = false;
                    if (change.Section != null) touched |= SetSection(doc, m, change.Section, symbols, association, result);
                    if (change.Forces != null) touched |= SetForces(m, change.Forces, result);
                    if (touched) result.Applied++;
                }
                if (result.Applied > 0) t.Commit(); else t.RollBack();
            }
            return result;
        }

        private static bool SetSection(Document doc, AnalyticalMember m, RevitSectionChange want, List<FamilySymbol> symbols, AnalyticalToPhysicalAssociationManager? association, WriteResult result)
        {
            var physicalId = association?.GetAssociatedElementId(m.Id);
            var physical = physicalId != null && physicalId != ElementId.InvalidElementId ? doc.GetElement(physicalId) as FamilyInstance : null;
            var category = physical?.Symbol.Category?.Id;
            var candidates = symbols.Where((s) => RevitNames.SameSection(s.Name, want.Name) || (want.Catalogue != null && RevitNames.SameSection(s.Name, want.Catalogue))).ToList();
            var pick = candidates.FirstOrDefault((s) => category != null && s.Category.Id == category && s.FamilyName == physical!.Symbol.FamilyName)
                ?? candidates.FirstOrDefault((s) => category != null && s.Category.Id == category)
                ?? candidates.FirstOrDefault();
            if (pick == null)
            {
                result.Report.Add(new WriteReportItem { Level = "skipped", Code = "typeNotLoaded", At = m.UniqueId, Params = new Dictionary<string, object> { ["name"] = want.Name } });
                return false;
            }
            if (!pick.IsActive) pick.Activate();
            if (m.IsValidSectionTypeId(pick.Id)) m.SectionTypeId = pick.Id;
            if (physical != null && physical.Symbol.Id != pick.Id && physical.Symbol.Category.Id == pick.Category.Id) physical.ChangeTypeId(pick.Id);
            result.Report.Add(WriteReportItem.Applied("section", m.UniqueId));
            return true;
        }

        private static bool SetForces(AnalyticalMember m, RevitForces f, WriteResult result)
        {
            m.SetMemberForces(new MemberForces(true, Units.ToInternal(f.Start.F, UnitTypeId.Kilonewtons), Units.ToInternal(f.Start.M, UnitTypeId.KilonewtonMeters)));
            m.SetMemberForces(new MemberForces(false, Units.ToInternal(f.End.F, UnitTypeId.Kilonewtons), Units.ToInternal(f.End.M, UnitTypeId.KilonewtonMeters)));
            result.Report.Add(WriteReportItem.Applied("forces", m.UniqueId));
            return true;
        }
    }
}
