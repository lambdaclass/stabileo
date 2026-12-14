# Paper 18: Energy Lower Bounds for Idealized Biaxial Yielding and Elastic Diaphragm Torsion under Two-Component Excitation

**Authors:** Federico Carrone¹,²\*, Bautista Chesta¹,², and Diego Kingston¹,²  
¹ *Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina* · ² *Stabileo* · \*`mail@fcarrone.com`

Working draft formalizing 36 self-contained Lean 4 theorems in `BiaxialTorsion/` (`Core.lean`, `BiaxialYieldInteraction.lean`, `TorsionalCoupling.lean`, `PerimeterSpineCure.lean`) paired with a 52-pair real horizontal strong-motion RK4 benchmark (`code/verify_biaxial.py`, `0/936` lower-bound violations).

## Files

- `paper.pdf` / `main.typ` — Compiled 7-page working-draft PDF and Typst source
- `paper.md` — Markdown summary synced with `main.typ`
- `refs.bib` — Audited BibTeX references
- `code/verify_biaxial.py` & `code/verified_results.json` — 52-pair RK4 IDA benchmark suite (`936` scalar lower-bound comparisons, `0` violations)
- `code/generate_figures.py` & `figures/*.svg` — 4 Computer-Modern SVG figures
- `scripts/check-axioms.sh` — Static source audit + `#print axioms` audit across all 36 `BiaxialTorsion` theorems

## Verification

```bash
lake build BiaxialTorsion
bash papers/tier-b/18-3d-biaxial-torsion/scripts/check-axioms.sh
```
