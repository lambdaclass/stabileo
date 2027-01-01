# Buckling lengths stated on tapered steel members

The steel check of a member of variable section took its length from the model but not what the user states on the member: the K factors, the bracing of each flange and axis, the load height, the slenderness limits and the end connections. It always worked with K = 1.

IPE 300 at both ends, declared as a tapered member so it can be compared with the uniform one. Cantilever column, 4 m, S275, 80 kN of compression, P-Delta, K = 2 on both axes, CIRSOC 301:

| | Compression strength | Ratio |
|---|---|---|
| Uniform member | 138.9 kN | 1.19, fails |
| Tapered member, before | 547.7 kN | 0.60, verifies |
| Tapered member, now | 138.8 kN | 1.19, fails |

A tapered member now reads the same data as a uniform one. Where nothing is stated on the member, its compression and bending results do not change. A tapered member in tension whose end connections are not stated is now left to confirm its net section, as a uniform one is. When both are stated, each is read on the section of its own end and the smaller net area governs.

The check also took CIRSOC 301 whatever the code asked for. It now follows that code: 531.9 kN by NTC-Acero 2023 and 579.9 kN by AISC 360 for the column above with K = 1, against the 547.7 kN of CIRSOC 301. No screen showed that difference, because the steel sheets leave tapered members out and say so.
