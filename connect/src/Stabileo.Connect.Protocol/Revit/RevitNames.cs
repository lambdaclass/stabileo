using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace Stabileo.Connect.Protocol.Revit
{
    public static class RevitNames
    {
        private static readonly Dictionary<string, string> Categories = new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["OST_LoadCasesDead"] = "dead",
            ["OST_LoadCasesLive"] = "live",
            ["OST_LoadCasesRoofLive"] = "roofLive",
            ["OST_LoadCasesSnow"] = "snow",
            ["OST_LoadCasesWind"] = "wind",
            ["OST_LoadCasesSeismic"] = "seismic",
            ["OST_LoadCasesTemperature"] = "temperature",
            ["OST_LoadCasesAccidental"] = "accidental",
        };

        public static string CaseCategory(string builtInCategory) => Categories.TryGetValue(builtInCategory, out var c) ? c : "other";

        public static string Dof(int state)
        {
            switch (state)
            {
                case 0: return "fixed";
                case 2: return "spring";
                default: return "released";
            }
        }

        public static string Role(string structuralRole)
        {
            switch (structuralRole)
            {
                case "StructuralRoleBeam": return "beam";
                case "StructuralRoleColumn": return "column";
                case "StructuralRoleGirder": return "girder";
                case "StructuralRoleMember": return "member";
                default: return "other";
            }
        }

        public static string Normalize(string name) => Regex.Replace(name ?? "", @"\s+", "").ToUpperInvariant().Replace('*', 'X');

        public static IReadOnlyList<string> Spellings(string name)
        {
            var n = Normalize(name);
            var out_ = new List<string> { n };
            var he = Regex.Match(n, @"^HE([ABM])(\d+)$");
            if (he.Success) out_.Add($"HE{he.Groups[2].Value}{he.Groups[1].Value}");
            var he2 = Regex.Match(n, @"^HE(\d+)([ABM])$");
            if (he2.Success) out_.Add($"HE{he2.Groups[2].Value}{he2.Groups[1].Value}");
            if (n.StartsWith("AISC")) out_.Add(n.Substring(4));
            if (n.StartsWith("UKB") || n.StartsWith("UKC")) out_.Add("U" + n.Substring(2));
            return out_.Distinct().ToList();
        }

        public static bool SameSection(string revitName, string wanted) => Spellings(wanted).Contains(Normalize(revitName));
    }
}
