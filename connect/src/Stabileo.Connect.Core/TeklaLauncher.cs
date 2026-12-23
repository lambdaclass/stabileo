using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;

namespace Stabileo.Connect.Core;

public interface IProcesses
{
    IEnumerable<(int Id, string? FileVersion)> Running(string name);
    bool Alive(int id);
    int Start(string exe);
}

public sealed class SystemProcesses : IProcesses
{
    public IEnumerable<(int Id, string? FileVersion)> Running(string name)
    {
        foreach (var p in Process.GetProcessesByName(name))
        {
            string? version = null;
            try { version = p.MainModule?.FileVersionInfo.FileVersion; } catch (Exception) { }
            yield return (p.Id, version);
        }
    }

    public bool Alive(int id)
    {
        try { return !Process.GetProcessById(id).HasExited; } catch (ArgumentException) { return false; }
    }

    public int Start(string exe) => Process.Start(new ProcessStartInfo(exe) { UseShellExecute = false, CreateNoWindow = true })!.Id;
}

public sealed class TeklaLauncher
{
    public static readonly string[] Supported = { "2024", "2025", "2026" };
    private readonly IProcesses _processes;
    private readonly string _folder;
    private readonly Dictionary<string, int> _bridges = new();

    public TeklaLauncher(string folder, IProcesses? processes = null) { _folder = folder; _processes = processes ?? new SystemProcesses(); }

    public static string? Major(string? fileVersion)
    {
        if (string.IsNullOrEmpty(fileVersion)) return null;
        var head = fileVersion.Split('.')[0].Trim();
        return Supported.Contains(head) ? head : null;
    }

    public IEnumerable<(string Version, string Exe)> Bridges()
    {
        foreach (var v in _processes.Running("TeklaStructures").Select((p) => Major(p.FileVersion)).Where((v) => v != null).Distinct())
        {
            var exe = Path.Combine(_folder, v!, $"Stabileo.Connect.Tekla{v}.exe");
            if (File.Exists(exe)) yield return (v!, exe);
        }
    }

    public IReadOnlyList<string> Tick()
    {
        var wanted = _processes.Running("TeklaStructures").Select((p) => Major(p.FileVersion)).Where((v) => v != null).Select((v) => v!).Distinct().ToList();
        var started = new List<string>();
        foreach (var v in wanted)
        {
            if (_bridges.TryGetValue(v, out var id) && _processes.Alive(id)) continue;
            var exe = Path.Combine(_folder, v, $"Stabileo.Connect.Tekla{v}.exe");
            if (!File.Exists(exe)) continue;
            _bridges[v] = _processes.Start(exe);
            started.Add(v);
        }
        return started;
    }
}
