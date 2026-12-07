# Phase 3 Discovery Report: Real Same-Station Mainshock–Aftershock Sequences (`284` Disjoint Historical Doublets) & Simulated Drift/Frequency Screening Blind Spots

**Authors:** Federico Carrone, Bautista Chesta, and Diego Kingston (FIUBA / Stabileo)  
**Date:** December 2026  
**Code & Data:** [`run_real_ms_as_study.py`](run_real_ms_as_study.py) · [`verified_ms_as_results.json`](verified_ms_as_results.json)  
**Zero-`sorry` Lean 4 Proof:** [`BiaxialCollapse.zero_residual_collapse_margin_blindspot`](../../../../lean/BiaxialCollapse/LpYieldCollapse.lean)

---

## 1. Executive Summary & Honest Engineering Dividing Line

Instrumented post-earthquake screening often monitors **residual interstory drift (`RIDR < 0.2%`)** and **ambient-vibration fundamental frequency shifts (`|Δf₁/f₁|`)**. *(Important scope note: a simulated `RIDR < 0.2%` cutoff is a **numerical screening proxy**, NOT an equivalent to an actual **ATC-20** green placard, which uses a comprehensive multi-factor visual inspection of structural cracking, spalling, joint damage, and falling hazards; similarly, FEMA P-58 addresses probabilistic loss assessment rather than rapid tagging.)*

We extracted **284 disjoint chronological same-station, same-channel historical earthquake doublets** from our 750-record strong-motion catalog (filtering 8 overlapping same-day seismic windows, e.g., 2021-12-20 Petrolia M5.7/M6.2 occurring 12 s apart; note chronological same-station pairing includes both tight aftershock sequences and a few multi-year pairs such as 2011→2016 Christchurch `NZ.NBLC.HN2`) and evaluated `1.06×` fine-bracketed first-collapse scale factors ($\lambda_1$ shock 1 alone, $\lambda_2$ shock 2 alone, and $\lambda_{\text{seq}}$ real historical sequence `shock 1 → calm ringdown → shock 2`) on **Modern Ductile Steel SMFs** ($\Lambda = 1.0$) and **Pre-Code Non-Ductile RC** SDOF oscillators ($\Lambda = 0.18$, Haselton et al. 2008). Every near-unity trap listed below was **directly re-verified at exact unscaled `1.0000×` amplitude** (no bracketing or resurrection ambiguity):

1. **Directly Verified Exact-`1.0000×` Historical Sequence-Collapse Traps:**
   - **2016 Amatrice (`0.361g`) → 2016 Norcia (`0.485g`, 67 days later) at `IT.NRC.HGE` (Pre-Code RC — passes BOTH drift & frequency screening proxies!):** At exact `1.0×`, survives Amatrice alone (`peak drift = 0.72%`, `λ₁ = 2.55`), survives Norcia alone (`peak drift = 2.62%`, `λ₂ = 1.06`), yet **collapses (`≥ 8.0%`) under the unscaled `1.0×` historical sequence (`λ_seq = 0.97`)** — even though post-Amatrice simulated residual drift is **`RIDR = 0.127%` (`< 0.2%`)** and ambient frequency ratio is **`f/f₀ = 0.9985` (`-0.15%` shift)**.
   - **2011 Feb Christchurch (`0.318g`) → 2011 June Christchurch (`0.212g`, 111 days later) at `NZ.SHLC.HN2` (Pre-Code RC):** At exact `1.0×`, survives Feb alone (`1.78%`, `λ₁ = 1.21`) and June alone (`1.83%`, `λ₂ = 2.06`), yet collapses in sequence (`λ_seq = 0.69`, post-shock-1 `RIDR = 1.00%`).
   - **1999 Izmit (`0.375g`) → 1999 Düzce (`0.524g`, 87 days later) at `TK.8101.HNE` (Modern Ductile SMF):** At exact `1.0×`, survives Izmit alone (`2.20%`, `λ₁ = 2.44`) and Düzce alone (`2.62%`, `λ₂ = 1.17`), yet collapses in sequence (`λ_seq = 0.96`, post-shock-1 `RIDR = 1.21%`).
   - **2011 Feb → June Christchurch at `NZ.REHS.HN1` (Modern Ductile SMF):** At exact `1.0×`, survives Feb alone (`5.26%`, `λ₁ = 1.03`) and June alone (`4.44%`, `λ₂ = 1.10`), yet collapses in sequence (`λ_seq = 0.92`, post-shock-1 `RIDR = 4.83%`).
2. **Aggregate Statistics Across 284 Disjoint Real Historical Doublets:**
   - **40%–43%** of valid doublets (`253–276` finite-bracket runs; the remaining `8–31` doublets exceed the `20×` upper IDA cap on very weak records) drop collapse capacity by `> 10%`, **`21%–22%`** drop by `> 20%`, and worst-case sequence drops reach **`-50.7%`** (Modern SMF: `2013 Cook Strait → Lake Grassmere` at `NZ.WDFS.HN1`) to **`-53.7%`** (Pre-Code RC: `2011-12-23 M5.8 → M5.9 Christchurch`, 80 min apart, at `NZ.REHS.HN1`, `RIDR = 0.56%`, `f/f₀ = 0.992`).
3. **Honest Dividing Line (Systematic 120-Mainshock × 60-Aftershock IDA Audit & Lean Scope):**
   - For **Modern Ductile SMFs** ($\Lambda = 1.0$) with **`RIDR < 0.2%`**, random-aftershock median collapse capacity drops only **`3%–7%`**.
   - For **Pre-Code Non-Ductile RC** ($\Lambda = 0.18$), symmetric cyclic mainshocks that leave **`RIDR < 0.2%` AND `f/f₀ ≥ 0.97`** can exhaust up to `70%` of cyclic deterioration reserve (`My_rem = 0.55`) and cut median aftershock collapse capacity by up to **`-40.7%`** (`seddon2013_NZ_VUWS_HN1`, `RIDR = 0.100%`, `f/f₀ = 0.970`). *(Note: the accompanying Lean 4 theorem [`zero_residual_collapse_margin_blindspot`](../../../../lean/BiaxialCollapse/LpYieldCollapse.lean) constructs an idealized low-stiffness-degradation parameter regime; its field relevance depends on experimentally calibrated strength-vs-stiffness degradation coupling in real RC components.)*

---

## 2. Verified Summary Table (`284` Disjoint Historical Same-Station Doublets)

| Archetype | Valid Doublets | Median $\lambda_{\text{seq}}/\min(\lambda_1,\lambda_2)$ | 10th Pct | Worst Drop | `> 10%` Loss | `> 20%` Loss | `RIDR<0.2%` & `>10%` Loss | **Exact-`1.0×` Sequence Traps** |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Modern Ductile SMF** ($\Lambda = 1.0, c_k = 0.5$) | `253` | `0.937×` | `0.674×` | **`0.493× (-50.7%)`** | `104 (41.1%)` | `57 (22.5%)` | `2` | **`2`** (`Izmit→Düzce`, `Chch Feb→Jun`) |
| **Pre-Code Non-Ductile RC** ($\Lambda = 0.18, c_k = 0.5$) | `273` | `0.947×` | `0.707×` | **`0.463× (-53.7%)`** | `108 (39.6%)` | `60 (22.0%)` | `6` | **`6`** (incl. `Amatrice→Norcia` at `0.127%` RIDR; 1 multi-yr pair) |
| **Pre-Code Non-Ductile RC** ($\Lambda = 0.18, c_k = 0.1$) | `276` | `0.934×` | `0.702×` | **`0.467× (-53.3%)`** | `119 (43.1%)` | `59 (21.4%)` | **`8`** | **`6`** (Christchurch & Kaikōura; 1 multi-yr pair) |
