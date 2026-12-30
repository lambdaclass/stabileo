# Steel tubes are checked by CIRSOC 302-2005 (2026-12-28)

PR **#3117**. Results-change entry `steel-tubes-cirsoc-302`.

CIRSOC 301-2018 (A.1.1, chapters D, G and K) covers seamless round tubes and sends rectangular tubes
and seamed round ones to CIRSOC 302-2005. The app checked every tube with CIRSOC 301.

| Limit state | CIRSOC 301, before | Seamed rectangular | Seamless rectangular, any round |
|---|---|---|---|
| Tension yielding | 0.90 | 0.85 | 0.90 |
| Rupture | 0.75 | 0.70 | 0.75 |
| Compression | 0.85 | 0.80 | 0.85 |
| Flexure, shear, torsion | 0.90 | 0.85 | 0.90 |

- **Walls.** The limits of Tabla 2.2.1 by making, the webs with the compression that acts with the
  moment, and the effective widths of 4.2.7 and 5.1.16.
- **Shear.** 5.2: Fn/(0.6·Fy) by 2.45·√(E/Fy), 3.07·√(E/Fy) and 4.52·E/(h/t)²; a round tube by its
  length and D/t. Beyond h/t = 260 the regulation gives no strength and the member fails.
- **Torsion.** 6.1, and the interaction 7.2.1 where Tu exceeds 0.2·φT·Tn.
- **Seam.** The section's fabrication says it (`rolled` seamless, `welded` seamed). Undeclared, the
  member is read both ways and held only where the verdict differs.

A 200×100×4 tube of Fy = 310 MPa, L = 3 m, by hand and by the engine: seamed φPn = 409.5 kN,
φMn = 40.09 kN·m, φVn = 252.96 kN, φTn = 23.76 kN·m; seamless 437.8, 42.44 and 267.84.

- **Truss joints.** T, Y, X and gapped K joints under axial force take 9.4 (Tablas 9.4.1, 9.4.2, 9.4.6
  and 9.4.7), where they were read by AISC 360-10 chapter K. Other steel codes keep chapter K.

Not covered: concentrated forces on tubes (chapter 8), and overlapped joints, branch moments, multiplanar
joints, reinforcing plates and flanged splices (chapter 9).
