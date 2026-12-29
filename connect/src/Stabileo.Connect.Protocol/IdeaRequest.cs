using System.Collections.Generic;

namespace Stabileo.Connect.Protocol
{
    public sealed class IdeaRequest
    {
        public string Schema { get; set; } = "stabileo.idea";
        public int Version { get; set; } = 1;
        public string Project { get; set; } = "";
        public string Code { get; set; } = "ECEN";
        public List<IdeaNode> Nodes { get; set; } = new List<IdeaNode>();
        public List<IdeaMaterial> Materials { get; set; } = new List<IdeaMaterial>();
        public List<IdeaSection> Sections { get; set; } = new List<IdeaSection>();
        public List<IdeaMember> Members { get; set; } = new List<IdeaMember>();
        public List<string> Connections { get; set; } = new List<string>();
        public List<IdeaCombination> Combinations { get; set; } = new List<IdeaCombination>();
    }

    public sealed class IdeaNode
    {
        public string Id { get; set; } = "";
        public double[] At { get; set; } = new double[3];
    }

    public sealed class IdeaMaterial
    {
        public string Id { get; set; } = "";
        public string Name { get; set; } = "";
        public double E { get; set; }
        public double Nu { get; set; }
        public double Rho { get; set; }
        public double? Fy { get; set; }
        public double? Fu { get; set; }
    }

    public sealed class IdeaSection
    {
        public string Id { get; set; } = "";
        public string Name { get; set; } = "";
        public string? Catalogue { get; set; }
        public string Material { get; set; } = "";
        public double? B { get; set; }
        public double? H { get; set; }
    }

    public sealed class IdeaMember
    {
        public string Id { get; set; } = "";
        public string Name { get; set; } = "";
        public string I { get; set; } = "";
        public string J { get; set; } = "";
        public string Section { get; set; } = "";
        public double[] Ey { get; set; } = new double[3];
        public double[] Ez { get; set; } = new double[3];
    }

    public sealed class IdeaForces
    {
        public string Member { get; set; } = "";
        public double[] Start { get; set; } = new double[6];
        public double[] End { get; set; } = new double[6];
    }

    public sealed class IdeaCombination
    {
        public string Name { get; set; } = "";
        public List<IdeaForces> Forces { get; set; } = new List<IdeaForces>();
    }
}
