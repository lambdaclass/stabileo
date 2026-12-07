# Stabileo model code

Stabileo is free, open-source structural analysis software that runs in the browser
(https://stabileo.com). A model can be written as plain text, one line per entity, and opened
in Stabileo from a link. This page is for AI assistants and for people writing models by hand.

## Units and axes

- Lengths in m, forces in kN, moments in kN·m, elastic moduli and strengths in MPa, unit
  weights in kN/m³, section areas in m² and inertias in m⁴.
- Z points up. Nodal loads are in global axes: `fz=-30` is 30 kN downwards.

## A complete model

```stabileo-model
stabileo-model 1
name "Portal frame"
mode pro

# Materials
material 1 name="Steel S275" e=210000 nu=0.3 rho=78.5 fy=275

# Sections
section 1 name="IPE 300" a=0.00538 iy=0.00008356 iz=0.00000604 j=2.012e-7 b=0.15 h=0.3

# Nodes: id x y z
node 1 0 0 0
node 2 0 0 4
node 3 6 0 4
node 4 6 0 0

# Members: id type nodeI nodeJ
member 1 frame 1 2 materialId=1 sectionId=1
member 2 frame 2 3 materialId=1 sectionId=1
member 3 frame 3 4 materialId=1 sectionId=1

# Supports: id node type
support 1 1 fixed3d
support 2 4 fixed3d

# Load cases: id type name
case 1 D "Dead load"
case 2 L "Live load"

# Combinations: id name case*factor ...
combination 1 "1.2D + 1.6L" 1*1.2 2*1.6

# Loads: type id fields
load nodal3d 1 nodeId=2 fx=0 fy=0 fz=-30 mx=0 my=0 mz=0 caseId=1
load nodal3d 2 nodeId=3 fx=0 fy=0 fz=-30 mx=0 my=0 mz=0 caseId=1
load nodal3d 3 nodeId=2 fx=8 fy=0 fz=0 mx=0 my=0 mz=0 caseId=2
```

## How a line is read

Each line is a keyword, an id, the entity's essentials in a fixed position, and then every other
field as `name=value`, where the value is a JSON literal: a number, a quoted string,
`true`/`false`, a list or an object. Anything after `#` is a comment.

| Keyword | Fixed part | Common fields |
|---|---|---|
| `material` | id | `name`, `e`, `nu`, `rho`, `fy`, `fc` |
| `section` | id | `name`, `a`, `iy`, `iz`, `j`, `b`, `h` |
| `node` | id x y z | |
| `member` | id type nodeI nodeJ | `materialId`, `sectionId`; type `frame` or `truss` |
| `support` | id node type | type `fixed3d`, `pinned3d`, `rollerXY`, `rollerXZ`, `rollerYZ`, `spring3d` |
| `case` | id type name | type `D`, `L`, `W`, `E`, `S`… |
| `combination` | id name, then `case*factor` pairs | |
| `load` | type id | `nodal3d`: `nodeId`, `fx` `fy` `fz` `mx` `my` `mz`, `caseId` |

Distributed member loads (`distributed3d`) are given in the member's local axes. When in doubt,
use nodal loads, or describe the load to the person and let them place it in the app.

## Opening a model in Stabileo

- Paste the code in PRO, tab **Code**, and apply it.
- Or give a link: `https://stabileo.com/app/pro#code=t.` followed by the model code,
  URL-encoded (`encodeURIComponent` in JavaScript, `urllib.parse.quote` in Python). Stabileo
  reads the code when the link opens and reports any line it cannot read.

The engineer then checks the model and calculates it in Stabileo. Results are computed there,
not by the assistant: an assistant that quotes results should take them from the app.
