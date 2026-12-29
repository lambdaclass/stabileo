# Sections read from STAAD.Pro files

## Double angles

`TABLE LD`, `SD` and `D` name two angles back to back. The reader composed the pair from the catalogue's area and inertias and from the angle's box. For an angle whose centroid the catalogue does not give, which is every AISC one, it took the middle of the box as the centroid. The European angles, whose outline the app draws, were right.

Radii of gyration in inches, with 3/8 in. between the angles, against the AISC Manual, Table 1-15:

| | r about the horizontal axis: before, now, Manual | r about the axis between the angles: before, now, Manual | Inertia before / Manual |
|---|---|---|---|
| LD 2L4x4x1/2 | 1.21, 1.21, 1.21 | 2.50, 1.83, 1.83 | 1.87 |
| LD 2L6x4x1/2, long legs together | 1.91, 1.91, 1.91 | 2.47, 1.64, 1.64 | 2.27 |
| SD 2L6x4x1/2, short legs together | 1.91, 1.14, 1.14 | 2.47, 2.89, 2.89 | 0.73 |

The short legs together were read as the long ones, with a notice that said so; the horizontal inertia was 2.8 times the right one. The first two had no notice.

The centroid is now taken from the two legs. The steel sheets no longer build a pair of angles whose centroid is not known. They never proposed or passed one: those pairs are left unchecked by every steel code.

## Shear areas

`AY` and `AZ` of `PRIS` and of the user tables were dropped without a notice, and the member was solved without shear deformation. They now reach the section, unless the file says `SET SHEAR`. The effect grows with the depth of the member: a tip load on a cantilever with I = 2·10⁻⁴ m⁴ and AY = 0.003 m² deflects 1.4% more at 6 m and 13% more at 2 m.

A `PRISMATIC` row of a user table holds eight values, in the order AX, IZ, IY, IX, AY, AZ, YD, ZD. The reader asked for ten and refused the file.

## Plane, floor and truss structures

`STAAD PLANE` and `STAAD FLOOR` give each joint three movements. The file was read as a space frame, free to move out of its plane, with no notice. Each joint is now held in the movements the type does not have. `STAAD TRUSS` was read with rigid joints; its members now carry axial force alone. Both are said in the import report.

## What an imported project keeps

The import writes the section into the project, so a project imported before this change keeps the values it read, and solving again does not correct them. The re-check notice is shown to projects with a pair of AISC angles. A project does not record that its shear areas were dropped or that its file was a plane structure, so those are not told: import the file again when it has `AY`, `AZ`, `PLANE`, `FLOOR` or `TRUSS`.
