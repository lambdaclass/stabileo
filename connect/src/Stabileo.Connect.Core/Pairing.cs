using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using Stabileo.Connect.Protocol;

namespace Stabileo.Connect.Core;

public interface ITokenStore
{
    bool Contains(string hash);
    void Add(string hash);
}

public sealed class MemoryTokenStore : ITokenStore
{
    private readonly HashSet<string> _hashes = new();
    public bool Contains(string hash) { lock (_hashes) return _hashes.Contains(hash); }
    public void Add(string hash) { lock (_hashes) _hashes.Add(hash); }
}

public sealed class FileTokenStore : ITokenStore
{
    private readonly string _path;
    private readonly object _gate = new();

    public FileTokenStore(string path) { _path = path; }

    public bool Contains(string hash) { lock (_gate) return Read().Contains(hash); }

    public void Add(string hash)
    {
        lock (_gate)
        {
            var all = Read();
            if (!all.Add(hash)) return;
            Directory.CreateDirectory(Path.GetDirectoryName(_path)!);
            File.WriteAllLines(_path, all);
        }
    }

    private HashSet<string> Read() => File.Exists(_path) ? File.ReadAllLines(_path).Where((l) => l.Length > 0).ToHashSet() : new HashSet<string>();
}

public sealed class Pairing
{
    public const int MaxTries = 5;
    private readonly ITokenStore _tokens;
    private readonly Func<string> _draw;
    private readonly object _gate = new();
    private int _tries;

    public event Action<string>? CodeChanged;

    public string Code { get; private set; }

    public bool Locked { get; private set; }

    public Pairing(ITokenStore tokens, Func<string>? draw = null)
    {
        _tokens = tokens;
        _draw = draw ?? DrawCode;
        Code = _draw();
    }

    public static string DrawCode() => RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");

    public static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));

    public bool Knows(string? token) => !string.IsNullOrEmpty(token) && _tokens.Contains(Hash(token));

    public string Pair(string code)
    {
        string token;
        lock (_gate)
        {
            if (Locked) throw new ConnectException(ErrorCodes.TooManyTries, "too many wrong codes");
            var digits = new string((code ?? "").Where(char.IsDigit).ToArray());
            if (!CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(digits), Encoding.ASCII.GetBytes(Code)))
            {
                if (++_tries >= MaxTries) Locked = true;
                throw new ConnectException(ErrorCodes.BadCode, "wrong code");
            }
            token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
            _tokens.Add(Hash(token));
            _tries = 0;
            Code = _draw();
        }
        CodeChanged?.Invoke(Code);
        return token;
    }

    public void NewCode()
    {
        lock (_gate)
        {
            Code = _draw();
            _tries = 0;
            Locked = false;
        }
        CodeChanged?.Invoke(Code);
    }
}
