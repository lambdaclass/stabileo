using System.Collections.Generic;
using System.Text.Json;

namespace Stabileo.Connect.Protocol
{
    public static class Programs
    {
        public const string Staad = "staad";
        public const string Revit = "revit";
        public const string Tekla = "tekla";
        public const string Demo = "demo";
        public const string Sap2000 = "sap2000";
        public const string Etabs = "etabs";
    }

    public static class Formats
    {
        public const string Csi = "csi";
        public const string CsiResults = "csi.results";
        public const string StaadStd = "staad.std";
        public const string Revit = "revit";
        public const string Tekla = "tekla";
    }

    public static class ErrorCodes
    {
        public const string Unpaired = "unpaired";
        public const string BadCode = "badCode";
        public const string TooManyTries = "tooManyTries";
        public const string NoSession = "noSession";
        public const string Busy = "busy";
        public const string Program = "program";
        public const string Timeout = "timeout";
        public const string Protocol = "protocol";
        public const string NoResults = "noResults";
    }

    public sealed class SessionDocument
    {
        public string Title { get; set; } = "";
        public string Path { get; set; } = "";
    }

    public sealed class SessionCan
    {
        public bool Read { get; set; } = true;
        public List<string> Write { get; set; } = new List<string>();
        /// <summary>Whether a read can ask for the program's analysis results instead of its model.</summary>
        public bool Results { get; set; }
    }

    public sealed class Session
    {
        public string Id { get; set; } = "";
        public string Program { get; set; } = "";
        public string ProgramVersion { get; set; } = "";
        public SessionDocument Document { get; set; } = new SessionDocument();
        public SessionCan Can { get; set; } = new SessionCan();

        public Session WithId(string id) => new Session { Id = id, Program = Program, ProgramVersion = ProgramVersion, Document = Document, Can = Can };
    }

    public sealed class Snapshot
    {
        public string Format { get; set; } = "";
        public JsonElement Data { get; set; }

        public static Snapshot Of<T>(string format, T data) => new Snapshot { Format = format, Data = Json.ToElement(data) };
    }

    public sealed class WriteReportItem
    {
        public string Level { get; set; } = "applied";
        public string Code { get; set; } = "";
        public string? At { get; set; }
        public Dictionary<string, object>? Params { get; set; }

        public static WriteReportItem Applied(string code, string? at = null) => new WriteReportItem { Level = "applied", Code = code, At = at };
        public static WriteReportItem Skipped(string code, string? at = null) => new WriteReportItem { Level = "skipped", Code = code, At = at };
        public static WriteReportItem Failed(string code, string? at = null) => new WriteReportItem { Level = "failed", Code = code, At = at };
    }

    public sealed class WriteResult
    {
        public int Applied { get; set; }
        public List<WriteReportItem> Report { get; set; } = new List<WriteReportItem>();
    }

    public sealed class ConnectException : System.Exception
    {
        public string Code { get; }

        public ConnectException(string code, string message) : base(message) { Code = code; }
    }
}
