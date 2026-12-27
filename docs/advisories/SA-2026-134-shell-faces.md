# SA-2026-134 — Stresses on the top and bottom faces of shells were shown on the opposite face

| | |
|---|---|
| Severity | High |
| Status | Draft 2026-12-27 |
| Issue | None: found while auditing the MCP server's shell results |
| Fix | [#3098](https://github.com/lambdaclass/stabileo/pull/3098) |
| Affected versions | From `acd140d356` (2026-09-28) through 0.6.4 and current `main` |
| Re-check registry | [shell-face-stresses](../../web/src/lib/provenance/result-changes/shell-face-stresses.json) |

## Affected features

The stresses of plates and quads read on a face: the top and bottom columns of PRO's shell table and of the exported workbook, and the color map with the top or bottom face chosen.

## What was wrong

The engine defines a positive shell moment as tension on the bottom face, so the top carries membrane − 6M/t². The app added the bending term to the top and subtracted it from the bottom.

A strip 0.2 m thick cantilevered 2 m, pulled with 200 kN/m and loaded with 20 kN/m down at its tip, has its upper fibre in tension at the support: 1000 + 5700 = 6700 kN/m² by hand at the first element's centre. The app showed −4700 there and 6700 on the lower face.

Two readings that depend on each element's own normal are fixed with it. A plate's moments in its own axes, and the average moments at a node, changed sign element by element when neighbouring shells were drawn with opposite normals. A combination of plates in pure bending gave the principal stresses of the opposite face from its case's.

Displacements, reactions, moments, forces per metre, the Von Mises of the more stressed face and the Wood–Armer steel of the meshes the app makes were right.

## How to tell if your model is affected

It has plates or shells, and a stress was read by face: "top" or "bottom" in the shell table, the workbook or the color map.

## Fixed in

[PR #3098](https://github.com/lambdaclass/stabileo/pull/3098) is under review. No release contains the fix yet.

## Workaround

Read the top values as the bottom's and the bottom's as the top. "Top" is the side the element's local z points to.

## What to do with results you already have

Correct any report or drawing that names the face of a stress, above all where one face was given its own reinforcement, weld or coating.

## Credits and references

Sign convention: `PlateStressResult` in `engine/src/element/plate.rs`.
