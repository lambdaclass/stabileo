using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using IdeaRS.OpenModel;
using IdeaRS.OpenModel.Connection;
using IdeaRS.OpenModel.CrossSection;
using IdeaRS.OpenModel.Geometry3D;
using IdeaRS.OpenModel.Loading;
using IdeaRS.OpenModel.Material;
using IdeaRS.OpenModel.Model;
using IdeaRS.OpenModel.Result;
using Stabileo.Connect.Protocol;

namespace Stabileo.Connect.Idea;

public static class IdeaExporter
{
    private const double G = 9.80665;

    public static (OpenModel Model, OpenModelResult Results) Build(IdeaRequest r)
    {
        var model = new OpenModel
        {
            OriginSettings = new OriginSettings
            {
                ProjectName = r.Project, Author = "Stabileo", DateOfCreate = DateTime.UtcNow,
                CountryCode = Enum.TryParse<CountryCode>(r.Code, out var code) ? code : CountryCode.ECEN,
                CrossSectionConversionTable = CrossSectionConversionTable.NoUsed,
            },
        };
        var materials = new Dictionary<string, MatSteelEc2>();
        foreach (var m in r.Materials)
        {
            var mat = new MatSteelEc2
            {
                Id = materials.Count + 1, Name = m.Name, LoadFromLibrary = true,
                E = m.E * 1e6, Poisson = m.Nu, G = m.E * 1e6 / (2 * (1 + m.Nu)), UnitMass = m.Rho * 1000 / G,
                fy = (m.Fy ?? 355) * 1e6, fu = (m.Fu ?? 510) * 1e6,
            };
            materials[m.Id] = mat;
            model.AddObject(mat);
        }
        var sections = new Dictionary<string, CrossSectionParameter>();
        foreach (var s in r.Sections)
        {
            var css = new CrossSectionParameter { Id = sections.Count + 1, Name = s.Catalogue ?? s.Name, Material = new ReferenceElement(materials[s.Material]) };
            if (s.Catalogue != null)
            {
                css.CrossSectionType = CrossSectionType.UniqueName;
                css.Parameters.Add(new ParameterString { Name = "UniqueName", Value = s.Catalogue });
            }
            else if (s.B is double b && s.H is double h) CrossSectionFactory.FillRectangle(css, b, h);
            else throw new ConnectException(ErrorCodes.Protocol, $"section {s.Name} is neither a catalogue profile nor a rectangle");
            sections[s.Id] = css;
            model.AddObject(css);
        }
        var points = new Dictionary<string, Point3D>();
        foreach (var n in r.Nodes)
        {
            var p = new Point3D { Id = points.Count + 1, Name = n.Id, X = n.At[0], Y = n.At[1], Z = n.At[2] };
            points[n.Id] = p;
            model.AddObject(p);
        }
        var elements = new Dictionary<string, Element1D>();
        var members = new Dictionary<string, Member1D>();
        foreach (var m in r.Members)
        {
            var a = points[m.I]; var b = points[m.J];
            var ex = Unit(new[] { b.X - a.X, b.Y - a.Y, b.Z - a.Z });
            var segment = new LineSegment3D
            {
                Id = elements.Count + 1, StartPoint = new ReferenceElement(a), EndPoint = new ReferenceElement(b),
                LocalCoordinateSystem = new CoordSystemByVector { VecX = V(ex), VecY = V(m.Ey), VecZ = V(m.Ez) },
            };
            model.AddObject(segment);
            var poly = new PolyLine3D { Id = elements.Count + 1 };
            poly.Segments.Add(new ReferenceElement(segment));
            model.AddObject(poly);
            var element = new Element1D
            {
                Id = elements.Count + 1, Name = m.Name, Segment = new ReferenceElement(segment),
                CrossSectionBegin = new ReferenceElement(sections[m.Section]), CrossSectionEnd = new ReferenceElement(sections[m.Section]),
            };
            model.AddObject(element);
            var member = new Member1D { Id = members.Count + 1, Name = m.Name, Member1DType = Math.Abs(ex[2]) > 0.999 ? Member1DType.Column : Member1DType.Beam };
            member.Elements1D.Add(new ReferenceElement(element));
            model.AddObject(member);
            elements[m.Id] = element;
            members[m.Id] = member;
        }
        var cpId = 1;
        foreach (var node in r.Connections)
        {
            if (!points.TryGetValue(node, out var p)) continue;
            var at = r.Members.Where((m) => m.I == node || m.J == node).ToList();
            if (at.Count < 2) continue;
            var cp = new ConnectionPoint { Id = cpId++, Name = $"Node {node}", Node = new ReferenceElement(p) };
            foreach (var m in at) cp.ConnectedMembers.Add(new ConnectedMember { Id = members[m.Id].Id, MemberId = new ReferenceElement(members[m.Id]) });
            model.AddObject(cp);
        }
        var group = new LoadGroupEC { Id = 1, Name = "Stabileo", GroupType = LoadGroupType.Permanent, GammaQ = 1, Dzeta = 1, GammaGInf = 1, Psi0 = 1, Psi1 = 1, Psi2 = 1 };
        model.AddObject(group);
        var results = new OpenModelResult();
        var lcId = 1;
        foreach (var c in r.Combinations)
        {
            var lc = new LoadCase { Id = lcId++, Name = c.Name, LoadType = LoadCaseType.Permanent, Type = LoadCaseSubType.PermanentStandard, LoadGroup = new ReferenceElement(group) };
            model.AddObject(lc);
            var loading = new ResultOfLoading { Id = lc.Id, LoadingType = LoadingType.LoadCase };
            loading.Items.Add(new ResultOfLoadingItem { Coefficient = 1 });
            var onMembers = new ResultOnMembers { Loading = loading };
            foreach (var f in c.Forces)
            {
                if (!elements.TryGetValue(f.Member, out var element)) continue;
                var onMember = new ResultOnMember(new Member { Id = element.Id, MemberType = MemberType.Element1D }, ResultType.InternalForces) { LocalSystemType = ResultLocalSystemType.Local };
                onMember.Results.Add(Section(loading, 0, f.Start));
                onMember.Results.Add(Section(loading, 1, f.End));
                onMembers.Members.Add(onMember);
            }
            results.ResultOnMembers.Add(onMembers);
        }
        return (model, results);
    }

    private static ResultOnSection Section(ResultOfLoading loading, double position, double[] f)
    {
        var s = new ResultOnSection { AbsoluteRelative = AbsoluteRelative.Relative, Position = position };
        s.Results.Add(new ResultOfInternalForces { Loading = loading, N = f[0] * 1e3, Qy = f[1] * 1e3, Qz = f[2] * 1e3, Mx = f[3] * 1e3, My = f[4] * 1e3, Mz = f[5] * 1e3 });
        return s;
    }

    private static double[] Unit(double[] v)
    {
        var n = Math.Sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
        return new[] { v[0] / n, v[1] / n, v[2] / n };
    }

    private static Vector3D V(double[] v) => new() { X = v[0], Y = v[1], Z = v[2] };

    public static (string Model, string Results, string Container) Save(IdeaRequest r, string folder)
    {
        var (model, results) = Build(r);
        Directory.CreateDirectory(folder);
        var name = FileName(r.Project);
        var m = Path.Combine(folder, $"{name}.xml");
        var res = Path.Combine(folder, $"{name}.xmlR");
        model.SaveToXmlFile(m);
        results.SaveToXmlFile(res);
        var container = IdeaChecks.SaveContainer(model, results, Path.Combine(folder, $"{name}.iom"));
        return (m, res, container);
    }

    public static string FileName(string project) => string.Concat((string.IsNullOrWhiteSpace(project) ? "stabileo" : project).Select((c) => Path.GetInvalidFileNameChars().Contains(c) ? '_' : c));
}
