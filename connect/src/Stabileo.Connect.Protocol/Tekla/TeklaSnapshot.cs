using System.Collections.Generic;

namespace Stabileo.Connect.Protocol.Tekla
{
    public sealed class TeklaSnapshot
    {
        public string Schema { get; set; } = "stabileo.tekla";
        public int Version { get; set; } = 1;
        public string Tekla { get; set; } = "";
        public TeklaModelInfo Model { get; set; } = new TeklaModelInfo();
        public List<TeklaPart> Parts { get; set; } = new List<TeklaPart>();
        public List<TeklaPlate> Plates { get; set; } = new List<TeklaPlate>();
        public List<TeklaMaterial> Materials { get; set; } = new List<TeklaMaterial>();
        public TeklaAnalysis? Analysis { get; set; }
        public List<TeklaLoadGroup> LoadGroups { get; set; } = new List<TeklaLoadGroup>();
        public List<TeklaLoad> Loads { get; set; } = new List<TeklaLoad>();
    }

    public sealed class TeklaModelInfo
    {
        public string Name { get; set; } = "";
        public string Path { get; set; } = "";
    }

    public sealed class TeklaProfileProps
    {
        public double? A { get; set; }
        public double? Iy { get; set; }
        public double? Iz { get; set; }
        public double? J { get; set; }
        public double? H { get; set; }
        public double? B { get; set; }
        public double? Tw { get; set; }
        public double? Tf { get; set; }
        public double? T { get; set; }
        public double? D { get; set; }
    }

    public sealed class TeklaPart
    {
        public string Id { get; set; } = "";
        public string Kind { get; set; } = "beam";
        public string Name { get; set; } = "";
        public string Profile { get; set; } = "";
        public string Material { get; set; } = "";
        public string MaterialType { get; set; } = "";
        public double[] Start { get; set; } = new double[3];
        public double[] End { get; set; } = new double[3];
        public double[] AxisY { get; set; } = new double[3];
        public string? ProfileType { get; set; }
        public TeklaProfileProps? Props { get; set; }
    }

    public sealed class TeklaPlate
    {
        public string Id { get; set; } = "";
        public string Profile { get; set; } = "";
        public string Material { get; set; } = "";
        public List<double[]> Outline { get; set; } = new List<double[]>();
        public double Thickness { get; set; }
    }

    public sealed class TeklaMaterial
    {
        public string Name { get; set; } = "";
        public string Type { get; set; } = "";
        public double? E { get; set; }
        public double? Nu { get; set; }
        public double? Density { get; set; }
        public double? Alpha { get; set; }
    }

    public sealed class TeklaEnd
    {
        public string[] Dofs { get; set; } = { "fixed", "fixed", "fixed", "fixed", "fixed", "fixed" };
        public double[] Springs { get; set; } = new double[6];
        public bool Support { get; set; }
    }

    public sealed class TeklaAnalysisNode
    {
        public string Id { get; set; } = "";
        public double[] At { get; set; } = new double[3];
    }

    public sealed class TeklaAnalysisMember
    {
        public string Part { get; set; } = "";
        public List<string> Nodes { get; set; } = new List<string>();
        public TeklaEnd Start { get; set; } = new TeklaEnd();
        public TeklaEnd End { get; set; } = new TeklaEnd();
    }

    public sealed class TeklaGroupFactor
    {
        public string Group { get; set; } = "";
        public double Factor { get; set; }
    }

    public sealed class TeklaCombination
    {
        public string Id { get; set; } = "";
        public string Name { get; set; } = "";
        public List<TeklaGroupFactor> Factors { get; set; } = new List<TeklaGroupFactor>();
    }

    public sealed class TeklaAnalysis
    {
        public string Name { get; set; } = "";
        public List<TeklaAnalysisNode> Nodes { get; set; } = new List<TeklaAnalysisNode>();
        public List<TeklaAnalysisMember> Members { get; set; } = new List<TeklaAnalysisMember>();
        public List<TeklaCombination> Combinations { get; set; } = new List<TeklaCombination>();
    }

    public sealed class TeklaLoadGroup
    {
        public string Id { get; set; } = "";
        public string Name { get; set; } = "";
        public string Type { get; set; } = "";
    }

    public sealed class TeklaLoad
    {
        public string Id { get; set; } = "";
        public string Group { get; set; } = "";
        public string Kind { get; set; } = "point";
        public string? Part { get; set; }
        public List<double[]> Points { get; set; } = new List<double[]>();
        public List<double[]> Forces { get; set; } = new List<double[]>();
        public List<double[]> Moments { get; set; } = new List<double[]>();
    }

    public sealed class TeklaChanges
    {
        public string Schema { get; set; } = "stabileo.tekla-changes";
        public int Version { get; set; } = 1;
        public List<TeklaPartChange> Parts { get; set; } = new List<TeklaPartChange>();
    }

    public sealed class TeklaEndForces
    {
        public double[] Shear { get; set; } = new double[2];
        public double[] Axial { get; set; } = new double[2];
        public double[] Moment { get; set; } = new double[2];
        public string Combination { get; set; } = "";
    }

    public sealed class TeklaPartChange
    {
        public string Id { get; set; } = "";
        public string? Profile { get; set; }
        public TeklaEndForces? EndForces { get; set; }
    }
}
