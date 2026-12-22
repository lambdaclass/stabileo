using System;
using System.IO;
using Stabileo.Connect.Protocol;

namespace Stabileo.Connect.Staad;

public static class StaadSelfTest
{
    private const string Model = "STAAD SPACE\nUNIT METER KN\nJOINT COORDINATES\n1 0 0 0; 2 0 3 0\nMEMBER INCIDENCES\n1 1 2\nSUPPORTS\n1 FIXED\nFINISH\n";

    private static bool Same(string? a, string? b) =>
        a != null && b != null && string.Equals(Path.GetFullPath(a), Path.GetFullPath(b), OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal);

    public static DiagnosticReport Run(IOpenStaad staad, string folder)
    {
        var report = new DiagnosticReport { Program = Programs.Staad, Time = DateTime.UtcNow.ToString("o") };
        var o = new StaadObservations();
        string? previous = null;
        try { previous = staad.CurrentFile(); o.Version = staad.Version(); } catch (Exception) { }
        report.Version = o.Version;
        Directory.CreateDirectory(folder);
        var file = Path.Combine(folder, "stabileo-selftest.std");
        File.WriteAllText(file, Model.Replace("STAAD SPACE\n", "STAAD SPACE\n* stabileo self-test A\n"));
        try { staad.Reopen(file); o.OpenWorks = true; } catch (Exception) { }
        try { o.CurrentFileWorks = Same(staad.CurrentFile(), file); } catch (Exception) { }
        try { staad.Save(); o.SaveWorks = File.Exists(file); } catch (Exception) { }
        try
        {
            File.WriteAllText(file, Model.Replace("STAAD SPACE\n", "STAAD SPACE\n* stabileo self-test B\n"));
            staad.Reopen(file);
            staad.Save();
            o.ReopenShowsNewText = File.ReadAllText(file).Contains("self-test B");
        }
        catch (Exception) { }
        if (previous == null) o.PreviousFileRestored = true;
        else
        {
            try { staad.Reopen(previous); o.PreviousFileRestored = Same(staad.CurrentFile(), previous); } catch (Exception) { }
        }
        report.Checks = Diagnostics.Staad(o);
        return report;
    }
}
