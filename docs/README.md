# Stabileo documentation · Documentación

## Release notes · Notas de la versión

**0.6.2 (2026-11-18): corrected member recovery, design checks and generated loads / recuperación de barras, verificaciones y cargas generadas corregidas.**
[English](releases/v0.6.2.md) · [Español](releases/v0.6.2.es.md) · [Português](releases/v0.6.2.pt.md) · [Deutsch](releases/v0.6.2.de.md) · [Français](releases/v0.6.2.fr.md) · [Türkçe](releases/v0.6.2.tr.md) · [Magyar](releases/v0.6.2.hu.md)

**0.6.1 (2026-11-15): corrected member checks and snow loads (SA-2026-064…068) / verificaciones de miembros y cargas de nieve corregidas.**
[English](releases/v0.6.1.md) · [Español](releases/v0.6.1.es.md) · [Português](releases/v0.6.1.pt.md) · [Deutsch](releases/v0.6.1.de.md) · [Français](releases/v0.6.1.fr.md) · [Türkçe](releases/v0.6.1.tr.md)

**0.6.0 (2026-11-13): corrected results, explicit refusals and support motion (SA-2026-048…063; SA-2026-056 remains unfixed) / resultados corregidos, rechazos explícitos y movimiento de apoyos (SA-2026-056 sigue sin corregirse).**
[English](releases/v0.6.0.md) · [Español](releases/v0.6.0.es.md) · [Português](releases/v0.6.0.pt.md) · [Deutsch](releases/v0.6.0.de.md) · [Français](releases/v0.6.0.fr.md) · [Türkçe](releases/v0.6.0.tr.md)

**0.5.0 (2026-11-07): wrong results fixed in design, the solver and dynamics, every open wrong-result defect contained (SA-2026-025…047) /
resultados incorrectos corregidos en diseño, solver y dinámica, cada error de resultado abierto contenido.**
[English](releases/v0.5.0.md) · [Español](releases/v0.5.0.es.md) · [Português](releases/v0.5.0.pt.md)

**0.4.0 (2026-10-28): the design module, off by default, and four safety fixes (SA-2026-021…024) /
el módulo de diseño, apagado por defecto, y cuatro correcciones de seguridad (SA-2026-021…024).**
[English](releases/v0.4.0.md) · [Español](releases/v0.4.0.es.md) · [Português](releases/v0.4.0.pt.md)

**0.3.0 (2026-10-21): sixteen more fixes, every safety advisory published / dieciséis
correcciones más, todos los avisos de seguridad publicados.** [English](releases/v0.3.0.md) ·
[Español](releases/v0.3.0.es.md) · [Português](releases/v0.3.0.pt.md)

**0.2.0 (2026-10-18): results change, re-run your projects / los resultados cambian, volvé a
calcular tus proyectos.** [English](releases/v0.2.0.md) · [Español](releases/v0.2.0.es.md) ·
[Português](releases/v0.2.0.pt.md)

## User guide · Guía de usuario

How to use each mode and the theory behind it, written to be read like course notes. No
programming or GitHub knowledge needed.

Cómo usar cada modo y la teoría que hay detrás, escrita para leerse como un apunte. No hace falta
saber programar ni conocer GitHub.

| | English | Español |
|---|---|---|
| **Start here** | **[Guide contents](guide/en/README.md)** | **[Índice de la guía](guide/es/README.md)** |
| 1 | [Getting started](guide/en/01-getting-started.md) | [Primeros pasos](guide/es/01-primeros-pasos.md) |
| 2 | [Basic mode in 2D](guide/en/02-basic-2d.md) | [Modo Básico en 2D](guide/es/02-basico-2d.md) |
| 3 | [Basic mode in 3D](guide/en/03-basic-3d.md) | [Modo Básico en 3D](guide/es/03-basico-3d.md) |
| 4 | [Advanced tools in Basic mode](guide/en/04-advanced-tools.md) | [Funciones avanzadas del modo Básico](guide/es/04-funciones-avanzadas.md) |
| 5 | [PRO mode](guide/en/05-pro.md) | [Modo PRO](guide/es/05-pro.md) |
| 6 | [Theory](guide/en/06-theory.md) | [Fundamentos teóricos](guide/es/06-fundamentos-teoricos.md) |

**Solved exercises · Ejercicios resueltos:** [English](https://stabileo.com/en/learn/) ·
[Español](https://stabileo.com/es/learn/) · [Português](https://stabileo.com/pt/learn/)

The [blog](https://stabileo.com/en/blog/) goes deeper into specific questions, with the numbers
computed by the engine and the editor embedded.

El [blog](https://stabileo.com/es/blog/) profundiza en temas puntuales, con los números calculados
por el motor y el editor embebido.

---

## Technical documentation

For contributors and for anyone who wants to look inside the engine. In English.

### Conventions and solver surface

- [SOLVER_REFERENCE.md](SOLVER_REFERENCE.md): coordinate conventions, model objects, outputs and where the app, the engine and the AI backend meet
- [ADR 0001: Z-up coordinate system](adr/0001-z-up-coordinate-system.md)
- [engine/README.md](../engine/README.md): the Rust engine's API and analysis types
- [AI_MODELING_WORKFLOW.md](AI_MODELING_WORKFLOW.md): how AI build and review flows use the structured model and the solver
- [QUICKSTART.md](QUICKSTART.md): the shortest path from an empty canvas to a solved beam, with the conventions that matter

### Building codes

- [building-codes/docs/README.md](../research/papers/building-codes/docs/README.md): the codes Stabileo implements and plans, coverage by role, and the graph of which code derives from which
- [building-codes/docs/METHOD.md](../research/papers/building-codes/docs/METHOD.md): how a code is found, broken down, verified with three sources and encoded, and how to contribute one
- [building-codes/docs/RELATIONS.md](../research/papers/building-codes/docs/RELATIONS.md): value-by-value comparisons, and rules one code covers that others leave silent
- [code-profiles/README.md](code-profiles/README.md): the profile format, with the source weights a value needs before it counts as checked

### Verification

- [VERIFICATION.md](VERIFICATION.md): testing philosophy, fuzzing and invariants
- [security/THREAT_MODEL.md](security/THREAT_MODEL.md): assets, actors and trust boundaries
- [security/AUDIT.md](security/AUDIT.md): security audit findings and their status
- [BENCHMARKS.md](BENCHMARKS.md): validation coverage against analytical and reference solutions
- [testing/docs/CERTIFY.md](../testing/docs/CERTIFY.md): result certificates: rigorous error bounds on solver output, proved sound in Lean
- [testing/docs/ASSEMBLY.md](../testing/docs/ASSEMBLY.md): cross-path assembly oracle: every path that builds the same K, loads, M or K_G compared entry by entry on random models
- [testing/docs/KANI.md](../testing/docs/KANI.md): Kani proofs of the element kernels, interval rounding and sparse index code, and how to run them safely
- [testing/docs/SYMBOLIC.md](../testing/docs/SYMBOLIC.md): frame element matrices derived symbolically from first principles and checked exactly against the Rust kernels
- [testing/docs/DESIGN_EXAMPLES.md](../testing/docs/DESIGN_EXAMPLES.md): every design check, clause by clause, against published worked examples (AISC, SCI, JRC, INTI-CIRSOC), with the discrepancies found and their root causes
- [testing/docs/FEATURE_MATRIX.md](../testing/docs/FEATURE_MATRIX.md): which model features each analysis supports or refuses, generated by a test that checks every pair against an independent reference
- [testing/docs/SECTIONS_CONNECTIONS.md](../testing/docs/SECTIONS_CONNECTIONS.md): section properties against exact forms and an independent FE solve, catalogue and material data against producer tables and standards, connection checks against published worked examples
- [testing/docs/LOADS.md](../testing/docs/LOADS.md): load generation and combinations checked clause by clause against the CIRSOC texts and published worked examples

### Roadmaps and project state

- **[roadmap/README.md](roadmap/README.md): start here.** Which roadmap document is for what, its status and owner, and where the backlog and its GitHub issues live
- [testing/docs/DASHBOARD.md](../testing/docs/DASHBOARD.md): verification metrics per release, generated by `scripts/verification-metrics.py`
- [testing/docs/MATURITY.md](../testing/docs/MATURITY.md): the highest verification level of every analysis, element family and design check, with evidence
- [SAFETY_ADVISORIES.md](SAFETY_ADVISORIES.md): what happens when a released version produced a wrong or unconservative result; advisories in [advisories/](advisories/)
- [WORKFLOW.md](WORKFLOW.md): how work is done (branches, PRs, review, waves, labels)
- [POSITIONING.md](POSITIONING.md): what Stabileo is and is not, its competitive wedge and the order it expands in
- [CHANGELOG.md](../CHANGELOG.md)

### Research

- [archive/README.md](archive/README.md): superseded documents, kept for history
- [research/README.md](research/README.md): background on shell element selection, solver architecture, safety hardening and numerical methods
