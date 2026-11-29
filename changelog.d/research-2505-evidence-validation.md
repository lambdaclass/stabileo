### Fixed

#### Verify the evidence behind research benchmark results (2026-11-28)

Research CI now checks the complete CQC replay. The arch benchmark checks its reported peak against its load path, and the cantilever refinement checks verify each required force case and mesh. The reproduction commands validate fresh solver exports.

The cut-strip load cycles refine the equilibrium on both legs and report each measured snap and snap-back. The portal and shell experiments validate support reactions and complete displacement fields. Interrupted Ferrari paths restore the last completed result. Figure 9 of the spring-network study now compares bulk and shear moduli at the first plotted disorder level.
