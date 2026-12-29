# Stabileo AI Roadmap

Start with the [structural AI research roadmap](#structural-ai-research-roadmap) for **Review, Fix and Optimize**, the next experiment and the evidence behind it. The [ordered task sequence](#ordered-task-sequence) covers the wider AI platform.

## Purpose

This is the AI roadmap: capability sequencing, safety rules, prerequisite contracts, and capability-specific scope control.

It is not:
- the solver mechanics roadmap
- the product UX roadmap
- the infrastructure/ops roadmap
- a research dump

See also:
- [`SOLVER_ROADMAP.md`](SOLVER_ROADMAP.md)
- [`PRODUCT_ROADMAP.md`](PRODUCT_ROADMAP.md)
- [`INFRASTRUCTURE_ROADMAP.md`](INFRASTRUCTURE_ROADMAP.md)
- [`research/ai_provider_architecture.md`](../research/ai_provider_architecture.md)
- [`research/open_source_vs_hosted_ai_boundary.md`](../research/open_source_vs_hosted_ai_boundary.md)
- [`research/high_leverage_solver_and_product_plan.md`](../research/high_leverage_solver_and_product_plan.md)

## Principles

1. `Trusted solver first`
   AI rides on trusted solver outputs, diagnostics, and workflows. It does not replace them.

2. `Capabilities before cleverness`
   Build narrow useful capabilities in order, not one vague chatbot that does everything badly.

3. `Evidence before narrative`
   AI should cite diagnostics, governing cases, artifact data, or code heuristics instead of making unsupported claims.

4. `Human in the loop`
   AI may suggest, explain, summarize, and draft. It must not silently modify models or auto-approve engineering conclusions.

5. `Linear sequencing`
   The capability order below (review/explain/interpret before generation/optimization) is deliberate and applies equally to in-app UI and MCP/Python surfaces. Do not jump ahead to flashy generation before the earlier capability layer is solid.

6. `Ecosystem before sidebar` *(added 2026-11-22)*
   Deliver each capability tier first as a deterministic tool/library backend (`stabileo-mcp` + `pip install stabileo`) that **every** AI coding and engineering agent can call, rather than investing first in expanding bespoke in-app chat sidebar generators. See [`high_leverage_solver_and_product_plan.md`](../research/high_leverage_solver_and_product_plan.md#wave-2--zero-switching-cost-distribution--trust-wedges-roadmap-multipliers).

## Ecosystem-First Track (2026-11-22 Reprioritization)

Exposes the Ordered Task Sequence capabilities (starting with review, sanity audit, certified solve, and code checks before generation) via open tool interfaces ahead of expanding bespoke sidebar generators, once core soundness and the versioned engine interface (`#731`) stabilize:

1. **`stabileo-mcp` (local stdio default + opt-in authenticated remote tier):** local stdio wraps the exact Rust engine, Physical IR build/edit actions, pre-solve sanity gates (`review_model_sanity`), mechanism checks, code checks, and certificates with **zero upload** for NDA models; an opt-in authenticated remote tier (with explicit tenant/model-upload consent) supports hosted workflows and private-by-default `stabileo.com/m/<id>` preview links.
2. **`pip install stabileo` (PyO3 native wheels):** fast local Pythonic API over the same Rust solver with `.certify()`, batch optimization hooks, local `.ded` export, and opt-in `.to_stabileo_url()` handoff to the browser 3D viewer.
3. **Visual Revision Diff (`Rev A` vs `Rev B`):** deterministic comparison of `.ded` / `.ifc` revisions surfacing geometry diffs, demand/utilization deltas, BOM/rebar changes, and newly failing checks — callable locally from both the app UI and MCP/CI pipelines.
4. **`Stabileo-Bench` (open structural-AI evaluation benchmark):** deterministic public benchmark measuring how accurately frontier LLMs model, audit, and size real structures using tool-backed FEM, code checks, and certificates.

## Ordered Task Sequence

1. `review-model`
   Use `SolverRunArtifact` plus structured diagnostics to produce prioritized review findings.

2. `explain-diagnostic`
   Turn one diagnostic code plus context into plain-language explanation and fix guidance.

3. `interpret-results`
   Answer user questions over structured result summaries with governing-case references.

4. `build-model` with constrained scope
   Start with beams, portal frames, simple 3D frames, basic supports, and basic loads. Expand only after validation quality is strong.

5. `pre-solve-diagnostics`
   Use AI as a product-layer review surface over structured pre-solve gates so users catch bad models earlier.

6. `canvas-query`
   Let users ask natural-language questions over the model/results with visual highlighting and scoped answers.

7. `code-check`
   AI-driven member-level checking and explanation over CIRSOC/Eurocode/AISC workflows, grounded in solver and code-check outputs.

8. `suggest-loads`
   Suggest combinations and code-driven load cases from project/code/location context once the rule/data layer exists.

9. `section-optimizer`
   Add solver-in-the-loop iteration for lighter sections and tradeoff exploration once batch/iteration contracts are mature.

10. `generate-report`
   Generate structured engineering report drafts once report infrastructure and provenance are stable.

11. `teaching-assistant`
   Educational explanation mode tied to solver results, structural intuition, and DSM/learning surfaces.

12. `compare-models`
   Compare two solver-run artifacts with engineering commentary once replay/diff infrastructure is mature.

13. `sketch-to-model`
   Vision-to-geometry only after constrained build-model workflows are reliable and validation is strong.

14. `failure-narrative`
   Storytelling layer over diagnostics after the underlying review/explain capabilities are trustworthy.

## Structural AI research roadmap

*Updated 2026-12-18. Proposed research and product direction.*

**Build a read-only structural debugger first.** An engineer opening a model should be able to find a suspicious member, see why it was flagged and test an explanation on a copy. The first version should work from the model alone. Measurements are optional evidence for a separate diagnostic workflow.

The three workflows below group existing capabilities by the decision an engineer needs to make. They follow the [product roadmap’s soundness priorities](PRODUCT_ROADMAP.md#1-rules) and the [solver prerequisites](#solver-and-data-prerequisites). The [offline experiments](../../AI/README.md) are separate from the in-app assistant.

The next research cycle pairs **multi-error review** with **active diagnosis**. In parallel, [test whether one graph encoder transfers across tasks](#structural-foundation-models) before committing to large-scale pretraining. Use the simplest method that meets the review and verification goals.

### Shared design experiment

Use a **30 m shed truss** to connect the three workflows. Raise the required clearance, preserve the locked supports and compare a minimal edit with a new layout. Show whether fewer distinct parts justify extra mass, which constraints govern and which checks remain unresolved. Let an independent reviewer replay the decision from the saved brief.

- The [optimization research plan](../../research/ROADMAP.md) owns the mechanics experiments, beginning with a Clarabel.rs layout generator and Rust adjoint sensitivities in parallel.
- The [AI experiment plan](../../AI/ROADMAP.md) owns the shared data record, comparison with deterministic search, AeroJEPA-inspired response prediction, selective queries and active learning.

These are proposed experiments. The read-only debugger remains the first product milestone.

### What an engineer could do

| Workflow | Concrete use case | What Stabileo should return |
|---|---|---|
| **Review** | A BIM engineer checks an imported frame before analysis. | A short list of suspect connections, omissions, releases, supports, orientations, units or properties. Highlight the affected IDs and distinguish a failed validation rule from an unusual pattern. |
| **Review** | A consulting engineer reviews another team’s calculations or a revised model. | A reproducible comparison of assumptions, loads, governing cases and changed results. Flag missing inputs and checks that could not be reproduced. |
| **Fix** | A designer needs to address excessive story drift. | Several alternative edits, their effects on other stories and checks, and the least costly option that meets the stated constraints, if one exists. |
| **Fix** | An architect wants a column-free entrance. | Compare a relocated column, a transfer member and a change of layout against the original framing and protected spaces. |
| **Fix** | A retrofit team is evaluating an office-to-apartment conversion. | Compare proposed openings and changed loads, identify sensitive members and list missing as-built information before suggesting strengthening options. |
| **Optimize** | A contractor wants to reduce steel, concrete, reinforcement cost or embodied carbon. | A comparison of feasible designs with explicit quantities, prices, carbon factors, governing checks and tradeoffs. |
| **Optimize** | A developer is comparing preliminary structural systems from a floor plan. | Alternative grids, materials and bracing schemes with comparable assumptions, preliminary quantities and unresolved checks. |
| **Review, longer term** | A bridge or building owner sees an unexpected change in readings. | Competing explanations, including an instrument or load change, and a suggested follow-up observation. Escalate unexplained changes for inspection. |

### What the prototypes establish

All results below come from synthetic 3D frames and first-order elastic analyses with second-order warnings. They measure specific ranking and matching tasks. Field accuracy, design compliance and material savings remain open questions.

| Experiment | Observation | Decision |
|---|---|---|
| [Missing members](../../AI/MEMBER_REVIEW.md) | Geometry and loads put the omission in the first three guesses on 623 of 1,024 irregular frames. The addition with the greatest effect can be an intentional opening. | Show **likely omission** and **effect of an edit** separately. Let engineers mark intended gaps. |
| [Four simulated roof readings](../../AI/ROOF_READINGS.md#what-worked) | At 0.01 mm noise and known loads, the shortlist contained the omission on 1,004 of those frames. After screening, 768 closest matches were right, 10 were wrong and 246 were withheld. | Report coverage and false suggestions alongside accuracy. Keep ambiguous alternatives visible. |
| [Cost of verification](../../AI/ROOF_READINGS.md#does-shortlisting-save-time) | On 128 frames, shortlisting used 467 analyses in 16.9 s versus 2,341 in 73.4 s for screened exhaustive search. Correct matches fell from 107 to 104. | Compare quality at fixed solver budgets and disclose the cost of missed cases. |
| [Uncertain loads](../../AI/ROOF_READINGS.md#training-for-uncertain-loads) | With independent horizontal and vertical load changes, the load-adjusted JEPA and contrastive models gave 906 and 905 closest matches out of 1,024 before screening. Changed column stiffness caused 104 false suggestions on 1,024 controls with adjusted JEPA. | Test competing causes before interpreting a discrepancy. The extra JEPA loss has no clear advantage here. |
| [Bracing search](../../AI/README.md#compare-corner-motion) | With six layout checks, the varied search reached within 1% of minimum drift on 776 of 800 frames with JEPA and 778 without it. | Keep simple physics and supervised baselines. A drift benchmark cannot establish cost savings. |

### What to build next

#### 1. Review a model for more than one kind of mistake

Extend `review-model` and `explain-diagnostic` with a benchmark covering omissions, disconnected joints and incorrect end releases first. Add supports, member orientation, stiffness and load magnitude or unit errors next. Include intact frames, deliberate exceptions, simultaneous mistakes and models the solver rejects. Preserve the original model, the exact edit and its inverse for each generated case.

- **First deliverable** — a local, read-only review that returns up to three findings with entity IDs, evidence, competing interpretations and an action to investigate each. For a model that cannot solve, show the relevant input or solver diagnostic. Never fabricate a response.
- **Evaluation** — split by building family before making variants. Compare deterministic checks, continuity and motion rules, a supervised graph network and JEPA. Break out top-three recall by error type, false suggestions per clean model, abstentions, review time and analyses used.
- **Decision to pilot** — require a reproducible improvement over the strongest baseline on unseen layouts at the same review budget, without increasing false suggestions on clean controls. Then test read-only on authorized models with independently adjudicated findings. Record intended exceptions and reviewer disagreements.

#### 2. Choose the next diagnostic question

When several explanations fit, compare the value of checking a support definition, requesting another reading or simulating another load case. For example, ask which extra observation would distinguish a missing member from a biased instrument. A new simulation predicts how hypotheses differ. Resolving actual site conditions requires independent evidence.

Compare the policy with a fixed measurement order, random selection and the largest predicted response difference. Measure correct diagnoses, false alarms on intact controls, unanswered cases and observations required at the same solve budget. Advance only if it reaches comparable accuracy with fewer observations or improves accuracy at equal cost. Allow the answer to remain unresolved.

#### 3. Propose and verify fixes

Start with one explicit drift target and a bounded set of brace additions or section changes. Reuse the [three-step planner](../../AI/README.md#follow-the-planner) to update the ranking after each Rust solve. Preserve locked members and architectural exclusions. Show the original and proposed model side by side, including any newly failing checks.

Compare against greedy physics, supervised search and exhaustive enumeration on small cases. Measure how often each method finds a feasible fix, the cost gap to the best known solution, solver calls and elapsed time. If no checked candidate meets the target, report that outcome and the remaining violations.

#### 4. Optimize material use and generate alternatives

Start with discrete steel section sizing under specified loads, combinations and constraints. Add concrete dimensions and reinforcement only where the corresponding design checks and quantity calculations are supported. Compare mass, cost and carbon separately. Record unit rates and factor sources, and leave unavailable objectives unpriced.

Require independent quantity reconciliation and replay of every applicable constraint for each reported alternative. Compare savings against an already feasible baseline at equal solver budgets. Expand to whole layouts and floor-plan input only after the constrained builder preserves geometry, openings and user-edited regions reliably.

### From experiment to product

Use the same local tool contract for Python, MCP and the app. Each run should record the input revision, units, assumptions, supported scope, model and solver versions, proposed edits, governing cases, warnings and before/after artifacts. Keep user data local by default.

A learned score can prioritize a check. Only replayed solver and design-check results can support a claim about a candidate under the stated assumptions. Mark incomplete checks explicitly, preserve warnings and require the engineer to accept a preview before applying any change. Keep an undo path.

Run `python3 AI/pipeline.py gallery` from the repository root for the saved examples. The [experiment guide](../../AI/README.md#run-the-pipeline) covers training, solver replay and live audits.

## Capability Notes

### Review and Explain

- must stay grounded in `SolverRunArtifact`, structured diagnostics, and trusted solver outputs
- should always surface evidence, not only conclusions
- must keep affected entities and governing cases visible to the user

### Interpret and Query

- depend on query-ready result summaries and governing-case metadata
- should answer over stable member IDs and labels
- must cite whether an answer came from solver artifact data or a code heuristic

### Build Model

Start narrow and expand deliberately. Each level must work reliably before moving to the next.

Current maturity:

| Level | Status | Structures | Key challenges |
|-------|--------|-----------|----------------|
| 1 | Done | Simply supported beams, cantilevers, continuous beams, portal frames, basic trusses, simple 3D frames | Correct node placement, support types, 2D/3D loads, and correct section/material defaults |
| 2 | Done | Multi-bay, multi-story 2D frames | Regular grid generation, floor loads, bracing |
| 3 | Done | Trusses (Pratt, Warren, Howe) with complex geometry | Truss element type, pin joints, panel geometry |
| 4 | Done | Multi-story 3D frames | Floor diaphragms, column stacking, slab loads |
| 5 | In progress | Mixed structures (frames + trusses, inclined members) | Element type mixing, complex connectivity, edit-action composition over existing models |
| 6 | Not started | Structures from description + constraints ("6m span, max deflection L/300, residential") | Solver-in-the-loop: generate -> solve -> check -> iterate |

Each level needs:
- prompt templates with structural examples at that complexity
- validation rules for connectivity, support adequacy, and load completeness
- test cases with known-good reference models
- a clear refusal/fallback when the request exceeds the current level

Current implemented generator scope:
- `create_beam`
- `create_cantilever`
- `create_continuous_beam`
- `create_portal_frame`
- `create_truss`
- `create_multi_story_frame`
- `create_portal_frame_3d`
- `create_multi_story_frame_3d`

Current implemented edit-action scope:
- add one bay/story at the structural-system level
- change sections
- change support strategy
- add/remove loads
- delete members and constrained structural edits through validated edit actions

#### Self-describing capability model

The builder should move away from hardcoded action lists embedded directly in prompts.

Target rule:
- the system should be self-describing
- the AI should read a machine-readable capability manifest
- the backend should remain the source of truth

This should be layered explicitly:

1. `solver capabilities`
   - what the engine can analyze at a low level
   - element types, supports, loads, constraints, analysis modes, and other primitives

2. `generator/build capabilities`
   - what the AI is allowed to build at a high level
   - examples: `create_beam`, `create_truss`, `create_multi_story_frame`, `create_multi_story_frame_3d`

3. `AI capability prompt contract`
   - the curated manifest that the AI consumes when choosing actions
   - generated from backend-owned capability metadata, not handwritten prompt drift

Important boundary:
- the solver should not directly expose its raw internal surface to the AI as the prompt contract
- the AI should see curated build actions, not every low-level FEM primitive

Reason:
- the solver answers `what can be analyzed`
- the generators answer `what can be reliably built from user intent`

Those are related, but not the same contract.

#### Why generators still matter

Even if the solver becomes more self-describing, deterministic generators are still required.

The solver knows primitives such as:
- frame elements
- truss elements
- supports
- nodal loads
- distributed loads
- 2D/3D analysis modes

The user asks for composed structures such as:
- a 3-bay 2-story frame
- a Pratt truss
- a portal frame with lateral load

The generator layer is what deterministically expands:
- typology
- dimensions
- support strategy
- default sections/materials
- connectivity
- loads

into a valid `ModelSnapshot`.

Without generators, the AI would have to compose raw solver primitives directly, which is:
- less deterministic
- harder to validate
- harder to test
- harder to keep within honest scope boundaries

#### Capability registry

The backend should own a machine-readable capability registry for AI-safe build actions.

That registry should describe, per action:
- action name
- description
- analysis-mode support
- required parameters
- optional parameters
- parameter types
- parameter bounds
- defaults
- enums/options
- examples
- limitations/scope notes

The same registry should drive:
- prompt construction
- backend validation
- capability discovery endpoint(s)
- frontend builder hints/examples
- tests that ensure every declared action has a real executor

This keeps the system aligned and avoids prompt drift.

The desired flow is:

`solver primitives -> curated generator/action registry -> AI prompt contract -> deterministic executor`

Not:

`raw solver surface -> AI improvisation`

#### Source-of-truth rule

The capability registry should live in the backend AI/build layer, not only in the frontend builder and not directly inside the solver.

The builder UI should consume it.
The prompt builder should consume it.
The validator should consume it.

But the backend should own it because:
- it knows what executors actually exist
- it can keep prompt and validation in sync
- it can expose the same contract to UI and tests

The solver may contribute low-level metadata, but the solver should not be the owner of the AI-facing action contract.

#### Recommended implementation path

1. add a backend-owned capability registry for build actions
2. expose it as a machine-readable endpoint
3. generate the build-model prompt from that registry instead of a hardcoded action list
4. use the same registry to strengthen parameter validation
5. let the frontend builder consume the registry for examples, hints, and capability-aware UX
6. add tests that fail if a registered action has no executor or if prompt-visible actions diverge from executable actions

This should become the long-term contract for the conversational builder.

#### Conversational builder architecture

The builder is now moving from a pure generator into a conversational structural editor built around this loop:

1. user intent
2. AI planning step
3. deterministic backend build/edit
4. validation and optional solve/review
5. AI refinement step
6. user approval, clarification, or further change

This is the target architecture:

`user -> AI -> builder -> validator/solver -> AI -> user`

The key rule is:
- AI should own intent, clarification, explanation, and constrained editing
- the backend should own geometry generation, IDs, connectivity, normalization, schema correctness, and deterministic expansion into the real model

This should move the builder away from freeform `text -> full model JSON` and toward constrained structural editing.

Current status:
- native provider tool/function calling is implemented behind the provider abstraction
- the AI no longer has to guess between `JSON` and plain text responses
- the backend exposes tool definitions from the action/edit registry
- the frontend sends current model context plus current snapshot when a model already exists on canvas
- the same conversational surface can now build from scratch or edit the existing model

Current response handling order:
1. native tool call
2. JSON fallback
3. plain-text conversational fallback

This is the correct direction and should remain the baseline for future builder work.

#### Planning and editing roles

The builder should evolve toward two internal AI roles:
- `planner`
  - understands user intent
  - selects typology
  - asks clarifying questions
  - makes assumptions explicit
- `editor`
  - emits constrained actions or structured draft changes

This separation makes building-scale interactions much cleaner than one monolithic prompt.

Current practical split:
- `generator actions` are the fast path for common typologies
- `edit actions` are the composition path for modifying an existing model

This is what unlocks Level 5. Mixed structures should mostly come from composition over edit actions, not from an endless list of bespoke whole-structure generators.

#### Building abstractions

To work well for buildings, the builder must operate on structural systems, not only individual FEM entities.

Prefer building-level concepts such as:
- stories
- bays
- grids
- frame lines
- roof systems
- bracing bays
- diaphragms
- section families
- support strategies
- load assumptions

For buildings, the AI should describe:
- typology
- key dimensions
- framing strategy
- lateral system
- material system
- family-level section choices

The backend should then expand that into nodes, members, supports, loads, combinations, and IDs deterministically.

#### Assumptions and clarification

The conversational builder should not pretend ambiguity does not exist.

It should:
- ask clarifying questions when key structural intent is missing
- make defaults explicit
- record what the user specified, what the AI assumed, and what the backend defaulted

Examples of clarifications:
- steel or concrete?
- 2D or 3D?
- fixed or pinned bases?
- full-span or partial-span loading?
- what lateral system should be used?

The resulting assumptions ledger should stay visible to the user.

Current policy:
- if the requested structure fits a supported build/edit action with safe defaults, the builder may proceed directly and make defaults explicit
- if key structural intent is still missing, the builder should ask clarifying questions instead of inventing unsupported topology

#### Hierarchical editing

Building-scale editing should happen at meaningful levels:
- add one story
- add one bay
- brace the end bays
- change all beams on level 2
- make column bases pinned
- change the beam family to IPE 300

This is much more useful than forcing every change to be expressed member by member.

#### Family-based assignment

The builder should support family-level assignment early for building workflows:
- beam family
- column family
- brace family
- roof/truss family

This is essential if the builder is going to move beyond toy examples.

#### Validation and solver feedback loop

The builder should improve itself through validation and solver feedback.

After the backend builds or edits a model:
- run validation
- optionally solve or run lightweight review checks
- return compact trusted feedback to the AI

Then the AI can:
- explain assumptions
- identify what failed
- propose a constrained corrective action
- ask for permission to apply the fix

This is especially important for building workflows where missing lateral systems, poor support assumptions, or disconnected framing are common.

Current status:
- validation exists for generated/edited snapshots and action parameters
- solver-in-the-loop iteration does not exist yet
- Level 6 remains blocked on batch iteration, constraint evaluation, and optimization loops

#### Geometry, setup, and loads are distinct steps

The builder should eventually treat these as separate layers:
1. geometry/framing
2. supports/materials/sections
3. loads/combinations
4. solve/review/fix

That keeps the system much more robust than trying to invent a complete building in one opaque generation step.

#### Maturity ladder by typology

The builder should track maturity by structural typology, not only by one generic "build-model" label.

Example maturity ladder:
- beams: stable
- portal frames: stable
- trusses (Pratt/Warren/Howe): stable
- 2D frame buildings: stable
- simple 3D frame buildings: stable
- mixed frame + truss systems: in progress
- industrial sheds/warehouses: later
- constraint-driven design generation: later

This makes scope boundaries honest and visible.

#### Drafts, preview, and acceptance

The builder should behave like a drafting assistant, not an auto-apply agent.

The desired interaction is:
- AI proposes a draft change
- user sees a summary of what will change
- user can `Apply`, `Retry`, or `Cancel`
- applied changes become one undo step

Over time this should evolve toward ghost-preview or draft-overlay behavior on the canvas before apply.

#### Action contract direction

The AI should speak a narrow builder-facing contract, not the product's private internal API.

Prefer action-style outputs such as:
- `create_beam`
- `create_continuous_beam`
- `create_portal_frame`
- `create_basic_truss`
- `create_simple_3d_frame`
- `add_column`
- `add_support`
- `add_udl`
- `add_point_load`
- `change_section`
- `change_material`
- `delete_member`
- `solve_model`
- `review_model`

The backend remains the source of truth:
- validates fields and scope
- rejects unsupported or ambiguous actions when needed
- translates valid actions into normalized model snapshots or product operations

Current implementation direction:
- tool/function calling is preferred over prompt-only JSON extraction
- provider-specific tool use stays behind the provider adapters
- the internal action/edit contract stays provider-agnostic
- generator actions remain the preferred deterministic path
- direct freeform snapshot generation should only ever be a guarded fallback, not the default execution path

#### Deterministic builder tests

Each supported prompt family should eventually have deterministic tests covering:
- prompt
- parsed intent
- built typology
- validation outcome
- expected solve/review sanity

This is one of the highest-leverage ways to keep the builder trustworthy as scope expands.

#### Interaction model

The Build tab should behave like a constrained structural editor, not a generic chatbot.

Expected interaction:
- user sends a build/change request
- AI returns an explanation plus a structured draft change
- frontend validates the returned payload
- user can `Apply`, `Retry`, or `Cancel`
- on apply:
  - snapshot current model for undo
  - apply the validated change
  - animate the rebuild
  - auto-frame the camera
  - auto-solve
  - optionally offer `Review this model`

Chat state rules:
- chat persists across drawer tab switches
- chat does not clear when switching model tabs
- each applied AI change is one undo step
- AI-generated model changes should show visible state such as `Draft`, `Applied`, `Rejected`, or `Undone`

Current status:
- the builder now operates as a build-or-edit surface depending on whether a model already exists
- frontend request shaping includes:
  - `analysisMode` always
  - compact `modelContext` when a model exists
  - full `currentSnapshot` when edit tools may be needed
- empty-state examples and input copy should adapt between build and edit modes

#### Level 1-4 implementation policy

Implemented today:
- beams
- cantilevers
- continuous beams
- single-bay and multi-bay 2D portal/frame buildings
- trusses with Pratt, Warren, and Howe patterns
- simple and multi-story 3D frames

Still explicitly excluded from the current builder contract:
- arbitrary mixed-structure composition without edit actions
- solver-in-the-loop design iteration
- voice input
- sketch/image input
- constraint-driven optimization/generation

Animation policy:

Do not start with diff-based animation.

For Level 1, every accepted AI change should use a fast rebuild:
1. validate returned model or action result
2. push one undo snapshot
3. clear canvas
4. animate rebuild in short phases:
   - nodes
   - elements
   - supports
   - loads
5. auto-solve
6. render results

Target total visual time after AI response:
- roughly `400-600 ms`

Why this is the right first version:
- simpler
- deterministic
- easier to validate
- avoids brittle diff logic early

Diff-based incremental animation can come later once the builder itself is reliable.

Trust and validation:

Builder output must be treated as untrusted input.

Validation should happen in both backend and frontend.

Minimum validation:
- all nodes have required coordinates
- all elements reference existing node IDs
- at least one support exists
- materials and sections are present
- model fits the currently supported builder scope
- payload size stays within configured limits
- unsupported schema versions are rejected once versioning is in place

Failure behavior:
- keep the previous model unchanged
- show a precise validation error in chat
- never partially import a broken model

High-value quality additions:

The builder becomes much better when these are added early:
- `Preview before apply`
- `Change summary`
  - example: `+2 nodes`, `+1 element`, `+1 support`, `section changed on 3 members`
- `Scope refusal`
  - clearly refuse requests beyond current capability level and suggest a narrower prompt
- `Clarifying questions`
  - ask when support type, load extent, or framing intent is ambiguous
- `Selection-aware editing`
  - use the currently selected entities as context for changes
- `One-click review after build`
- `Camera reframing after apply`

Safety limits:

Even if the product UX does not expose obvious user-facing limits, the implementation still needs hard guards:
- max message length
- max prompt/context length
- max conversation turns included in provider context
- max returned model size
- max nodes/elements/loads per builder request
- provider timeout
- rate limiting
- request IDs and safe structured logging

These are infrastructure requirements, not optional polish.

Frontend interaction requirements:
1. frontend shows **Apply / Retry / Cancel** (never auto-apply blindly)
2. on Apply:
   - snapshot current model for undo
   - apply validated draft
   - auto-frame camera
   - auto-solve
   - offer "Review this model" in chat
3. each AI message should show visible state such as `Draft`, `Applied`, `Rejected`, or `Undone`

AI context grounding:
The AI should know on every message:
- compact current model state summary
- full current snapshot when edit actions may mutate the existing model
- selected entities (if any)
- active analysis mode (2D/3D)
- current spans and coordinate ranges
- existing materials/sections library
- units (always SI metric)

**Clarifying questions:**
If the request is ambiguous, AI should ask before building:
- "Do you want the column pinned or fixed at the base?"
- "Should the load apply to the full span or only the middle span?"
- "2D or 3D frame?"

**Scope refusal:**
If the prompt asks for something beyond the current level:
- refuse clearly with a message like "I can build beams, portal frames, basic trusses, and simple 3D frames right now."
- suggest a narrower reformulation
- never attempt and produce garbage

**Solver feedback in the loop:**
After build + solve:
- if model is unstable or invalid, AI says what failed
- proposes a fix ("The structure is unstable — try adding a horizontal restraint at node 2")
- turns the builder from a generator into an assistant

**Quick-start chips:**
Show template chips above the chat input for common structures:
- Simply supported beam
- Cantilever
- Continuous beam
- Portal frame
- Basic truss

**Validation rules (both backend and frontend):**
- all nodes must have valid coordinates
- all elements must reference existing node IDs
- at least one support must exist
- materials and sections must be present and valid
- reject if node/element count exceeds Level capability
- reject malformed or oversized AI responses
- if validation fails: keep previous model, show exact error in chat, never partially import

**Internal safety guards (not user-visible):**
- max message length (2000 chars)
- max returned model size
- max conversation turns kept in prompt context
- max AI response size
- max node/element count for builder requests (500 nodes for Level 1)
- timeout guard on provider calls
- rate limiting per key/capability

**Action history (visible, not just chat):**
Show a structured log alongside chat:
- Created beam (6m, IPE 300)
- Added column at 3.0 m
- Changed section to IPE 300
- Solved — 4 nodes, 3 elements, LOW risk

This makes undo/redo understandable and the build process traceable.

**Level 2 animation policy (future):**
- diff-based animation for incremental edits
- pulse changed elements
- fade removed entities
- preserve camera position and selection intelligently

### Code Check and Suggest Loads

- depend on code/load metadata contracts and a rule-based code layer
- should not silently invent clauses, load cases, or regional defaults
- need explicit provenance for which code edition and clause set were used

### Optimizer, Reports, Compare, and Teaching

- need stronger batch/replay infrastructure than the first AI layer
- should remain downstream of trusted solver and code-check outputs
- benefit from the same artifact/replay contracts as review and query

## Solver And Data Prerequisites

AI should not move faster than these prerequisites:

1. structured diagnostics with stable codes
2. governing-case extraction and result provenance
3. query-ready result summaries
4. stable payload contracts across WASM/native
5. batch/headless execution for optimization and comparison
6. deterministic replay and build provenance

## Safety And Trust Rules

1. `Human in the loop`
   AI may suggest, explain, summarize, and draft. It must not silently modify models or auto-approve engineering conclusions.

2. `Trust labeling`
   Every AI response should be visibly marked as:
   - advisory
   - based on solver artifact
   - based on code heuristic
   - generated draft
   depending on the capability

3. `Validation boundary`
   AI-generated model data must be validated before import or execution. Today that happens in the browser, in `web/src/lib/ai`: the backend relays and bills a request and never reads a model's structure (`specs/services/ai.md`), so it validates nothing of it. Validation on a server is a goal only for a path where a server builds the model.

4. `Capability quality criteria`
   Each capability needs an explicit "good enough" bar before wider rollout.

5. `Failure-mode tracking`
   Track the main failure mode per capability:
   - review: hallucinated issue
   - explain: wrong fix advice
   - interpret: wrong governing case
   - build: invalid or unsafe geometry
   - code-check: wrong clause/pass-fail interpretation

6. `Evaluation datasets`
   Curated eval sets should exist for:
   - diagnostics explanation
   - result interpretation
   - model generation
   - review quality
   - code-check reasoning

## Research Frontier

These should be tracked, but not treated as linear roadmap promises.

### Reinforcement-learning design agents

Potential:
- policy learns to size and revise structures by repeated solver interaction

Why later:
- expensive
- data-hungry
- hard to trust without strong replayability and evaluation

### Structural foundation models

The proposed structural world model learns how a structure responds to an action. Test transfer before scaling pretraining. Encode joints, members, sections, materials, supports, loads and available solver responses as a graph. Condition the predictor on an edit or load change and use the next solved state as the training target. Keep the target response out of the ranking inputs.

Compare a frozen encoder, fine-tuning and training from scratch on unseen building families. Include direct regression, supervised graph networks, contrastive learning, graph JEPA and simple physics rules. Scale the dataset only if sharing the representation reduces labels or solver calls across multiple tasks at comparable accuracy and compute cost.

Two candidate transfer tasks are worth testing alongside [the debugger](#1-review-a-model-for-more-than-one-kind-of-mistake).

- **Interactive previews** — estimate displacement, force redistribution and modal changes while a user edits a frame. Measure latency and worst-case error against Rust. Mark estimates clearly and replace them with the solved result when available.
- **Robustness studies** — prioritize members and support changes for sensitivity and alternate load-path studies. Compare the shortlist with exhaustive removal studies on small frames. Report the consequences of missed critical cases and the limits of the analysis method.

### Autonomous inspection / digital-twin loops

Start with historical, synchronized sensor data and known inspection outcomes. Test changes in loading, sensor drift, temperature, support conditions and model uncertainty before interpreting structural changes. Compare false alarms per monitoring period, missed events and time to investigation against existing workflows. A field pilot needs independent measurements and engineer review before any maintenance recommendation.

Keep image-based damage detection, Bayesian model updating and estimates of remaining life exploratory until inspection records and sensor workflows support independent validation.
