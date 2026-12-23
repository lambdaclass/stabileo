using System.Collections.Generic;

namespace Stabileo.Connect.Protocol
{
    /// <summary>IDEA StatiCa's checks of a connection project (.ideaCon), as Connect reads them after a CBFEM calculation.</summary>
    public sealed class IdeaCheckReport
    {
        public string Schema { get; set; } = "stabileo.idea.checks";
        public int Version { get; set; } = 1;
        public string File { get; set; } = "";
        public string Project { get; set; } = "";
        public List<IdeaConnectionCheck> Connections { get; set; } = new List<IdeaConnectionCheck>();
    }

    public sealed class IdeaConnectionCheck
    {
        public string Name { get; set; } = "";
        /// <summary>The Stabileo node the connection stands at, from the name Connect gave it ("Node 12"); empty for a connection made in IDEA.</summary>
        public string Node { get; set; } = "";
        public bool Passed { get; set; }
        /// <summary>Why the connection has no checks: not designed yet, or the calculation failed.</summary>
        public string? Problem { get; set; }
        public List<IdeaCheck> Checks { get; set; } = new List<IdeaCheck>();
    }

    /// <summary>One line of IDEA's summary (Analysis, Plates, Bolts, Welds, Buckling…): its value as IDEA states it (a utilisation in %, or a strain), and whether it passed.</summary>
    public sealed class IdeaCheck
    {
        public string Name { get; set; } = "";
        public double Value { get; set; }
        public bool Passed { get; set; }
        public bool Skipped { get; set; }
        public string Message { get; set; } = "";
    }
}
