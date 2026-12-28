# Models of other programs, and a second opinion

## In: `import_model`

| Program | File | How it is exported there |
|---|---|---|
| SAP2000, CSiBridge | `.s2k`, `.$2k` | File › Export › SAP2000 .s2k text file |
| ETABS | `.e2k`, `.$et` | File › Export › ETABS .e2k text file |
| STAAD.Pro | `.std` | The model file itself |
| RFEM, SCIA Engineer, FEM-Design, RISA-3D and others | SAF, `.xlsx` | Structural Analysis Format |
| Any program that writes it | IFC 4, `.ifc` | Structural Analysis View |
| Revit, Tekla Structures | `.json` | Stabileo's add-ins |

The readers are the ones of the Stabileo app. Text formats can also be given as text, which is how a remote assistant sends them.

Every answer carries `not_carried`: what the reader skipped or approximated, once per kind, with the lines or members where it happens. A file with something the reader cannot take without changing the structure is refused, and nothing is left in the session.

A plane model (`STAAD PLANE`, `FLOOR`) is held out of its plane, as STAAD.Pro holds it, and the answer says so. A model whose joints move freely is refused by `solve` with the movements and the supports that would hold them.

Self-weight is on only when the file states it, in the case it states. `analysable` says whether this server can solve the model: shells are solved with the mesh the file has (see [LIMITATIONS.md](LIMITATIONS.md)).

STAAD.Pro counts shear deformation unless the file has `SET SHEAR`. Shear areas the file declares (`AY`, `AZ` of a `PRIS` property or a user table) are used here; those STAAD.Pro computes itself for its own tables are not in the file, so the members with them bend and do not deform in shear, which matters in short, deep members.

## Out: `export_model`

`sap2000`, `etabs`, `staad`, `saf` and `ifc` write the current model for those programs; `not_carried` lists what the format has no place for. Tests write a model in each format, read it back, solve it and compare every reaction and displacement with the original.

## A second opinion of a SAP2000 or ETABS model: `compare_results`

1. In the program, export the model as text (`.s2k` or `.e2k`) and the result tables to Excel or text: Base Reactions, Joint Reactions, Joint Displacements, Element Forces - Frames, Modal Periods and Story Drifts, any of them.
2. Put both files in the server's folder.
3. Ask: "Import tower.e2k and compare it with the results in tower-results.xlsx".

Stabileo solves the model with its own engine and sets each number beside the program's, by the names the program gives its joints, frames, cases and stories. Each family of results gets a verdict (within 2 %, within 5 %, or different) and its largest differences.

The comparison solves the model as the file states it, with shells, rigid diaphragms, its own self-weight and P-Delta when the file asks for it.

A difference does not say which program is right. The usual causes, in order: something listed in `not_carried`, end offsets and rigid zones, shear deformation, the self-weight each one takes, and mesh.

## A check with OpenSees: `export_model` with format `opensees`

It writes one Python file with the model, its loads, Stabileo's results and the comparison:

```
pip install openseespy
python shed.py
```

The script solves every load case with OpenSees and prints the largest difference in displacements, reactions and moments for each case and combination. It needs neither Stabileo nor this server. The server does not run it.

- Members are Timoshenko or Euler-Bernoulli elements with the section properties Stabileo's engine used; released ends are nodes of their own.
- Member loads act on stations along the member, three per linear load, which gives the exact end forces. OpenSees's own element loads leave out end releases for point and trapezoidal loads.
- Plates are OpenSees's ShellMITC4 and ShellDKGT elements on the same mesh. They are not Stabileo's elements, so the two agree only as the mesh is refined: the script allows them 2 %, and 0.01 % to members alone. On a slab with beams, columns and a wall, tested in CI, the largest difference is 0.9 % with elements of 0.5 m and 0.24 % with 0.25 m.
- A model with constraints other than rigid links, one-way members, end offsets, semi-rigid joints, variable sections or settlements is refused: the script would solve another structure.

CI runs it on Linux with a frame that has releases, partial and point loads, temperature, springs, a turned column and a truss member. Stabileo and OpenSees agree there within 1 part in 100,000. Outside CI, 25 STAAD.Pro models from practice, 20 of them given the supports `check_model` offered, agreed within 2 parts in 1,000,000.
