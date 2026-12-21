# Stabileo Connect

The Windows program that links Stabileo, in the browser, with STAAD.Pro, Revit and Tekla
Structures open on the same computer. It only extracts each program's data and applies the
changes the web app sends; every translation between programs lives in
`web/src/lib/interop/`, where it is tested on any machine. The protocol is in
[PROTOCOL.md](PROTOCOL.md).

| Project | Target | What |
|---|---|---|
| `Stabileo.Connect.Protocol` | netstandard2.0, net8.0 | Messages, Revit and Tekla snapshot classes, the provider client the add-ins use |
| `Stabileo.Connect.Core` | net10.0 | Local WebSocket server, pairing, origin check, provider relay, demo session, Tekla launcher |
| `Stabileo.Connect.Staad` | net10.0 | STAAD.Pro through OpenSTAAD (COM): save, read the `.std`, back up, write, reopen |
| `Stabileo.Connect.App` | net10.0-windows | The tray app users run |
| `Stabileo.Connect.Cli` | net10.0 | The same server in a console, for development and demos on any OS |
| `Stabileo.Connect.Revit` | net48 (2024), net8.0-windows (2025, 2026), net10.0-windows (2027) | Revit add-in: analytical model out, sections and member forces in |
| `Stabileo.Connect.Tekla` | net48, one exe per Tekla version (2024, 2025, 2026) | Tekla bridge: parts, loads and load groups out, profiles and End conditions forces in |

## Build and test

```bash
make connect.test     # unit and integration tests (server, pairing, providers, STAAD, fixtures)
make connect.build    # the add-in for every Revit, the bridge for every Tekla, the Windows app
make connect.dist     # dist/StabileoConnect.zip, the bundle to install on Windows
make connect.demo     # the server with a demo session and pairing code 123456
```

Revit, Tekla and Windows Forms projects compile on macOS and Linux against the official API
packages (`Nice3point.Revit.Api.*`, `Tekla.Structures.*`); they run only on Windows.

`fixtures/` holds snapshots the C# classes write (`UPDATE_FIXTURES=1 dotnet test ...` rewrites
them); the web app's tests read the same files, so a renamed field fails on both sides.

## Install on Windows

Unzip `StabileoConnect.zip` and run `install.ps1` (right click, Run with PowerShell). It copies
Connect to `%LOCALAPPDATA%\Programs\StabileoConnect`, the add-in into
`%APPDATA%\Autodesk\Revit\Addins\<version>` for every Revit installed, adds a Start menu entry and
starts Connect. The pairing code is in the tray icon.

## First test on a Windows computer

Each step says what to look at. Results that differ go back as an issue with the snapshot file
(`Export to Stabileo` in Revit, `Stabileo.Connect.Tekla2026.exe --export file.json` for Tekla).

1. **Connect.** Start it, open stabileo.com in Chrome or Edge, PRO, Project, Connect to programs,
   type the code. The demo session appears; Bring the model, change the beam's section, Send
   changes, Compare and update: the section comes back.
2. **STAAD.Pro.** Open a model in STAAD. Its session appears. Bring the model and compare with the
   file import; change a section in Stabileo, Send changes: STAAD reopens the file with the new
   property, and a dated `.bak` sits next to it. Calls to check: `GetSTAADFile`, `SaveModel`,
   `CloseSTAADFile` and `OpenSTAADFile`.
3. **Revit.** With a structural model open (analytical members, boundary conditions, loads):
   - Bring the model: members, supports, cases and combinations as in Revit.
   - Orientation: a beam and a column rotated 90° (cross-section rotation) must read as strong
     axis and weak axis as in Revit. Check `GetTransform()` includes the rotation.
   - Releases: a beam pinned at one end in Revit is pinned in Stabileo
     (`ReleaseConditions` true = released).
   - Supports: a pinned and a fixed point boundary condition (`BOUNDARY_DIRECTION_*` 0 fixed,
     1 released, 2 spring).
   - Send a section that is loaded and one that is not: the first changes the analytical member and
     its physical framing; the second is reported as not loaded.
   - Send forces of a combination: Analytical Member, Member Forces shows them at both ends.
     Confirm the sign convention Revit's connection design expects.
4. **Tekla.** With a model open, Connect starts `tekla\<version>\Stabileo.Connect.Tekla<version>.exe`
   by itself.
   - Bring the model: parts, profiles, load groups and loads; free ends are reported.
   - Orientation: a beam with Rotation Top versus Front; the part's AxisY must be the profile's
     height.
   - Send a profile change: the part takes it in one undoable step.
   - Send forces: the End conditions tab shows shear, axial and moment at both ends; check the
     units (the bridge writes N and N·mm).
