<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/stabileo-horizontal-color-fondo-oscuro.svg">
    <img src="docs/brand/stabileo-horizontal-color-fondo-claro.svg" alt="Stabileo" width="300" />
  </picture>
</p>

<p align="center">
  <strong>Structural analysis, in a browser tab.</strong><br>
  Free, open-source software for structural analysis and design. The solver runs on your own
  computer, inside the browser.
</p>

<p align="center">
  <a href="https://stabileo.com"><strong>Open the editor</strong></a> ·
  <a href="docs/guide/en/README.md"><strong>Read the guide</strong></a> ·
  <a href="https://stabileo.com/en/research/">Research</a> ·
  <a href="https://stabileo.com/en/blog/">Blog</a> ·
  <a href="https://discord.gg/Q53rp7FKXA">Discord</a> ·
  <a href="README.es.md">Leer en español</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue.svg" alt="License"></a>
  <a href="https://github.com/lambdaclass/stabileo/actions/workflows/ci.yml"><img src="https://github.com/lambdaclass/stabileo/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/lambdaclass/stabileo/tags"><img src="https://img.shields.io/github/v/tag/lambdaclass/stabileo?label=version&sort=semver" alt="Version"></a>
  <a href="https://github.com/lambdaclass/stabileo/stargazers"><img src="https://img.shields.io/github/stars/lambdaclass/stabileo?style=flat" alt="Stars"></a>
  <a href="https://discord.gg/Q53rp7FKXA"><img src="https://img.shields.io/badge/Discord-join-5865F2?logo=discord&logoColor=white" alt="Discord"></a>
</p>

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/media/stabileo-ai-shed.gif" alt="Stabileo AI drafts a 15 by 30 m steel shed with Howe trusses from one sentence; once applied, the solver computes it and the members show their utilization" width="100%" /></td>
    <td width="50%" valign="top"><img src="docs/media/stabileo-ai-floor-plans.gif" alt="Given an image of a two-storey house's floor plans, Stabileo AI builds its reinforced concrete structure in PRO; once applied, the solver computes it and the slabs show their bending moments" width="100%" /></td>
  </tr>
  <tr>
    <td valign="top"><b>A shed from one sentence.</b> Asked for a 15 × 30 m gable shed with Howe trusses, Stabileo AI drafts it; you apply it, the solver computes it, and each member shows its utilization (σ/fy).</td>
    <td valign="top"><b>A concrete structure from floor plans.</b> Given an image of a house's plans, it lays a grid on the walls and builds columns, beams and slabs in PRO; the result shows the slab moments.</td>
  </tr>
</table>

<p align="center"><sub>
  A preview of <strong>Stabileo AI</strong>, which is in development. Both recordings are the app
  itself: the panel, the draft, the solve and the results. The assistant's replies are scripted, the
  wait is shown sped up next to its estimated real duration, and the app's notices are hidden.
</sub></p>

**Status:** Basic and PRO are available and used by students, teachers and engineers. Code design
(reinforcement sheets, detailing, connections), Education and Stabileo AI are in development.
**Want to help?** Pick an issue labelled [good first issue](https://github.com/lambdaclass/stabileo/labels/good%20first%20issue) or
[help wanted](https://github.com/lambdaclass/stabileo/labels/help%20wanted), reproduce a paper in [Stabileo Research](research/CONTRIBUTING.md),
review a translation in your language, or come and talk to us on [Discord](https://discord.gg/Q53rp7FKXA). See
[Contributing](#contributing).

---

## What it is

Stabileo is structural analysis and design software that runs in any modern browser. You model,
load, solve and read results in 2D and 3D. The analysis engine is written in Rust and compiled to
WebAssembly, so it runs on your own computer: the model is not sent to a server to be solved.
It is free to use; with a free account you also keep your projects in the cloud and open them
from any computer.

It was born in the structures courses at [FIUBA](http://www.fi.uba.ar/) (University of Buenos
Aires), and it keeps that origin: besides giving the answer, **it shows the working**: the degree
of indeterminacy, the stiffness matrix step by step, which torsion theory applies to a section and
why.

## The modes

| Mode | Status | What it does |
|------|--------|--------------|
| **Basic** | Available | Frame and truss structures in 2D and 3D. Axial, shear and moment diagrams, stresses, and advanced tools: kinematic analysis, section analysis, second order, buckling, modal analysis, plastic collapse, influence lines and the stiffness method step by step. Models load from Excel templates, save to a file or to your account, or travel in a link. |
| **PRO** | Available | Finite elements and complex models: slabs and walls as plates and shells, constraints, code-based load generation, import from AutoCAD (DXF), Excel or IFC, and dynamic, staged and non-linear analysis. Code design (reinforcement, detailing and connections) is a separate switch in PRO, still in development and off by default. |
| **Research** | Available | Published papers and classic benchmarks reproduced on the Stabileo engine, each one runnable in the browser and compared with its source. |
| **Tools and games** | Available | Calculators and live diagrams, including Mohr's circle in 2D and 3D, and a game for practising which diagram is the right one. |
| **Education** | In development | The teacher writes an exercise inside the app and hands it out as a link. The student solves it without the result in view and hands the answers back as a file or a short code. |
| **Stabileo AI** | In development | An assistant that builds, reviews and explains models on the same structured model and the same solver you use. The panel is already in the editor and works with your own Anthropic (Claude) or OpenAI key, kept only in your browser; in PRO it also reads images of floor plans and builds the concrete structure on a grid. Stabileo's own AI service comes later. The AI proposes; the solver decides. |

<table>
  <tr>
    <td width="50%"><img src="docs/guide/en/img/basic-2d-moments.webp" alt="Bending moment diagram of a portal frame in Basic 2D" /></td>
    <td width="50%"><img src="docs/guide/en/img/basic-kinematic.webp" alt="Kinematic analysis showing a hidden mechanism the degree formula misses" /></td>
  </tr>
  <tr>
    <td><sub>Basic 2D: the moment diagram of a portal frame, with the results table.</sub></td>
    <td><sub>Kinematic analysis: the degree formula says zero, the stiffness matrix finds the mechanism.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="web/public/screenshots/3d-industrial-800.webp" alt="A steel industrial building in Basic 3D, with its members coloured by axial force" /></td>
    <td width="50%"><img src="docs/screenshots/pro-building-en.webp" alt="A seven-storey reinforced concrete building in Stabileo PRO, with the slab bending moments shown as contours" /></td>
  </tr>
  <tr>
    <td><sub>Basic 3D: an industrial building, its members coloured by axial force.</sub></td>
    <td><sub>PRO: a seven-storey concrete building, the slab moments as contours.</sub></td>
  </tr>
</table>

## Checked, in numbers

<!-- readme-facts:start -->
- **616** tests that check the engine against published sources: benchmarks such as NAFEMS and MacNeal–Harder, verification manuals, textbook problems and other programs' answers ([`engine/tests/validation`](engine/tests/validation)).
- **29** papers and classic benchmarks reproduced in [Stabileo Research](https://stabileo.com/en/research/), runnable in the browser; **4** of them compared figure by figure with the published paper. The catalogue holds **79** papers ([`research/papers.yaml`](research/papers.yaml)).
- **32** ready-to-solve examples in PRO, from a first plane frame to a tower of 3,414 members.
- The interface in **16** languages: Spanish, English, Portuguese, German, French, Turkish, Italian, Chinese, Dutch, Russian, Indonesian, Japanese, Vietnamese, Korean, Polish and Hungarian.
<!-- readme-facts:end -->

These numbers are measured from the repository by [`scripts/readme-facts.py`](scripts/readme-facts.py),
and CI fails when they fall out of date (`make readme.facts` rewrites them).

Each Research page runs in the browser and puts its numbers next to the paper's, differences
included:

<table>
<tr>
<td width="33%" valign="top"><a href="https://stabileo.com/en/research/mechanics/gay-neto-2014/"><img src="web/public/research-thumbs/gay-neto-2014.svg" alt="A riser lifted off the seabed" width="100%"></a><br><b>A riser lifted off the seabed</b><br><sub>An 835 m line pulled off the seabed: a geometrically exact rod with seabed contact, checked element by element against the authors' code.</sub></td>
<td width="33%" valign="top"><a href="https://stabileo.com/en/research/fracture/shauer-2025/"><img src="web/public/research-thumbs/shauer-2025.webp" alt="Phase-field fracture of a notched plate" width="100%"></a><br><b>Phase-field fracture of a notched plate</b><br><sub>An AT2 phase-field crack forms and runs, checked step by step against the author's code.</sub></td>
<td width="33%" valign="top"><a href="https://stabileo.com/en/research/benchmarks/mattiasson-elastica/"><img src="web/public/research-thumbs/mattiasson-elastica.svg" alt="Cantilever elastica" width="100%"></a><br><b>Mattiasson: cantilever elastica</b><br><sub>A cantilever curls under a tip force; the corotational solver against elliptic integrals and Mattiasson's table.</sub></td>
</tr>
<tr>
<td width="33%" valign="top"><a href="https://stabileo.com/en/research/mechanics/heyman-1966/"><img src="web/public/research-thumbs/heyman-1966.svg" alt="How thin can a stone arch be?" width="100%"></a><br><b>How thin can a stone arch be?</b><br><sub>Heyman's least thickness of a masonry arch and the collapse load of a ring, from a linear program over every hinge mechanism.</sub></td>
<td width="33%" valign="top"><a href="https://stabileo.com/en/research/benchmarks/dadeppo-arch-1975/"><img src="web/public/research-thumbs/dadeppo-arch-1975.svg" alt="DaDeppo–Schmidt deep arch" width="100%"></a><br><b>DaDeppo–Schmidt deep arch</b><br><sub>A 215° arch under a crown load, traced by the arc-length solver and checked against the published limit load.</sub></td>
<td width="33%" valign="top"><a href="https://stabileo.com/en/research/optimization/andreassen-2011/"><img src="web/public/research-thumbs/andreassen-2011.svg" alt="Topology optimization of an MBB beam" width="100%"></a><br><b>Topology optimization of an MBB beam</b><br><sub>Material redistributed with SIMP, both filters compared against the authors' code.</sub></td>
</tr>
</table>

## Desktop app (alpha)

Stabileo also runs as an app on Windows, macOS and Linux, with the same engine and your projects
as `.ded` files on disk. It is an unsigned alpha for testers that updates itself.

- **macOS 15+:** `curl -fsSL https://raw.githubusercontent.com/lambdaclass/stabileo/desktop-update-feed/install.sh | sh`
- **Windows** (PowerShell): `irm https://raw.githubusercontent.com/lambdaclass/stabileo/desktop-update-feed/install.ps1 | iex`
- **Linux:** `curl -fsSL https://raw.githubusercontent.com/lambdaclass/stabileo/desktop-update-feed/install.sh | sh`

Step by step, including the first-open warning: [docs/desktop/INSTALL.md](docs/desktop/INSTALL.md).
Downloads: [desktop prereleases](https://github.com/lambdaclass/stabileo/releases?q=desktop-v&expanded=true).

## Documentation

**The [Stabileo guide](docs/guide/en/README.md)** explains how to use each mode and the theory
behind it. It is written to be read like course notes, and you do not need to know GitHub or
programming to follow it: open a chapter and use the links at the bottom of each page.

| | English | Español |
|---|---|---|
| Contents | [Guide](docs/guide/en/README.md) | [Guía](docs/guide/es/README.md) |
| 1 | [Getting started](docs/guide/en/01-getting-started.md) | [Primeros pasos](docs/guide/es/01-primeros-pasos.md) |
| 2 | [Basic mode in 2D](docs/guide/en/02-basic-2d.md) | [Modo Básico en 2D](docs/guide/es/02-basico-2d.md) |
| 3 | [Basic mode in 3D](docs/guide/en/03-basic-3d.md) | [Modo Básico en 3D](docs/guide/es/03-basico-3d.md) |
| 4 | [Advanced tools](docs/guide/en/04-advanced-tools.md) | [Funciones avanzadas](docs/guide/es/04-funciones-avanzadas.md) |
| 5 | [PRO mode](docs/guide/en/05-pro.md) | [Modo PRO](docs/guide/es/05-pro.md) |
| 6 | [Theory](docs/guide/en/06-theory.md) | [Fundamentos teóricos](docs/guide/es/06-fundamentos-teoricos.md) |

Technical and contributor documentation (solver reference, verification, benchmarks, roadmaps)
is indexed in [docs/README.md](docs/README.md). The formal proofs are in [lean/](lean/) and
[verify/](verify/), and the papers in [research/](research/).

## Why Stabileo exists

Many commercial structural analysis packages cost thousands of dollars a year, run on a single
operating system, need installation and licence servers, and are closed source. Open-source
solvers such as [OpenSees](https://opensees.berkeley.edu/) are powerful, but they are driven by
scripts and have no visual interface of their own.

- **Local computation.** The solver runs in your browser through WebAssembly: the model is solved
  on your computer, not on a server.
- **Live recalculation.** With live calculation turned on, moving a node, changing a load or
  resizing a section solves the model again and updates the results.
- **Explained results.** The advanced tools lay out the formulas, the data and the intermediate
  steps. Kinematic analysis, section analysis and the step-by-step stiffness method show *why* a
  result is what it is, including when the formula you were taught does not apply.
- **Open source.** The engine and the interface are published under AGPL-3.0 and can be audited
  and modified.

## The blog

Long pieces on how the solver works and the decisions behind it, in English, Spanish and
Portuguese. Every figure in them is computed by the engine before the prose is written, and
several posts embed the real editor on the model they describe. Two to start with:

- [What free software computes, and what it does not explain](https://stabileo.com/en/blog/conceptual-side-advanced-tools/): where the free tools stop
- [The determinism boundary](https://stabileo.com/en/blog/the-determinism-boundary/): why an AI agent must not do the arithmetic

**[Read all the posts on the blog →](https://stabileo.com/en/blog/)**

## Under the hood

- **Engine:** Rust, compiled to WebAssembly. Direct stiffness method for frames and trusses, MITC4
  and DKT elements for plates and shells, sparse Cholesky factorisation for large models.
- **Interface:** Svelte 5 and TypeScript, Three.js for 3D, KaTeX for the step-by-step equations.
- **Validation:** checked against analytical solutions, NAFEMS benchmarks, the ANSYS Verification
  Manual, Code_Aster and textbook problems. See [BENCHMARKS.md](docs/BENCHMARKS.md) and
  [Checked, in numbers](#checked-in-numbers).
- **Certified results:** after a solve, the engine can prove bounds on how far its answers are from
  the exact solution, with the checks' soundness proved in Lean. See
  [CERTIFY.md](testing/docs/CERTIFY.md).

<details>
<summary><strong>What the engine can solve</strong></summary>

The engine implements more than any single mode exposes today; the modes above say what is
reachable from the interface.

- 2D and 3D linear static, second order (P-Δ), linear buckling, modal, response spectrum, time
  history, harmonic response and moving loads
- Corotational and material non-linear analysis, plastic analysis, fibre beam-column elements
- Staged construction, prestress and post-tension, cables, contact and gap, non-linear
  soil-structure interaction
- Initial imperfections, residual stress, creep and shrinkage
- Shells: MITC4 (ANS + EAS-7), MITC9, SHB8-ANS solid-shell and curved shells
- Guyan and Craig-Bampton model reduction
- Load combinations, envelopes, section analysis, stress recovery and kinematic diagnostics

</details>

## Lean 4 formal library

| Directory | What |
|---|---|
| [`lean/`](lean/) | `StructLean`: an MIT-licensed Lean 4 library for structural mechanics, seismic engineering, limit analysis and building codes. 19 libraries, 1,674 proved declarations, no `sorry`, and 11 certificate verifiers. Other Lake projects can depend on it with `subDir = "lean"`; see [lean/README.md](lean/README.md). |
| [`verify/`](verify/) | `Certify`: soundness proofs of the result certificates Stabileo's Rust solver emits. See [CERTIFY.md](testing/docs/CERTIFY.md). |
| [`research/`](research/) | Stabileo Research: published papers reproduced as experiments that run in the browser, and Stabileo's 19 open papers ([research/papers/](research/papers/)) with Zenodo DOIs and Bitcoin (OpenTimestamps) timestamps. |

## Run it locally

```bash
git clone https://github.com/lambdaclass/stabileo.git
cd stabileo/web
npm install
npm run wasm      # build the Rust engine into web/src/lib/wasm (needs Rust and wasm-pack)
npm run dev       # http://localhost:4000
```

```bash
npm test           # the web test suite
npm run build:only # production build -> web/dist/
```

Requires Node.js 22 (`.nvmrc`). With nix, `nix develop` gives the pinned Rust, Node, wasm-pack and
sccache; `make worktree NAME=fix-x` makes a worktree ready to test in seconds (dependencies cloned,
the WASM engine from a cache keyed by its sources) and `make worktree-prune` removes the finished
ones. `npm run build` also prerenders every public route by driving the
page in headless Chromium, so it needs `npx playwright install chromium` first; `dev`, `test` and
`build:only` do not.

`make test-changed` runs only the tests your branch most likely affects (related web unit tests,
the engine's unit tests and the changed test targets) and says what it skipped; `make hooks` adds
a pre-push hook that runs the web typecheck and related unit tests (`git push --no-verify` skips it).

### With accounts (backend)

The app runs fully in the browser; accounts come from an Elixir/Phoenix backend in `backend/`.
Its toolchain and PostgreSQL come from the Nix flake:

```bash
make setup         # claim an instance, start PostgreSQL, fetch deps, create and seed the DB
make backend.run   # http://localhost:4100 (4100 + INST*10)
make web.run       # http://localhost:4000 (4000 + INST*10), pointed at that backend
make test.backend  # backend tests
```

See [CLAUDE.md](CLAUDE.md) for the conventions and [specs/](specs/) for the backend design.

## Privacy

Calculations run on your computer, and autosave, preferences and open projects stay in your
browser. A model reaches our servers only when you save it to your account or attach it to a
comment, and the part of it a request is about goes to the AI provider when you use Stabileo AI.

- **Anonymous usage** (which tools are used, nothing from your models, not linked to your account)
  is on with an account and only shared without one if you choose to; you change it in Settings
  or in your profile.
- **Saved projects** are used, anonymized, to improve Stabileo only if you allow it. It starts off,
  and you turn it on when signing up or in your profile.
- **Advertising cookies** (the Meta pixel and Google Tag Manager) load only if you accept them.

Every item, with how long it is kept and how to exercise your rights, is in the
[privacy policy](https://stabileo.com/en/privacy/).

## Contributing

Stabileo is built in the open, with the people who use it. Reports, ideas, discussions and code
are all welcome.

**The best place to start is our [Discord](https://discord.gg/Q53rp7FKXA)**: it is where we chat
about the project, answer questions and discuss what comes next, in English and Spanish. Come
and say hello.

Four ways in that need no knowledge of the rest of the code:

- **Pick a labelled issue.** [good first issue](https://github.com/lambdaclass/stabileo/labels/good%20first%20issue) for a first pull request,
  [help wanted](https://github.com/lambdaclass/stabileo/labels/help%20wanted) for ones that need a little more context.
- **Reproduce a paper in Stabileo Research.** One directory under `research/` and one catalogue
  entry, opened as a pull request: see [research/CONTRIBUTING.md](research/CONTRIBUTING.md).
- **Review a translation.** If you read the interface in your own language and something sounds
  wrong, tell us; every language lives in [`web/src/lib/i18n/locales/`](web/src/lib/i18n/locales/).
- **Report what breaks.** A model that solves wrong, refuses or confuses you is the most useful
  issue there is. Attach the model's share link.

Every channel is also gathered on **[linktr.ee/stabileo](https://linktr.ee/stabileo)**:

| Channel | Language | What for |
|---|---|---|
| [Discord](https://discord.gg/Q53rp7FKXA) | English · Spanish | Chat and take part in the project |
| [WhatsApp](https://wa.me/5491138563881) | English · Spanish | Direct contact with the team |
| [X](https://x.com/Stabileoapp) | English | News and updates |
| [Instagram](https://www.instagram.com/stabileoapp/) | Spanish | New features as they ship |
| [LinkedIn](https://www.linkedin.com/company/stabileo) | Spanish | Project news |

**Code.** Pull requests are welcome. For larger changes, open an issue first to discuss the
approach. The [technical documentation](docs/README.md) is the place to start, and
[CONTRIBUTING.md](CONTRIBUTING.md) says what CI runs on each kind of change.

## Security

To report a vulnerability, email security@lambdaclass.com.

## License

[AGPL-3.0](LICENSE). The Lean library in [lean/](lean/) is MIT ([lean/LICENSE](lean/LICENSE)).

## Built by

Stabileo is backed by [Ergodic Group](https://ergodicgroup.com/) and developed by
[LambdaClass](https://lambdaclass.com), its development arm.

- **Bautista Chesta**: Civil Engineer (FIUBA), UX/UI and project management
- **Diego Kingston**: Ph.D. in Engineering (UBA), product–solver integration
- **Federico Carrone**: Founder of [LambdaClass](https://lambdaclass.com), solver lead

With contributions from mathematicians, physicists, computer engineers and computer scientists at
LambdaClass.

See [the test map](testing/README.md) for the testing techniques, their locations and when they run.
