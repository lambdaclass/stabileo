using IdeaRS.OpenModel;
using IdeaRS.OpenModel.Connection;
using IdeaRS.OpenModel.CrossSection;
using IdeaRS.OpenModel.Geometry3D;
using IdeaRS.OpenModel.Model;
using IdeaRS.OpenModel.Result;
using Stabileo.Connect.Idea;
using Stabileo.Connect.Protocol;
using Xunit;

namespace Stabileo.Connect.Tests;

public class IdeaTests
{
    public static IdeaRequest Portal() => new()
    {
        Project = "Portal", Code = "ECEN",
        Nodes = { new IdeaNode { Id = "1", At = new[] { 0.0, 0, 0 } }, new IdeaNode { Id = "2", At = new[] { 0.0, 0, 4 } }, new IdeaNode { Id = "3", At = new[] { 6.0, 0, 4 } }, new IdeaNode { Id = "4", At = new[] { 6.0, 0, 0 } } },
        Materials = { new IdeaMaterial { Id = "S355", Name = "S355", E = 210000, Nu = 0.3, Rho = 78.5, Fy = 355, Fu = 510 } },
        Sections = { new IdeaSection { Id = "HEB300", Name = "HEB 300", Catalogue = "HEB300", Material = "S355" }, new IdeaSection { Id = "IPE360", Name = "IPE 360", Catalogue = "IPE360", Material = "S355" }, new IdeaSection { Id = "R", Name = "300x500", Material = "S355", B = 0.3, H = 0.5 } },
        Members =
        {
            new IdeaMember { Id = "c1", Name = "C1", I = "1", J = "2", Section = "HEB300", Ey = new[] { 0.0, -1, 0 }, Ez = new[] { 1.0, 0, 0 } },
            new IdeaMember { Id = "b1", Name = "B1", I = "2", J = "3", Section = "IPE360", Ey = new[] { 0.0, 1, 0 }, Ez = new[] { 0.0, 0, 1 } },
            new IdeaMember { Id = "c2", Name = "C2", I = "4", J = "3", Section = "R", Ey = new[] { 0.0, -1, 0 }, Ez = new[] { 1.0, 0, 0 } },
        },
        Connections = { "2", "3", "1" },
        Combinations =
        {
            new IdeaCombination { Name = "ULS 1", Forces = { new IdeaForces { Member = "b1", Start = new[] { -12.0, 1, 40.5, 0, -55.25, 2 }, End = new[] { -12.0, 1, -38, 0, -60, 2 } }, new IdeaForces { Member = "c1", Start = new[] { -80.0, 0, 3, 0, 10, 0 }, End = new[] { -80.0, 0, 3, 0, -2, 0 } } } },
            new IdeaCombination { Name = "ULS 2", Forces = { new IdeaForces { Member = "b1", Start = new[] { 5.0, 0, 20, 0, -30, 0 }, End = new[] { 5.0, 0, -20, 0, -30, 0 } } } },
        },
    };

    [Fact]
    public void The_files_read_back_with_IDEAs_own_library_with_every_member_axis_connection_and_force()
    {
        var dir = Directory.CreateTempSubdirectory("stb-idea-").FullName;
        try
        {
            var (m, r) = IdeaExporter.Save(Portal(), dir);
            var model = OpenModel.LoadFromXmlFile(m);
            Assert.Equal(4, model.Point3D.Count);
            Assert.Equal(3, model.Member1D.Count);
            Assert.Equal(Member1DType.Column, model.Member1D[0].Member1DType);
            Assert.Equal(Member1DType.Beam, model.Member1D[1].Member1DType);
            var all = model.ConnectionPoint;
            Assert.Equal(2, all.Count);
            Assert.All(all, (c) => Assert.Equal(2, c.ConnectedMembers.Count));
            var css = model.CrossSection.OfType<CrossSectionParameter>().ToList();
            Assert.Equal(CrossSectionType.UniqueName, css[0].CrossSectionType);
            Assert.Equal("HEB300", css[0].Name);
            Assert.Equal(CrossSectionType.Rect, css[2].CrossSectionType);
            var beam = model.LineSegment3D[1].LocalCoordinateSystem as CoordSystemByVector;
            Assert.NotNull(beam);
            Assert.Equal(1, beam!.VecZ.Z, 9);
            Assert.Equal(1, beam.VecX.X, 9);
            var res = OpenModelResult.LoadFromXmlFile(r);
            Assert.Equal(2, res.ResultOnMembers.Count);
            var b1 = res.ResultOnMembers[0].Members.Single((x) => x.Member.Id == model.Element1D[1].Id);
            var s0 = (ResultOnSection)b1.Results[0];
            var s1 = (ResultOnSection)b1.Results[1];
            var start = (ResultOfInternalForces)s0.Results[0];
            var end = (ResultOfInternalForces)s1.Results[0];
            Assert.Equal(0, s0.Position);
            Assert.Equal(1, s1.Position);
            Assert.Equal(-12000, start.N, 6);
            Assert.Equal(40500, start.Qz, 6);
            Assert.Equal(-55250, start.My, 6);
            Assert.Equal(-38000, end.Qz, 6);
            Assert.Equal(model.LoadCase[0].Id, res.ResultOnMembers[0].Loading.Id);
            Assert.Equal("ULS 1", model.LoadCase[0].Name);
        }
        finally { Directory.Delete(dir, true); }
    }

    [Fact]
    public async Task Connect_offers_IDEA_as_a_session_that_takes_connections_and_writes_the_files()
    {
        var dir = Directory.CreateTempSubdirectory("stb-idea-").FullName;
        try
        {
            var a = new IdeaAdapter(dir, () => new DateTime(2026, 12, 21, 9, 0, 0), openFolder: false);
            var s = Assert.Single(a.Sessions());
            Assert.False(s.Can.Read);
            Assert.Equal(new[] { "connections" }, s.Can.Write);
            var r = await a.Write("export", Snapshot.Of("idea", Portal()), CancellationToken.None);
            Assert.Equal(3, r.Applied);
            Assert.True(File.Exists(Path.Combine(dir, "20261221-090000", "Portal.xml")));
            Assert.True(File.Exists(Path.Combine(dir, "20261221-090000", "Portal.xmlR")));
            await Assert.ThrowsAsync<ConnectException>(() => a.Read("export", CancellationToken.None));
            await Assert.ThrowsAsync<ConnectException>(() => a.Write("export", Snapshot.Of("revit", new { }), CancellationToken.None));
        }
        finally { Directory.Delete(dir, true); }
    }

    [Fact]
    public void A_section_that_is_neither_catalogue_nor_rectangle_is_refused_by_name()
    {
        var r = Portal();
        r.Sections.Add(new IdeaSection { Id = "X", Name = "odd", Material = "S355" });
        r.Members[0].Section = "X";
        var e = Assert.Throws<ConnectException>(() => IdeaExporter.Build(r));
        Assert.Contains("odd", e.Message);
    }
}
