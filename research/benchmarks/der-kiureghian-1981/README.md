# Random-vibration response spectrum method (Der Kiureghian 1981)

Stage: **first-version**, no review rounds yet. Research, not a design tool.
Effort/impact: low effort (production 3D modal solver, diaphragms, viewer; the combination rules
are a few hundred lines of TypeScript), high value: the paper's own building and table, the
clearest published case of SRSS failing for close modes.

Der Kiureghian, A. (1981), "A response spectrum method for random vibration analysis of MDF
systems", Earthquake Engineering & Structural Dynamics 9(5), 419–435.
DOI: https://doi.org/10.1002/eqe.4290090503. Citation checked with `research/tools/catalog.py show`
against Crossref on 2026-11-30. Summary source: full text. No paper text, figures or code copied.

## The example

The paper's Figure 6: five storeys, rigid floors, 100 t per floor, mass radius of gyration
5.56 m, one X wall of k = 205,900 kN/m per storey at e = 0.30 m from the centre of mass and two
Y walls of k/2 each at x = ±5.56 m, 5% damping in every mode, excitation in X.

`engine/tests/benchmarks/der_kiureghian_1981.json` builds it for the production 3D solver: a
master node at each centre of mass carrying 100 t and Izz = m r²; one node per wall and floor
tied to it by an XY diaphragm; each wall a column between floors, 3 m high (our choice), with
rotations of every node restrained so that a storey works in shear and 12EI/h³ equals the
published stiffness (E = 200,000 MPa, I_x = 2.316e-3 m⁴, I_y = 1.158e-3 m⁴, the weak axis and
torsion 1e-12). Master nodes are restrained in Y, Z, RX and RY, so only X and the twist RZ move:
ten modes.

## What is compared

1. **Production modal solver against an independent closed form** (`VALIDATION.json`, written by
   `cargo test --test solver der_kiureghian_1981` with `DK1981_VALIDATION_OUT`): ten frequencies,
   ten participation factors from the mass-normalised floor shapes and ten effective masses
   against `reference.py`, which builds the 10 × 10 condensed matrices from the paper's data and
   solves them with a Jacobi eigen solver (stdlib only). 31 checks at 1e-8 relative.
2. **The method, implemented twice.** `web/src/components/research/spectra/rv.ts` (used live by
   the page) and `reference.py` (stdlib Python) independently evaluate:
   - the mean spectrum of the paper's input: Kanai–Tajimi filtered white noise with
     ω_g = 5π rad/s, ζ_g = 0.6, duration τ = 11 s. The oscillator variance is exact, from the
     Lyapunov equation of the filter and oscillator; S̄ = p √λ₀ with the white-noise peak factor
     of Eqs. (16)–(18), (21), (22). G₀ makes the mean peak ground acceleration 0.5 g, with ν and δ
     of the ground motion from its spectral moments up to 25 Hz (our assumption; the paper does
     not say how its records were band-limited);
   - Eqs. (8)–(10) for ρ₀, ρ₁, ρ₂; Eqs. (26), (27) and the response's λ₁ for Eq. (28) and (29);
     Eq. (31) and Eq. (33).
   From the replayed production modes the two agree to 1e-6 (`benchmark.test.ts`).
3. **The paper against Stabileo** (`reference-results/published_comparison.json`, 130 rows,
   rewritten by `benchmark.test.ts` with `DK1981_WRITE_COMPARISON=1` and otherwise checked to be
   what the replay gives):
   - the ten frequencies of Figure 6, absolute tolerance 0.05 Hz: the table prints the higher
     modes to 0.1 Hz;
   - for each of the six responses of Table I at five levels: Eq. (28), (31) and (33) (the paper
     prints them as ratios to its simulated mean, so the reference is the ratio times that mean)
     and the RMS of Eq. (26), relative tolerance 10%. The budget: two-figure rounding (≤ 1%), and
     the paper's spectrum being the mean of 20 records whose ordinates scatter with a coefficient of
     variation of 0.1–0.2 (its Figure 8(c)), i.e. 2–4% standard error for the mean of 20, doubled.

   127 of 130 rows pass. Largest differences: frequencies 0.038 Hz, Eq. (31) 4.5%, Eq. (26) 7.2%.
   The three failures are kept on the page:
   - Eq. (28) for the rotation of floors 5 and 4, 11% below the paper. These responses are
     narrow band (two close modes); Eq. (28) multiplies by the response's own peak factor, which
     depends on the shape factor δ and is sensitive to the spectrum near 2 Hz, where the paper's
     20-record mean is jagged.
   - SRSS pseudo-acceleration of floor 1, 14% below. Our CQC value for the same response agrees
     with the paper's within 0.8%, and our SRSS/CQC ratio at that floor is 0.73 against the
     paper's 0.85; we found no assumption that moves one and not the other.

## Not reproduced

The 20 simulated records (Ruiz–Penzien method) and the simulated means and standard deviations
of Table I, and Figures 7–10. The page does not run time histories.

## Reproduce

```sh
python3 -I research/benchmarks/der-kiureghian-1981/reference.py
cp research/benchmarks/der-kiureghian-1981/VALIDATION.json /tmp/dk-committed.json
DK1981_VALIDATION_OUT=$PWD/research/benchmarks/der-kiureghian-1981/VALIDATION.json \
DK1981_REPLAY_OUTPUT=/tmp/dk-replay.json \
  cargo test --locked --manifest-path engine/Cargo.toml --test solver der_kiureghian_1981 -- --nocapture
python3 -I research/tools/compare_evidence.py /tmp/dk-committed.json research/benchmarks/der-kiureghian-1981/VALIDATION.json
cd web && npx vitest run src/components/research/derKiureghian1981
```
