# Stabileo — Structural Analysis Web App

Interactive 2D + 3D structural analysis application using the Direct Stiffness Method (DSM).
Educational tool with step-by-step solver visualization for civil/structural engineering.

## URLs

- **Producción**: https://stabileo.com (dominio custom sobre GitHub Pages)
- **Dev local**: http://localhost:4000 (`npm run dev`)
- **Repo**: https://github.com/lambdaclass/stabileo (público)

## Deploy & Hosting

- **Hosting**: GitHub Pages (dominio custom `stabileo.com` con CNAME en `web/public/`)
- **CI/CD**: GitHub Actions — cada push a `main` dispara build + deploy automático
- **Workflow**: `.github/workflows/deploy-gh-pages.yml` usa `actions/deploy-pages@v4`
- **CI adicional**: `.github/workflows/ci.yml` corre tests en cada push y PR
- **Sin límite mensual de deploys** (GitHub Pages no tiene cuota de builds dura)

### Política de deploy

- **NO pushear a main sin permiso explícito del usuario**. Solo pushear cuando él lo indique.
- Si hay cambios acumulados importantes o algo roto en producción, pedir permiso antes de pushear.
- Usar `localhost:4000` para desarrollo y previsualización de cambios. (Puerto 3000 reservado para otra app)
- Cada push a `main` dispara un build + deploy automático (~2–3 min).
- El workflow valida rutas de asset root-relative (`/assets/...`) para que el dominio custom sirva los JS/CSS bien.

## Tech Stack

- **Svelte 5** (runes: `$state`, `$derived`, `$effect`) + **TypeScript** (strict)
- **Vite 6** for build & dev server
- **Vitest** for testing (1117 tests, 22 suites)
- **Canvas 2D** for 2D rendering
- **Three.js** for 3D rendering (WebGL, Line2/LineMaterial for screen-space width bars)
- **KaTeX** for LaTeX equation rendering (DSM pedagogical wizard)
- **Pure JS solver** — no external math libraries; custom linear algebra in `matrix-utils.ts`
- **Units**: the model, the engine and every file are in SI (m, kN, kN·m, MPa); what is shown and typed is in the project's units (`store/display-units.svelte.ts`, factors in `utils/units.ts`)

## Commands

`web/config/features.json` controls which public features are compiled into the site. Vite uses the `production` entry for builds and `development` for the dev server. Vitest uses `test`. Each entry must give a boolean for `accounts`, `research`, `tools`, and `diagramGame`. Production enables accounts, research, tools and the diagram game. Sign-in itself stays off until `user_login_enabled` is turned on from the admin site's Settings page.

- `npm run dev` — Start dev server (port 4000)
- `npm run build` — Production build to `dist/`
- `npm run test` — The full Vitest gate. Runs **three passes** and fails if any fails:
  `unit` (everything, in a bounded parallel pool), `build` (the tests that shell out to a
  real `vite build`, serially) and `results` (the results snapshot gate). See `scripts/test-all.mjs` for the measurements behind the
  split — briefly: a nested production build does not occupy one worker slot, it occupies the
  machine, and Vitest's default worker count leaves the coordinator no core, which together
  made the suite exit 1 with `[vitest-worker]: Timeout calling "onTaskUpdate"` while every
  assertion passed.
- `npm run test:unit` / `npm run test:build` / `npm run test:results` — one pass on its own.
  `results` is the results snapshot gate (#716): a reference corpus solved through the app's
  path against `results-snapshots/`; after a deliberate result change, `npm run snapshots:update`
  and register it (`testing/docs/PROVENANCE.md`, "Results snapshot gate").
- `npm run test:watch` — Watch mode (the `unit` pass)
- In CI the three passes run as separate jobs (`results` as Results Snapshot): `web-unit` shards the unit pass two ways
  (`vitest run --project unit --shard=i/2`), `web-build` builds and runs the build pass. A test
  file is the unit of parallelism, so one file that runs a minute of heavy cases serially sets
  the floor for everyone — split it (see `design-families-fixture.ts`) rather than let it grow.
- E2E in CI runs in 10 shards of whole spec files balanced by measured duration
  (`scripts/e2e-shard.mjs`, weights in `e2e/shard-timings.json` for @smoke and
  `e2e/shard-timings-slow.json` for @slow). Refresh the weights from a CI run's
  `playwright-artifacts-*/.results/<suite>.json` with
  `node scripts/e2e-shard.mjs [--suite slow] --update <reports>…` when a shard runs noticeably
  longer. A shard is never shorter than its longest spec file: keep files under ~10 min.
- `@flaky` quarantines an intermittent e2e test, and only with a linked issue
  (`e2e/README.md`). The blocking runs skip it; the non-required `e2e-flaky` job runs it.
- Locally, run parallel shards with `node scripts/e2e-parallel.mjs --shards 5 [-- playwright args]`
  (preview server started first), not with N bare `playwright test --shard` launches: those share
  Playwright's transform cache, and on a spec or fixture changed since the last run one of them
  reads another's half-written entry and dies at startup with a SyntaxError. The script warms the
  cache once and gives each shard its own artifacts and report folder.
- `npm run wasm` — Build the Rust/WASM engine into `src/lib/wasm` (needs Rust and wasm-pack). Required
  to run the app or any test that solves: without it `vite.config.ts` substitutes a stub, so
  `npm run build` still succeeds in CI, but the stub's `solve_3d` returns `{}`.
- `make check.fast` from the repo root runs targeted web tests, typecheck, and cheap CI gates after `make web.deps` and `make wasm`.
- `npm run typecheck` — Explicit `tsc` gate. `npm run build` is `vite build` and does **not**
  typecheck, so a type defect can otherwise reach a commit unseen. The project carries a large
  set of pre-existing errors (mostly test fixtures building partial literals on purpose), so
  the gate compares against `scripts/typecheck-baseline.json` and fails only on **new** errors.
- `npm run typecheck:baseline` — Re-record that baseline. Review the diff before committing;
  the count should only ever go down.

## Architecture

### Stores (Svelte 5 runes, `src/lib/store/`)

| Store | File | Purpose |
|-------|------|---------|
| `modelStore` | `model.svelte.ts` | Nodes, elements, materials, sections, supports, loads. CRUD + solver dispatch |
| `uiStore` | `ui.svelte.ts` | Tool selection, UI modes, selections, panels, toasts, 2D/3D mode |
| `resultsStore` | `results.svelte.ts` | 2D + 3D results: displacements, reactions, element forces, diagrams, stress |
| `historyStore` | `history.svelte.ts` | Undo/redo via model snapshots |
| `dsmStepsStore` | `dsmSteps.svelte.ts` | Step-by-step DSM wizard data |
| `tabManager` | `tabs.svelte.ts` | Multi-tab project management with per-tab state capture/restore |
| `fileOps` | `file.ts` | File I/O, import/export, autosave, URL sharing |

### Engine (`src/lib/engine/`)

#### 2D Solver Chain
- `solver-js.ts` — Main 2D DSM solver (3 DOF/node: ux, uy, θz)
- `solver-detailed.ts` — Pedagogical variant (captures all intermediate matrices)
- `diagrams.ts` — M(x), V(x), N(x) computation + deformed shape (Hermite interpolation)
- `section-stress.ts` — Normal/shear/Von Mises stress, Jourawski shear flow

#### 3D Solver Chain
- `solver-3d.ts` — 3D DSM solver (6 DOF/node: ux, uy, uz, θx, θy, θz)
- `diagrams-3d.ts` — My(x), Mz(x), Vy(x), Vz(x), N(x), T(x) computation
- `section-stress-3d.ts` — Biaxial bending σ = N/A + Mz·y/Iz + My·z/Iy, torsion τ_T

#### Shared / Advanced
- `pdelta.ts` — Second-order P-Delta iterative analysis
- `buckling.ts` — Linear buckling (eigenvalue)
- `modal.ts` + `mass-matrix.ts` — Natural frequencies & mode shapes
- `plastic.ts` — Plastic hinge formation
- `moving-loads.ts` — Moving load envelopes
- `matrix-utils.ts` — Gaussian elimination, eigenvalue QR, matrix ops
- `spectral.ts` — Spectral analysis (seismic)

### Canvas 2D Rendering (`src/lib/canvas/`)

- `draw-diagrams.ts` — M, V, N filled polygons + color maps
- `draw-deformed.ts` — Deformed shape with hinge corrections
- `draw-loads.ts` — Load arrows, distributed loads, support symbols
- `draw-influence.ts` — Influence line diagrams
- `draw-modes.ts` — Animated modal/buckling shapes

### Three.js 3D Rendering (`src/lib/three/`)

- `create-element-mesh.ts` — Creates Line2 meshes + invisible picking helper cylinders
- `create-node-mesh.ts` — Creates node sphere meshes
- `create-load-arrow.ts` — 3D load visualization (arrows, distributed)
- `create-support-gizmo.ts` — 3D support symbols
- `deformed-shape-3d.ts` — 3D deformed shape with Hermite interpolation
- `diagram-render-3d.ts` — 3D diagram rendering (My, Mz, Vy, Vz, N, T)
- `selection-helpers.ts` — Color/selection utilities for 3D objects
- `section-profiles.ts` — Extruded section geometry for 3D visualization

### Key Components (`src/components/`)

- `Viewport.svelte` — 2D canvas: rendering, interaction, mouse handling
- `Viewport3D.svelte` — 3D WebGL viewport: Three.js scene, OrbitControls, raycasting
- `Toolbar.svelte` — Left sidebar: solve, diagrams, view, examples, file ops, config
- `FloatingTools.svelte` — Top bar: tool selection + sub-options
- `PropertyPanel.svelte` — Right panel: selected item properties
- `DataTable.svelte` — Bottom panel: tabular data (nodes, elements, materials, sections)
- `TabBar.svelte` — Multi-tab management (create, switch, rename, close)
- `dsm/StepWizard.svelte` — 9-step DSM educational wizard

## 2D/3D Mode Architecture

`uiStore.analysisMode` is one of `'2d'` | `'3d'` | `'pro'` | `'edu'`. Basic 3D and PRO are space workspaces (the 3D column below); Basic 2D and EDU are plane ones. Ask which with `uiStore.is3DWorkspace`, or `is3DWorkspace(mode)` from `lib/utils/workspace` for a mode that isn't the store's — never by comparing the mode to `'3d'` (that reads PRO as plane). `utils/__tests__/workspace-gate.test.ts` fails on a hand-written comparison.

### Key Differences Between Modes

| Aspect | 2D | 3D |
|--------|----|----|
| DOF/node | 3 (ux, uy, θz) | 6 (ux, uy, uz, θx, θy, θz) |
| Solver | `solver-js.ts` | `solver-3d.ts` |
| Diagrams | M, V, N | My, Mz, Vy, Vz, N, T |
| Renderer | Canvas 2D (`Viewport.svelte`) | Three.js (`Viewport3D.svelte`) |
| Results store | `results`, `perCase`, `perCombo`, `envelope` | `results3D`, `perCase3D`, `perCombo3D`, `envelope3D` |
| Stress | `section-stress.ts` (uniaxial) | `section-stress-3d.ts` (biaxial + torsion) |

### Mode-Aware UI Pattern

When writing UI code that depends on results (selectors, diagrams, etc.), always check the mode:

```svelte
{@const is3D = uiStore.is3DWorkspace}
{@const caseKeys = is3D ? [...resultsStore.perCase3D.keys()] : [...resultsStore.perCase.keys()]}
{@const comboKeys = is3D ? [...resultsStore.perCombo3D.keys()] : [...resultsStore.perCombo.keys()]}
```

### 3D Picking Helpers

Line2 objects (from Three.js `three-fatline`) extend `Mesh`, not `Line`. Their raycasting is unreliable in wireframe mode, so invisible cylindrical `MeshBasicMaterial` helpers (opacity: 0, radius: 0.15) are attached to each element group for raycast picking.

**Critical**: These picking helpers are tagged with `userData.pickingHelper = true`. Any code that traverses element groups and modifies material properties (opacity, color, etc.) **must skip** picking helpers:

```typescript
group.traverse((child) => {
  if (child.userData?.pickingHelper) return; // ALWAYS skip
  // ... modify material
});
```

## Structural Engineering Concepts

### Element Types
- **Frame**: 3 DOF/node in 2D (ux, uy, θz), 6 DOF/node in 3D — transmits moment
- **Truss**: 2 DOF/node in 2D (ux, uy), 3 DOF/node in 3D — axial only
- **Hinges**: per-end moment releases (`hingeStart`, `hingeEnd`) via static condensation

### Support Types
- Fixed, pinned, rollerX, rollerY, rollerZ (3D), spring (with stiffness kx/ky/kz/krx/kry/krz)
- Prescribed displacements (dx, dy, dz, drx, dry, drz)

### Load Types
- Nodal (Fx, Fy, Fz, Mx, My, Mz), distributed (qI, qJ), point-on-element (P, a), thermal (ΔT, ΔTg)
- Self-weight from material density

### Analysis Capabilities
- Linear static (2D + 3D), P-Delta, buckling, modal, plastic collapse, spectral
- Load combinations with envelope (2D + 3D)
- Influence lines for reactions and internal forces (2D)
- Moving load envelopes (2D)
- Mechanism/instability detection (collinear all-hinged nodes, post-solve displacement check)

## Conventions

- **Language**: Spanish UI, English code/comments
- **State management**: Svelte 5 runes only (`$state`, `$derived`, `$effect`). No writable/readable stores.
- **Reactivity with Maps**: Reassign the entire Map on every mutation (`model.materials = new Map(model.materials)`) to guarantee `$state` property assignment triggers. `SvelteMap` proxy `.set()`/`.delete()` don't reliably trigger template re-renders.
- **Proxy safety**: Use `$state.snapshot()` to unwrap reactive proxies before serialization
- **File naming**: kebab-case for utilities, PascalCase for components
- **Testing**: Analytical benchmarks against known solutions, equilibrium checks (ΣF=0, ΣM=0)
- **Units on screen**: never write a unit or a factor in a component or a report. Use `unitQ`/`fmtQ`/`QuantityInput`, or `columnReader` for a table; design sheets keep their code's own units
- **Canvas**: All rendering in `requestAnimationFrame` loop inside `Viewport.svelte`; use `ctx!.` (not aliases like `c.`)

## Scalability Guidelines

### Principio general: archivos < 500 LOC, stores < 800 LOC, components < 600 LOC

Cuando un archivo crece más allá de estos límites, dividirlo proactivamente. No esperar a que sea inmanejable.

### Reglas para nuevas features

1. **Antes de agregar código a un archivo grande** (>500 LOC), considerar si la feature amerita un archivo nuevo.
2. **Un store = una responsabilidad**. Si `modelStore` maneja data Y solver dispatch, esas son 2 responsabilidades.
3. **Funciones puras sobre métodos de store**. Preferir `export function solveFull(model)` en archivo separado sobre `modelStore.solve()` como método del store.
4. **Componentes slot-based**. Si un componente Svelte tiene múltiples secciones colapsables independientes, cada sección puede ser un sub-componente.
5. **No duplicar lógica 2D/3D**. Usar patrón mode-aware con `is3D` flag y mapas condicionales en vez de bloques `{#if}` duplicados.
6. **Extraer helpers reutilizables**. Si una lógica de interacción (drag, box-select, etc.) se repite entre Viewport y Viewport3D, extraerla a un utility shared.

### Archivos a refactorizar (en próximas sesiones)

| Archivo | LOC actual | Acción sugerida | Prioridad |
|---------|-----------|-----------------|-----------|
| `model.svelte.ts` | ~3,000 | Extraer solver dispatch a `solver-service.ts` | P1 |
| `Toolbar.svelte` | ~2,400 | Extraer a sub-componentes: ToolbarSolve, ToolbarAdvanced, ToolbarFile, ToolbarConfig, ToolbarExamples | P2 |
| `Viewport3D.svelte` | ~2,600 | Extraer interaction/selection logic a utility compartido con Viewport.svelte | P3 |
| `Viewport.svelte` | ~2,600 | Idem anterior | P3 |
| `PropertyPanel.svelte` | ~1,100 | Split por tipo de entidad (Node, Element, Material, Section, Support, Load) | P4 |
| `DataTable.svelte` | ~1,300 | Split por tabla (Nodes, Elements, Materials, Sections) | P4 |

### Patrón para extraer sub-componentes de Toolbar

```
Toolbar.svelte (layout + delegation, ~300 LOC)
├── ToolbarSolve.svelte (~300 LOC) — Calcular + combinaciones
├── ToolbarAdvanced.svelte (~400 LOC) — P-Delta, Modal, Spectral, Buckling, Plastic, Moving Loads
├── ToolbarFile.svelte (~200 LOC) — Nuevo, Abrir, Guardar, Exportar, Compartir
├── ToolbarConfig.svelte (~200 LOC) — Grilla, Modelo, Resultados
└── ToolbarExamples.svelte (~150 LOC) — Templates 2D + 3D
```

### Patrón para extraer solver service

```typescript
// src/lib/engine/solver-service.ts
import { solve as solve2D } from './solver-js';
import { solve3D } from './solver-3d';
import { solveCombinations } from './combinations';

export async function solveFull(model: StructureModel, is3D: boolean) {
  const results = is3D ? solve3D(model) : solve2D(model);
  // ... dispatch to resultsStore
  return results;
}
```

Esto permite que `modelStore` se enfoque solo en CRUD de datos, y el solver dispatch viva en un servicio separado que puede llamarse desde Toolbar o cualquier otro lugar.

## Testing

1117 tests across 22 suites in `src/lib/engine/__tests__/` and `src/lib/dxf/__tests__/`.

Key test patterns:
- Cantilever beam (known analytical solution: δ = PL³/3EI)
- Simply supported beam, continuous beams, frames, trusses
- Three-hinge arch, Gerber beam (valid all-hinged structures)
- Equilibrium verification on every test case
- Mechanism detection (singular matrix, large displacement)
- Thermal loads, prescribed displacements, spring supports

## Data

- `src/lib/data/steel-profiles.ts` — 100+ European steel profiles (IPE, HEB, HEA, UPN, L, RHS, CHS)

## Stress Analysis

### 2D (`section-stress.ts`)
- **σ(y)**: Navier formula — `N/A + M·y/Iz`
- **τ_xy(y)**: Jourawski formula — `V·Q(y) / (Iz·b(y))` — signed (follows V sign for Mohr's circle)
- **Shear flow**: `computeShearFlowPaths()` returns directional flow along wall centerlines:
  - I/H: 5 segments (2 top flanges inward, web down, 2 bottom flanges outward)
  - U: 3 segments (1 top flange → web → 1 bottom flange)
  - L: 2 segments (vertical leg → horizontal leg)
  - RHS: 6 segments with q₀ closed-section correction (top outward, sides down, bottom inward)
  - CHS: 2 semicircles (q₀ = 0 by symmetry)
  - Rect: single vertical segment
- **Mohr's circle**: plane stress with σ_y = 0
- **Failure**: Von Mises (`√(σ² + 3τ²)`) and Tresca

### 3D (`section-stress-3d.ts`)
- **σ(y,z)**: Biaxial Navier — `N/A + Mz·y/Iz + My·z/Iy`
- **τ_Vy, τ_Vz**: Separate Jourawski for each shear component
- **τ_T**: Bredt formula for closed sections, Saint-Venant for open sections
- **Imports shared helpers**: `resolveSectionGeometry()`, `computeMohrCircle()`, `checkFailure()`

## File I/O

- JSON project save/load
- DXF import/export (`src/lib/dxf/`) — **R12 (AC1009) format** using POLYLINE/VERTEX/SEQEND (not LWPOLYLINE)
- URL sharing via LZ-compressed base64 hash
- PNG viewport export
- Autosave to **IndexedDB** (`src/lib/store/autosave-db.ts`): revisions with timestamps, a
  structural fingerprint per record, an unfinished-write marker, and a localStorage fallback
  that is reported as degraded rather than used silently. `.ded` remains the explicit save.
  Writes are asked for by `requestAutosave()` after every expensive operation (solve, design,
  floor design, detailing), not only by the 30 s timer.
- IFC import (3D only, via web-ifc WASM — dynamic import)

## Changelog

`src/lib/changelog/index.ts` holds what reached stabileo.com, newest first: one entry per month from
the first commit (February 2026) to April, marked `period: 'month'`, then one per weekly report.
`/<locale>/changelog`, linked from the landing nav beside Blog and from the footer, draws them on a
timeline by month with a filter by area (`src/components/blog/ChangelogView.svelte`).
`src/lib/blog/pages/changelog.ts` only gives that page its address, date and metadata (es, en and pt;
de, fr, tr and hu in `src/lib/blog/translations/<code>/page-changelog.ts`). Items are
grouped by area on screen, so their order within an area is the order they are read in.

Every Friday, with the weekly report, add one entry dated that Friday:
- only what was merged to `main` that week, in the seven languages (es, en, pt, de, fr, tr, hu; the type
  requires all seven, and so does the alt of a screenshot), one item per area in `areas`, translated
  with the glossary the dictionaries use;
- optionally one screenshot under `public/screenshots/` at 800 and 1600 px, AVIF and WebP
  (see `scripts/take-screenshots.ts` for the conversion);
- set `updated` in `pages/changelog.ts` to the new date. `changelog.test.ts` fails otherwise,
  and also on a date that is not a Friday, a language with a different item count, or a missing image.

## Feedback System

Users send comments from the app with "Enviar un comentario", in the header's contact menu
(`ContactMenu.svelte`) or in their profile. Both open `components/account/FeedbackDialog.svelte`,
which posts to the backend inbox (`POST /api/v1/insights/feedback`, `specs/services/insights.md`).
It needs a signed-in account: while sign-in is open, `accountGate.requireSignIn('feedback', …)`
asks for one first. Each comment carries the sender, the page, the app version and, when the
user ticks it, the model's share link.

The team reads and answers them on the admin site, under Comentarios (`src/admin/FeedbackPage.svelte`):
mark them read or done, filter by sender, reply by email.

While buying Stabileo AI balance is off, the AI panel offers "Pedir tokens de prueba" to an account
without balance (`AiKeySettings.svelte`, and the bar under the chat). It opens the same dialog in its
`ai_tokens` mode (`feedbackDialog.requestAiTokens`). In Comentarios those rows carry
`FeedbackAiGrant.svelte`: the sender's balance, preset amounts and a link to the user; a grant marks
the request done (`admin/feedback-ai-grant.ts`).

## Known Limitations (3D)

- DXF export/import: disabled for 3D ("En desarrollo para 3D")
- SVG export: disabled for 3D
- Overlay comparison (Comparar selector): only works in 2D. In 3D, switching loads/combos works but overlay rendering is not yet implemented.
- Influence lines: 2D only (3D WASM available but no 3D renderer yet)
- Moving loads: available in both 2D and 3D
- Plastic collapse: 2D only (3D not yet implemented in WASM/JS engine)
- P-Delta, Buckling, Modal, Spectral: available in both 2D and 3D
