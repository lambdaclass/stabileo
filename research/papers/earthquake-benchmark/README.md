# Real Strong-Motion Benchmark & 750-Record Extended Catalog (`earthquake-benchmark/`)

**Authors:** Federico Carrone, Bautista Chesta, and Diego Kingston

An open-access, **100% real-waveform** strong-motion benchmark with **zero synthetic records**, available in two provenance-tracked tiers:

1. **Base Curated Catalog (`data/real_catalog_waveforms.npz`, `data/catalog_manifest.json`):** **149 horizontal accelerograms** from **21 historical earthquakes (1999–2023)** across 5 public institutional seismic archives (INGV/ESM v3.0, GeoNet NZ, EarthScope/IRIS, SCEDC, NCEDC). Used in Papers `04`, `05`, `06`, `07`, `09`, `16`, `17`, and `19`.
2. **Extended Real Strong-Motion Catalog (`data/extended_catalog_waveforms.npz`, `data/extended_catalog_manifest.json`):** **750 horizontal accelerograms** from **116 historical earthquakes** (`149` base + `601` USGS/FDSN-discovered extension records: `414` `moderate_regional`, `140` `crustal_strong`, `123` `near_fault_pulse`, `73` `subduction_long_duration`). Used to stress-test Paper 17 separation rules, Phase-2 Floor Response Spectra (`explorations/phase2_floor_spectra/`), and Phase-2 calibrated separation rules + Kelvin–Voigt contact pounding (`explorations/phase2_separation_fix/`).

> **Methodological & Scope Disclosure (What This Benchmark Does — and Does Not — Prove):**
> For deductive optimal-control lower bounds (`RockingOverturning`, `FrictionIsolator`), `0 / 149` numerical violations is **not** physical validation of full 3D buildings — it measures **empirical tightness** (how close real broadband records come to the worst-case $L^2$ instanton) and **simulator-to-theorem consistency**. For building-code studies (Papers 17 & 19 and Phase-2 Tracks B & C), the 750-record / 116-event catalog quantifies real-earthquake exceedance rates of code separation rules (`EC8`, `DDC`, `ASCE 7-22`, `CIRSOC 103`) and floor-spectrum caps (`4.0 × PGA`) without relying on a small or hand-picked ground-motion set.

---

## 1. Empirical Tightness & Spectral-Bandwidth Results (`149`-Record Base Catalog)

| Paper / Library | Idealized Model & Metric | RK4 Consistency Violations | Closest Real Historical Record (`Min / Lean 4 Floor`) | Key Empirical Measurement |
| :--- | :--- | :---: | :--- | :--- |
| **Paper 6** (`RockingOverturning`) | **Tall Rocking Bridge Pier** ($b{=}1.5\,\mathrm{m}, h{=}6.0\,\mathrm{m}, r{=}0.912$; floor $I_A^* = 0.3110\,\mathrm{m/s}$) | **0 / 149** | **12.40×** (`1999 İzmit TK.8101.HNN`, $I_A = 3.857\,\mathrm{m/s}$) | 10th pct $= 9.30\,\mathrm{m/s}$, median $= 72.35\,\mathrm{m/s}$. |
| **Paper 7** (`FrictionIsolator`) | **Hospital FPS Isolator** ($\mu{=}0.377$; exact Bellman floor $I_A^* = 0.3491\,\mathrm{m/s}$) | **0 / 149** | **4.55×** (`2023 Elbistan TK.4612.HNN`, $I_A = 1.588\,\mathrm{m/s}$) | 10th pct $= 3.00\,\mathrm{m/s}$, median $= 18.95\,\mathrm{m/s}$; Den Hartog (1931) overestimates capacity up to $2\times$. |
| **Paper 7** (`FrictionIsolator`) | **Low-Friction LNG FPS** ($\mu{=}0.180$; exact Bellman floor $I_A^* = 0.2126\,\mathrm{m/s}$) | **0 / 149** | **6.15×** (`1999 İzmit A.YPT.HNN`, $I_A = 1.308\,\mathrm{m/s}$) | 10th pct $= 2.79\,\mathrm{m/s}$, median $= 20.63\,\mathrm{m/s}$. |
| **Paper 9** (`StochasticFragility`) | **Strong-Motion ($D_{5\text{--}95}$) Parseval Bandwidth** ($1 \le N_{\mathrm{eff}} \le N_{\mathrm{PR}} \le m$) | **0 / 149** | Min $N_{\mathrm{eff}} = \mathbf{2.69}$ (`2016 Norcia 3A.MZ24.HNN`) | Near-fault pulses ($n=88$, median $12.36$) are **$2.49\times$ narrower** than subduction records ($n=27$, median $30.75$). |

---

## 2. Base (`149`) & Extended (`750`) Catalog Provenance

Every waveform in `real_catalog_waveforms.npz` (`149` records, `100 Hz`) and `extended_catalog_waveforms.npz` (`750` records, `50–100 Hz`, 16-bit scaled linear storage with $>96\,\mathrm{dB}$ dynamic range and $<0.002\%$ Arias quantization error) is labeled `source_type = "real_recorded"` with full REST provenance and SHA-256 digests in the manifests:

| Data Center / Archive | Base Catalog (`149`) | Extended Catalog (`750` / `116` Events) |
| :--- | :---: | :--- |
| **INGV / ORFEUS ESM v3.0** (`doi:10.13127/esm.3`) | `74` | 2023 Kahramanmaraş ($M_w 7.8 / 7.5$), 1999 Chi-Chi, İzmit, Düzce, 2016 Norcia & Amatrice, 2009 L'Aquila, 2020 Samos |
| **GeoNet New Zealand FDSN** | `30` | 2011 Christchurch, 2010 Darfield, 2016 Kaikoura + regional strong-motion events |
| **EarthScope / IRIS FDSN** | `22` | 2015 Illapel, 2014 Iquique, 2021 Chignik, 2018 Anchorage + USGS-discovered subduction/crustal events |
| **SCEDC Caltech & NCEDC Berkeley FDSN** | `23` | 2019 Ridgecrest, 2010 El Mayor-Cucapah, 2004 Parkfield, 2014 South Napa, 2022 Ferndale + California catalog extension |
| **Total (100% Real Recorded, Zero Synthetics)** | **149** (`21` events) | **750** (`116` events: `414` regional, `140` crustal strong, `123` near-fault pulse, `73` subduction) |

> **Quality-Control Note:** Station `TK.4614` (2023 Pazarcık) is flagged `esm:quality="bad"` by INGV/ESM due to concrete-pad pedestal bouncing and is excluded in favor of verified AFAD near-fault stations.

---

## 3. Reproduction

```bash
# 1. Re-acquire the 149-record base catalog or 750-record extended catalog
nix develop --command python3 earthquake-benchmark/code/fetch_records.py

# 2. Run the 149-record RK4 empirical tightness & simulator-consistency sweep
nix develop --command python3 earthquake-benchmark/code/run_earthquake_benchmark.py

# 3. Run the 750-record Phase-2 Floor Response Spectra & Separation/Contact suites
nix develop --command python3 explorations/phase2_floor_spectra/run_floor_spectra_study.py
nix develop --command python3 explorations/phase2_separation_fix/run_separation_fix_and_contact.py
```
