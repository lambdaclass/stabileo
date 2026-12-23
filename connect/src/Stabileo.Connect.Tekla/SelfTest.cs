using System;
using System.Collections;
using System.IO;
using System.Linq;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Tekla;
using Tekla.Structures.Geometry3d;
using Tekla.Structures.Model;
using TeklaLoadGroup = Tekla.Structures.Model.LoadGroup;

namespace Stabileo.Connect.Tekla
{
    internal static class SelfTest
    {
        public static DiagnosticReport Run(string version)
        {
            var report = new DiagnosticReport { Program = Programs.Tekla, Version = version, Time = DateTime.UtcNow.ToString("o") };
            var model = TeklaSource.Connected();
            if (model == null) { report.Error = "Tekla Structures is not running with a model open"; return report; }
            var planes = model.GetWorkPlaneHandler();
            var made = new System.Collections.Generic.List<ModelObject>();
            try
            {
                planes.SetCurrentTransformationPlane(new TransformationPlane());
                var o = new TeklaObservations();
                var beam = new Beam(new Point(0, 0, 3000), new Point(6000, 0, 3000)) { Profile = { ProfileString = "IPE300" }, Material = { MaterialString = "S235JR" }, Name = "STABILEO SELF-TEST" };
                beam.Insert(); made.Add(beam);
                var column = new Beam(Beam.BeamTypeEnum.COLUMN) { StartPoint = new Point(10000, 0, 0), EndPoint = new Point(10000, 0, 3000), Profile = { ProfileString = "HEB200" }, Material = { MaterialString = "S235JR" } };
                column.Insert(); made.Add(column);
                var group = new TeklaLoadGroup { GroupName = "STABILEO SELF-TEST", GroupType = TeklaLoadGroup.LoadGroupType.EUROCODE_PERMANENT_LOAD };
                group.Insert(); made.Add(group);
                var point = new LoadPoint { Position = new Point(6000, 0, 3000), P = new Vector(0, 0, -10000), Group = group };
                point.Insert(); made.Add(point);
                var line = new LoadLine { Position1 = new Point(0, 0, 3000), Position2 = new Point(6000, 0, 3000), P1 = new Vector(0, 0, -5), P2 = new Vector(0, 0, -5), Group = group };
                line.Insert(); made.Add(line);

                var h = 0.0; var b = 0.0;
                beam.GetReportProperty("PROFILE.HEIGHT", ref h); beam.GetReportProperty("PROFILE.WIDTH", ref b);
                o.ProfileHeight = h / 1000; o.ProfileWidth = b / 1000;
                var cs = beam.GetCoordinateSystem();
                planes.SetCurrentTransformationPlane(new TransformationPlane(cs));
                beam.Select();
                var local = beam.GetSolid();
                o.BeamHeightAlongY = (local.MaximumPoint.Y - local.MinimumPoint.Y) / 1000;
                o.BeamWidthAlongZ = (local.MaximumPoint.Z - local.MinimumPoint.Z) / 1000;
                planes.SetCurrentTransformationPlane(new TransformationPlane());
                beam.Select();
                var solid = beam.GetSolid();
                var centre = new Point((solid.MinimumPoint.X + solid.MaximumPoint.X) / 2, (solid.MinimumPoint.Y + solid.MaximumPoint.Y) / 2, (solid.MinimumPoint.Z + solid.MaximumPoint.Z) / 2);
                var cl = beam.GetCenterLine(false);
                var a = (Point)cl[0]!; var z = (Point)cl[cl.Count - 1]!;
                var mid = new Point((a.X + z.X) / 2, (a.Y + z.Y) / 2, (a.Z + z.Z) / 2);
                o.CenterLineToSolidCentre = Distance.PointToPoint(centre, mid) / 1000;

                var snap = Extractor.Extract(model, version);
                o.BeamAxisY = snap.Parts.Single((p) => p.Id == beam.Identifier.GUID.ToString()).AxisY;
                o.ColumnAxisY = snap.Parts.Single((p) => p.Id == column.Identifier.GUID.ToString()).AxisY;
                o.PointLoadFz = snap.Loads.Single((l) => l.Id == point.Identifier.GUID.ToString()).Forces[0][2];
                o.LineLoadFz = snap.Loads.Single((l) => l.Id == line.Identifier.GUID.ToString()).Forces[0][2];
                report.Snapshot = Json.ToElement(snap);

                o.UdasWritten = beam.SetUserProperty("shear1", 12345.0);
                var back = 0.0;
                beam.GetUserProperty("shear1", ref back);
                o.UdaReadBack = back;
                var changed = Applier.Apply(model, new TeklaChanges { Parts = { new TeklaPartChange { Id = beam.Identifier.GUID.ToString(), Profile = "IPE 360" } } });
                beam.Select();
                var h2 = 0.0;
                beam.GetReportProperty("PROFILE.HEIGHT", ref h2);
                o.ChangedProfileHeight = changed.Applied == 1 ? h2 / 1000 : 0;
                report.Checks = Diagnostics.Tekla(o);
            }
            catch (Exception e) { report.Error = $"{e.GetType().Name}: {e.Message}"; }
            finally
            {
                planes.SetCurrentTransformationPlane(new TransformationPlane());
                foreach (var m in Enumerable.Reverse(made)) { try { m.Delete(); } catch (Exception) { } }
                model.CommitChanges("Stabileo self-test, removed");
            }
            return report;
        }

        public static string Save(DiagnosticReport report, string? path)
        {
            var target = path ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Stabileo", $"tekla-{report.Version}-selftest-{DateTime.Now:yyyyMMdd-HHmmss}.json");
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            File.WriteAllText(target, Json.Serialize(report));
            return target;
        }
    }
}
