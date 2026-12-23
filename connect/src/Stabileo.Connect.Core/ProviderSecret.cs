using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using Stabileo.Connect.Protocol;

namespace Stabileo.Connect.Core;

public static class ProviderSecret
{
    public static string Create(string? file = null)
    {
        var path = file ?? Endpoint.SecretFile;
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var secret = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        File.WriteAllText(path, secret);
        if (!RuntimeInformation.IsOSPlatform(OSPlatform.Windows)) File.SetUnixFileMode(path, UnixFileMode.UserRead | UnixFileMode.UserWrite);
        return secret;
    }
}
