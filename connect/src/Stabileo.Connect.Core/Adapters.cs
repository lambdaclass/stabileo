using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Stabileo.Connect.Protocol;

namespace Stabileo.Connect.Core;

public interface IAdapter : ISessionSource
{
    string Key { get; }
    event Action? Changed;
}

/// <summary>An adapter whose program also gives its analysis results, asked for with a `read` of `what: "results"`.</summary>
public interface IResultsSource
{
    Task<Snapshot> ReadResults(string session, CancellationToken ct);
}

public sealed class OriginPolicy
{
    public static readonly string[] Production = { "https://stabileo.com", "https://www.stabileo.com", "https://staging.stabileo.com" };
    private readonly string[] _exact;
    private readonly bool _localDev;

    public OriginPolicy(IEnumerable<string>? exact = null, bool localDev = true)
    {
        _exact = new List<string>(exact ?? Production).ToArray();
        _localDev = localDev;
    }

    public bool Allows(string origin)
    {
        if (Array.IndexOf(_exact, origin.TrimEnd('/')) >= 0) return true;
        if (!_localDev || !Uri.TryCreate(origin, UriKind.Absolute, out var u)) return false;
        return u.Scheme == "http" && (u.Host == "localhost" || u.Host == "127.0.0.1") && u.AbsolutePath == "/";
    }
}
