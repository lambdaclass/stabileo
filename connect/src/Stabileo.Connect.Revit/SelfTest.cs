using System;
using System.IO;
using System.Linq;
using Autodesk.Revit.Attributes;
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Structure;
using Autodesk.Revit.UI;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Revit;

namespace Stabileo.Connect.Revit
{
    [Transaction(TransactionMode.Manual)]
    public sealed class SelfTestCommand : IExternalCommand
    {
        private static BoundaryConditions PointBc(Document doc, Reference at,
            TranslationRotationValue x, double kx, TranslationRotationValue y, double ky, TranslationRotationValue z, double kz,
            TranslationRotationValue rx, double krx, TranslationRotationValue ry, double kry, TranslationRotationValue rz, double krz)
        {
#if REVIT2027
            return BoundaryConditions.CreatePointBoundaryConditions(doc, at, x, kx, y, ky, z, kz, rx, krx, ry, kry, rz, krz);
#else
            return doc.Create.NewPointBoundaryConditions(at, x, kx, y, ky, z, kz, rx, krx, ry, kry, rz, krz);
#endif
        }

        public Result Execute(ExternalCommandData data, ref string message, ElementSet elements)
        {
            var app = data.Application.Application;
            var report = new DiagnosticReport { Program = Programs.Revit, Version = app.VersionNumber, Time = DateTime.UtcNow.ToString("o") };
            Document? doc = null;
            try
            {
                doc = app.NewProjectDocument(UnitSystem.Metric);
                var o = new RevitObservations();
                using (var t = new Transaction(doc, "Stabileo self-test"))
                {
                    t.Start();
                    XYZ P(double x, double y, double z) => new XYZ(Units.Out(x, UnitTypeId.Meters), Units.Out(y, UnitTypeId.Meters), Units.Out(z, UnitTypeId.Meters));
                    var beam0 = AnalyticalMember.Create(doc, Line.CreateBound(P(0, 0, 3), P(6, 0, 3)));
                    var beam90 = AnalyticalMember.Create(doc, Line.CreateBound(P(0, 5, 3), P(6, 5, 3)));
                    beam90.CrossSectionRotation = Math.PI / 2;
                    var col0 = AnalyticalMember.Create(doc, Line.CreateBound(P(10, 0, 0), P(10, 0, 3)));
                    var col90 = AnalyticalMember.Create(doc, Line.CreateBound(P(12, 0, 0), P(12, 0, 3)));
                    col90.CrossSectionRotation = Math.PI / 2;
                    beam0.SetReleaseType(true, ReleaseType.Pinned);
                    beam0.SetReleaseType(false, ReleaseType.Fixed);

                    var fixedBc = PointBc(doc, col0.GetReference(new AnalyticalModelSelector(AnalyticalCurveSelector.StartPoint)),
                        TranslationRotationValue.Fixed, 0, TranslationRotationValue.Fixed, 0, TranslationRotationValue.Fixed, 0,
                        TranslationRotationValue.Fixed, 0, TranslationRotationValue.Fixed, 0, TranslationRotationValue.Fixed, 0);
                    var pinnedBc = PointBc(doc, col90.GetReference(new AnalyticalModelSelector(AnalyticalCurveSelector.StartPoint)),
                        TranslationRotationValue.Fixed, 0, TranslationRotationValue.Fixed, 0, TranslationRotationValue.Fixed, 0,
                        TranslationRotationValue.Release, 0, TranslationRotationValue.Release, 0, TranslationRotationValue.Release, 0);
                    var spring = Units.Out(5000, UnitTypeId.KilonewtonsPerMeter);
                    var springBc = PointBc(doc, beam90.GetReference(new AnalyticalModelSelector(AnalyticalCurveSelector.StartPoint)),
                        TranslationRotationValue.Fixed, 0, TranslationRotationValue.Fixed, 0, TranslationRotationValue.Spring, spring,
                        TranslationRotationValue.Release, 0, TranslationRotationValue.Release, 0, TranslationRotationValue.Release, 0);

                    var nature = LoadNature.Create(doc, "Stabileo self-test");
                    var dead = LoadCase.Create(doc, "Stabileo dead", nature.Id, LoadCaseCategory.Dead);
                    var point = PointLoad.Create(doc, beam0.Id, AnalyticalElementSelector.EndOrTop, Units.ToInternal(new[] { 0.0, 0, -10 }, UnitTypeId.Kilonewtons), XYZ.Zero, null);
                    point.LoadCaseId = dead.Id;
                    var line = LineLoad.Create(doc, beam90.Id, 0, Units.ToInternal(new[] { 0.0, 0, -5 }, UnitTypeId.KilonewtonsPerMeter), XYZ.Zero, null);
                    line.LoadCaseId = dead.Id;
                    doc.Regenerate();

                    var snap = Extractor.Extract(doc, app.VersionNumber);
                    RevitMember M(AnalyticalMember m) => snap.Members.Single((x) => x.Id == m.UniqueId);
                    o.BeamEz0 = M(beam0).Ez; o.BeamEz90 = M(beam90).Ez; o.ColumnEz0 = M(col0).Ez; o.ColumnEz90 = M(col90).Ez;
                    o.PinnedStart = M(beam0).ReleaseStart; o.FixedEnd = M(beam0).ReleaseEnd;
                    int[] States(BoundaryConditions b) => new[]
                    {
                        BuiltInParameter.BOUNDARY_DIRECTION_X, BuiltInParameter.BOUNDARY_DIRECTION_Y, BuiltInParameter.BOUNDARY_DIRECTION_Z,
                        BuiltInParameter.BOUNDARY_DIRECTION_ROT_X, BuiltInParameter.BOUNDARY_DIRECTION_ROT_Y, BuiltInParameter.BOUNDARY_DIRECTION_ROT_Z,
                    }.Select((p) => b.get_Parameter(p)?.AsInteger() ?? -1).ToArray();
                    o.FixedStates = States(fixedBc); o.PinnedStates = States(pinnedBc); o.SpringStates = States(springBc);
                    o.SpringRead = snap.Supports.Single((s) => s.Id == springBc.UniqueId).Springs[2];
                    o.PointLoadFz = snap.Loads.Single((l) => l.Id == point.UniqueId).Forces[0][2];
                    o.LineLoadFz = snap.Loads.Single((l) => l.Id == line.UniqueId).Forces[0][2];
                    o.DeadCaseCategory = snap.LoadCases.Single((c) => c.Id == dead.UniqueId).Category;
                    report.Snapshot = Json.ToElement(snap);
                    t.RollBack();
                }
                report.Checks = Diagnostics.Revit(o);
            }
            catch (Exception e) { report.Error = $"{e.GetType().Name}: {e.Message}"; }
            finally { doc?.Close(false); }
            var folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Stabileo");
            Directory.CreateDirectory(folder);
            var path = Path.Combine(folder, $"revit-{report.Version}-selftest-{DateTime.Now:yyyyMMdd-HHmmss}.json");
            File.WriteAllText(path, Json.Serialize(report));
            TaskDialog.Show("Stabileo self-test", $"{report.Summary()}\n\nReport: {path}");
            return Result.Succeeded;
        }
    }
}
