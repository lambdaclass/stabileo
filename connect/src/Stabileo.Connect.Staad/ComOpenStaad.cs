using System;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.Versioning;

namespace Stabileo.Connect.Staad;

[SupportedOSPlatform("windows")]
public sealed class ComOpenStaad : IOpenStaad
{
    private const string ProgId = "StaadPro.OpenSTAAD";

    [DllImport("ole32.dll", CharSet = CharSet.Unicode)]
    private static extern int CLSIDFromProgID(string progId, out Guid clsid);

    [DllImport("oleaut32.dll")]
    private static extern int GetActiveObject(ref Guid clsid, IntPtr reserved, [MarshalAs(UnmanagedType.IUnknown)] out object? unknown);

    private static object? Active()
    {
        if (CLSIDFromProgID(ProgId, out var clsid) != 0) return null;
        return GetActiveObject(ref clsid, IntPtr.Zero, out var o) == 0 ? o : null;
    }

    private static object Call(object target, string name, object?[] args, bool[]? byRef = null)
    {
        var mods = byRef == null ? null : new[] { Modifier(byRef) };
        return target.GetType().InvokeMember(name, BindingFlags.InvokeMethod, null, target, args, mods, null, null)!;
    }

    private static ParameterModifier Modifier(bool[] byRef)
    {
        var m = new ParameterModifier(byRef.Length);
        for (var k = 0; k < byRef.Length; k++) m[k] = byRef[k];
        return m;
    }

    public string? CurrentFile()
    {
        var os = Active();
        if (os == null) return null;
        try
        {
            var args = new object?[] { "", true };
            Call(os, "GetSTAADFile", args, new[] { true, false });
            var path = args[0] as string;
            return string.IsNullOrWhiteSpace(path) ? null : path;
        }
        finally { Marshal.ReleaseComObject(os); }
    }

    public string Version()
    {
        var os = Active();
        if (os == null) return "";
        try
        {
            var args = new object?[] { 0, 0 };
            Call(os, "GetApplicationVersion", args, new[] { true, true });
            return $"{args[0]}.{args[1]}";
        }
        catch (Exception) { return ""; }
        finally { Marshal.ReleaseComObject(os); }
    }

    public void Save()
    {
        var os = Active() ?? throw new InvalidOperationException("STAAD.Pro is not running");
        try { Call(os, "SaveModel", new object?[] { 1 }); }
        finally { Marshal.ReleaseComObject(os); }
    }

    public void Reopen(string path)
    {
        var os = Active() ?? throw new InvalidOperationException("STAAD.Pro is not running");
        try
        {
            try { Call(os, "CloseSTAADFile", Array.Empty<object?>()); } catch (TargetInvocationException) { }
            Call(os, "OpenSTAADFile", new object?[] { path });
        }
        finally { Marshal.ReleaseComObject(os); }
    }
}
