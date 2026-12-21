using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using Stabileo.Connect.Protocol.Tekla;
using Tekla.Structures.Geometry3d;
using Tekla.Structures.Model;
using TeklaLoadGroup = Tekla.Structures.Model.LoadGroup;

namespace Stabileo.Connect.Tekla
{
    internal static class Extractor
    {
        private static readonly string[] Area = { "PROFILE.CROSS_SECTION_AREA" };
        private static readonly string[] Iy = { "PROFILE.MOMENT_OF_INERTIA_Y", "PROFILE.IY" };
        private static readonly string[] Iz = { "PROFILE.MOMENT_OF_INERTIA_Z", "PROFILE.IZ" };
        private static readonly string[] It = { "PROFILE.TORSIONAL_CONSTANT", "PROFILE.IT" };
        private static readonly string[] Height = { "PROFILE.HEIGHT" };
        private static readonly string[] Width = { "PROFILE.WIDTH" };
        private static readonly string[] Web = { "PROFILE.WEB_THICKNESS" };
        private static readonly string[] Flange = { "PROFILE.FLANGE_THICKNESS", "PROFILE.FLANGE_THICKNESS_1" };
        private static readonly string[] Plate = { "PROFILE.PLATE_THICKNESS", "PROFILE.WALL_THICKNESS" };
        private static readonly string[] Diameter = { "PROFILE.DIAMETER" };

        public static double[] M(Point p) => new[] { p.X / 1000, p.Y / 1000, p.Z / 1000 };

        private static double[] Unit(Vector v)
        {
            var n = Math.Sqrt(v.X * v.X + v.Y * v.Y + v.Z * v.Z);
            return n > 0 ? new[] { v.X / n, v.Y / n, v.Z / n } : new double[3];
        }

        private static double? Report(ModelObject o, string[] names, double scale)
        {
            foreach (var n in names)
            {
                var v = 0.0;
                if (o.GetReportProperty(n, ref v) && v > 0) return v * scale;
            }
            return null;
        }

        private static string Report(ModelObject o, string name)
        {
            var v = "";
            return o.GetReportProperty(name, ref v) ? v : "";
        }

        public static TeklaSnapshot Extract(Model model, string version)
        {
            model.GetWorkPlaneHandler().SetCurrentTransformationPlane(new TransformationPlane());
            var info = model.GetInfo();
            var snap = new TeklaSnapshot { Tekla = version, Model = new TeklaModelInfo { Name = info.ModelName, Path = info.ModelPath } };
            var materials = new HashSet<string>();
            var selector = model.GetModelObjectSelector();

            foreach (var o in All(selector, ModelObject.ModelObjectEnum.BEAM).Concat(All(selector, ModelObject.ModelObjectEnum.POLYBEAM)))
            {
                if (!(o is Part part)) continue;
                var line = part.GetCenterLine(false);
                if (line == null || line.Count < 2) continue;
                var cs = part.GetCoordinateSystem();
                var kind = part is PolyBeam ? "polybeam" : Kind(((Beam)part).Type);
                var p = new TeklaPart
                {
                    Id = part.Identifier.GUID.ToString(),
                    Kind = kind,
                    Name = part.Name ?? "",
                    Profile = part.Profile.ProfileString,
                    Material = part.Material.MaterialString,
                    MaterialType = Report(part, "MATERIAL_TYPE"),
                    Start = M((Point)line[0]!),
                    End = M((Point)line[line.Count - 1]!),
                    AxisY = Unit(cs.AxisY),
                    ProfileType = Report(part, "PROFILE_TYPE"),
                    Props = new TeklaProfileProps
                    {
                        A = Report(part, Area, 1e-6), Iy = Report(part, Iy, 1e-12), Iz = Report(part, Iz, 1e-12), J = Report(part, It, 1e-12),
                        H = Report(part, Height, 1e-3), B = Report(part, Width, 1e-3), Tw = Report(part, Web, 1e-3), Tf = Report(part, Flange, 1e-3),
                        T = Report(part, Plate, 1e-3), D = Report(part, Diameter, 1e-3),
                    },
                };
                snap.Parts.Add(p);
                if (materials.Add(p.Material)) snap.Materials.Add(new TeklaMaterial { Name = p.Material, Type = p.MaterialType });
            }

            foreach (var o in All(selector, ModelObject.ModelObjectEnum.CONTOURPLATE))
            {
                if (!(o is ContourPlate plate)) continue;
                var thickness = Report(plate, Plate, 1e-3) ?? 0;
                snap.Plates.Add(new TeklaPlate
                {
                    Id = plate.Identifier.GUID.ToString(), Profile = plate.Profile.ProfileString, Material = plate.Material.MaterialString, Thickness = thickness,
                    Outline = plate.Contour.ContourPoints.Cast<ContourPoint>().Select((c) => M(c)).ToList(),
                });
            }

            foreach (var o in All(selector, ModelObject.ModelObjectEnum.LOAD_GROUP))
            {
                if (o is TeklaLoadGroup g) snap.LoadGroups.Add(new Protocol.Tekla.TeklaLoadGroup { Id = g.Identifier.ID.ToString(), Name = g.GroupName, Type = g.GroupType.ToString() });
            }

            foreach (var o in All(selector, ModelObject.ModelObjectEnum.LOAD_POINT).Concat(All(selector, ModelObject.ModelObjectEnum.LOAD_LINE))
                .Concat(All(selector, ModelObject.ModelObjectEnum.LOAD_AREA)).Concat(All(selector, ModelObject.ModelObjectEnum.LOAD_UNIFORM)))
            {
                if (o is Load l) snap.Loads.Add(LoadOf(l, model));
            }
            return snap;
        }

        private static IEnumerable<ModelObject> All(ModelObjectSelector selector, ModelObject.ModelObjectEnum kind)
        {
            var e = selector.GetAllObjectsWithType(kind);
            while (e.MoveNext()) if (e.Current != null) yield return e.Current;
        }

        private static string Kind(Beam.BeamTypeEnum t)
        {
            switch (t)
            {
                case Beam.BeamTypeEnum.BEAM: return "beam";
                case Beam.BeamTypeEnum.COLUMN: return "column";
                case Beam.BeamTypeEnum.PANEL: return "panel";
                case Beam.BeamTypeEnum.STRIP_FOOTING:
                case Beam.BeamTypeEnum.PAD_FOOTING: return "footing";
                default: return "other";
            }
        }

        private static double[] Global(Vector v, CoordinateSystem cs, double scale)
        {
            var z = cs.AxisX.Cross(cs.AxisY);
            var x = Unit(cs.AxisX); var y = Unit(cs.AxisY); var zz = Unit(z);
            return new[]
            {
                (v.X * x[0] + v.Y * y[0] + v.Z * zz[0]) * scale,
                (v.X * x[1] + v.Y * y[1] + v.Z * zz[1]) * scale,
                (v.X * x[2] + v.Y * y[2] + v.Z * zz[2]) * scale,
            };
        }

        private static TeklaLoad LoadOf(Load l, Model model)
        {
            var cs = l.GetCoordinateSystem();
            var load = new TeklaLoad { Id = l.Identifier.GUID.ToString(), Group = l.Group?.Identifier.ID.ToString() ?? "" };
            if (l.FatherId != null && l.FatherId.ID > 0 && model.SelectModelObject(l.FatherId) is Part father) load.Part = father.Identifier.GUID.ToString();
            switch (l)
            {
                case LoadPoint p:
                    load.Kind = "point";
                    load.Points.Add(M(p.Position));
                    load.Forces.Add(Global(p.P, cs, 1e-3));
                    load.Moments.Add(Global(p.Moment, cs, 1e-6));
                    break;
                case LoadLine ln:
                    load.Kind = "line";
                    load.Points.Add(M(ln.Position1));
                    load.Points.Add(M(ln.Position2));
                    load.Forces.Add(Global(ln.P1, cs, 1));
                    load.Forces.Add(Global(ln.P2, cs, 1));
                    load.Moments.Add(new double[3]);
                    load.Moments.Add(new double[3]);
                    break;
                case LoadArea a:
                    load.Kind = "area";
                    load.Points.Add(M(a.Position1));
                    load.Points.Add(M(a.Position2));
                    load.Points.Add(M(a.Position3));
                    if (a.LoadForm == LoadArea.AreaLoadFormEnum.LOAD_FORM_AREA_PARALLELOGRAM)
                        load.Points.Add(M(new Point(a.Position1.X + a.Position3.X - a.Position2.X, a.Position1.Y + a.Position3.Y - a.Position2.Y, a.Position1.Z + a.Position3.Z - a.Position2.Z)));
                    load.Forces.Add(Global(a.P1, cs, 1e3));
                    load.Forces.Add(Global(a.P2, cs, 1e3));
                    load.Forces.Add(Global(a.P3, cs, 1e3));
                    load.Moments.Add(new double[3]);
                    break;
                case LoadUniform u:
                    load.Kind = "uniform";
                    foreach (Point p in u.Polygon.Points) load.Points.Add(M(p));
                    load.Forces.Add(Global(u.P1, cs, 1e3));
                    load.Moments.Add(new double[3]);
                    break;
            }
            return load;
        }
    }
}
