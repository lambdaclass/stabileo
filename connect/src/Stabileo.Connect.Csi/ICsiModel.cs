using System.Collections.Generic;
using Stabileo.Connect.Protocol.Csi;

namespace Stabileo.Connect.Csi;

public sealed record CsiLabel(string Label, string Story);
public sealed record CsiForce(string Pattern, string CoordSys, double[] Values);
public sealed record CsiDistLoad(string Pattern, string CoordSys, int Type, int Dir, double Rd1, double Rd2, double D1, double D2, double V1, double V2);
public sealed record CsiPointLoad(string Pattern, string CoordSys, int Type, int Dir, double Rd, double D, double V);
public sealed record CsiTempLoad(string Pattern, int Type, double Value);
public sealed record CsiAreaLoad(string Pattern, string CoordSys, int Dir, double Value, int DistType);
public sealed record CsiItem(string Type, string Name, double Factor);
public sealed record CsiAreaProp(string Kind, string Material, double Thickness);
public sealed record CsiStory(string Name, double Elevation);
public sealed record CsiMassSource(string Name, bool Elements, bool Masses, bool Loads, IReadOnlyList<CsiItem> Patterns);
public sealed record CsiNodeResult(string Point, string Case, string StepType, double[] Values);
public sealed record CsiFrameResult(string Frame, double Station, string Case, string StepType, double[] Values);
public sealed record CsiBaseResult(string Case, string StepType, double[] Values, double[] At);
public sealed record CsiModeResult(string Case, double Mode, double Period, double[] Ratios);
public sealed record CsiDriftResult(string Story, string Case, string StepType, string Direction, double Drift, string Label);

/// <summary>
/// The calls of CSI's API (one for SAP2000 and ETABS) the link makes, in the units set with
/// <see cref="SetUnits"/>. Names are the program's unique names; ETABS also gives each object a label
/// on a story, which <see cref="PointLabel"/> and the like return, null in SAP2000.
/// </summary>
public interface ICsiModel
{
    string ModelPath();
    string Version();
    int Units();
    void SetUnits(int units);

    IReadOnlyList<string> Points();
    double[] Coord(string point);
    bool[] Restraint(string point);
    double[] Spring(string point);
    CsiLabel? PointLabel(string point);
    IReadOnlyList<CsiForce> PointLoads(string point);

    IReadOnlyList<string> Frames();
    (string I, string J) FramePoints(string frame);
    string FrameSection(string frame);
    string FrameMaterial(string frame);
    (double Angle, bool Advanced) FrameAxes(string frame);
    (bool[] I, bool[] J, double[] Si, double[] Sj) FrameReleases(string frame);
    (bool Auto, double L1, double L2, double Rigid) FrameOffsets(string frame);
    (int Cardinal, double[] Offset1, double[] Offset2) FrameInsertion(string frame);
    double[] FrameModifiers(string frame);
    CsiLabel? FrameLabel(string frame);
    IReadOnlyList<CsiDistLoad> FrameDistributed(string frame);
    IReadOnlyList<CsiPointLoad> FramePointLoads(string frame);
    IReadOnlyList<CsiTempLoad> FrameTemperature(string frame);

    IReadOnlyList<string> FrameProps();
    int FramePropType(string prop);
    string FramePropMaterial(string prop);
    double[] FramePropProperties(string prop);
    double[] FramePropModifiers(string prop);
    string? FramePropInFile(string prop);
    double[]? FramePropDimensions(string prop, int type);

    IReadOnlyList<string> Materials();
    int MaterialType(string material);
    double[] MaterialIsotropic(string material);
    double MaterialWeight(string material);
    double[]? MaterialSteel(string material);
    double? MaterialConcrete(string material);

    IReadOnlyList<string> Patterns();
    int PatternType(string pattern);
    double PatternSelfWeight(string pattern);
    IReadOnlyList<string> Cases();
    int CaseType(string loadCase);
    IReadOnlyList<CsiItem> CaseLoads(string loadCase, int caseType);
    IReadOnlyList<string> Combos();
    int ComboType(string combo);
    IReadOnlyList<CsiItem> ComboItems(string combo);

    IReadOnlyList<string> Areas();
    IReadOnlyList<string> AreaPoints(string area);
    string AreaProperty(string area);
    CsiLabel? AreaLabel(string area);
    bool AreaIsFloor(string area);
    CsiAreaProp? AreaProp(string prop);
    IReadOnlyList<CsiAreaLoad> AreaUniform(string area);
    IReadOnlyList<CsiAreaLoad> AreaUniformToFrame(string area);

    /// <summary>ETABS's stories with the base, bottom to top; none in SAP2000.</summary>
    IReadOnlyList<CsiStory> Stories();
    /// <summary>The diaphragms the model defines and whether each is semi-rigid.</summary>
    IReadOnlyList<(string Name, bool SemiRigid)> Diaphragms();
    /// <summary>The diaphragm a point is assigned to directly (ETABS) or the diaphragm constraints it has (SAP2000); none when it has none.</summary>
    IReadOnlyList<string> PointDiaphragms(string point);
    /// <summary>The diaphragm an ETABS area gives its points; null in SAP2000 or when it gives none.</summary>
    string? AreaDiaphragm(string area);
    /// <summary>The mass source the analysis uses; null when the program does not say.</summary>
    CsiMassSource? MassSource();

    /// <summary>Each load case and whether its analysis has run to the end (CSI's status 4).</summary>
    IReadOnlyList<(string Case, bool Done)> CaseStatus();
    void SelectOutput(IReadOnlyList<string> cases, IReadOnlyList<string> combos);
    IReadOnlyList<CsiNodeResult> JointDisplacements();
    IReadOnlyList<CsiNodeResult> JointReactions();
    IReadOnlyList<CsiFrameResult> FrameForces();
    IReadOnlyList<CsiBaseResult> BaseReactions();
    /// <summary>Period and the UX, UY, UZ, RZ mass shares of each mode of the cases selected.</summary>
    IReadOnlyList<CsiModeResult> ModalRatios();
    /// <summary>ETABS's story drifts; none in SAP2000.</summary>
    IReadOnlyList<CsiDriftResult> StoryDrifts();

    void Unlock();
    string? FrameByLabel(string label, string story);
    bool DefineSection(CsiSectionChange s, string material);
    bool SetFrameSection(string frame, string prop);
    void Refresh();
}
