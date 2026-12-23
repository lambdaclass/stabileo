# Stabileo Connect

The Windows program that links Stabileo, in the browser, with STAAD.Pro, SAP2000, ETABS, Revit and
Tekla Structures open on the same computer. It only extracts each program's data and applies the
changes the web app sends; every translation between programs lives in
`web/src/lib/interop/`, where it is tested on any machine. The protocol is in
[PROTOCOL.md](PROTOCOL.md).

| Project | Target | What |
|---|---|---|
| `Stabileo.Connect.Protocol` | netstandard2.0, net8.0 | Messages, Revit and Tekla snapshot classes, the provider client the add-ins use |
| `Stabileo.Connect.Core` | net10.0 | Local WebSocket server, pairing, origin check, provider relay, demo session, Tekla launcher |
| `Stabileo.Connect.Staad` | net10.0 | STAAD.Pro through OpenSTAAD (COM): save, read the `.std`, back up, write, reopen |
| `Stabileo.Connect.Csi` | net10.0 | SAP2000 and ETABS through CSI's API (COM): the open model as SAP2000's tables, sections in |
| `Stabileo.Connect.Idea` | net10.0 | IDEA StatiCa: the frame, its connections and each combination's end forces as an open model (IDEA's own library), a connection project made from it, and the project's checks read back through IDEA's connection service |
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

Start with the self-tests: they build small models with known axes, releases, supports and loads,
read them back through the same code the live link uses, and save a report in
`Documents\Stabileo` that says, for every assumption that does not hold, which line to change.

1. **Revit**: Stabileo tab, **Self-test**. It works in a temporary project and closes it without
   saving. Checks: the transform carries the cross-section rotation; a horizontal member's z is up;
   release flags read true where released; boundary states 0, 1 and 2 are fixed, released and
   spring (kN/m); point and line loads read in kN and kN/m; a Dead case reads as dead.
2. **Tekla Structures**: open an empty model, then Connect's tray menu, **Run self-test**. It adds
   a beam, a column, a load group and two loads, checks them and deletes them. Checks: the part's
   y is the profile's height; a beam drawn in plan stands up; the centre line passes through the
   middle of the solid; loads read in kN and kN/m; the End conditions attributes take values; a
   profile change takes.
3. **STAAD.Pro**: with STAAD open, the same menu item (or `stabileo-connect --selftest-staad`). It
   opens a scratch file, saves, writes, reopens, and puts the engineer's model back. Checks:
   `GetSTAADFile`, `OpenSTAADFile`, `SaveModel`, and that a written file is what STAAD shows.

4. **SAP2000 and ETABS**: the same menu item (or `stabileo-connect --selftest-sap2000`,
   `--selftest-etabs`). Each starts its own hidden instance, so the engineer's model is never
   touched, builds a frame with known values, reads it back as the link does, sends a section,
   and opens `fixtures/stabileo-portal.s2k` / `.e2k`, the files Stabileo's writers produce.
   Checks: coordinates in kN and m; I33 about local 3 (the strong axis of a section deep along
   local 2); the local axes angle; releases in the order U1..R3; restraints; a gravity load as
   direction 10; pattern types and self-weight; combination factors; a section defined and
   assigned; the engineer's units put back; labels as `label@story` in ETABS; the program opens
   Stabileo's file with all its frames.

Then the live link, by hand:

- **Connect**: open stabileo.com in Chrome or Edge, PRO, Project, Connect to programs, type the
  code. Bring the demo session, change the beam's section, Send changes, Compare and update.
- **Each program**: bring a real model, compare with what the program shows, change a section in
  Stabileo and send it; for Revit and Tekla also send the forces of a combination and look at
  Member Forces (Revit) and the End conditions tab (Tekla, values written in N and N·mm).

- **SAP2000 and ETABS**: open a model, Connect to programs, Bring; compare members, sections,
  supports and the reactions of one combination with the program's. Change a section in
  Stabileo, Send changes, and check the frame's section in the program (defined as a new
  section when the program had none of that name). Also export the model from Stabileo as
  `.s2k` and `.e2k` and import it (SAP2000: File, Import, SAP2000 .s2k; ETABS: File, Import,
  ETABS .e2k), and send back any import error message. Then run the analysis in the program and,
  with the model brought, press Bring results: the second opinion opens with every family
  compared. Send back a screenshot of the summary and the CSV it downloads, and say whether a
  model not yet analysed asked for the analysis instead.

- **IDEA StatiCa**: solve the combinations in Stabileo, Connect to programs, IDEA StatiCa, Send
  changes. The open model, its results and, with IDEA installed, a connection project
  (`<project>.ideaCon`, one connection per joint, named `Node <id>`) land in
  `Documents\Stabileo\IDEA StatiCa\<time>`. Open the project in IDEA StatiCa Connection, check a
  connection's members, their orientation and the forces of one combination against Stabileo's
  diagrams (signs included), design two connections (one to pass, one to fail) and save. Back in
  Stabileo, Bring checks: each connection's status and governing check, and Select the nodes that
  fail. The self-test menu item covers IDEA too (`--selftest-idea`): the service found, a
  project made from a sample frame, its connections named after their nodes, a calculation run.

Reports that fail, and snapshots of models that read wrong (`Export to Stabileo` in Revit,
`Stabileo.Connect.Tekla2026.exe --export file.json` for Tekla), are what to send back.
