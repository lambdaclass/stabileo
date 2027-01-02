# The ribs of a slab are designed with all their topping takes

A ribbed or waffle slab is analysed as the shells of its topping over members for its ribs. Each rib is designed as the T it makes with the topping between the middles of its clear spaces. Rib and shells share their nodes, so they bend together and share the forces of the T.

Two things were missing from the forces each rib was designed for, and both grow with the size of the mesh:

- **Shear.** It was read from the rib member alone. The shells follow the curvature of the rib and keep part of the shear.
- **Moment.** It was the member's own plus its axial force times its lever to the topping. The topping's own moment was left out. The axial force is the same all along each member, so its part of the moment was the one at the member's middle, short of the peak at its end.

The rib now takes the shear and the moment of the shells over the width of its T. The part of the moment known at the middle of each member grows along it with the topping's shear. The result balances the loads of the bay at every section, whatever the mesh.

## One bay

Ribs of 12 × 30 cm every 0.60 m with a topping of 5 cm, 5 m between two beams. The table has the lowest and the highest part of the shear of the bay that the members alone had, at five sections along it:

| Mesh | Rib members alone | With the topping |
|---|---|---|
| 0.60 m | 40 % to 60 % | 100 % |
| 0.50 m | 74 % to 87 % | 100 % |
| 0.30 m | 88 % to 89 % | 100 % |
| 0.15 m | 97 % | 100 % |

## Sixty floors

Floors drawn at random: one or two bays each way, 74 ways of ribs, spans of 4 to 8 m, ribs every 0.50 to 0.75 m, and the mesh asked for in each. The part of its force each rib was designed for before, lowest to highest, with the median in brackets:

| Mesh | Shear | Sagging | Hogging |
|---|---|---|---|
| 0.30 m | 58 % to 98 % (90 %) | 89 % to 99 % (97 %) | 90 % to 100 % (96 %) |
| 0.50 m | 73 % to 99 % (93 %) | 84 % to 99 % (98 %) | 52 % to 100 % (97 %) |
| 0.75 m | 45 % to 99 % (90 %) | 82 % to 99 % (94 %) | 83 % to 101 % (91 %) |
| 1.00 m | 39 % to 98 % (83 %) | 67 % to 99 % (89 %) | 71 % to 99 % (89 %) |

With the bars proposed before, between 11 and 25 of the 74 ribs fail a check they passed, according to the code. Designed again, between 3 and 22 get other stirrups and between 10 and 16 other bars. Two at most, under the Eurocode, fail a check that they passed.

Ribs proposed by the earlier version are proposed again when the project is designed. Bars set by hand stay, and their checks use the whole forces. Solid slabs, beams and the topping's own mesh keep their results.
