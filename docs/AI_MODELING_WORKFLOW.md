# AI Modeling Workflow

Stabileo already has a real `AI -> structured model -> solver -> review` seam.

The correct framing is not "AI replaces the solver."

The correct framing is:

`AI can drive the same structured model and solver surface that engineers use directly.`

## What Exists Today

The repo already contains:

- an in-product AI drawer in [`web/src/components/AiDrawer.svelte`](../web/src/components/AiDrawer.svelte)
- the assistant itself in the browser: prompts, tools and the validation of what it proposes live in [`web/src/lib/ai`](../web/src/lib/ai), and [`browser-provider.ts`](../web/src/lib/ai/browser-provider.ts) is the one path every request of the drawer takes
- two ways to reach a model from there: the person's own key, sent from the browser to the provider, or Stabileo's service, which relays the request and bills it ([`specs/services/ai.md`](../specs/services/ai.md)). The backend never reads a model's structure
- build/edit loop tests in [`web/src/lib/ai/__tests__/build-model.test.ts`](../web/src/lib/ai/__tests__/build-model.test.ts), and the register of what failed and what guards it in [`testing/docs/AI_FAILURES.md`](../testing/docs/AI_FAILURES.md)

The earlier service in [`ai-backend/src/main.rs`](../ai-backend/src/main.rs) is legacy. Its routes (`POST /api/ai/build-model`, `review-model`, `explain-diagnostic`, `interpret-results`) are reached only when the build sets `VITE_AI_BACKEND_URL` and the person has no key, which no deployment of this repository does. That path does not carry the mode of the request, the app's commands or the question of scope; the client keeps Ask from changing the model there, and refuses Modify.

What the client exposes and nothing in the app calls today: `explainDiagnostic` and `interpretResults` in [`client.ts`](../web/src/lib/ai/client.ts), and the read tools `results_summary` and `failed_checks` in [`capabilities/read-tools.ts`](../web/src/lib/ai/capabilities/read-tools.ts). The drawer makes one request per message and gives the model its results as a digest that says which load case, combination or envelope they are of. They are kept, with their tests, for an assistant that reads results in several steps.

## The Workflow

### 1. Describe

The user or agent writes a request such as:

- "portal frame, 6 m span, 4 m height, IPE 300, wind + dead load"

### 2. Generate or edit a structured model

The AI does not send free-form geometry into the solver.

It produces or modifies a structured snapshot:

- nodes
- elements
- supports
- materials
- sections
- loads

This is the important product boundary.

### 3. Validate and preview

The frontend validates the generated snapshot before it becomes the active model.

This prevents obvious failures such as:

- missing nodes
- elements referencing non-existent nodes
- supports or loads pointing to invalid IDs

### 4. Solve

Once applied, the same solver path runs that the normal app uses.

That means:

- the browser app
- the AI build/edit flow
- the review flow

all share the same analysis core.

### 5. Review and explain

After solving, AI can help with:

- model review
- explaining diagnostics
- interpreting results

But the numerical output still comes from the solver, not from the LLM.

## Local Development Boundary

The frontend AI client uses:

- `VITE_AI_BACKEND_URL`
- `VITE_AI_API_KEY`

The browser app talks to the Rust/Axum backend through those authenticated endpoints.

## Why This Matters

This is the real wedge:

- `structured model`
- `deterministic solver`
- `AI assistance on top`

That is much stronger than vague "AI for engineering" positioning.

## Next Steps

- [Quick start](QUICKSTART.md)
- [Solver reference](SOLVER_REFERENCE.md)
- [AI roadmap](roadmap/AI_ROADMAP.md)
