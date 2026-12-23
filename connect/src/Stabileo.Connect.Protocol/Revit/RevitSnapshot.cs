using System.Collections.Generic;

namespace Stabileo.Connect.Protocol.Revit
{
    public sealed class RevitSnapshot
    {
        public string Schema { get; set; } = "stabileo.revit";
        public int Version { get; set; } = 1;
        public string Revit { get; set; } = "";
        public SessionDocument Document { get; set; } = new SessionDocument();
        public List<RevitNode> Nodes { get; set; } = new List<RevitNode>();
        public List<RevitMember> Members { get; set; } = new List<RevitMember>();
        public List<RevitPanel> Panels { get; set; } = new List<RevitPanel>();
        public List<RevitSection> Sections { get; set; } = new List<RevitSection>();
        public List<RevitMaterial> Materials { get; set; } = new List<RevitMaterial>();
        public List<RevitSupport> Supports { get; set; } = new List<RevitSupport>();
        public List<RevitLoadCase> LoadCases { get; set; } = new List<RevitLoadCase>();
        public List<RevitLoad> Loads { get; set; } = new List<RevitLoad>();
        public List<RevitCombination> Combinations { get; set; } = new List<RevitCombination>();
    }

    public sealed class RevitNode
    {
        public string Id { get; set; } = "";
        public double[] At { get; set; } = new double[3];
    }

    public sealed class RevitPhysical
    {
        public string Id { get; set; } = "";
        public string Family { get; set; } = "";
        public string Type { get; set; } = "";
    }

    public sealed class RevitMember
    {
        public string Id { get; set; } = "";
        public string Role { get; set; } = "member";
        public double[] Start { get; set; } = new double[3];
        public double[] End { get; set; } = new double[3];
        public bool? Curved { get; set; }
        public double[] Ey { get; set; } = new double[3];
        public double[] Ez { get; set; } = new double[3];
        public double Rotation { get; set; }
        public string Section { get; set; } = "";
        public string Material { get; set; } = "";
        public bool[] ReleaseStart { get; set; } = new bool[6];
        public bool[] ReleaseEnd { get; set; } = new bool[6];
        public RevitPhysical? Physical { get; set; }
    }

    public sealed class RevitPanel
    {
        public string Id { get; set; } = "";
        public string Role { get; set; } = "panel";
        public List<double[]> Outline { get; set; } = new List<double[]>();
        public List<List<double[]>> Openings { get; set; } = new List<List<double[]>>();
        public double Thickness { get; set; }
        public string Material { get; set; } = "";
    }

    public sealed class RevitSection
    {
        public string Id { get; set; } = "";
        public string Family { get; set; } = "";
        public string Type { get; set; } = "";
        public string? Key { get; set; }
        public string? Shape { get; set; }
        public double? A { get; set; }
        public double? Iy { get; set; }
        public double? Iz { get; set; }
        public double? J { get; set; }
        public double? B { get; set; }
        public double? H { get; set; }
        public double? Tw { get; set; }
        public double? Tf { get; set; }
        public double? T { get; set; }
        public double? D { get; set; }
    }

    public sealed class RevitMaterial
    {
        public string Id { get; set; } = "";
        public string Name { get; set; } = "";
        public string Class { get; set; } = "";
        public double? E { get; set; }
        public double? Nu { get; set; }
        public double? Density { get; set; }
        public double? Fy { get; set; }
        public double? Fu { get; set; }
        public double? Fc { get; set; }
        public double? Alpha { get; set; }
    }

    public sealed class RevitSupport
    {
        public string Id { get; set; } = "";
        public string Kind { get; set; } = "point";
        public string? Host { get; set; }
        public double[]? At { get; set; }
        public List<double[]>? Line { get; set; }
        public string[] Dofs { get; set; } = { "released", "released", "released", "released", "released", "released" };
        public double[] Springs { get; set; } = new double[6];
        public string Orient { get; set; } = "project";
    }

    public sealed class RevitLoadCase
    {
        public string Id { get; set; } = "";
        public string Name { get; set; } = "";
        public int Number { get; set; }
        public string Nature { get; set; } = "";
        public string Category { get; set; } = "other";
    }

    public sealed class RevitPlane
    {
        public double[] Ex { get; set; } = new double[3];
        public double[] Ey { get; set; } = new double[3];
        public double[] Ez { get; set; } = new double[3];
    }

    public sealed class RevitLoad
    {
        public string Id { get; set; } = "";
        public string Case { get; set; } = "";
        public string Kind { get; set; } = "point";
        public string? Host { get; set; }
        public string Orient { get; set; } = "project";
        public RevitPlane? Plane { get; set; }
        public List<double[]> Points { get; set; } = new List<double[]>();
        public List<double[]> Forces { get; set; } = new List<double[]>();
        public List<double[]> Moments { get; set; } = new List<double[]>();
        public bool? Projected { get; set; }
        public List<double[]>? Outline { get; set; }
    }

    public sealed class RevitFactor
    {
        public string Of { get; set; } = "";
        public double Factor { get; set; }
    }

    public sealed class RevitCombination
    {
        public string Id { get; set; } = "";
        public string Name { get; set; } = "";
        public List<RevitFactor> Factors { get; set; } = new List<RevitFactor>();
    }

    public sealed class RevitChanges
    {
        public string Schema { get; set; } = "stabileo.revit-changes";
        public int Version { get; set; } = 1;
        public List<RevitMemberChange> Members { get; set; } = new List<RevitMemberChange>();
    }

    public sealed class RevitSectionChange
    {
        public string Name { get; set; } = "";
        public string? Catalogue { get; set; }
        public string? Family { get; set; }
    }

    public sealed class EndAction
    {
        public double[] F { get; set; } = new double[3];
        public double[] M { get; set; } = new double[3];
    }

    public sealed class RevitForces
    {
        public EndAction Start { get; set; } = new EndAction();
        public EndAction End { get; set; } = new EndAction();
        public string Combination { get; set; } = "";
    }

    public sealed class RevitMemberChange
    {
        public string Id { get; set; } = "";
        public RevitSectionChange? Section { get; set; }
        public RevitForces? Forces { get; set; }
    }
}
