# Stabileo

Structural analysis in the browser, plus the SaaS around it. Conventions follow
[lambdaclass/scasaas](https://github.com/lambdaclass/scasaas).

| Directory | What | Conventions |
|-----------|------|-------------|
| `testing/` | Public API test systems and the test map | `testing/README.md` |
| `engine/` | Rust solver, compiled to WASM for the web app | `cargo` |
| `web/` | Svelte 5 + TypeScript app | `web/CLAUDE.md` |
| `backend/` | Elixir/Phoenix umbrella: accounts, and the SaaS from here on | `backend/CLAUDE.md` |
| `ai-backend/` | Legacy Rust/Axum AI service. Its routes move to `backend/`, then it is deleted | — |
| `specs/` | Backend/service specs. Read before building a feature | `specs/README.md` |
| `research/` | Stabileo Research: experimental papers, isolated from the product | `research/CLAUDE.md` |
| `connect/` | Stabileo Connect: the Windows program, Revit add-in and Tekla bridge that link the app with programs on the user's computer | `connect/README.md`, `make connect.test` |

## Setup

```bash
make setup
```

Claims an instance for this checkout, starts PostgreSQL (port 5452, data in
`~/.local/share/stabileo`), fetches backend deps, creates, migrates and seeds the
dev database.

## Running the project

**Terminal 1 - Backend:** `make backend.run` (migrates, then starts Phoenix on 4100 + INST*10)

**Terminal 2 - Web:** `make web.run` (builds the WASM engine, starts Vite on 4000 + INST*10 pointed at this instance's backend)

**Terminal 3 - Admin site:** `make admin.run` (4001 + INST*10, the staff admin; no WASM build needed)

Account features in the web app are behind the build-time `accounts` flag (on in
dev and in production builds) and, at runtime, behind `user_login_enabled`, which
starts off and is turned on from the admin site's Settings page.

Every port shifts by `INST * 10` (web 4000, admin 4001, backend 4100 at INST=0),
and `web/vite.config.ts` and `backend/config/dev.exs` derive theirs from the same
`INST`; never hard-code one. `make ports` prints the map for this checkout and
`make services.stop` stops PostgreSQL.

## Demo Credentials

Seeds (`make db.setup`, `make db.reset`) create these accounts. Every one has the
password `stabileo-demo-password` (`StabileoRepo.DemoPassword`).

| Email | Name | Locale | Admin |
|-------|------|--------|-------|
| admin@stabileo.com | Stabileo Admin | es | yes (dev only: password sign-in, `stabileo.com` allowed in dev) |
| demo@stabileo.com | Demo Engineer | es | no |
| demo-en@stabileo.com | Demo Engineer (EN) | en | no |

# Preferences

- Do not add Co-Authored-By lines to commits or PRs
- **DETERMINISTIC SEEDS ALWAYS**: Seeds must produce identical data on every run. Never use `Enum.random()`, `:rand`, or any randomness in seeds.
- **ALWAYS USE `make` TARGETS**: every toolchain (Elixir, PostgreSQL, Rust + wasm-pack, Node) comes from the Nix flake, and every target runs inside it. Never run `mix`, `iex`, `cargo`, `wasm-pack` or `npm` directly; use the matching `make` target (`make test.backend`, `make wasm`, `make web.run`, `make db.gen.migration name=...`), or `make shell` for anything without one. Check the `Makefile`.

# Code comments

Write none. That is the default, not an ideal to approach.

The code says what it does; a comment restating it is noise, and then both have
to be read to trust either. When already editing a region, delete existing
comments that fail the test below — but no unrequested comment-removal sweeps
through files the change wasn't touching anyway.

Never write:

- anything that paraphrases the line below it, or that a reader gets from the
  name, signature, type, or control flow
- the history of a bug: what used to break, which run or PR it came from, why an
  earlier attempt failed. That goes in the commit message and the PR body
- a multi-line block explaining the reasoning behind the change. If the reasoning
  needs that much room, the code is wrong — name things better or restructure it
- section banners, decorative rules, `# ===== setup =====` dividers
- TODO/FIXME, unless asked for

The only test for keeping one: **without it, would the next person editing this
line introduce a bug?** If yes: one sentence, about the trap itself. Docstrings
and `@doc`/`@moduledoc`: same bar. Document behaviour and caveats a caller
can't see, never the signature.

If a comment seems genuinely needed, leave it out and raise it in the PR
description instead.

# Creating Features

Before implementing a backend service or CRUD feature, check `specs/`: write a
spec from `specs/services/TEMPLATE.md` (worked example: `specs/services/accounts.md`)
and follow it.

## Testing Requirements

**Every feature, bug fix, or refactor MUST include tests that cover the changes.**

| What you changed | Required tests |
|-----------------|----------------|
| New schema | Schema changeset tests (`stabileo_repo`): one per required field, validations, misspelled-key guard. Declare in the PR whether any operation has a **concurrency invariant**: uniqueness → unique index + duplicate-insert regression test; balance/state → row lock + test; neither → say so |
| New context function | Happy path with data verification, error paths with specific field assertions |
| New controller endpoint | Success + response shape, 422/404/403/401 with error body |
| New web store action | Vitest unit test: state transitions, API call args, error handling |
| New web page/feature | E2E test: at least one happy-path flow verifying real data outcomes |
| Bug fix | Regression test that would have caught the bug before the fix |
| New design code, load family or sheet code, or a change to the logic of one | Everything in [docs/CODE_VALIDATION.md](docs/CODE_VALIDATION.md): unit and regression tests, soundness tests, differential cases against an independent reference (`testing/code-differential`), both sides of each verdict and invalid data, the clause of every expected value, and the validation matrix updated |

**Always verify data correctness — never just check status codes or `{:ok, _}`.**
See `backend/CLAUDE.md` → "Test Guidelines".

## Design codes

A code is merged with its differential evidence or not at all. Read
[docs/CODE_VALIDATION.md](docs/CODE_VALIDATION.md) before adding a code or touching the logic of
one, and [testing/code-differential/README.md](testing/code-differential/README.md) for the harness.

- The reference is written from the standard. Never build an expected value from product code,
  tables, coefficients or output, and never fit the reference to the product.
- A code with no independent reference in the bank is `experimental` in
  `testing/code-differential/registry.json`. Do not show it as validated.
- A difference is investigated, not silenced: no change to product logic, a tolerance or an
  expected value to make the suite pass. A product defect goes to `known.json` with its record.
- Do not cite a clause as read that you have not read; `sources.json` says which were. Do not
  commit the text of a standard that is not free to publish.
- A change to code logic brings a case for that code. Going without one, recording or altering a
  difference in `known.json`, lowering `baseline.json`, changing an expected value, a tolerance or
  a source's status, or touching the gate is an exception: it needs a `Code-Exception: <reason>`
  commit trailer and an approving review of the head commit by somebody who is not an author of the
  pull request. Never approve your own exception, and never edit `known.json` or `baseline.json`
  to get a pull request through: say what differs and ask for the review.
- `make test.code-differential` before opening the pull request.

# CI

`.github/workflows/ci.yml` installs Nix, caches the Nix store, and runs `make`
targets only — the same commands you run locally. A `changes` job filters by
path, so engine, web, backend and AI-backend jobs run only when their files (or
`flake.*`, `Makefile`, `ci.yml`) change. Engine CI targets: `lint.engine`,
`test.engine.gates` (also checks the acceptance models against their generators),
`test.engine.metamorphic`, `test.engine.suite SHARD=i/4`. Web: `typecheck.web`,
`test.web.unit.production SHARD=i/8`, `test.web.build`, `test.web.determinism` (WASM
bit-identical in Node, Chromium, Firefox and WebKit), `e2e.web.smoke.production SHARD=i/10`. Backend:
`lint.backend`, `test.backend`, plus migration safety and immutability checks.
Dependabot opens security updates only. `Code Evidence` (`make check.code-evidence`) fails a pull
request that changes design code logic without evidence for that code, or that makes an exception
to the validation policy without an independent approval (docs/CODE_VALIDATION.md).

Required web tests use the `production` profile from `web/config/features.json`.
Run `make test.web.unit.production`, or `make e2e.web.build.production` followed
by `make e2e.web.smoke.production E2E_PREBUILT=1`. The corresponding
`.switch-on` targets use the `test` profile. Their CI jobs run on every PR
and report failures outside `CI OK`. Name unit tests that require the enabled
profile `*.switch-on.test.ts`. The switch-on E2E job selects specs with
additional enabled cases. Tag cases that exercise a different enabled
implementation with `@switch-on` when their titles and skip status are the
same in both profiles.

For a switch-only change, add a `Production-Parity: required` commit trailer.
Parity also runs automatically when a nonproduction profile newly enables
a switch that is off in production. It builds against the current base and
compares every emitted production file. In a mixed change, name each intended
production path in a `Production-Change: <repo-relative path>` trailer. CI
applies those paths to the reference before building. Run this check locally
with `make check.web.production-parity` after preparing web and browser
dependencies. It uses `origin/main` by default, or the revision given in `BASE`.
