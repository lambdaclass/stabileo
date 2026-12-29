using Autodesk.Revit.DB;

namespace Stabileo.Connect.Revit
{
    internal static class Units
    {
        public static double In(double internalValue, ForgeTypeId unit) => UnitUtils.ConvertFromInternalUnits(internalValue, unit);

        public static double Out(double value, ForgeTypeId unit) => UnitUtils.ConvertToInternalUnits(value, unit);

        public static double[] Point(XYZ p) => new[] { In(p.X, UnitTypeId.Meters), In(p.Y, UnitTypeId.Meters), In(p.Z, UnitTypeId.Meters) };

        public static double[] Vector(XYZ v) => new[] { v.X, v.Y, v.Z };

        public static double[] Scaled(XYZ? v, ForgeTypeId unit) => v == null ? new double[3] : new[] { In(v.X, unit), In(v.Y, unit), In(v.Z, unit) };

        public static XYZ ToInternal(double[] v, ForgeTypeId unit) => new XYZ(Out(v[0], unit), Out(v[1], unit), Out(v[2], unit));
    }
}
