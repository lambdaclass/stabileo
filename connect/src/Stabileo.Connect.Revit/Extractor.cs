using System;
using System.Collections.Generic;
using System.Linq;
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Structure;
using Autodesk.Revit.DB.Structure.StructuralSections;
using Stabileo.Connect.Protocol;
using Stabileo.Connect.Protocol.Revit;

namespace Stabileo.Connect.Revit
{
    internal static class Extractor
    {
        private static readonly BuiltInParameter[] Directions =
        {
            BuiltInParameter.BOUNDARY_DIRECTION_X, BuiltInParameter.BOUNDARY_DIRECTION_Y, BuiltInParameter.BOUNDARY_DIRECTION_Z,
            BuiltInParameter.BOUNDARY_DIRECTION_ROT_X, BuiltInParameter.BOUNDARY_DIRECTION_ROT_Y, BuiltInParameter.BOUNDARY_DIRECTION_ROT_Z,
        };

        private static readonly BuiltInParameter[] PointSprings =
        {
            BuiltInParameter.BOUNDARY_RESTRAINT_X, BuiltInParameter.BOUNDARY_RESTRAINT_Y, BuiltInParameter.BOUNDARY_RESTRAINT_Z,
            BuiltInParameter.BOUNDARY_RESTRAINT_ROT_X, BuiltInParameter.BOUNDARY_RESTRAINT_ROT_Y, BuiltInParameter.BOUNDARY_RESTRAINT_ROT_Z,
        };

        public static RevitSnapshot Extract(Document doc, string revitVersion)
        {
            var snap = new RevitSnapshot
            {
                Revit = revitVersion,
                Document = new SessionDocument { Title = doc.Title, Path = doc.PathName ?? "" },
            };
            var sections = new Dictionary<ElementId, RevitSection>();
            var materials = new Dictionary<ElementId, RevitMaterial>();
            var association = AnalyticalToPhysicalAssociationManager.GetAnalyticalToPhysicalAssociationManager(doc);

            foreach (var e in new FilteredElementCollector(doc).OfCategory(BuiltInCategory.OST_AnalyticalNodes).WhereElementIsNotElementType())
            {
                var at = e is ReferencePoint rp ? rp.Position : (e.Location as LocationPoint)?.Point;
                if (at != null) snap.Nodes.Add(new RevitNode { Id = e.UniqueId, At = Units.Point(at) });
            }

            foreach (var m in new FilteredElementCollector(doc).OfClass(typeof(AnalyticalMember)).Cast<AnalyticalMember>())
            {
                var curve = m.GetCurve();
                if (curve == null) continue;
                var t = m.GetTransform();
                var member = new RevitMember
                {
                    Id = m.UniqueId,
                    Role = RevitNames.Role(m.StructuralRole.ToString()),
                    Start = Units.Point(curve.GetEndPoint(0)),
                    End = Units.Point(curve.GetEndPoint(1)),
                    Curved = curve is Line ? (bool?)null : true,
                    Ey = Units.Vector(t.BasisY),
                    Ez = Units.Vector(t.BasisZ),
                    Rotation = m.CrossSectionRotation,
                    Section = Section(doc, m.SectionTypeId, sections),
                    Material = Material(doc, m.MaterialId, materials),
                    ReleaseStart = Release(m, true),
                    ReleaseEnd = Release(m, false),
                };
                var physicalId = association?.GetAssociatedElementId(m.Id);
                if (physicalId != null && physicalId != ElementId.InvalidElementId && doc.GetElement(physicalId) is FamilyInstance fi)
                    member.Physical = new RevitPhysical { Id = fi.UniqueId, Family = fi.Symbol.FamilyName, Type = fi.Symbol.Name };
                snap.Members.Add(member);
            }

            foreach (var p in new FilteredElementCollector(doc).OfClass(typeof(AnalyticalPanel)).Cast<AnalyticalPanel>())
            {
                var loop = p.GetOuterContour();
                snap.Panels.Add(new RevitPanel
                {
                    Id = p.UniqueId,
                    Role = p.StructuralRole == AnalyticalStructuralRole.StructuralRoleWall ? "wall" : p.StructuralRole == AnalyticalStructuralRole.StructuralRoleFloor ? "floor" : "panel",
                    Outline = loop == null ? new List<double[]>() : loop.Select((c) => Units.Point(c.GetEndPoint(0))).ToList(),
                    Thickness = Units.In(p.Thickness, UnitTypeId.Meters),
                    Material = Material(doc, p.MaterialId, materials),
                });
            }

            foreach (var b in new FilteredElementCollector(doc).OfClass(typeof(BoundaryConditions)).Cast<BoundaryConditions>()) snap.Supports.Add(Support(doc, b));

            foreach (var c in new FilteredElementCollector(doc).OfClass(typeof(LoadCase)).Cast<LoadCase>())
            {
                var sub = doc.Settings.Categories.Cast<Category>().SelectMany((x) => x.SubCategories.Cast<Category>().Prepend(x)).FirstOrDefault((x) => x.Id == c.SubcategoryId);
                var nature = doc.GetElement(c.NatureId) as LoadNature;
                snap.LoadCases.Add(new RevitLoadCase
                {
                    Id = c.UniqueId, Name = c.Name, Number = c.Number, Nature = nature?.Name ?? "",
                    Category = RevitNames.CaseCategory(sub == null ? "" : ((BuiltInCategory)sub.Id.Value).ToString()),
                });
            }

            foreach (var l in new FilteredElementCollector(doc).OfClass(typeof(LoadBase)).Cast<LoadBase>())
            {
                var load = Load(doc, l);
                if (load != null) snap.Loads.Add(load);
            }

            foreach (var c in new FilteredElementCollector(doc).OfClass(typeof(LoadCombination)).Cast<LoadCombination>())
            {
                var combo = new RevitCombination { Id = c.UniqueId, Name = c.Name };
                foreach (var part in c.GetComponents())
                {
                    var of = doc.GetElement(part.LoadCaseOrCombinationId);
                    if (of != null) combo.Factors.Add(new RevitFactor { Of = of.UniqueId, Factor = part.Factor });
                }
                snap.Combinations.Add(combo);
            }

            snap.Sections.AddRange(sections.Values);
            snap.Materials.AddRange(materials.Values);
            return snap;
        }

        private static bool[] Release(AnalyticalMember m, bool start)
        {
            var c = m.GetReleaseConditions()?.FirstOrDefault((x) => x.Start == start);
            return c == null ? new bool[6] : new[] { c.Fx, c.Fy, c.Fz, c.Mx, c.My, c.Mz };
        }

        private static string Section(Document doc, ElementId id, Dictionary<ElementId, RevitSection> seen)
        {
            if (!(doc.GetElement(id) is FamilySymbol sym)) return "";
            if (seen.TryGetValue(id, out var known)) return known.Id;
            var s = new RevitSection { Id = sym.UniqueId, Family = sym.FamilyName, Type = sym.Name };
            var key = sym.get_Parameter(BuiltInParameter.STRUCTURAL_SECTION_NAME_KEY)?.AsString();
            if (!string.IsNullOrWhiteSpace(key)) s.Key = key;
            var ss = sym.GetStructuralSection();
            if (ss != null)
            {
                s.Shape = ss.StructuralSectionShape.ToString();
                s.A = Positive(Units.In(ss.SectionArea, UnitTypeId.SquareMeters));
                s.Iy = Positive(Units.In(ss.MomentOfInertiaStrongAxis, UnitTypeId.MetersToTheFourthPower));
                s.Iz = Positive(Units.In(ss.MomentOfInertiaWeakAxis, UnitTypeId.MetersToTheFourthPower));
                s.J = Positive(Units.In(ss.TorsionalMomentOfInertia, UnitTypeId.MetersToTheFourthPower));
                if (ss is StructuralSectionRectangular r) { s.H = Positive(Units.In(r.Height, UnitTypeId.Meters)); s.B = Positive(Units.In(r.Width, UnitTypeId.Meters)); }
                if (ss is StructuralSectionHotRolled hr) { s.Tw = Positive(Units.In(hr.WebThickness, UnitTypeId.Meters)); s.Tf = Positive(Units.In(hr.FlangeThickness, UnitTypeId.Meters)); }
                if (ss is StructuralSectionRound rd) s.D = Positive(Units.In(rd.Diameter, UnitTypeId.Meters));
                if (ss is StructuralSectionGeneralR gr) s.T = Positive(Units.In(gr.WallNominalThickness, UnitTypeId.Meters));
                if (ss is StructuralSectionGeneralH gh) s.T = Positive(Units.In(gh.WallNominalThickness, UnitTypeId.Meters));
            }
            seen[id] = s;
            return s.Id;
        }

        private static double? Positive(double v) => v > 0 && !double.IsNaN(v) ? v : (double?)null;

        private static string Material(Document doc, ElementId id, Dictionary<ElementId, RevitMaterial> seen)
        {
            if (!(doc.GetElement(id) is Material mat)) return "";
            if (seen.TryGetValue(id, out var known)) return known.Id;
            var m = new RevitMaterial { Id = mat.UniqueId, Name = mat.Name, Class = "Generic" };
            if (doc.GetElement(mat.StructuralAssetId) is PropertySetElement pse)
            {
                var a = pse.GetStructuralAsset();
                m.Class = a.StructuralAssetClass.ToString();
                m.E = Positive(Units.In(a.YoungModulus.X, UnitTypeId.Megapascals));
                m.Nu = Positive(a.PoissonRatio.X);
                var density = Units.In(a.Density, UnitTypeId.KilogramsPerCubicMeter);
                m.Density = Positive(density * 9.80665 / 1000);
                m.Fy = Positive(Units.In(a.MinimumYieldStress, UnitTypeId.Megapascals));
                m.Fu = Positive(Units.In(a.MinimumTensileStrength, UnitTypeId.Megapascals));
                m.Fc = Positive(Units.In(a.ConcreteCompression, UnitTypeId.Megapascals));
                m.Alpha = Positive(Units.In(a.ThermalExpansionCoefficient.X, UnitTypeId.InverseDegreesCelsius));
            }
            seen[id] = m;
            return m.Id;
        }

        private static RevitSupport Support(Document doc, BoundaryConditions b)
        {
            var kind = b.GetBoundaryConditionsType();
            var s = new RevitSupport
            {
                Id = b.UniqueId,
                Kind = kind == BoundaryConditionsType.Point ? "point" : kind == BoundaryConditionsType.Line ? "line" : "area",
                Host = doc.GetElement(b.HostElementId)?.UniqueId,
                Orient = b.GetOrientTo() == BoundaryConditionsOrientTo.HostLocalCoordinateSystem ? "host" : "project",
            };
            if (kind == BoundaryConditionsType.Point) s.At = Units.Point(b.Point);
            if (kind == BoundaryConditionsType.Line && b.GetCurve() is Curve c) s.Line = new List<double[]> { Units.Point(c.GetEndPoint(0)), Units.Point(c.GetEndPoint(1)) };
            for (var k = 0; k < 6; k++)
            {
                var state = b.get_Parameter(Directions[k])?.AsInteger() ?? 1;
                s.Dofs[k] = RevitNames.Dof(state);
                if (s.Dofs[k] == "spring" && kind == BoundaryConditionsType.Point)
                {
                    var raw = b.get_Parameter(PointSprings[k])?.AsDouble() ?? 0;
                    s.Springs[k] = k < 3 ? Units.In(raw, UnitTypeId.KilonewtonsPerMeter) : Units.In(raw, UnitTypeId.KilonewtonMetersPerDegree) * 180 / Math.PI;
                }
            }
            return s;
        }

        private static RevitLoad? Load(Document doc, LoadBase l)
        {
            var load = new RevitLoad
            {
                Id = l.UniqueId,
                Case = doc.GetElement(l.LoadCaseId)?.UniqueId ?? "",
                Host = l.IsHosted ? doc.GetElement(l.HostElementId)?.UniqueId : null,
                Orient = l.OrientTo == LoadOrientTo.HostLocalCoordinateSystem ? "host" : l.OrientTo == LoadOrientTo.WorkPlane ? "workplane" : "project",
            };
            if (load.Orient == "workplane" && doc.GetElement(l.WorkPlaneId) is SketchPlane sp)
            {
                var plane = sp.GetPlane();
                load.Plane = new RevitPlane { Ex = Units.Vector(plane.XVec), Ey = Units.Vector(plane.YVec), Ez = Units.Vector(plane.Normal) };
            }
            switch (l)
            {
                case PointLoad p:
                    load.Kind = "point";
                    load.Points.Add(Units.Point(p.Point));
                    load.Forces.Add(Units.Scaled(p.ForceVector, UnitTypeId.Kilonewtons));
                    load.Moments.Add(Units.Scaled(p.MomentVector, UnitTypeId.KilonewtonMeters));
                    return load;
                case LineLoad ln:
                    load.Kind = "line";
                    load.Projected = ln.IsProjected ? true : (bool?)null;
                    load.Points.Add(Units.Point(ln.StartPoint));
                    load.Points.Add(Units.Point(ln.EndPoint));
                    load.Forces.Add(Units.Scaled(ln.ForceVector1, UnitTypeId.KilonewtonsPerMeter));
                    load.Forces.Add(Units.Scaled(ln.ForceVector2, UnitTypeId.KilonewtonsPerMeter));
                    load.Moments.Add(Units.Scaled(ln.MomentVector1, UnitTypeId.KilonewtonMetersPerMeter));
                    load.Moments.Add(Units.Scaled(ln.MomentVector2, UnitTypeId.KilonewtonMetersPerMeter));
                    return load;
                case AreaLoad a:
                    load.Kind = "area";
                    load.Projected = a.IsProjected ? true : (bool?)null;
                    for (var k = 0; k < a.NumRefPoints; k++) load.Points.Add(Units.Point(a.GetRefPoint(k)));
                    load.Forces.Add(Units.Scaled(a.ForceVector1, UnitTypeId.KilonewtonsPerSquareMeter));
                    load.Moments.Add(new double[3]);
                    load.Outline = a.GetLoops().FirstOrDefault()?.Select((c) => Units.Point(c.GetEndPoint(0))).ToList();
                    return load;
            }
            return null;
        }
    }
}
