# Upstream Bug Report: OpenSees 3.8.0 & `master` — `IMKBilin::revertToLastCommit()` Fails to Restore `KgetTangent`

**Target:** OpenSees / OpenSeesPy issue tracker & upstream PR  
**Affected source:** [`SRC/material/uniaxial/IMKBilin.cpp#L311-L415`](https://github.com/OpenSees/OpenSees/blob/master/SRC/material/uniaxial/IMKBilin.cpp#L311-L415) (confirmed in both `v3.8.0` and current `master`)  
**Tested binary:** `OpenSeesPy 3.8.0` (`ops.version() == "3.8.0"`, `IMKBilin` Nov22 uniaxial material)  
**Discovery context:** Cross-verification of a 48-case nonlinear dynamic frame benchmark (`4st_baseline` and `8st_omega_upper`, `modalDamping` $\zeta = 5\%$, L'Aquila 2009 `IT.AQV.HNE`) against an independent Rust solver (`stabileo`, Newmark $\gamma=0.5, \beta=0.25$ with exact Woodbury modal-damping tangent).

---

## Root Cause in Upstream Source (`IMKBilin.cpp`)

Direct inspection of `SRC/material/uniaxial/IMKBilin.cpp` (`v3.8.0` and `master`) identifies the exact missing state variable:
- `IMKBilin::getTangent()` returns the member variable **`KgetTangent`**.
- `IMKBilin::commitState()` does **not** save `KgetTangent` into a committed backup variable.
- `IMKBilin::revertToLastCommit()` restores `Kunload` and other hysteretic state variables, **but leaves `KgetTangent` mutated at its failed-trial value**.

Because `revertToLastCommit()` leaves `KgetTangent` dirty, any subsequent Newton tangent assembly after a failed `analyze(1, dt)` step receives the failed trial's tangent stiffness rather than the committed tangent. A single-material `commit → setTrialStrain → revertToLastCommit` regression test reproduces the defect directly without modal damping or a full frame.

---

## Controlled Frame A/B Evidence (`4st_baseline`, `modalDamping` $\zeta = 5\%$, L'Aquila `Sa = 0.70g`)

Up to step 420 ($t = 4.2100\,\mathrm{s}$), OpenSees `Newton (iter=20)` and `Newton (iter=25)` agree to machine precision (`diff = 7.8e-18` in story-4 IDR; `u_roof = -0.131570815 m`).

### Step 421 ($t = 4.2100 \to 4.2200\,\mathrm{s}$, $\Delta t = 0.01\,\mathrm{s}$)
- **`Newton`, `NormDispIncr 1e-5 20`:** hits `Norm = 1.34768e-05` after 20 iterations and returns `-3`.
- **Immediately after `ops.analyze(1, 0.01)` returns `-3` (back at $t = 4.2100\,\mathrm{s}$):**
  - Max nodal displacement / velocity / acceleration diff across all nodes: **`0.0` / `0.0` / `0.0`**.
  - **10 `IMKBilin` zeroLength hinges show mutated `getTangent()` values immediately after revert**, e.g.:
    - `ele 1013` ($M = -1536.4\,\mathrm{kN\cdot m}, \theta = +0.0003317\,\mathrm{rad}$): $K_{\text{before}} = 2.266\times 10^9 \to K_{\text{after revert}} = 1.996\times 10^8$ (**11.4× drop**)
    - `ele 1056` ($M = +1472.8\,\mathrm{kN\cdot m}, \theta = +0.0010056\,\mathrm{rad}$): $K_{\text{before}} = 9.135\times 10^7 \to K_{\text{after revert}} = 7.350\times 10^6$ (**12.4× drop**)

### Controlled A/B From the Identical $t = 4.2100\,\mathrm{s}$ Committed State
- **(A) Direct clean `4 × ops.analyze(1, 0.0025)` (no prior failed step):**
  - Substep 1 ($t = 4.2125\,\mathrm{s}$): $u_4 = -0.136262133\,\mathrm{m}$, $v_4 = -1.874153564\,\mathrm{m/s}$, $a_4 = \mathbf{+1.917270611\,\mathrm{m/s^2}}$
  - Substep 4 ($t = 4.2200\,\mathrm{s}$): $u_4 = -0.150263274\,\mathrm{m}$, $a_4 = \mathbf{+1.981295756\,\mathrm{m/s^2}}$
- **(B) Failed `ops.analyze(1, 0.01)` (returns `-3`) followed by `4 × ops.analyze(1, 0.0025)`:**
  - Substep 1 ($t = 4.2125\,\mathrm{s}$): $u_4 = -0.136264239\,\mathrm{m}$, $v_4 = -1.875838256\,\mathrm{m/s}$, $a_4 = \mathbf{+0.569517015\,\mathrm{m/s^2}}$
  - Substep 4 ($t = 4.2200\,\mathrm{s}$): $u_4 = -0.150316144\,\mathrm{m}$, $a_4 = \mathbf{+0.665846904\,\mathrm{m/s^2}}$
- **Immediate Substep-1 Discrepancy (B − A):**
  - $\Delta a_4 = -1.34775\,\mathrm{m/s^2}$ on floor mass $m_4 = 240\,000\,\mathrm{kg}$ $\implies$ **$-323.46\,\mathrm{kN}$ floor-4 inertial force discrepancy**;
  - Story-4 hinges `ele 1081/1084` moments shift by **$-229.4\,\mathrm{kN\cdot m}$** ($84.4$ vs $313.8\,\mathrm{kN\cdot m}$);
  - Story-4 joint `node 10045` rotation shifts by **$-2.47\,\mathrm{mrad}$**.

---

## Convergence Under Clean Execution (`dt/{1,2,4,8}`, No Failed-Step Revert)

When OpenSees completes every step cleanly (`Newton iter=25` or `KrylovNewton tol=1e-10`), OpenSees 3.8.0 and Stabileo agree closely (`~7.72%` peak story-4 IDR, staying below the benchmark's **`10%` story-drift criterion**), whereas the retry path with failed steps crosses the **`10%` benchmark drift criterion** (`10.03%`). *(Note: `10%` IDR is the benchmark's numeric drift threshold, not a standalone proof of physical sidesway collapse under FEMA P-695 Appendix F; full attribution of the entire frame trajectory divergence to `KgetTangent` awaits a patched same-build A/B under the identical retry schedule.)*

| Engine / Solver Config | $\Delta t$ (s) | Failed Steps | `10%` Drift Criterion | Story 1 | Story 2 | Story 3 | Story 4 | Roof (m) |
|---|---:|---:|---|---:|---:|---:|---:|---:|
| OpenSees 3.8.0 (`Newton iter=20`, triggers revert bug) | 0.01000 | 7 | **EXCEEDS 10% (st 4)** | 0.012253 | 0.014161 | 0.022937 | **0.100326** | **0.474036** |
| OpenSees 3.8.0 (`KrylovNewton tol=1e-10`, clean) | 0.01000 | 0 | BELOW 10% | 0.012255 | 0.014404 | 0.031327 | 0.077718 | 0.408472 |
| Stabileo 0.6.2 (exact Woodbury Newton) | 0.01000 | 0 | BELOW 10% | 0.012255 | 0.014404 | 0.031328 | 0.077710 | 0.408457 |
| OpenSees 3.8.0 (`KrylovNewton tol=1e-10`, clean) | 0.00250 | 0 | BELOW 10% | 0.012280 | 0.014336 | 0.031523 | 0.077173 | 0.407789 |
| Stabileo 0.6.2 (exact Woodbury Newton) | 0.00250 | 0 | BELOW 10% | 0.012280 | 0.014336 | 0.031524 | 0.077170 | 0.407786 |
| OpenSees 3.8.0 (`Newton iter=25`, clean) | 0.00125 | 0 | BELOW 10% | 0.012282 | 0.014333 | 0.031532 | 0.077175 | 0.407780 |
| Stabileo 0.6.2 (exact Woodbury Newton) | 0.00125 | 0 | BELOW 10% | 0.012282 | 0.014332 | 0.031531 | 0.077173 | 0.407792 |

A second corroborating case (`8st_omega_upper / modal / L'Aquila Sa=0.40g`) exhibits the same retry-path discrepancy at $t = 8.19\,\mathrm{s}$: `Newton iter=20` (1 failed step) gives `maxIDR = 0.034616`, whereas clean `Newton iter=25` and `iter=50` (0 failed steps) both give `0.033087`, matching Stabileo (`0.033081`, `0.018%`).

---

## Proposed Upstream Fix

1. Add `double cKgetTangent;` to `IMKBilin` (initialized to `Ke` in constructor and `revertToStart()`).
2. Save `cKgetTangent = KgetTangent;` in `IMKBilin::commitState()` and restore `KgetTangent = cKgetTangent;` in `IMKBilin::revertToLastCommit()` (plus serialize in `sendSelf`/`recvSelf`).
3. Verify with (i) a standalone single-material `commit → trial → revert` unit test asserting `getTangent()` invariance, and (ii) a patched same-build A/B replay of `4st_baseline` under the identical retry schedule to confirm whether the entire frame trajectory divergence vanishes.
