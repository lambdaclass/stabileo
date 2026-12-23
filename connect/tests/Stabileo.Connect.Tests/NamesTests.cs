using Stabileo.Connect.Core;
using Stabileo.Connect.Protocol.Revit;
using Xunit;

namespace Stabileo.Connect.Tests;

public class NamesTests
{
    [Theory]
    [InlineData("OST_LoadCasesDead", "dead")]
    [InlineData("OST_LoadCasesLive", "live")]
    [InlineData("OST_LoadCasesRoofLive", "roofLive")]
    [InlineData("OST_LoadCasesSnow", "snow")]
    [InlineData("OST_LoadCasesWind", "wind")]
    [InlineData("OST_LoadCasesSeismic", "seismic")]
    [InlineData("OST_LoadCasesTemperature", "temperature")]
    [InlineData("OST_LoadCasesAccidental", "accidental")]
    [InlineData("OST_LoadCases", "other")]
    [InlineData("", "other")]
    public void Load_case_subcategories_map_to_the_web_app_categories(string builtIn, string category)
    {
        Assert.Equal(category, RevitNames.CaseCategory(builtIn));
    }

    [Theory]
    [InlineData(0, "fixed")]
    [InlineData(1, "released")]
    [InlineData(2, "spring")]
    [InlineData(7, "released")]
    public void Boundary_condition_states_read_as_the_web_app_names_them(int state, string dof)
    {
        Assert.Equal(dof, RevitNames.Dof(state));
    }

    [Theory]
    [InlineData("IPE360", "IPE 360", true)]
    [InlineData("HE300B", "HEB 300", true)]
    [InlineData("HEB300", "HEB 300", true)]
    [InlineData("HE300A", "HEB 300", false)]
    [InlineData("W12X26", "W12x26", true)]
    [InlineData("W12X26", "AISC W12x26", true)]
    [InlineData("UB305X165X40", "UKB 305x165x40", true)]
    [InlineData("IPE330", "IPE 360", false)]
    public void Family_types_are_matched_however_the_catalogue_spells_them(string revitType, string wanted, bool same)
    {
        Assert.Equal(same, RevitNames.SameSection(revitType, wanted));
    }

    [Fact]
    public void Roles_map_to_the_web_app_roles()
    {
        Assert.Equal("column", RevitNames.Role("StructuralRoleColumn"));
        Assert.Equal("member", RevitNames.Role("StructuralRoleMember"));
        Assert.Equal("other", RevitNames.Role("Unset"));
    }

    private sealed class FakeProcesses : IProcesses
    {
        public List<(int, string?)> Tekla { get; } = new();
        public HashSet<int> Dead { get; } = new();
        public List<string> Started { get; } = new();
        private int _next = 100;
        public IEnumerable<(int Id, string? FileVersion)> Running(string name) => name == "TeklaStructures" ? Tekla : Enumerable.Empty<(int, string?)>();
        public bool Alive(int id) => !Dead.Contains(id);
        public int Start(string exe) { Started.Add(Path.GetFileName(exe)); return ++_next; }
    }

    [Fact]
    public void Starts_the_bridge_for_each_Tekla_version_open_once_and_again_if_it_stopped()
    {
        var dir = Directory.CreateTempSubdirectory("stb-tekla-").FullName;
        try
        {
            foreach (var v in new[] { "2025", "2026" }) { Directory.CreateDirectory(Path.Combine(dir, v)); File.WriteAllText(Path.Combine(dir, v, $"Stabileo.Connect.Tekla{v}.exe"), ""); }
            var p = new FakeProcesses();
            var l = new TeklaLauncher(dir, p);
            Assert.Empty(l.Tick());
            p.Tekla.Add((1, "2026.0.4123.0"));
            p.Tekla.Add((2, "2026.0.4123.0"));
            p.Tekla.Add((3, "2025.0.1"));
            p.Tekla.Add((4, "2023.0.1"));
            Assert.Equal(new[] { "2026", "2025" }, l.Tick());
            Assert.Empty(l.Tick());
            p.Dead.Add(101);
            Assert.Equal(new[] { "2026" }, l.Tick());
            Assert.Equal(new[] { "Stabileo.Connect.Tekla2026.exe", "Stabileo.Connect.Tekla2025.exe", "Stabileo.Connect.Tekla2026.exe" }, p.Started);
        }
        finally { Directory.Delete(dir, true); }
    }

    [Theory]
    [InlineData("2026.0.4123.0", "2026")]
    [InlineData("2024.1", "2024")]
    [InlineData("2023.0", null)]
    [InlineData(null, null)]
    public void Reads_the_Tekla_major_version(string? file, string? major)
    {
        Assert.Equal(major, TeklaLauncher.Major(file));
    }
}
