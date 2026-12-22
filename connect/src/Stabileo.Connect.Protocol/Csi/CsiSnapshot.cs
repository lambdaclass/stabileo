using System.Collections.Generic;

namespace Stabileo.Connect.Protocol.Csi
{
    /// <summary>
    /// A SAP2000 or ETABS model as SAP2000's tables (the rows of its .s2k file), in kN, m and °C:
    /// the web app's CSI assembler (web/src/lib/interop/csi/assemble.ts) reads them as it reads a file.
    /// </summary>
    public sealed class CsiSnapshot
    {
        public string Schema { get; set; } = "stabileo.csi";
        public int Version { get; set; } = 1;
        public string Program { get; set; } = "";
        public string ProgramVersion { get; set; } = "";
        public string Units { get; set; } = "KN, m, C";
        public Dictionary<string, List<Dictionary<string, string>>> Tables { get; set; } = new Dictionary<string, List<Dictionary<string, string>>>();
    }

    /// <summary>
    /// The program's analysis results as its own result tables (Joint Displacements, Joint Reactions,
    /// Element Forces, Base Reactions, Modal Participating Mass Ratios, Story Drifts), in kN, m and
    /// radians, objects named as the model snapshot names them: the web app's second opinion
    /// (web/src/lib/interop/second-opinion/csi-results.ts) reads them as it reads an export.
    /// </summary>
    public static class CsiResultsSchema
    {
        public const string Name = "stabileo.csi.results";
    }

    public sealed class CsiChanges
    {
        public string Schema { get; set; } = "stabileo.csi.changes";
        public int Version { get; set; } = 1;
        public List<CsiSectionChange> Sections { get; set; } = new List<CsiSectionChange>();
    }

    /// <summary>A frame object to take the section `Name`, defined from these values (kN, m) when the program has none of that name.</summary>
    public sealed class CsiSectionChange
    {
        public string Frame { get; set; } = "";
        public string Name { get; set; } = "";
        public string Shape { get; set; } = "General";
        public string? Material { get; set; }
        public double? T3 { get; set; }
        public double? T2 { get; set; }
        public double? Tf { get; set; }
        public double? Tw { get; set; }
        public double Area { get; set; }
        public double I33 { get; set; }
        public double I22 { get; set; }
        public double J { get; set; }
    }
}
