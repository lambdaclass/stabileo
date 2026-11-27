# Research

This folder is for comparative notes, external landscape analysis, and longer-form research that should not live in the main product, benchmark, or roadmap docs.

Current documents:

- [solver_safety_and_validation_hardening.md](solver_safety_and_validation_hardening.md)
  Solver safety architecture for explicit failure modes, input validation, convergence safeguards, post-solve verification, structured diagnostics, solver-run artifacts, and frontend mutation guards.
- [automation_gaps.md](automation_gaps.md)
  Full automation gap analysis for Stabileo/Dedaliano: what is already automated, what engineers still do manually (high and medium impact), first-mover opportunities no competitor has, an automation maturity ladder, a prioritized implementation matrix, and a competitor coverage map.
- [competitive_displacement_by_step.md](competitive_displacement_by_step.md)
  Which roadmap steps displace which competitors, what each step removes from the incumbent stack, and the likely savings/positioning impact.
- [structural_engineering_software_market_research.md](structural_engineering_software_market_research.md)
  Competitor pricing and market-position research across CSI, Dlubal, Bentley, CYPE, SkyCiv, ClearCalcs, and other structural software vendors.
- [cypecad_competitive_gap_and_parity_plan.md](cypecad_competitive_gap_and_parity_plan.md)
  Unified CYPECAD note: corrected gap framing plus phased parity plan, with emphasis on RC automation, BBS, reports, and the narrower remaining genuine solver gaps.
- [rc_design_and_bbs.md](rc_design_and_bbs.md)
  Why RC design, reinforcement schedules, and later BBS generation should be explicit priorities, with solver vs product responsibilities and staged delivery order.
- [post_roadmap_software_stack.md](post_roadmap_software_stack.md)
  Best software products to build once the core roadmap lands: RC design/BBS studio, report OS, QA/review assistant, firm workspace, parametric configurators, interoperability, cloud comparison, and education.
- [ai_provider_architecture.md](ai_provider_architecture.md)
  Recommended AI integration architecture: frontend calls an internal capability-based AI layer, which routes to Claude/OpenAI/Kimi/local/future providers through backend adapters.
- [open_source_vs_hosted_ai_boundary.md](open_source_vs_hosted_ai_boundary.md)
  Recommended split between open-source AI surfaces and hosted/private AI moat: keep baseline AI usefulness in OSS, keep orchestration, scale, collaboration, and premium automation in the paid layer.
- [open_source_solver_comparison.md](open_source_solver_comparison.md)
  Comparison of Dedaliano against major open-source structural / FEA solver projects.
- [numerical_methods_gap_analysis.md](numerical_methods_gap_analysis.md)
  Large-model numerical-methods gap analysis and corrected performance priorities.
- [competitor_element_families.md](competitor_element_families.md)
  Competitor shell/element-family matrix and the highest-value remaining gaps.
- [shell_family_selection.md](shell_family_selection.md)
  Shell-family selection rules, defaults, and product guidance.
- [beyond_roadmap_opportunities.md](beyond_roadmap_opportunities.md)
  Research-backed opportunities beyond the solver roadmap: code checking, ML surrogates, FEMA P-58, topology optimization, BIM-IFC, CLT, seismic automation, generative design, and a nuanced WebGPU assessment (GPU helps visualization/postprocessing/topology, but sparse direct stays on CPU).
- [high_leverage_solver_and_product_plan.md](high_leverage_solver_and_product_plan.md)
  Code-grounded reprioritization (2026-11-22) of high-leverage solver and product bets across Waves 0–4: Physical IR compiler, Executable Design-Code IR, constrained factorization reuse + adjoint/Woodbury inverse design, sparse SOCP core (limit analysis, Strut-and-Tie, DLO), CBFEM/CSFM, CUFSM/FE fire, Prager–Synge PDE bounds, browser `certcheck` proof-carrying Memorias, certified ETABS/OpenSees second-opinion audit, `stabileo-mcp`/Python SDK, clash-free 3D rebar → BVBS, PT/staged studio, parametric configurator apps, and the Structural Intuition Lab.
- [webgpu_solver_renderer_analysis.md](webgpu_solver_renderer_analysis.md)
  WebGPU fit analysis for the renderer vs solver, with ROI and sequencing guidance.
- [cholmod_nvidia_gpu_research.md](cholmod_nvidia_gpu_research.md)
  CHOLMOD + NVIDIA GPU feasibility research for Dedaliano: architecture fit, realistic speed expectations, remote-server implications, and benchmark plan.
- [lean_formal_verification.md](lean_formal_verification.md)
  Lean formal-verification research plan for the solver core, with ROI-ranked proof targets, theorem ladder, and phased implementation strategy.
- [axiomatic_structural_mechanics_roadmap.md](axiomatic_structural_mechanics_roadmap.md)
  Research roadmap (2026-11-27) evaluating axiomatic unification and Lean 4 formalization for civil/structural engineering: forced mechanics vs. empirical material/code boundaries, minimal virtual-work/convexity core, and utility-ranked tracks (certified SOCP limit analysis & stress-field design, Prager–Synge continuum error bounds, Lean-derived beam ODE mechanics, and a time-boxed 4-page unified Lean paper wired to Stabileo).
- [one_pairing_structural_mechanics.md](one_pairing_structural_mechanics.md)
  Concise 4-page research paper (2026-11-27) accompanying `verify/Certify/DualCore.lean`, `verify/Certify/ConicSound.lean`, and `research/limit-analysis/conic-certified/`: derives eight structural-mechanics pillars from virtual work and Lorentz cones in Lean 4, demonstrates sparse Markowitz exact rational certification up to 960-member 3D buildings (`39 ms` Lean `certcheck`) and 2D RC minimum-rebar stress fields, and documents the exact boundary between forced mathematics and empirical engineering.
