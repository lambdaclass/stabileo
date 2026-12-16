### BREAKING (results)
#### Modal basis checks reach harmonic and Craig–Bampton (2026-12-11)

Dense and sparse harmonic modal solves and all Craig–Bampton reduction paths now check each physical mode's residual, modal mass and mass-Gram independence before using it. Harmonic uses its direct solve instead of a rejected modal basis; reduction refuses an invalid basis. Valid runs include the corresponding per-mode diagnostics, and some solver paths, diagnostics or refusals can change.
