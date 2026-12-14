# Menun and Der Kiureghian (2000b): envelopes for seismic response vectors, application — first version

Route: `/research/benchmarks/menun-der-kiureghian-2000b`.
Research, engine benchmarks track:
- **From the engine:** the modes, the column forces, the time histories and the column's biaxial
  check all come from Stabileo's production solvers.
- **Research code:** the records, the response spectra of the records and the CQC sums.

Citation from Crossref: C. Menun and A. Der Kiureghian (2000), "Envelopes for seismic response
vectors. II: Application", Journal of Structural Engineering 126(4), 474–481,
doi:10.1061/(ASCE)0733-9445(2000)126:4(474).

The theory (Part I) runs on the `menun-der-kiureghian-2000` page, implemented in
`research/benchmarks/menun-der-kiureghian-1998`. Part II applies it to a building: the envelope of
a column's force vector under two horizontal components, checked against time histories, and
column designs from it. We did not have Part II's building, records or figures. The building and
records here are ours, and no number of the paper is compared.

## The case

`engine/tests/benchmarks/menun_der_kiureghian_2000b.json` holds the case.

**The building:**
- **Frame:** a six-storey reinforced concrete frame, 3 × 2 bays of 6 m, storeys of 3.2 m, fixed
  bases.
- **Members:** 60 × 60 columns along x = 0, 45 × 45 elsewhere, 30 × 55 beams; E = 25 GPa.
- **Mass:** a floor of 7 kN/m² is carried as the beams' density. The stiffer side makes the floors
  twist.
- **Modes:** 18 modes, at least 93 % of the mass in X and in Y. The first three are 1.38, 1.32 and
  1.10 s.

**The response:** the base of the corner column at (18, 12) on the flexible side, as the vector
(N, My, Mz).

**The records:** 20 pairs of synthetic accelerograms.
- **Generator:** Clough–Penzien noise (2.5 Hz, 60 % damping, high-pass at 0.25 Hz) as 250
  cosines with mulberry32 phases, under a Jennings envelope (2 s rise, strong to 10 s, then
  exponential decay).
- **Intensity:** 0.1 g RMS along X and 0.085 g along Y. Mean peak 0.31 g along X.
- **Time step:** 0.01 s for 20 s.

**Damping:** Rayleigh, 5 % at the first two modes, as the engine's time history applies it. Each
mode's own damping enters the CQC with Der Kiureghian's correlation coefficient for unequal
damping.

## What is checked

`engine/tests/benchmarks/menun_der_kiureghian_2000b.rs` writes `VALIDATION.json`:

| Check | Observed | Tolerance |
|---|---|---|
| Larger share of the mass in X or Y the 18 modes leave out | 6.5 % | 10 % |
| Each record's peak and value at 5 s against `reference.py` | 1.5e-14 | 1e-9 |
| CQC of the per-mode column forces against the engine's spectrum solver, input along X | 3.7e-16 | 1e-8 |
| Base forces from the column's own engine stiffness against the engine's full static solve at the peak instant | 0 | 1e-8 |
| Record 1: peak N, My, Mz from superposing the engine's modes against the engine's time history | 1.2 % | 2 % |
| Envelope extent along N, My, Mz against the records' mean peaks | 3.1 % | 15 % |
| 36 projections in the (My, Mz) plane: envelope's support function against the records' mean peak of the projection | 4.3 % | 15 % |
| The engine's biaxial utilisation of the column over the envelope against the records' mean of its peak | 6.0 % | 12 % |
| Utilisation over the envelope, over that with every component at its peak at once | 0.75 | 1 |

**How the checks build on each other:**
1. **Per-mode forces:** the engine's modes give, per mode, the column's base forces under the
   imposed mode shape. Their CQC reproduces the engine's own spectrum solver.
2. **Time-history forces:** in the engine's time histories, the base forces come from the column
   top's motion through the column's own stiffness, which the engine's full static solve
   confirms. Superposing the engine's modes reproduces its time history within the 1.2 % the
   truncated modes leave.
3. **The spectrum:** the envelope uses the records' own mean response spectrum at each mode's
   period and damping.

**Results:**
- **Envelope against the records:** the envelope's extent along N, My and Mz is 621, 461 and
  497 kN or kN·m, against mean peaks of 614, 465 and 483. Every projection in the moment plane
  agrees within 4.3 %.
- **Column design:** the column is 45 × 45, 12 Ø20, f'c 25 MPa, fy 420 MPa, under gravity plus the
  seismic vector divided by a behaviour factor of 4. The engine's CIRSOC 201 biaxial check gives
  these utilisations:

| Combination | Utilisation |
|---|---|
| Records' mean of the peak, every step checked | 0.537 |
| Envelope | 0.504 |
| 30 % rule | 0.494 |
| Every component at its peak at once | 0.676 |

## Limits

- **The paper:** not reproduced. Its building, records and designs are not in this repository.
- **The records:** synthetic and stationary in the strong phase, not recorded motions.
- **Design:** the check is the engine's CIRSOC 201 section check. Factored combinations and
  capacity design are not modelled.
- **The time histories:** linear. The building does not yield.

## Reproduce

```sh
cargo test --locked --manifest-path engine/Cargo.toml --test solver menun_der_kiureghian_2000b -- --nocapture
python3 -I research/benchmarks/menun-der-kiureghian-2000b/reference.py
cd web && npx vitest run --maxWorkers=4 src/components/research/menunDerKiureghian2000b
```
