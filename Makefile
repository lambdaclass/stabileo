.PHONY: research.wasm sync.building-codes paper.pdf help install-nix shell setup setup.run git.setup deps backend.run console routes \
       lint.engine gen.result-sites test.engine.units-types check.engine.acceptance-models test.engine.gates test.engine.metamorphic test.engine.invariance.quick test.engine.mechanism-fuzz.quick test.engine.mechanism-fuzz.long test.engine.mechanism-fuzz.replay test.engine.suite test.engine.differential.quick test.engine.differential.full bench.engine test.engine.benches mutants.engine mutants.web.ai eval.web.ai mutants.safety.report mutants.safety.record \
       web.deps typecheck.web typecheck.web.baseline typecheck.web.units typecheck.web.svelte test.web.unit test.web.build web.build.tested test.web.build.shared test.web.timing test.web.results snapshots-update check.results-snapshot-gate test.web.determinism e2e.web.setup e2e.web.build e2e.web.smoke e2e.web.slow e2e.web.timing e2e.web.visual e2e.web.flaky \
       perf.lighthouse.deps perf.lighthouse \
       test.ci-scripts test.web.route-budget test.nightly-scripts test.infra.caddy test.infra.caddy.redirects test.infra.sql-dump check.web.translations check.web.route-size \
       test test.engine test.engine.benchmark-protocol test.backend test.backend.live-billing test.backend.file test.web test.ai-backend test.inventory test-changed check.quick check.fast check.fail-closed lint.repo test.agent-mistakes test.web.fast \
       lint.backend format format.backend \
       wasm web.setup web.run web.build admin.run admin.build \
       ai-backend.run ai-backend.build \
       db.setup db.reset db.migrate db.rollback db.gen.migration db.psql \
       migrations.check migrations.check.file migrations.check.all \
       release.secrets backend.release.build backend.release.run backend.release.migrate \
       services services.stop postgres.start postgres.stop \
       inst inst.check inst.claim inst.release inst.list ports \
       result-changes.order docker.build docker.up docker.down cloud-init.render \
       check-pins check.changelog release.step check.test-targets test.cadence check.cadence check.containment deps.audit test.engine.reproducers test.reproducers.published check.issue-reproducers worktree worktree-prune hooks \
       fmt check clean

NIX_RUN = nix develop --command

# The e2e shell supplies immutable browser builds; Ubuntu keeps its existing installer.
PLAYWRIGHT_INSTALL = bash scripts/playwright-install.sh

# Multi-instance support: INST=0 (default), INST=1, ... Each instance gets its own
# ports and databases, so several checkouts/worktrees can run side by side:
#   INST=0: web 4000, admin 4001, backend 4100, db stabileo_dev
#   INST=1: web 4010, admin 4011, backend 4110, db stabileo_dev_1
# web/vite.config.ts and backend/config/dev.exs derive the same ports from INST.
# INST is read from .stabileo-inst (gitignored, one per checkout), which
# `make inst.claim` writes. An explicit INST=N still wins.
INST ?= $(shell cat .stabileo-inst 2>/dev/null || echo 0)
INST_SOURCE = $(if $(filter command line environment,$(origin INST)),explicit,$(if $(wildcard .stabileo-inst),file,default))

DATA_DIR = $(HOME)/.local/share/stabileo
POSTGRES_DIR = $(DATA_DIR)/postgres
INST_REGISTRY = $(DATA_DIR)/instances

# Not the default 5432 (nor scasaas's 5442), so this runs next to other projects' servers.
PG_PORT = $(or $(PGPORT),5452)
DB_USER = postgres

SUBMAKE = $(MAKE) --no-print-directory

INST_DB_SUFFIX = $(if $(filter 0,$(INST)),,_$(INST))
DB_NAME = stabileo_dev$(INST_DB_SUFFIX)
BACKEND_PORT := $(shell expr 4100 + $(INST) \* 10)
WEB_PORT := $(shell expr 4000 + $(INST) \* 10)
ADMIN_PORT := $(shell expr 4001 + $(INST) \* 10)

export INST

help:
	@echo "Stabileo development commands"
	@echo ""
	@echo "Setup:"
	@echo "  make install-nix    - Install Nix (Determinate Systems installer)"
	@echo "  make shell          - Enter the nix development shell"
	@echo "  make setup          - First-time setup: claim an instance, start PostgreSQL, fetch deps, create the DB"
	@echo "  make worktree NAME=fix-x [BASE=main] - A worktree ready to test in seconds"
	@echo "  make worktree-prune - Remove worktrees that are clean and already on origin/main"
	@echo ""
	@echo "Development:"
	@echo "  make backend.run    - Start the Phoenix backend (port 4100 + INST*10)"
	@echo "  make web.run        - Build the WASM engine and start the web app (port 4000 + INST*10)"
	@echo "  make admin.run      - Start the admin site (port 4001 + INST*10), no WASM build"
	@echo "  make admin.build    - Build the admin site into web/dist-admin"
	@echo "  make console        - IEx console on the backend"
	@echo "  make routes         - Show backend routes"
	@echo "  make ai-backend.run - Start the legacy Rust AI backend (port 3001)"
	@echo ""
	@echo "Testing:"
	@echo "  make test           - Engine, backend and web tests"
	@echo "  make test.engine    - Rust engine tests"
	@echo "  make test.engine.experimental-nonlinear - Feature-enabled nonlinear driver tests (FILTER=...)"
	@echo "  make test.engine.experimental-nonlinear-wasm - Feature-enabled nonlinear WASM tests (FILTER=...)"
	@echo "  make test.backend   - Elixir backend tests"
	@echo "  make test.backend.live-billing - Billing tests on the build that allows real money"
	@echo "  make test.backend.file FILE=apps/... - One backend test file or dir"
	@echo "  make test.web       - Web (Vitest) tests"
	@echo "  make test.ai-backend - Legacy Rust AI backend tests"
	@echo ""
	@echo "CI-shaped targets (what each CI job runs):"
	@echo "  make check-pins           - One version of each tool in rust-toolchain.toml, .nvmrc, flake.nix and CI"
	@echo "  make check.changelog      - changelog.d/ fragments are well formed"
	@echo "  make check.fast           - Targeted web tests, typecheck and cheap CI gates"
	@echo "  make changelog.unreleased - Refresh CHANGELOG.md from fragments, keeping them"
	@echo "  make check.reverts [BASE=origin/main] [HEAD=HEAD] - Merging HEAD into BASE deletes no recent lines HEAD's branch never had"
	@echo "  make lint.engine          - Clippy over the engine"
	@echo "  make test.engine.gates    - The named engine correctness gates"
	@echo "  make test.engine.metamorphic - Metamorphic tests, in release"
	@echo "  make test.engine.invariance.quick - Invariance of the analyses the changes since BASE touch (KINDS=all for every one)"
	@echo "  make test.engine.mechanism-fuzz.quick - Mechanism fuzzing of the certificate: the checked-in seeds"
	@echo "  make test.engine.mechanism-fuzz.long DURATION=30m - Mechanism fuzzing from SEED until DURATION (REPORT_DIR keeps reproducers)"
	@echo "  make test.engine.mechanism-fuzz.replay SEEDS=12,44 FILES=a.json - Fuzz seeds or saved cases: model, outcome, minimised reproducer"
	@echo "  make test.engine.suite [SHARD=1/4] - Every engine test outside the gates"
	@echo "  make test.engine.differential.quick - Cross-method pairs that must agree (per PR)"
	@echo "  make test.engine.differential.full  - Those plus the parametrised families (nightly)"
	@echo "  make bench.engine         - Criterion benchmarks (informational)"
	@echo "  make test.engine.benches  - Every engine benchmark once, untimed: a model the engine refuses fails here"
	@echo "  make typecheck.web        - tsc against its baseline + svelte-check gate"
	@echo "  make test.web.unit [SHARD=1/4] [VITEST_WORKERS=N] - Vitest unit pass"
	@echo "  make test.web.timing [VITEST_WORKERS=N] - Project-scale timing budgets"
	@echo "  make test.web.build       - Production build + build-pass tests"
	@echo "  make test.web.determinism - WASM results bit-identical across Node and three browsers"
	@echo "  make e2e.web.build        - The VITE_E2E=1 site the e2e suites run on with E2E_PREBUILT=1"
	@echo "  make e2e.web.smoke [SHARD=1/10] - Playwright smoke suite"
	@echo "  make e2e.web.slow [SHARD=1/10] / e2e.web.visual - The heavier Playwright suites"
	@echo "  make e2e.web.flaky       - The quarantined (@flaky) tests, two retries"
	@echo "  make check.test-targets  - Every engine test file is in exactly one test binary"
	@echo "  make test-changed        - Only the tests your changes most likely affect"
	@echo "  make check.quick         - Before a push: CI's fast checks and the related tests, for what changed"
	@echo "  make hooks               - The versioned pre-push hook (typecheck + related unit tests)"
	@echo "  make lint.backend   - Format check and credo over the backend"
	@echo "  make format         - Format Elixir and Rust"
	@echo ""
	@echo "Database:"
	@echo "  make db.setup       - Create, migrate and seed"
	@echo "  make db.reset       - Drop, create, migrate and seed"
	@echo "  make db.migrate     - Run pending migrations"
	@echo "  make db.rollback    - Roll back the last migration"
	@echo "  make db.gen.migration name=create_foo - Generate a migration (never by hand)"
	@echo "  make db.psql        - PostgreSQL console"
	@echo "  make migrations.check - Check pending migrations for production safety"
	@echo "  make migrations.check.file FILE=apps/.../xxx.exs - Check one migration"
	@echo "  make migrations.check.all - Check every migration"
	@echo ""
	@echo "Instances:"
	@echo "  make inst           - Which instance this checkout uses"
	@echo "  make inst.claim     - Claim a free instance for this checkout"
	@echo "  make inst.release   - Give this checkout's instance back"
	@echo "  make inst.list      - Every instance claimed on this machine"
	@echo "  make ports          - Ports and databases for this INST"
	@echo ""
	@echo "Release:"
	@echo "  make release.secrets       - Generate SECRET_KEY_BASE and JWT_SECRET into .env.prod"
	@echo "  make backend.release.build - Build the backend release"
	@echo "  make backend.release.run   - Run the release locally (needs .env.prod)"
	@echo "  make test.privacy.boot     - Boot the built release against a lost, old or read-only erasure ledger"
	@echo "  make e2e.privacy.integrated - Erase accounts from the profile and the admin site against a real backend"
	@echo "  make test.privacy.deploy   - Deploy, prepare and roll back with the real playbooks (CI runner only)"
	@echo "  make backend.release.migrate - Run migrations through the release"
	@echo ""
	@echo "Services:"
	@echo "  make services       - Start PostgreSQL (:$(PG_PORT))"
	@echo "  make services.stop  - Stop PostgreSQL"

install-nix:
	@if command -v nix >/dev/null 2>&1; then \
		echo "Nix is already installed: $$(nix --version)"; \
	else \
		curl --proto '=https' --tlsv1.2 -sSf -L https://install.determinate.systems/nix | sh -s -- install; \
	fi

shell:
	nix develop

# INST is exported, so the sub-make drops it from the environment to re-read
# .stabileo-inst, and passes an explicit one back on the command line.
setup:
	@if [ "$(INST_SOURCE)" = "default" ]; then $(SUBMAKE) inst.claim; fi
	@env -u INST $(MAKE) --no-print-directory $(if $(filter explicit,$(INST_SOURCE)),INST=$(INST)) setup.run

setup.run: git.setup services
	$(SUBMAKE) deps db.setup
	@echo "Setup complete. Run 'make backend.run' and 'make web.run'."

# Nix flakes only see tracked files.
git.setup:
	@git add -N flake.nix flake.lock 2>/dev/null || true

deps:
	$(NIX_RUN) bash -c "cd backend && mix local.hex --force --if-missing && mix local.rebar --force --if-missing && mix deps.get"

backend.run: services
	$(NIX_RUN) bash -c "cd backend && MIX_ENV=dev INST=$(INST) mix ecto.migrate && MIX_ENV=dev INST=$(INST) iex -S mix phx.server"

## Copy the lineage registry to the building-codes research folder and regenerate the Lean lineage from it
sync.building-codes:
	cp web/src/lib/codes/lineage.ts research/papers/building-codes/stabileo-sources/lineage.ts
	$(NIX_RUN) python3 research/papers/building-codes/formal/gen_lineage.py

## Paddle Sandbox on this machine (docs/billing/paddle-sandbox.md §11): its own database and only
## the webhook reachable from outside. Load the secrets first: source scripts/billing-sandbox/secrets.sh
.PHONY: billing.sandbox.backend billing.sandbox.gate billing.sandbox.bootstrap billing.sandbox.takeover billing.sandbox.port-owner billing.sandbox.doctor billing.sandbox.check billing.sandbox.gate.test billing.sandbox.rehearsal billing.sandbox.migrations
billing.sandbox.backend: services
	$(NIX_RUN) env INST=$(INST) scripts/billing-sandbox/backend.sh

billing.sandbox.gate:
	$(NIX_RUN) env INST=$(INST) scripts/billing-sandbox/gate.sh

billing.sandbox.bootstrap:
	$(NIX_RUN) env INST=$(INST) scripts/billing-sandbox/gate.sh bootstrap

billing.sandbox.takeover:
	$(NIX_RUN) env INST=$(INST) scripts/billing-sandbox/gate.sh takeover

billing.sandbox.port-owner:
	scripts/billing-sandbox/port-owner.sh $(or $(MODE),gate)

billing.sandbox.check:
	scripts/billing-sandbox/secrets-check.sh

billing.sandbox.rehearsal: services
	$(NIX_RUN) env INST=$(INST) scripts/billing-sandbox/rehearsal.sh

billing.sandbox.migrations: services
	$(NIX_RUN) env INST=$(INST) scripts/billing-sandbox/migration-check.sh

billing.sandbox.doctor:
	$(NIX_RUN) env INST=$(INST) node scripts/billing-sandbox/doctor.mjs --online

billing.sandbox.gate.test:
	$(NIX_RUN) node --test scripts/billing-sandbox/webhook-gate.test.mjs scripts/billing-sandbox/doctor.test.mjs scripts/billing-sandbox/secrets.test.mjs

## Use the versioned git hooks (scripts/hooks): pre-push runs the web typecheck and the related
## unit tests. Set in the repository's config, so every worktree of this clone gets it; skip one
## push with `git push --no-verify`; undo with `git config --unset core.hooksPath`.
hooks:
	git config core.hooksPath scripts/hooks
	@echo "hooks: core.hooksPath = scripts/hooks (pre-push: typecheck + related unit tests)"

## Only the tests your changes most likely affect (vs origin/main, uncommitted work included);
## prints what it runs and what it skips. BASE=<rev> to compare with something else.
test-changed:
	scripts/test-changed.sh $(if $(BASE),--base $(BASE))

## Before a push: the lint, typecheck and unit checks CI runs first, for what changed (vs origin/main,
## uncommitted work included); BASE=<rev> to compare with something else.
check.quick:
	BASE=$(BASE) scripts/check-quick.sh

check.fast: web/node_modules/@playwright/test/cli.js
	$(MAKE) -j5 --output-sync=target lint.repo check.changelog check.issue-reproducers check.fail-closed typecheck.web test.web.fast test.ci-scripts check.web.production-parity test.web.pro-plates-switch

test.web.fast:
	$(MAKE) test.web.unit.production UNIT_AREA= SHARD= FILTER= FILE='src/lib/i18n/__tests__/locale-coverage.test.ts src/lib/i18n/__tests__/split-dictionaries.test.ts src/lib/i18n/__tests__/engine-purity.test.ts src/lib/utils/__tests__/harness-architecture.test.ts src/lib/store/__tests__/recheck.test.ts src/lib/legacy-projects/__tests__/judge.test.ts'
	$(MAKE) test.web.unit.production UNIT_AREA= SHARD= FILE=src/lib/blog/__tests__/blog-content.test.ts FILTER='lists every advisory'

.PHONY: check.web.production-parity
check.web.production-parity:
	$(NIX_RUN) python3 -B scripts/check-production-parity.py $(if $(BASE),"$(BASE)") $(if $(CANDIDATE),--candidate "$(CANDIDATE)") $(if $(REQUIRE_PARITY),--required) \
		$(if $(PARITY_PLAN),--plan) $(if $(PARITY_RESEARCH_PLAN),--plan-research) $(if $(PARITY_SIDE),--side "$(PARITY_SIDE)") \
		$(if $(PARITY_OUT),--inventory "$(PARITY_OUT)") $(if $(PARITY_RESEARCH_OUT),--research-out "$(PARITY_RESEARCH_OUT)") \
		$(if $(PARITY_RESEARCH_SHARD),--research-shard "$(PARITY_RESEARCH_SHARD)") \
		$(if $(PARITY_RESEARCH_IN),--research-in "$(PARITY_RESEARCH_IN)") \
		$(if $(PARITY_SCRATCH),--scratch "$(PARITY_SCRATCH)") $(if $(PARITY_COMPARE),--compare "$(PARITY_COMPARE)")

check.fail-closed:
	python3 -B -I scripts/check-fail-closed.py

lint.repo:
	$(NIX_RUN) node scripts/check-agent-mistakes.mjs
	$(NIX_RUN) python3 -B -I .github/scripts/check-self-hosted-workspace.py

test.agent-mistakes:
	$(NIX_RUN) node --test scripts/tests/check-agent-mistakes.test.mjs

console: services
	$(NIX_RUN) bash -c "cd backend && MIX_ENV=dev INST=$(INST) iex -S mix"

# The umbrella has no default router, so phx.routes needs it named.
routes:
	$(NIX_RUN) bash -c "cd backend && mix phx.routes StabileoWeb.Router"

test: test.engine test.backend test.web

.PHONY: audit.810 audit.810.run test.engine.targeted research.newmark.replay

audit.810:
	$(NIX_RUN) python3 docs/audits/810-reproduce.py $(MODES)

audit.810.run:
	$(NIX_RUN) cargo run -p dedaliano-engine --example triage810 -- $(MODE)

test.engine.targeted:
	$(NIX_RUN) cargo test -p dedaliano-engine --test $(TEST) $(FILTER) -- --nocapture $(if $(IGNORED),--ignored)

.PHONY: test.engine.reduced-rank-wasm
test.engine.reduced-rank-wasm: wasm
	$(NIX_RUN) node scripts/tests/reduced-rank-wasm.mjs

.PHONY: test.engine.release-gauges-wasm
test.engine.release-gauges-wasm: wasm
	$(NIX_RUN) bash -eu -c 'cases=$$(mktemp "$(CURDIR)/.release-gauges.XXXXXX"); modal=$$(mktemp "$(CURDIR)/.modal-release-gauges.XXXXXX"); plate=$$(mktemp "$(CURDIR)/.plate-release-gauge.XXXXXX"); connector=$$(mktemp "$(CURDIR)/.connector-release-gauge.XXXXXX"); trap '"'"'rm -f -- "$$cases" "$$modal" "$$plate" "$$connector"'"'"' EXIT; MATERIAL_RELEASE_WASM_CASES="$$cases" MODAL_RELEASE_WASM_CASES="$$modal" ATTACHED_RELEASE_WASM_CASES="$$plate" SUPPORTED_RELEASE_WASM_CASES="$$connector" $(MAKE) test.engine.targeted TEST=metamorphic FILTER=release_gauges::; node scripts/tests/release-gauges-wasm.mjs "$$cases" "$$modal" "$$plate" "$$connector"'

.PHONY: test.engine.staged-force-parity-wasm
test.engine.staged-force-parity-wasm: wasm
	$(NIX_RUN) node scripts/tests/staged-force-parity-wasm.mjs

NEWMARK_DIR = $(CURDIR)/research/benchmarks/newmark-1959
research.newmark.replay:
	NEWMARK_REPLAY_OUT=$(NEWMARK_DIR)/results/stabileo_results.json NEWMARK_VALIDATION_OUT=$(NEWMARK_DIR)/VALIDATION.json \
		$(MAKE) test.engine.targeted TEST=integration FILTER=newmark_1959

test.engine.benchmark-protocol:
	$(NIX_RUN) cargo test -p dedaliano-engine --test validation $(or $(FILTER),benchmark_protocol) -- --nocapture --test-threads=2

test.engine:
	$(NIX_RUN) cargo test -p dedaliano-engine

.PHONY: test.engine.lib
test.engine.lib:
	$(NIX_RUN) cargo test -p dedaliano-engine --lib $(if $(RELEASE),--release) $(if $(ENGINE_FEATURES),--features $(ENGINE_FEATURES)) $(FILTER) $(if $(IGNORED),-- --ignored)

.PHONY: test.engine.experimental-nonlinear test.engine.experimental-nonlinear-wasm
test.engine.experimental-nonlinear:
	$(MAKE) test.engine.lib ENGINE_FEATURES=experimental-nonlinear FILTER="$(or $(FILTER),experimental_nonlinear)"

test.engine.experimental-nonlinear-wasm: scripts/tests/arc-review-wasm.mjs scripts/tests/planar-exact-member-actions.mjs scripts/tests/fixtures/planar-exact-member-actions.json scripts/tests/fixtures/planar-member-rotation.json scripts/tests/fixtures/planar-chord-equilibrium.json
	$(NIX_RUN) wasm-pack build engine --target nodejs --out-dir ../target/experimental-nonlinear-wasm --no-opt -- --features experimental-nonlinear
	$(NIX_RUN) node --test $(if $(FILTER),--test-name-pattern="$(FILTER)") scripts/tests/experimental-nonlinear-wasm.mjs

test.backend: services
	$(NIX_RUN) bash -c "cd backend && MIX_ENV=test mix ecto.create --quiet && MIX_ENV=test mix ecto.migrate --quiet && mix test"

# The billing build that allows real money, compiled apart so the locked one keeps its artifacts.
test.backend.live-billing: services
	$(NIX_RUN) bash -c "cd backend && export MIX_ENV=test BILLING_LIVE_BUILD=1 MIX_BUILD_PATH=$(CURDIR)/backend/_build/test_live && mix ecto.create --quiet && mix ecto.migrate --quiet && mix test --only live_build apps/stabileo_billing/test/stabileo_billing/live_build_test.exs"

# FILE is relative to backend/.
test.backend.file: services
	$(NIX_RUN) bash -c "cd backend && MIX_ENV=test mix ecto.create --quiet && MIX_ENV=test mix ecto.migrate --quiet && mix test $(FILE)"

test.web:
	$(NIX_RUN) bash -c "cd web && npm install && npm test"

# Each named gate runs once on its own; the suite runs everything else, so no
# test runs twice. Add a gate here and it is excluded from the suite automatically.
#
# The gate files are modules of the `gates` and `certificates` test binaries
# (engine/tests/<binary>/main.rs, autotests = false): a test's name starts with its file's
# module, so test(/^acceptance::/) is the old acceptance binary. nextest fails a filter that
# matches no test, and make check.test-targets fails on a file in no binary or two.
GATE_SHELL_BENCH = test(/benchmark_shell/) + test(/benchmark_beam_shell/) + test(/benchmark_plate/) + test(/benchmark_navier/) + test(/benchmark_scordelis/) + test(/benchmark_cantilever/) + test(/benchmark_pinched/) + test(/test_quad_thin_plate/)
GATE_SHELL_ACCEPTANCE = test(/acceptance_.*shell/) + test(/acceptance_.*diaphragm/)
GATE_CONSTRAINT_BENCH = test(/benchmark_.*constraint/)
GATE_MODULES = sparse_shell_gates solver_invariants solver_ci_coverage conditioning_adversarial kfull_overbuild_gates acceptance result_sites
# Wall-clock gates run single-threaded, so elapsed time is CPU work, not contention.
GATE_TIMED_MODULES = perf_regression_gates perf_regression_advanced
GATE_TIMED_IGNORED = test(=element::solid_shell::tests::test_centroid_stress_timing_budget) + test(=section::poisson::tests::sparse_path_scales_better_than_cubically) + test(=solver::constraints::tests::validate_constraints_reads_the_nodes_once_not_once_per_constraint) + test(=solver::dynamic_validation::tests::area_mass_validation_is_linear_in_the_number_of_shells) + test(=postprocess_scaling::rc_check_scales_linearly_in_member_count) + test(=fuzz_regressions::a_blocking_child_is_killed_at_its_timeout) + test(=known_issues::distorted_mesh_guard_indexes_the_mesh_once_per_solve)
GATE_CERTIFICATES = test(/^certify::/) + test(/^properties_2d::/) + test(/^properties_3d::/)
# Metamorphic tests run apart, in release: unoptimised they outlast a suite shard.
GATE_RELEASE_BINARIES = metamorphic
# The research workflow runs these solver modules in release against their evidence; unoptimised, they outlast a suite shard.
RESEARCH_RELEASE_MODULES := $(shell sed -nE 's/.*cargo test --release .*--test solver ([a-z0-9_]+).*/\1/p' .github/workflows/research.yml | sort -u | paste -sd'|' -)
SUITE_FILTER = all() - test(harmonic_phase_breakdown) - test(harmonic_modal_vs_direct_timing) - (binary(gates) & (test(/^perf_regression_advanced::/) + test(/^perf_regression_gates::/))) - ($(GATE_SHELL_BENCH)) - ($(GATE_SHELL_ACCEPTANCE)) - $(GATE_CONSTRAINT_BENCH) - (binary(gates) & (test(/^sparse_shell_gates::/) + test(/^solver_invariants::/) + test(/^solver_ci_coverage::/) + test(/^conditioning_adversarial::/) + test(/^kfull_overbuild_gates::/) + test(/^acceptance::/))) - (binary(certificates) & ($(GATE_CERTIFICATES))) - binary(differential) $(foreach b,$(GATE_RELEASE_BINARIES),- binary($(b)) ) - (binary(solver) & test(/^($(RESEARCH_RELEASE_MODULES))::/))
NEXTEST = cd engine && $(NIX_RUN) cargo nextest run --profile ci

lint.engine: check.fail-closed
	python3 -B -I .github/scripts/check-wall-clock-tests.py
	python3 -B -I scripts/check-message-matching.py
	python3 -B -I scripts/benchmark-gate.py
	python3 -B -I scripts/invariance-gate.py
	cd engine && $(NIX_RUN) cargo clippy --lib -- -W clippy::all -A clippy::erasing_op

# The acceptance models are generated (testing/docs/ACCEPTANCE.md); a hand edit fails here.
check.engine.acceptance-models:
	$(NIX_RUN) bash -c 'for g in engine/tests/acceptance/generators/*.py; do python3 -I "$$g"; done'
	git diff --exit-code -- engine/tests/acceptance/models

# The result walkers' keys are generated from the engine's result types; a hand edit fails test.engine.gates.
gen.result-sites:
	cd engine && STABILEO_WRITE_RESULT_SITES=1 $(NIX_RUN) cargo nextest run --profile ci --test gates -E 'test(=result_sites::generated_result_sites_are_current)'
	$(SUBMAKE) gen.result-sites.web

.PHONY: gen.result-sites.web
gen.result-sites.web:
	$(NIX_RUN) bash -c "cd web && node scripts/gen-result-sites.mjs --write"

# nextest does not execute the compile-fail doctests protecting unit boundaries.
test.engine.units-types:
	$(NIX_RUN) cargo test -p dedaliano-engine --doc types::units

test.engine.gates: check.engine.acceptance-models test.engine.units-types
	$(NEXTEST) -E '$(GATE_SHELL_BENCH)'
	$(NEXTEST) -E '$(GATE_SHELL_ACCEPTANCE)'
	$(NEXTEST) -E '$(GATE_CONSTRAINT_BENCH)'
	$(foreach m,$(GATE_MODULES),($(NEXTEST) --test gates -E 'test(/^$(m)::/)') &&) true
	$(foreach m,$(GATE_TIMED_MODULES),($(NEXTEST) --test gates -E 'test(/^$(m)::/)' --test-threads 1) &&) true
	$(NEXTEST) --run-ignored only -E '$(GATE_TIMED_IGNORED)' --test-threads 1
	$(NEXTEST) --test certificates -E '$(GATE_CERTIFICATES)'

test.engine.metamorphic:
	$(NEXTEST) --cargo-profile release $(foreach b,$(GATE_RELEASE_BINARIES),--test $(b))

# The per-PR invariance tier: the analyses the changes since BASE (default origin/main) can
# affect, or KINDS="plastic collapse,harmonic" / KINDS=all.
test.engine.invariance.quick:
	export INVARIANCE_KINDS="$(KINDS)"; \
	if base=$$(git merge-base $(or $(BASE),origin/main) HEAD); then export INVARIANCE_PATHS="$$(git diff --name-only $$base; git ls-files --others --exclude-standard)"; fi; \
	$(NEXTEST) --cargo-profile release --test metamorphic --run-ignored only --no-capture -E 'test(=quick::invariance_quick)'

MECHANISM_FUZZ = $(NEXTEST) --cargo-profile release --test mechanism_fuzz --run-ignored only --no-capture
test.engine.mechanism-fuzz.quick:
	$(MECHANISM_FUZZ) -E 'test(=mechanism_fuzz_quick)'

test.engine.mechanism-fuzz.long:
	export MECHANISM_FUZZ_DURATION=$(or $(DURATION),30m) $(if $(SEED),MECHANISM_FUZZ_SEED=$(SEED)) $(if $(REPORT_DIR),MECHANISM_FUZZ_REPORT_DIR=$(abspath $(REPORT_DIR))) && $(MECHANISM_FUZZ) -E 'test(=mechanism_fuzz_long)'

test.engine.mechanism-fuzz.replay:
	export MECHANISM_FUZZ_SEEDS=$(SEEDS) MECHANISM_FUZZ_FILES=$(FILES) && $(MECHANISM_FUZZ) -E 'test(=mechanism_fuzz_replay)'

test.engine.suite:
	$(NEXTEST) -E '$(SUITE_FILTER)' $(if $(SHARD),--partition count:$(SHARD))

test.engine.differential.quick:
	$(NEXTEST) --test differential

test.engine.differential.full:
	$(NEXTEST) --cargo-profile release --test differential --run-ignored all

# The AI on a real model, scored by the bench (web/src/lib/ai/bench/__tests__/live-eval.eval.ts). Needs AI_EVAL_KEY; spends tokens. ONLY=<pattern> picks briefs by id.
eval.web.ai:
	$(NIX_RUN) bash -c "cd web && npx vitest run --project eval --maxWorkers=1 src/lib/ai/bench/__tests__/live-eval.eval.ts $(if $(ONLY),-t '$(ONLY)')"

# Mutation testing of the AI's deterministic core (web/stryker.ai.config.json).
mutants.web.ai:
	$(NIX_RUN) bash -c "cd web && npm run test:mutation:ai"

mutants.engine:
	$(NIX_RUN) env -u RUSTC_WRAPPER MUTANTS_SCOPE=$(or $(SCOPE),all) CARGO_INCREMENTAL=1 CARGO_PROFILE_DEV_DEBUG=0 CARGO_PROFILE_TEST_DEBUG=0 testing/scripts/mutants.sh $(ARGS)

mutants.safety.report:
	python3 -I scripts/mutants-safety.py report $(or $(OUT),mutants.out) --json mutants-safety-report.json
	python3 -I scripts/mutants-safety.py ratchet mutants-safety-report.json

mutants.safety.record:
	python3 -I scripts/mutants-safety.py record $(or $(REPORT),mutants-safety-report.json) $(ARGS)

.PHONY: bench.web.solve bench.web.design
bench.web.solve:
	$(NIX_RUN) bash -c 'cd web && node scripts/bench-design.mjs --solve $(ARGS)'

bench.web.design:
	$(NIX_RUN) bash -c 'cd web && node scripts/bench-design.mjs $(ARGS)'

bench.engine:
	cd engine && $(NIX_RUN) cargo bench --no-run
	cd engine && $(NIX_RUN) cargo bench --bench solver_bench --bench assembly_bench --bench workflow_bench -- --sample-size 10 --warm-up-time 1 --measurement-time 3

.PHONY: build.engine.nonlinear-bench bench.engine.nonlinear
build.engine.nonlinear-bench:
	$(NIX_RUN) cargo build -p dedaliano-engine --release --example nonlinear_preparation_bench

bench.engine.nonlinear: build.engine.nonlinear-bench
	./target/release/examples/nonlinear_preparation_bench $(ARGS)

ENGINE_BENCHES = solver_bench assembly_bench workflow_bench pcg_bench eigen_bench

## Run every benchmark of every engine bench once, untimed (Criterion's --test): a benchmark whose model the engine has come to refuse fails here
test.engine.benches:
	cd engine && $(NIX_RUN) cargo bench $(foreach b,$(ENGINE_BENCHES),--bench $(b)) -- --test

connect.test:
	nix develop .#connect --command bash -c "cd connect && dotnet test --project tests/Stabileo.Connect.Tests"

connect.build:
	nix develop .#connect --command bash -c "cd connect && for v in 2024 2025 2026 2027; do dotnet build src/Stabileo.Connect.Revit -c Release -p:RevitVersion=$$v; done && for v in 2024 2025 2026; do dotnet build src/Stabileo.Connect.Tekla -c Release -p:TeklaVersion=$$v; done && dotnet build src/Stabileo.Connect.App -c Release"

connect.dist:
	nix develop .#connect --command bash connect/scripts/dist.sh

connect.demo:
	nix develop .#connect --command bash -c "cd connect && dotnet run --project src/Stabileo.Connect.Cli -- --demo --forget --code 123456"

web.deps:
	$(NIX_RUN) bash -c "cd web && npm ci"

typecheck.web: typecheck.web.baseline typecheck.web.units typecheck.web.svelte
	$(NIX_RUN) bash -c "cd web && node scripts/check-site-header.mjs && node scripts/gen-result-sites.mjs"

typecheck.web.baseline:
	python3 -B -I scripts/check-message-matching.py
	$(NIX_RUN) bash -c "cd web && npm run typecheck"

typecheck.web.units:
	$(NIX_RUN) bash -c "cd web && npm run test:units:types"

typecheck.web.svelte:
	$(NIX_RUN) bash -c "cd web && npm run check:gate"

.PHONY: test.web.unit.production test.web.unit.switch-on
test.web.unit.production: override UNIT_PROFILE = production
test.web.unit.switch-on: override UNIT_PROFILE = test

ifneq ($(SHARD),)
test.web.unit:
	$(MAKE) test.web.unit.production
	$(MAKE) test.web.unit.switch-on
else
test.web.unit: test.web.unit.run
endif

.PHONY: test.web.unit.run
test.web.unit.run test.web.unit.production test.web.unit.switch-on:
	$(NIX_RUN) env STABILEO_UNIT_PROFILE=$(UNIT_PROFILE) bash -c "cd web && npx vitest run --project unit $(if $(STABILEO_UNIT_BASE),--config vitest.pr.config.ts) $${UNIT_AREA:+src/components/$$UNIT_AREA src/lib/$$UNIT_AREA} $(FILE) $(if $(FILTER),-t '$(FILTER)') $(if $(SHARD),--shard=$(SHARD)) $(if $(BAIL),--bail=$(BAIL)) $(if $(VITEST_WORKERS),--maxWorkers=$(VITEST_WORKERS))"

test.web.build: web.build.tested
	$(MAKE) test.web.build.shared

# The build prerenders the public pages in Chromium, so it needs the browser. The stamp is taken
# before building, so a tree edited mid-build fails the build tests instead of passing them.
web.build.tested:
	$(NIX_RUN) bash -c 'cd web && $(PLAYWRIGHT_INSTALL) chromium && stamp=$$(node scripts/build-stamp.mjs) && \
		rm -f dist.source-stamp .dist-shared.source-stamp && \
		npm run build:only -- --manifest --outDir .dist-shared --emptyOutDir && \
		rm -rf dist && cp -R .dist-shared dist && rm dist/.vite/manifest.json && rmdir dist/.vite && \
		npm run build:finish && npx tsx scripts/translation-gate.ts dist && \
		node scripts/build-stamp.mjs --seal dist "$$stamp" && node scripts/build-stamp.mjs --seal .dist-shared "$$stamp"'

test.web.build.shared: export STABILEO_UNIT_PROFILE = production
test.web.build.shared:
	$(NIX_RUN) bash -c 'cd web && STABILEO_BUILD_ENV_STAMP=$$(node scripts/build-stamp.mjs --env) STABILEO_SHARED_BUILD=.dist-shared STABILEO_SHARED_PRERENDERED_BUILD=dist NO_WALL_CLOCK=$(NO_WALL_CLOCK) npx vitest run --project build $(FILE)'

test.web.timing: export STABILEO_UNIT_PROFILE = production
test.web.timing:
	$(NIX_RUN) bash -c "cd web && npx vitest run --project build src/lib/engine/__tests__/scale-budget.test.ts $(if $(VITEST_WORKERS),--maxWorkers=$(VITEST_WORKERS))"

perf.lighthouse.deps:
	$(NIX_RUN) bash -c "cd web/lighthouse && npm ci --no-audit --no-fund"

## Lighthouse median of RUNS against web/perf-lighthouse.json; BASE, RUNS, PRESET and ARGS come from the environment
perf.lighthouse:
	$(NIX_RUN) bash -c 'cd web && node scripts/perf-lighthouse.mjs --base "$${BASE:-https://stabileo.com}" --runs "$${RUNS:-5}" --preset "$${PRESET:-mobile}" $$ARGS'

# Every non-English page of a built site (DIST, default web/dist) must be translated, and the
# sitemap, the hreflang sets and the built files must agree (web/scripts/translation-gate.ts).
check.web.translations:
	$(NIX_RUN) bash -c "cd web && npx tsx scripts/translation-gate.ts $(abspath $(or $(DIST),web/dist))"

# The landing and /app footprints against their absolute ceilings (web/scripts/route-size-ceilings.json);
# the weekly Route size workflow runs the same check on main. Needs make web.deps.
check.web.route-size:
	$(NIX_RUN) bash -c "cd web && NODE_OPTIONS=--max-old-space-size=8192 node scripts/check-research-route-size.mjs --ceiling scripts/route-size-ceilings.json"

# The results snapshot gate (#716, testing/docs/PROVENANCE.md): the reference corpus solved
# through the app's path and compared with web/results-snapshots/. Needs make wasm and web.deps.
test.web.results: export STABILEO_UNIT_PROFILE = production
test.web.results:
	$(NIX_RUN) bash -c "cd web && npx vitest run --project results $(FILE) $(if $(FILTER),-t '$(FILTER)')"

## Regenerate web/results-snapshots/ after a DELIBERATE result change, then register it:
## an entry in web/src/lib/provenance/result-changes/ and a "BREAKING (results)" fragment.
snapshots-update: export STABILEO_UNIT_PROFILE = production
snapshots-update:
	$(NIX_RUN) bash -c "cd web && RESULTS_SNAPSHOT_UPDATE=1 npx vitest run --project results $(FILE) $(if $(FILTER),-t '$(FILTER)')"

# A pull request that changes a committed snapshot must register the change. BASE=<rev>, the
# commit the pull request is compared with (CI: the merge's first parent, or the queue's base).
check.results-snapshot-gate:
	$(NIX_RUN) node web/scripts/results-snapshot/gate.mjs --base $(or $(BASE),origin/main)

# The WASM must give bit-identical results in Node, Chromium, Firefox and WebKit
# (testing/docs/TRUSTED_BASE.md). Needs make wasm and make web.deps first.
.PHONY: test.web.determinism.file
test.web.determinism.file:
	@test -n "$(strip $(FILE))"
	$(NIX_RUN) bash -c "cd web && node --test $(FILE)"

test.web.determinism:
	$(NIX_RUN) bash -c "cd web && $(PLAYWRIGHT_INSTALL) chromium firefox webkit && node --test determinism/*.test.mjs && node determinism/node-run.mjs && npx playwright test -c determinism/playwright.config.ts"

e2e.web.setup:
	$(NIX_RUN) bash -c "cd web && $(PLAYWRIGHT_INSTALL) chromium"

# The site the e2e suites test with E2E_PREBUILT=1: VITE_E2E=1 compiles the read-only test hooks in,
# and web/playwright.config.ts refuses a prebuilt dist without the marker. Needs make e2e.web.setup.
# Vite preview serves the prerendered site without the .br files used by Caddy in production.
.PHONY: e2e.web.build.production e2e.web.build.switch-on e2e.web.smoke.production e2e.web.smoke.switch-on
e2e.web.build.production e2e.web.smoke.production: E2E_PROFILE = production
e2e.web.build.switch-on e2e.web.smoke.switch-on: E2E_PROFILE = test

e2e.web.build e2e.web.build.production: | test.web.e2e-features

e2e.web.build e2e.web.build.production e2e.web.build.switch-on:
	$(NIX_RUN) env STABILEO_E2E_PROFILE=$(or $(E2E_PROFILE),$(STABILEO_E2E_PROFILE)) bash -c 'cd web && VITE_E2E=1 npm run build:preview && echo "VITE_E2E=1 build of $${GITHUB_SHA:-$$(git rev-parse HEAD)}" > dist/e2e-build.txt'

# SHARD=i/n picks whole spec files balanced by measured duration (web/scripts/e2e-shard.mjs).
# `@flaky` tests are quarantined (web/e2e/README.md): left out here, run by e2e.web.flaky.
e2e.web.smoke e2e.web.smoke.production:
	$(NIX_RUN) env STABILEO_E2E_PROFILE=$(or $(E2E_PROFILE),$(STABILEO_E2E_PROFILE)) bash -c 'cd web && E2E_JSON_REPORT=e2e/.results/smoke.json npx playwright test --grep @smoke --grep-invert "@flaky|@timing" $(FILE) $(if $(SHARD),$$(node scripts/e2e-shard.mjs $(subst /, ,$(SHARD))))'

e2e.web.smoke.switch-on:
	$(NIX_RUN) env STABILEO_E2E_PROFILE=$(or $(E2E_PROFILE),$(STABILEO_E2E_PROFILE)) bash -c 'cd web && node scripts/run-switch-on-e2e.mjs $(FILE)'

e2e.web.slow:
	$(NIX_RUN) bash -c 'cd web && $(if $(SHARD),files=$$(node scripts/e2e-shard.mjs --suite slow $(subst /, ,$(SHARD))) && if [ -z "$$files" ]; then exit 0; fi && )E2E_JSON_REPORT=e2e/.results/slow.json npx playwright test --grep "@slow" --grep-invert "visual baselines|@flaky|@timing" $(if $(SHARD),$$files) $(FILE)'

e2e.web.timing:
	$(NIX_RUN) bash -c 'cd web && npx playwright test --grep "@timing" --grep-invert "@flaky" $(FILE)'

# --pass-with-no-tests: an empty quarantine is the goal, not an error.
# The admin site's own specs (web/e2e-admin), on its own Vite server with the API answered in the test.
.PHONY: e2e.web.admin
e2e.web.admin:
	$(NIX_RUN) bash -c 'cd web && $(PLAYWRIGHT_INSTALL) chromium && npx playwright test -c playwright.admin.config.ts $(FILE)'

e2e.web.flaky:
	$(NIX_RUN) bash -c 'cd web && npx playwright test --grep @flaky --retries=2 --pass-with-no-tests'

e2e.web.visual:
	$(NIX_RUN) bash -c 'cd web && npx playwright test --grep "visual baselines" $(if $(UPDATE_SNAPSHOTS),--update-snapshots)'

test.ai-backend:
	$(NIX_RUN) cargo test -p dedaliano-backend $(ARGS)

## Measure the engine test inventory published in docs/BENCHMARKS.md.
## Engine-coupled = every target except `reference`, whose tests recompute
## textbook/code formulas inline and never call the engine (see
## engine/tests/reference/main.rs). Single pass: attributes each `test result`
## line to the target announced by the preceding `Running` line. A complete run
## reports every [[test]] binary in engine/Cargo.toml plus the library's unit tests.
test.inventory:
	@cd engine && $(NIX_RUN) cargo test 2>&1 | awk -v sha="$$(git rev-parse --short HEAD)" -v day="$$(date +%Y-%m-%d)" \
		-v expected="$$(( $$(grep -c '^\[\[test\]\]' Cargo.toml) + 1 ))" ' \
		/^[[:space:]]*Running / { target = $$2 } \
		/^[[:space:]]*Doc-tests / { target = "doc-tests" } \
		/^test result:/ { \
			if ($$5 != "passed;") next; \
			if (target ~ /reference/) ref += $$4; else eng += $$4; \
			failed += $$6; seen++; \
		} \
		END { \
			if (seen < expected || ref == 0) { \
				printf "INCOMPLETE RUN (%d target(s) reported, reference=%d) — do not publish these numbers.\n", seen, ref; \
				exit 1; \
			} \
			printf "measured at %s on %s\n", sha, day; \
			printf "engine-coupled: %d passing, %d failures\n", eng, failed; \
			printf "reference-formula self-checks: %d passing\n", ref; \
			printf "total registered: %d\n", eng + ref; \
		}'

test.cadence:
	python3 -I scripts/cadence.py run $(TIER) $(if $(RUNNER),--runner $(RUNNER)) $(if $(ID),--id $(ID))

check.cadence:
	python3 -I scripts/cadence.py check

check.containment:
	$(NIX_RUN) python3 -I scripts/check-containment.py

deps.audit:
	$(NIX_RUN) python3 -I scripts/deps-audit.py $(or $(OUT),deps-audit.md)

## One version of each tool everywhere (rust-toolchain.toml, .nvmrc, flake.nix, CI)
check-pins:
	scripts/check-pins.sh

## The roadmap's in-flight table, rewritten from the open pull requests (scripts/roadmap-inflight.py)
.PHONY: roadmap.inflight
roadmap.inflight:
	gh pr list -R lambdaclass/stabileo --state open --limit 1000 --json number,title,isDraft,baseRefName,author,labels \
	  | $(NIX_RUN) python3 -I scripts/roadmap-inflight.py docs/roadmap/PRODUCT_ROADMAP.md 1000

## Unreleased changes are one file each in changelog.d/ (scripts/changelog.py)
.PHONY: changelog.unreleased
changelog.unreleased:
	$(NIX_RUN) python3 -I scripts/changelog.py --unreleased

check.changelog:
	$(NIX_RUN) python3 -I scripts/changelog.py --check

## The release step: fragments into CHANGELOG.md, links rebased, registry and engine locks updated (scripts/release-step.py)
release.step:
	@test -n "$(VERSION)" -a -n "$(DATE)" || { echo 'usage: make release.step VERSION=0.5.0 DATE=2026-11-06'; exit 2; }
	$(NIX_RUN) python3 -I scripts/release-step.py $(VERSION) $(DATE)

## Merging HEAD into BASE deletes no lines written in the last 21 days that reached the branch only by merging BASE
## (the `reverts-ok` label, in $$GITHUB_EVENT_PATH or LABELS=a,b, acknowledges them)
.PHONY: check.reverts
check.reverts:
	python3 -B -I .github/scripts/revert-check.py $(or $(BASE),origin/main) $(or $(HEAD),HEAD)

# The engine's test files are modules of a few listed binaries (autotests = false): a file
# in no binary would never run, one in two would run twice.
check.test-targets:
	python3 -I scripts/check-test-targets.py

test.engine.reproducers:
	$(NIX_RUN) python3 -I scripts/issue-reproducers.py xfail

test.reproducers.published:
	$(NEXTEST) -E 'test(/(^|::)issue_[0-9]+/)' --no-tests warn
	$(NIX_RUN) bash -c 'cd web && npx vitest run --project unit -t "#[0-9]+"'

check.issue-reproducers:
	$(if $(BODY),,body=$$(git log --format=%B "$(or $(BASE),origin/main)..$(or $(HEAD),HEAD)") && printf '%s\n' "$$body" | )python3 -I scripts/issue-reproducers.py flip-check --base "$(or $(BASE),origin/main)" --head "$(or $(HEAD),HEAD)" --body-file "$(or $(BODY),/dev/stdin)" $(if $(LABELS),--labels-json "$(LABELS)")

web/node_modules/@playwright/test/cli.js: web/package.json web/package-lock.json
	$(SUBMAKE) web.deps

.PHONY: test.switch-on-e2e
test.switch-on-e2e: web/node_modules/@playwright/test/cli.js
	$(NIX_RUN) node --test scripts/tests/switch-on-e2e.test.mjs

test.nightly-scripts:
	python3 -B -I testing/scripts/tests/test_nightly.py
	python3 -B -I scripts/tests/test_replay_findings.py
	python3 -B -I scripts/tests/test_mutants_plan.py
	python3 -B -I testing/opensees/test_gen_models.py
	python3 -B -I testing/opensees/test_compare.py
	$(NIX_RUN) node --test scripts/tests/nightly-findings.test.cjs
	$(NIX_RUN) node --test scripts/tests/verification-alert.test.cjs
	$(NIX_RUN) node --test scripts/tests/production-health.test.mjs
	$(NIX_RUN) node --test scripts/tests/slow-e2e-alert.test.cjs
	$(NIX_RUN) node --test scripts/tests/timing-budget-alert.test.cjs
	$(NIX_RUN) node --test scripts/tests/runner-pools.test.cjs
	$(NIX_RUN) node --test scripts/tests/cadence-reports.test.cjs

test.web.route-budget:
	$(NIX_RUN) bash -c 'cd web && node --test scripts/research-route-budget.test.mjs'

test.ci-scripts: test.web.route-budget test.switch-on-e2e test.testing-move test.testing-map test.replay-steel-cb test.released-load-work-physics test.released-load-work-outcomes test.nightly-scripts check.cadence test.engine.plastic-budget-watchdog test.staged-wasm-assertions test.staged-round7-assertions test.agent-mistakes test.research-wasm-paths test.readme-facts
	python3 -B -I scripts/tests/test_cadence.py
	python3 -B -I scripts/tests/test_playwright_install.py
	python3 -B -I scripts/tests/test_deps_audit.py
	python3 -B -I scripts/tests/test_check_containment.py
	python3 -B -I testing/scripts/tests/test_mutants_safety.py
	python3 -B -I scripts/tests/test_retry_infra.py
	python3 -B -I testing/scripts/tests/test_kani_shards.py
	python3 -B -I scripts/tests/test_build_research_wasm.py
	python3 -B -I scripts/tests/test_release_step.py
	python3 -B -I scripts/tests/test_changelog.py
	python3 -B -I scripts/tests/test_roadmap_inflight.py
	python3 -B -I scripts/tests/test_research_host_cache.py
	python3 -B -I scripts/tests/test_ci_aggregate.py
	python3 -B -I scripts/tests/test_production_parity.py
	python3 -B -I scripts/tests/test_full_history_checkouts.py
	$(NIX_RUN) python3 -B -I scripts/tests/test_self_hosted_workspace.py
	python3 -B -I scripts/tests/test_ci_selection.py
	python3 -B -I scripts/tests/test_check_wall_clock_tests.py
	python3 -B -I scripts/tests/test_check_fail_closed.py
	python3 -B -I scripts/tests/test_check_message_matching.py
	python3 -B -I scripts/check-message-matching.py
	python3 -B -I scripts/tests/test_main_tested.py
	python3 -B -I scripts/tests/test_cancel_superseded.py
	python3 -B -I scripts/tests/test_ci_runners.py
	python3 -B -I scripts/tests/test_ci_memory_budget.py
	python3 -B -I scripts/tests/test_heavy_pool.py
	python3 -B -I scripts/tests/test_ci_events.py
	python3 -B -I scripts/tests/test_privacy_deploy.py
	python3 -B -I scripts/tests/test_post_merge_revert.py
	python3 -B -I scripts/tests/test_revert_check.py
	python3 -B -I scripts/tests/test_revert_check_trusted.py
	python3 -B -I scripts/tests/test_red_nightlies.py
	python3 -B -I scripts/tests/test_required_checks.py
	python3 -B -I scripts/tests/test_route_size_from_base.py
	python3 -B -I scripts/tests/test_wall_clock.py
	python3 -B -I scripts/tests/test_timing_budgets_gate.py
	python3 -B -I scripts/tests/test_check_quick.py
	python3 -B -I scripts/tests/test_infra_retry.py
	python3 -B -I scripts/tests/test_e2e_timings.py
	python3 -B -I scripts/tests/test_issue_reproducers.py
	python3 -B -I scripts/tests/test_verification_metrics.py
	python3 -B -I scripts/tests/test_ci_scripts_target.py
	$(NIX_RUN) python3 -B scripts/tests/test_soundness_audit.py
	python3 -B -I scripts/tests/test_benchmark_gate.py
	$(NIX_RUN) node scripts/tests/snapshot-applicability.mjs
	$(NIX_RUN) node --test scripts/tests/frozen-results-gate.test.mjs scripts/tests/frozen-results-values.test.mjs
	python3 -B -I scripts/tests/test_invariance_gate.py
	python3 -B -I scripts/tests/test_engine_wall_clock_gate.py
	python3 -B -I scripts/tests/test_timing_budgets_gate.py
	python3 -B -I scripts/tests/test_verify_changes.py
	$(NIX_RUN) node --test scripts/tests/mcp-registry.test.mjs
	$(NIX_RUN) bash -c 'shellcheck -S warning .github/scripts/*.sh infra/mcp-registry/publisher.sh'
	$(NIX_RUN) actionlint .github/workflows/ci.yml .github/workflows/research.yml .github/workflows/merge-queue-supersede.yml .github/workflows/post-merge.yml .github/workflows/infra-retry.yml .github/workflows/stop-failed-run.yml .github/workflows/nightly.yml .github/workflows/route-size.yml .github/workflows/issue-reproducers.yml .github/workflows/verify.yml .github/workflows/lean.yml .github/workflows/red-nightlies.yml .github/workflows/revert-check-label.yml .github/workflows/revert-check-trusted.yml .github/workflows/replay-findings.yml .github/workflows/mcp-registry.yml

# DIST=web/dist checks a real build instead of the fixture site.
test.infra.caddy:
	nix shell --inputs-from . nixpkgs#caddy nixpkgs#curl nixpkgs#python3 --command bash infra/caddy/test-routing.sh $(DIST)

test.infra.caddy.redirects:
	nix shell --inputs-from . nixpkgs#caddy nixpkgs#curl nixpkgs#python3 --command bash infra/caddy/test-language-redirects.sh

test.infra.sql-dump:
	nix shell --inputs-from . nixpkgs#postgresql_18 nixpkgs#rclone nixpkgs#_7zz nixpkgs#shellcheck --command bash -c 'shellcheck -S warning infra/backup/*.sh && bash infra/backup/test-sql-dump.sh'

lint.backend:
	$(NIX_RUN) bash -c "cd backend && mix format --check-formatted"
	$(NIX_RUN) bash -c "cd backend && mix credo"

format.backend:
	$(NIX_RUN) bash -c "cd backend && mix format"

format: format.backend fmt

## Build the WASM engine for the frontend (a copy from the cache when these sources were built before)
wasm:
	$(NIX_RUN) scripts/wasm-cached.sh

## A new worktree ready to test in seconds: make worktree NAME=fix-x [BASE=main]
worktree:
	scripts/worktree.sh $(NAME) $(or $(BASE),main)

## Remove the worktrees that are clean and already on origin/main (never forces)
worktree-prune:
	scripts/worktree-prune.sh

web.setup:
	$(NIX_RUN) bash -c "cd web && npm install"

web.run: wasm research.wasm
	$(NIX_RUN) bash -c "cd web && npm install && VITE_API_URL=http://localhost:$(BACKEND_PORT) npm run dev -- --port $(WEB_PORT)"

# The Stabileo Research page's own WASM (web/public/research-wasm/), fetched only on /research pages.
.PHONY: test.research-wasm-paths
test.research-wasm-paths:
	$(NIX_RUN) bash scripts/test-research-wasm-paths.sh

research.wasm: web.deps
	$(NIX_RUN) research/fracture/shauer-2025/wasm/build.sh
	$(NIX_RUN) research/optimization/andreassen-2011/wasm/build.sh
	$(NIX_RUN) research/mechanics/biggins-2026/build.sh
	$(NIX_RUN) research/mechanics/gay-neto-2014/build.sh
	$(NIX_RUN) research/stability/feher-sipos-varkonyi-2026/build.sh
	$(NIX_RUN) research/mechanics/heyman-1966/build.sh
	$(NIX_RUN) research/mechanics/vella-2024/build.sh
	$(NIX_RUN) research/metamaterials/grossman-2026/wasm/build.sh
	$(NIX_RUN) research/form-finding/pastrana-2026/wasm/build.sh
	$(NIX_RUN) research/form-finding/adiels-williams-2025/wasm/build.sh
	$(NIX_RUN) research/optimisation/fairclough-2026/wasm/build.sh

# Typesets the paper page's text (web/src/lib/paper) into its PDF with Tectonic.
paper.pdf: web.deps
	$(NIX_RUN) nix shell --inputs-from . nixpkgs#tectonic nixpkgs#libwebp --command bash -c "cd web && npx tsx scripts/paper-pdf.ts"

# Builds from the installed dependencies (make web.deps), so CI never resolves away from the lockfile.
web.build: wasm research.wasm
	$(NIX_RUN) bash -c "cd web && npm run build"

admin.run:
	$(NIX_RUN) bash -c "cd web && VITE_APP_TYPE=admin VITE_API_URL=http://localhost:$(BACKEND_PORT) npx vite --port $(ADMIN_PORT)"

admin.build:
	$(NIX_RUN) bash -c "cd web && npm run build:admin"

ai-backend.run:
	$(NIX_RUN) bash -c "cd ai-backend && cargo run"

ai-backend.build:
	$(NIX_RUN) cargo build -p dedaliano-backend --release

db.setup: services
	$(NIX_RUN) bash -c "cd backend && MIX_ENV=dev INST=$(INST) mix ecto.create && MIX_ENV=dev INST=$(INST) mix ecto.migrate"
	$(NIX_RUN) bash -c "cd backend && MIX_ENV=dev INST=$(INST) mix run apps/stabileo_repo/priv/repo/seeds.exs"

db.reset: services
	$(NIX_RUN) bash -c "cd backend && MIX_ENV=dev INST=$(INST) mix ecto.drop && MIX_ENV=dev INST=$(INST) mix ecto.create && MIX_ENV=dev INST=$(INST) mix ecto.migrate"
	$(NIX_RUN) bash -c "cd backend && MIX_ENV=dev INST=$(INST) mix run apps/stabileo_repo/priv/repo/seeds.exs"

db.migrate: services
	$(NIX_RUN) bash -c "cd backend && MIX_ENV=dev INST=$(INST) mix ecto.migrate"

db.rollback: services
	$(NIX_RUN) bash -c "cd backend && MIX_ENV=dev INST=$(INST) mix ecto.rollback"

db.gen.migration:
ifndef name
	$(error Usage: make db.gen.migration name=create_products)
endif
	$(NIX_RUN) bash -c "cd backend/apps/stabileo_repo && mix ecto.gen.migration '$(name)'"

db.psql: services
	$(NIX_RUN) bash -c "psql -h $(POSTGRES_DIR) -p $(PG_PORT) -U $(DB_USER) -d $(DB_NAME)"

migrations.check:
	$(NIX_RUN) bash -c "cd backend && mix compile && mix stabileo.check_migrations --pending --verbose"

migrations.check.file:
ifndef FILE
	$(error Usage: make migrations.check.file FILE=apps/stabileo_repo/priv/repo/migrations/2026..._name.exs)
endif
	$(NIX_RUN) bash -c "cd backend && mix compile && mix stabileo.check_migrations --file '$(FILE)' --verbose"

migrations.check.all:
	$(NIX_RUN) bash -c "cd backend && mix compile && mix stabileo.check_migrations --verbose"

RELEASE_DB_URL = ecto://postgres:postgres@localhost:$(PG_PORT)/$(DB_NAME)

release.secrets:
	@if [ -f .env.prod ]; then \
		echo "Secrets file .env.prod already exists. Delete it first to regenerate."; \
	else \
		echo "# Generated secrets for production - DO NOT COMMIT" > .env.prod; \
		echo "SECRET_KEY_BASE=$$($(NIX_RUN) bash -c 'cd backend && mix phx.gen.secret 2>/dev/null' | tail -1)" >> .env.prod; \
		echo "JWT_SECRET=$$($(NIX_RUN) bash -c 'cd backend && mix phx.gen.secret 64 2>/dev/null' | tail -1)" >> .env.prod; \
		echo "Secrets generated in .env.prod"; \
	fi

backend.release.build:
	$(NIX_RUN) bash -c "cd backend && mix local.hex --force --if-missing && mix local.rebar --force --if-missing && MIX_ENV=prod mix deps.get --only prod && MIX_ENV=prod mix compile && MIX_ENV=prod mix release --overwrite"
	@echo "Backend release built: backend/_build/prod/rel/stabileo/"

backend.release.run: services
	@if [ ! -f .env.prod ]; then echo "Error: .env.prod not found. Run 'make release.secrets' first."; exit 1; fi
	$(NIX_RUN) bash -c '\
		set -a && . ./.env.prod && set +a && \
		DATABASE_URL=$${DATABASE_URL:-"$(RELEASE_DB_URL)"} \
		PHX_HOST=$${PHX_HOST:-localhost} \
		PORT=$${PORT:-$(BACKEND_PORT)} \
		./backend/_build/prod/rel/stabileo/bin/stabileo start'

backend.release.migrate: services
	@if [ ! -f .env.prod ]; then echo "Error: .env.prod not found. Run 'make release.secrets' first."; exit 1; fi
	$(NIX_RUN) bash -c '\
		set -a && . ./.env.prod && set +a && \
		DATABASE_URL=$${DATABASE_URL:-"$(RELEASE_DB_URL)"} \
		./backend/_build/prod/rel/stabileo/bin/stabileo eval "StabileoRepo.Release.migrate()"'

# Boots the built release with its erasure ledger missing, read-only, old and behind a restored backup.
# MODE=systemd runs it under the real unit and is only for a clean CI runner.
.PHONY: test.privacy.boot
test.privacy.boot:
	$(NIX_RUN) env PGPORT=$(PG_PORT) bash scripts/privacy/boot-drill.sh $(or $(MODE),plain)

.PHONY: e2e.privacy.integrated
e2e.privacy.integrated: web.deps wasm
	$(NIX_RUN) env PGPORT=$(PG_PORT) bash scripts/privacy/integrated-e2e.sh $(if $(GREP),-g "$(GREP)")

.PHONY: test.privacy.deploy
test.privacy.deploy:
	$(NIX_RUN) env PGPORT=$(PG_PORT) bash scripts/privacy/deploy-drill.sh

inst:
	@if [ -f .stabileo-inst ]; then \
		echo "INST=$(INST) (from .stabileo-inst)"; \
	else \
		echo "INST=$(INST) (default; no .stabileo-inst in this checkout)"; \
	fi

# Fails when this checkout would collide with an instance owned by another checkout.
inst.check:
	@here="$$(pwd -P)"; reg="$(INST_REGISTRY)/$(INST)"; src="$(INST_SOURCE)"; \
	owner=""; [ -f "$$reg" ] && owner=$$(cat "$$reg"); \
	if [ "$$src" != "explicit" ] && [ -n "$$owner" ] && [ "$$owner" != "$$here" ] && [ -d "$$owner" ]; then \
		echo "ERROR: INST=$(INST) is owned by another checkout: $$owner"; \
		echo "       Run 'make inst.claim' here (or pass INST=N explicitly)."; \
		exit 1; \
	fi; \
	if [ "$$src" = "file" ] && [ -z "$$owner" ]; then mkdir -p "$(INST_REGISTRY)"; echo "$$here" > "$$reg"; fi; \
	echo "INST=$(INST) ($$src) · backend $(BACKEND_PORT) · db $(DB_NAME)"

# Claims the lowest instance that is unregistered and whose backend port is free.
# Atomic (noclobber), idempotent, and reclaims entries whose checkout is gone.
inst.claim:
	@here="$$(pwd -P)"; \
	mkdir -p "$(INST_REGISTRY)"; \
	if [ -f .stabileo-inst ]; then \
		n=$$(cat .stabileo-inst); \
		[ -f "$(INST_REGISTRY)/$$n" ] || echo "$$here" > "$(INST_REGISTRY)/$$n"; \
		echo "Already on instance $$n. Use 'make inst.release' to give it up."; \
		exit 0; \
	fi; \
	for f in "$(INST_REGISTRY)"/*; do \
		[ -f "$$f" ] || continue; \
		owner=$$(cat "$$f"); \
		if [ ! -d "$$owner" ] || [ ! -f "$$owner/.stabileo-inst" ]; then rm -f "$$f"; fi; \
	done; \
	for n in 0 1 2 3 4 5 6 7 8 9; do \
		[ -f "$(INST_REGISTRY)/$$n" ] && continue; \
		if lsof -ti:$$(expr 4100 + $$n \* 10) >/dev/null 2>&1; then continue; fi; \
		( set -o noclobber; echo "$$here" > "$(INST_REGISTRY)/$$n" ) 2>/dev/null || continue; \
		echo $$n > .stabileo-inst; \
		echo "Claimed instance $$n for this checkout."; \
		$(SUBMAKE) INST=$$n ports; \
		exit 0; \
	done; \
	echo "No free instance in 0-9. Run 'make inst.list'."; \
	exit 1

inst.release:
	@here="$$(pwd -P)"; n="$(INST)"; \
	if [ "$(INST_SOURCE)" = "default" ]; then echo "No instance claimed by this checkout."; exit 0; fi; \
	if [ -f "$(INST_REGISTRY)/$$n" ] && [ "$$(cat "$(INST_REGISTRY)/$$n")" = "$$here" ]; then rm -f "$(INST_REGISTRY)/$$n"; fi; \
	if [ -f .stabileo-inst ] && [ "$$(cat .stabileo-inst)" = "$$n" ]; then rm -f .stabileo-inst; fi; \
	echo "Released instance $$n."

inst.list:
	@here="$$(pwd -P)"; \
	if [ -z "$$(ls -A "$(INST_REGISTRY)" 2>/dev/null)" ]; then echo "No instances claimed."; exit 0; fi; \
	for f in "$(INST_REGISTRY)"/*; do \
		owner=$$(cat "$$f"); mark=""; \
		[ "$$owner" = "$$here" ] && mark="  <- this checkout"; \
		[ -d "$$owner" ] || mark="  (stale: path missing)"; \
		printf "  INST=%s  %s%s\n" "$$(basename $$f)" "$$owner" "$$mark"; \
	done

ports:
	@echo "INST=$(INST)"
	@echo "  backend   $(BACKEND_PORT)   db $(DB_NAME)"
	@echo "  test db   stabileo_test$(INST_DB_SUFFIX)"
	@echo "  web       $(WEB_PORT) (VITE_API_URL=http://localhost:$(BACKEND_PORT))"
	@echo "  admin     $(ADMIN_PORT)"
	@echo "  postgres  $(PG_PORT) (shared, data namespaced per INST)"

services: inst.check git.setup postgres.start

services.stop: postgres.stop

postgres.start:
	@mkdir -p $(POSTGRES_DIR)
	@if [ ! -d "$(POSTGRES_DIR)/base" ]; then \
		echo "Initializing PostgreSQL..."; \
		$(NIX_RUN) bash -c "initdb -D $(POSTGRES_DIR) --no-locale --encoding=UTF8 -U postgres"; \
		echo "unix_socket_directories = '$(POSTGRES_DIR)'" >> $(POSTGRES_DIR)/postgresql.conf; \
		echo "listen_addresses = 'localhost'" >> $(POSTGRES_DIR)/postgresql.conf; \
		echo "port = $(PG_PORT)" >> $(POSTGRES_DIR)/postgresql.conf; \
	fi
	@if [ ! -f "$(POSTGRES_DIR)/postmaster.pid" ]; then \
		echo "Starting PostgreSQL..."; \
		$(NIX_RUN) bash -c "pg_ctl -D $(POSTGRES_DIR) -l $(POSTGRES_DIR)/log start -w -o '-k $(POSTGRES_DIR) -p $(PG_PORT)'"; \
	fi

postgres.stop:
	@if [ -f "$(POSTGRES_DIR)/postmaster.pid" ]; then \
		$(NIX_RUN) bash -c "pg_ctl -D $(POSTGRES_DIR) stop" || true; \
	fi

cloud-init.render:
	$(NIX_RUN) python3 -I infra/cloud-init/render.py

# The order results changes reached main, for a build without the git history (Docker).
result-changes.order:
	node web/scripts/result-changes/registry.mjs --write-order

docker.build: result-changes.order
	docker compose build

docker.up:
	docker compose up -d

docker.down:
	docker compose down

fmt:
	$(NIX_RUN) cargo fmt --all

check:
	$(NIX_RUN) cargo clippy --workspace -- -D warnings

clean:
	$(NIX_RUN) cargo clean
	rm -rf web/dist web/node_modules/.vite backend/_build backend/deps .mix .hex

.PHONY: test.research.biggins evidence.research.biggins wasm.research.biggins
test.research.biggins:
	$(NIX_RUN) cargo test --locked --manifest-path research/mechanics/biggins-2026/Cargo.toml
	$(NIX_RUN) cargo run --locked --manifest-path research/mechanics/biggins-2026/Cargo.toml --bin validate
	$(NIX_RUN) cargo test --locked -p dedaliano-engine --test validation research_benchmarks::arches::

evidence.research.biggins:
	$(NIX_RUN) cargo run --locked --manifest-path research/mechanics/biggins-2026/Cargo.toml --bin replay > research/mechanics/biggins-2026/reference-results/replay.json
	$(NIX_RUN) cargo run --locked --manifest-path research/mechanics/biggins-2026/Cargo.toml --bin validate -- --write
	$(NIX_RUN) python3 -c 'import hashlib,json,pathlib; p=pathlib.Path("research/mechanics/biggins-2026/reference-results/MANIFEST.json"); d=json.loads(p.read_text()); d["files_sha256"]={n: hashlib.sha256(p.with_name(n).read_bytes()).hexdigest() for n in d["files_sha256"]}; p.write_text(json.dumps(d,indent=2)+"\n")'

wasm.research.biggins:
	$(NIX_RUN) research/mechanics/biggins-2026/build.sh

.PHONY: build.engine.plastic-budget test.engine.plastic-budget replay.engine.plastic-budget test.engine.plastic-budget-watchdog

build.engine.plastic-budget:
	$(NIX_RUN) cargo build --locked --release --manifest-path testing/fuzz/Cargo.toml --example plastic_replay --target-dir testing/fuzz/target -j 2

test.engine.plastic-budget:
	$(NIX_RUN) cargo test --locked --release --manifest-path testing/fuzz/Cargo.toml --lib plastic::tests -- --test-threads=1 $(if $(IGNORED),--ignored)

replay.engine.plastic-budget: build.engine.plastic-budget
	$(NIX_RUN) python3 -I scripts/replay-plastic-budget.py $(FILE) --mode $(or $(MODE),gate) $(if $(SECONDS),--seconds $(SECONDS)) $(if $(REPEATS),--repeats $(REPEATS))

test.engine.plastic-budget-watchdog:
	$(NIX_RUN) python3 -B -I scripts/tests/test_plastic_budget_replay.py

.PHONY: test.engine.plastic-replay
test.engine.plastic-replay: build.engine.plastic-budget
	$(NIX_RUN) python3 -B -I scripts/plastic-budget-engine-tests.py

.PHONY: build.engine.plastic-budget-asan
build.engine.plastic-budget-asan:
	$(NIX_RUN) env RUSTC_BOOTSTRAP=1 RUSTFLAGS=-Zsanitizer=address cargo build --locked --release --manifest-path testing/fuzz/Cargo.toml --example plastic_replay --target x86_64-unknown-linux-gnu --target-dir testing/fuzz/target/asan -j 2

.PHONY: test.engine.plastic-resource replay.engine.plastic-budget-asan
test.engine.plastic-resource: build.engine.plastic-budget
	$(NIX_RUN) cargo test --locked --release --manifest-path testing/fuzz/Cargo.toml --test plastic_resource -j 2 -- $(if $(IGNORED),--ignored)

replay.engine.plastic-budget-asan: build.engine.plastic-budget-asan
	$(NIX_RUN) python3 -I scripts/replay-plastic-budget.py $(FILE) --binary testing/fuzz/target/asan/x86_64-unknown-linux-gnu/release/examples/plastic_replay --asan --memory-mib 2048 --mode $(or $(MODE),gate) $(if $(SECONDS),--seconds $(SECONDS)) $(if $(REPEATS),--repeats $(REPEATS))

.PHONY: test.engine.plastic-budget-corpus check.engine.plastic-fuzz
test.engine.plastic-budget-corpus: build.engine.plastic-budget
	$(NIX_RUN) python3 -B -I scripts/plastic-budget-corpus.py

check.engine.plastic-fuzz:
	$(NIX_RUN) cargo check --locked --release --manifest-path testing/fuzz/Cargo.toml --bin json_plastic -j 2

.PHONY: test.engine.plastic-costs
test.engine.plastic-costs:
	$(NIX_RUN) cargo test -p dedaliano-engine --lib phase_cost_work -- --nocapture

.PHONY: test.engine.plastic-wasm
test.engine.plastic-wasm: wasm
	$(NIX_RUN) timeout 30s node scripts/tests/plastic-budget-wasm.mjs testing/fuzz/corpus-regressions/plastic-lp-budget/over-budget-grid.bin 'dense storage bytes'
	$(NIX_RUN) timeout 30s node scripts/tests/plastic-budget-wasm.mjs testing/fuzz/corpus-regressions/plastic-lp-budget/issue-1760.bin certified-lower
	$(NIX_RUN) timeout 30s node scripts/tests/plastic-budget-wasm.mjs testing/fuzz/corpus-regressions/plastic-lp-budget/unconservative-cantilever.bin certified-lower-above

.PHONY: check.engine.plastic-workflow
check.engine.plastic-workflow:
	$(NIX_RUN) actionlint .github/workflows/nightly.yml
	$(NIX_RUN) python3 -B -I testing/scripts/tests/test_nightly.py Workflow.test_raw_artifact_upload_and_immutable_action

.PHONY: test.engine.plastic-samples
test.engine.plastic-samples:
	$(NIX_RUN) cargo test --locked -p dedaliano-engine --lib lp_work_matches_initial_samples
FEHER_DIR = research/stability/feher-sipos-varkonyi-2026
.PHONY: test.research.feher evidence.research.feher
test.research.feher:
	$(NIX_RUN) cargo run --locked --release --manifest-path $(FEHER_DIR)/Cargo.toml --bin validate
	$(NIX_RUN) cargo test --locked --release --manifest-path $(FEHER_DIR)/Cargo.toml
	$(NIX_RUN) cargo test --locked -p dedaliano-engine --test validation corotational_prescribed

evidence.research.feher:
	@set -eu; records=$$(mktemp -d); trap 'rm -rf "$$records"' EXIT; \
	FEHER_BUILD_RECORD="$$records/replay" $(NIX_RUN) cargo run --locked --release --manifest-path $(FEHER_DIR)/Cargo.toml --bin replay -- $(FEHER_DIR)/reference-results/replay.json; \
	FEHER_BUILD_RECORD="$$records/validate" $(NIX_RUN) cargo run --locked --release --manifest-path $(FEHER_DIR)/Cargo.toml --bin validate -- --write; \
	$(NIX_RUN) python3 -I research/stability/feher-sipos-varkonyi-2026/record_manifest.py $(FEHER_DIR)/reference-results/MANIFEST.json "$$records/replay" "$$records/validate"

HEYMAN_DIR = research/mechanics/heyman-1966
.PHONY: test.research.heyman evidence.research.heyman
test.research.heyman:
	$(NIX_RUN) cargo run --locked --release --manifest-path $(HEYMAN_DIR)/Cargo.toml --bin validate
	$(NIX_RUN) cargo test --locked --release --manifest-path $(HEYMAN_DIR)/Cargo.toml

evidence.research.heyman:
	$(NIX_RUN) cargo run --locked --release --manifest-path $(HEYMAN_DIR)/Cargo.toml --bin replay -- $(HEYMAN_DIR)/reference-results/replay.json
	$(NIX_RUN) cargo run --locked --release --manifest-path $(HEYMAN_DIR)/Cargo.toml --bin validate -- --write
	$(NIX_RUN) python3 -c 'import hashlib,json,pathlib; p=pathlib.Path("$(HEYMAN_DIR)/reference-results/MANIFEST.json"); d=json.loads(p.read_text()); d["files_sha256"]={n: hashlib.sha256(p.with_name(n).read_bytes()).hexdigest() for n in d["files_sha256"]}; p.write_text(json.dumps(d,indent=2)+"\n")'

VELLA_DIR = research/mechanics/vella-2024
.PHONY: test.research.vella validate.research.vella evidence.research.vella
validate.research.vella:
	python3 -B $(VELLA_DIR)/manifest.py
	$(NIX_RUN) cargo run --locked --release --manifest-path $(VELLA_DIR)/Cargo.toml --bin validate

test.research.vella: validate.research.vella
	$(NIX_RUN) node --test $(VELLA_DIR)/tests/parity.mjs
	$(NIX_RUN) python3 -B -I $(VELLA_DIR)/tests/publication.py
	$(NIX_RUN) cargo test --locked --release --manifest-path $(VELLA_DIR)/Cargo.toml

evidence.research.vella:
	python3 -B $(VELLA_DIR)/manifest.py --inputs
	$(NIX_RUN) cargo run --locked --release --manifest-path $(VELLA_DIR)/Cargo.toml --bin replay -- $(VELLA_DIR)/reference-results/replay.json
	$(NIX_RUN) cargo run --locked --release --manifest-path $(VELLA_DIR)/Cargo.toml --bin validate -- --write
	python3 -B $(VELLA_DIR)/manifest.py --outputs

.PHONY: test.engine.reactions-wasm
test.engine.reactions-wasm: wasm
	$(NIX_RUN) node scripts/tests/reaction-recovery-wasm.mjs
	$(NIX_RUN) node scripts/tests/reaction-recovery-r11.mjs

.PHONY: test.engine.reactions-frozen
test.engine.reactions-frozen: wasm
	$(NIX_RUN) node scripts/tests/arc-length-frozen.mjs $(if $(UPDATE),--update)
.PHONY: test.audit.evidence
test.audit.evidence:
	$(NIX_RUN) python3 -B scripts/tests/test_soundness_audit.py

test.engine.staged-orphan-wasm test.engine.staged-settlement-1085-wasm test.engine.translation-rank-wasm \
test.engine.modal-mass-range-wasm test.engine.time-history-2009-wasm test.engine.candidate-1901-wasm: scripts/tests/nightly-solver-fixture.mjs

.PHONY: test.engine.staged-orphan-wasm
test.engine.staged-orphan-wasm: wasm scripts/tests/staged-history-containment.mjs test.engine.staged-physical-r14-wasm test.engine.staged-r20-wasm test.engine.staged-r23-wasm
	$(NIX_RUN) node scripts/tests/staged-final-plastic-wasm.mjs
	$(NIX_RUN) node scripts/tests/staged-orphan-1846-wasm.mjs
	$(NIX_RUN) node scripts/tests/staged-round4-wasm.mjs
	$(NIX_RUN) node scripts/tests/staged-round5-wasm.mjs
	$(NIX_RUN) node scripts/tests/staged-round7-wasm.mjs
	$(NIX_RUN) node scripts/tests/staged-round8-wasm.mjs
	$(NIX_RUN) node scripts/tests/staged-settlement-1085-wasm.mjs
	$(NIX_RUN) node scripts/tests/translation-rank-red-wasm.mjs

.PHONY: test.engine.staged-prestress test.staged-wasm-assertions
test.engine.staged-prestress:
	$(NIX_RUN) cargo test -p dedaliano-engine --lib staged_prestress_inclined -- --nocapture $(if $(IGNORED),--ignored)

test.staged-wasm-assertions: scripts/tests/staged-orphan-1846-unloaded.mjs
	$(NIX_RUN) node --test scripts/tests/staged-orphan-1846-assertions.test.mjs scripts/tests/staged-orphan-1846-unloaded.test.mjs

.PHONY: test.engine.staged-review test.engine.staged-review-numeric
test.engine.staged-review:
	$(NIX_RUN) cargo test -p dedaliano-engine --test integration issue_1846_review -- --nocapture $(if $(IGNORED),--ignored)

test.engine.staged-review-numeric:
	$(NIX_RUN) cargo test -p dedaliano-engine --lib staged_review_numeric -- --nocapture $(if $(IGNORED),--ignored)

.PHONY: test.engine.staged-round3
test.engine.staged-round3:
	$(NIX_RUN) cargo test -p dedaliano-engine --test integration issue_1846_round3 -- --nocapture $(if $(IGNORED),--ignored)

.PHONY: test.engine.staged-round4 test.engine.staged-round4-internal test.engine.staged-round4-wasm

test.engine.staged-round4:
	$(NIX_RUN) cargo test -p dedaliano-engine --test integration $(or $(FILTER),issue_1846_round4) -- --nocapture $(if $(IGNORED),--ignored)

test.engine.staged-round4-internal:
	$(NIX_RUN) cargo test -p dedaliano-engine --lib $(or $(FILTER),staged_round4) -- --nocapture $(if $(IGNORED),--ignored)

test.engine.staged-round4-wasm: wasm
	$(NIX_RUN) node scripts/tests/staged-round4-wasm.mjs

.PHONY: test.engine.staged-round5 test.engine.staged-round5-wasm

test.engine.staged-round5:
	$(NIX_RUN) cargo test -p dedaliano-engine --lib staged_round5 -- --nocapture $(if $(IGNORED),--ignored)
	$(NIX_RUN) cargo test -p dedaliano-engine --test integration issue_1846_round5 -- --nocapture $(if $(IGNORED),--ignored)

test.engine.staged-round5-wasm: wasm
	$(NIX_RUN) node scripts/tests/staged-round5-wasm.mjs

.PHONY: test.engine.translation-rank-wasm

test.engine.translation-rank-wasm: wasm
	$(NIX_RUN) node scripts/tests/translation-rank-red-wasm.mjs

.PHONY: test.engine.nonlinear-convergence-wasm
test.engine.nonlinear-convergence-wasm: wasm
	NONLINEAR_CONVERGENCE_CASES=$(CURDIR)/.761-wasm-cases.json $(MAKE) test.engine.targeted TEST=metamorphic FILTER=nonlinear_convergence::issue_761_native_and_wasm_cases
	$(NIX_RUN) node scripts/tests/nonlinear-convergence-wasm.mjs $(CURDIR)/.761-wasm-cases.json
	rm -f $(CURDIR)/.761-wasm-cases.json

.PHONY: test.engine.pdelta-2100-wasm
test.engine.pdelta-2100-wasm: wasm
	$(NIX_RUN) node scripts/tests/pdelta-2100-wasm.mjs

.PHONY: test.engine.plastic-nightly-wasm
test.engine.plastic-nightly-wasm: wasm
	$(NIX_RUN) timeout 30s node scripts/tests/plastic-nightly-wasm.mjs

.PHONY: test.engine.buckling-818-wasm

test.engine.buckling-818-wasm: wasm
	$(NIX_RUN) node scripts/tests/buckling-818-wasm.mjs

.PHONY: test.engine.frozen-shell-refusals
test.engine.frozen-shell-refusals: wasm
	$(NIX_RUN) cargo test -p dedaliano-engine --lib frozen_shell_refusals -- --nocapture
	$(NIX_RUN) node scripts/tests/frozen-shell-refusals-wasm.mjs

.PHONY: test.engine.load-frame-wasm
test.engine.load-frame-wasm: wasm
	$(NIX_RUN) node scripts/tests/corotational-load-frame.mjs

.PHONY: test.engine.thermal-frame
test.engine.thermal-frame:
	$(NIX_RUN) cargo test -p dedaliano-engine --lib $(or $(FILTER),r10_tests) -- --nocapture $(if $(IGNORED),--ignored)

.PHONY: test.engine.reactions-r11-wasm
test.engine.reactions-r11-wasm: wasm
	$(NIX_RUN) node scripts/tests/reaction-recovery-r11.mjs
	$(NIX_RUN) node scripts/tests/staged-springs-r12.mjs

.PHONY: test.engine.truss-balance-1969-wasm

test.engine.truss-balance-1969-wasm: wasm scripts/tests/pdelta-equilibrium-refusal.mjs
	$(NIX_RUN) node scripts/tests/truss-balance-1969-wasm.mjs

.PHONY: test.engine.candidate-1901-wasm

test.engine.candidate-1901-wasm: wasm scripts/tests/pdelta-equilibrium-refusal.mjs
	$(NIX_RUN) node scripts/tests/candidate-1901-wasm.mjs
	$(NIX_RUN) bash scripts/tests/candidate-1901-wasm-audit.sh

.PHONY: test.engine.staged-settlement-1085-wasm

test.engine.staged-settlement-1085-wasm: wasm
	$(NIX_RUN) node scripts/tests/staged-settlement-1085-wasm.mjs

.PHONY: test.engine.staged-final test.engine.staged-final-wasm

test.engine.staged-final:
	$(NIX_RUN) cargo test -p dedaliano-engine --test integration issue_1846_round5_persistent_moment_after_member_removal -- --nocapture $(if $(IGNORED),--ignored)
	$(NIX_RUN) cargo test -p dedaliano-engine --lib staged_final -- --nocapture $(if $(IGNORED),--ignored)
	$(NIX_RUN) cargo test -p dedaliano-engine --test integration issue_1943_final -- --nocapture $(if $(IGNORED),--ignored)

test.engine.staged-final-wasm: wasm
	$(NIX_RUN) node scripts/tests/staged-round5-wasm.mjs
	$(NIX_RUN) node scripts/tests/staged-final-plastic-wasm.mjs
	$(NIX_RUN) node scripts/tests/staged-settlement-1085-wasm.mjs

.PHONY: test.engine.staged-round7 test.engine.staged-round7-wasm test.staged-round7-assertions

test.engine.staged-round7:
	$(NIX_RUN) cargo test -p dedaliano-engine --lib staged_round7 -- --nocapture $(if $(IGNORED),--ignored)
	$(NIX_RUN) cargo test -p dedaliano-engine --test integration issue_1943_round7 -- --nocapture $(if $(IGNORED),--ignored)

test.engine.staged-round7-wasm: wasm
	$(NIX_RUN) node scripts/tests/staged-round7-wasm.mjs

test.staged-round7-assertions: scripts/tests/staged-round7-reactions.mjs
	$(NIX_RUN) node --test scripts/tests/staged-round7-reactions.test.mjs

.PHONY: test.engine.staged-round8 test.engine.staged-round8-internal

test.engine.staged-round8-internal:
	$(NIX_RUN) cargo test -p dedaliano-engine --lib staged_round8 -- --nocapture $(if $(IGNORED),--ignored)

test.engine.staged-round8:
	$(NIX_RUN) cargo test -p dedaliano-engine --test integration issue_1943_round8 -- --nocapture $(if $(IGNORED),--ignored)

.PHONY: test.engine.staged-round8-wasm

test.engine.staged-round8-wasm: wasm
	$(NIX_RUN) node scripts/tests/staged-round8-wasm.mjs

.PHONY: test.engine.convergence-regressions-wasm
test.engine.convergence-regressions-wasm: wasm
	FLIP_WASM_CASES=$(CURDIR)/.flip-reference-cases.json FLIP_SUPPORTED_CASES=$(CURDIR)/.flip-supported-cases.json FLIP_RIGID_CASES=$(CURDIR)/.flip-rigid-cases.json FLIP_ROLL_CASES=$(CURDIR)/.flip-roll-cases.json $(MAKE) test.engine.targeted TEST=metamorphic FILTER=flip_regressions::
	$(NIX_RUN) node scripts/tests/convergence-regressions-wasm.mjs $(CURDIR)/.flip-reference-cases.json $(CURDIR)/.flip-supported-cases.json $(CURDIR)/.flip-rigid-cases.json $(CURDIR)/.flip-roll-cases.json
	rm -f $(CURDIR)/.flip-reference-cases.json $(CURDIR)/.flip-supported-cases.json $(CURDIR)/.flip-rigid-cases.json $(CURDIR)/.flip-roll-cases.json

.PHONY: test.engine.pdelta-rotation-wasm
test.engine.pdelta-rotation-wasm: wasm
	PLATE_CONVERGENCE_CASES=$(CURDIR)/.1940-plate-cases.json $(MAKE) test.engine.targeted TEST=metamorphic FILTER=plate_convergence::native_exports_and_wasm_cases_keep_answers_and_iteration_limits
	$(NIX_RUN) node scripts/tests/pdelta-rotation-wasm.mjs $(CURDIR)/.1940-plate-cases.json
	rm -f $(CURDIR)/.1940-plate-cases.json

.PHONY: test.engine.staged-springs-r12-wasm
test.engine.staged-springs-r12-wasm: wasm
	$(NIX_RUN) node scripts/tests/staged-springs-r12.mjs

.PHONY: test.engine.modal-null-wasm
test.engine.modal-null-wasm: wasm
	$(NIX_RUN) bash -eu -c 'cases=$$(mktemp "$(CURDIR)/.modal-null.XXXXXX"); trap '"'"'rm -f -- "$$cases"'"'"' EXIT; MODAL_NULL_WASM_CASES="$$cases" $(MAKE) test.engine.targeted TEST=metamorphic FILTER=modal_null::; node scripts/tests/modal-null-wasm.mjs "$$cases"'

.PHONY: test.engine.modal-released-axis-wasm

test.engine.modal-released-axis-wasm: wasm scripts/tests/modal-released-axis-wasm.mjs
	$(NIX_RUN) bash -eu -c 'cases=$$(mktemp "$(CURDIR)/.modal-released-axis.XXXXXX"); trap '"'"'rm -f -- "$$cases"'"'"' EXIT; RELEASED_AXIS_WASM_CASES="$$cases" $(MAKE) test.engine.targeted TEST=metamorphic FILTER=modal_released_axis::released_axis_wasm_cases; node scripts/tests/modal-released-axis-wasm.mjs "$$cases"'

.PHONY: test.engine.harmonic-dc-wasm
test.engine.harmonic-dc-wasm: wasm scripts/tests/harmonic-dc-equilibration-wasm.mjs
	$(NIX_RUN) bash -eu -c 'cases=$$(mktemp "$(CURDIR)/.harmonic-dc.XXXXXX"); trap '"'"'rm -f -- "$$cases"'"'"' EXIT; HARMONIC_DC_WASM_CASES="$$cases" $(MAKE) test.engine.targeted TEST=metamorphic FILTER=harmonic_dc_equilibration::harmonic_dc_wasm_cases; node scripts/tests/harmonic-dc-equilibration-wasm.mjs "$$cases"'

.PHONY: test.engine.conditional-elastic-wasm
test.engine.conditional-elastic-wasm: wasm scripts/tests/conditional-elastic-equilibration-wasm.mjs
	$(NIX_RUN) bash -eu -c 'cases=$$(mktemp "$(CURDIR)/.conditional-elastic.XXXXXX"); trap '"'"'rm -f -- "$$cases"'"'"' EXIT; CONDITIONAL_ELASTIC_WASM_CASES="$$cases" $(MAKE) test.engine.targeted TEST=metamorphic FILTER=conditional_elastic_equilibration::conditional_elastic_wasm_cases; node scripts/tests/conditional-elastic-equilibration-wasm.mjs "$$cases"'

.PHONY: test.engine.axial-tip-wasm
test.engine.axial-tip-wasm: wasm scripts/tests/axial-tip-mechanisms-wasm.mjs
	$(NIX_RUN) bash -eu -c 'cases=$$(mktemp "$(CURDIR)/.axial-tip.XXXXXX"); trap '"'"'rm -f -- "$$cases"'"'"' EXIT; AXIAL_TIP_WASM_CASES="$$cases" $(MAKE) test.engine.targeted TEST=metamorphic FILTER=axial_tip_mechanisms::axial_tip_wasm_cases; node scripts/tests/axial-tip-mechanisms-wasm.mjs "$$cases"'

.PHONY: test.engine.material-release-wasm
test.engine.material-release-wasm: wasm scripts/tests/material-released-rotation-wasm.mjs
	$(NIX_RUN) bash -eu -c 'cases=$$(mktemp "$(CURDIR)/.material-release.XXXXXX"); trap '"'"'rm -f -- "$$cases"'"'"' EXIT; MATERIAL_RELEASE_WASM_CASES="$$cases" $(MAKE) test.engine.targeted TEST=metamorphic FILTER=material_released_rotation::material_release_wasm_cases; node scripts/tests/material-released-rotation-wasm.mjs "$$cases"'

.PHONY: test.engine.released-tip-mechanisms-wasm
test.engine.released-tip-mechanisms-wasm: wasm scripts/tests/released-tip-mechanisms-wasm.mjs
	$(NIX_RUN) bash -eu -c 'cases=$$(mktemp "$(CURDIR)/.released-tip.XXXXXX"); trap '"'"'rm -f -- "$$cases"'"'"' EXIT; RELEASED_TIP_WASM_CASES="$$cases" $(MAKE) test.engine.targeted TEST=metamorphic FILTER=released_tip_mechanisms::released_tip_wasm_cases; node scripts/tests/released-tip-mechanisms-wasm.mjs "$$cases"'

.PHONY: test.engine.modal-mass-range-wasm
test.engine.modal-mass-range-wasm: wasm
	$(NIX_RUN) bash -eu -c 'cases=$$(mktemp "$(CURDIR)/.modal-mass-range.XXXXXX"); trap '"'"'rm -f -- "$$cases"'"'"' EXIT; MODAL_MASS_RANGE_CASES="$$cases" $(MAKE) test.engine.targeted TEST=metamorphic FILTER="modal_mass_range:: --release"; node scripts/tests/modal-mass-range-wasm.mjs "$$cases"'

.PHONY: audit.1088
audit.1088:
	$(NIX_RUN) python3 -I testing/docs/audits/issue-1088-rank.py

.PHONY: test.engine.staged-physical-r14-wasm

test.engine.staged-physical-r14-wasm: wasm
	STABILEO_R14_CASES=$(CURDIR)/.1952-r14-cases $(MAKE) test.engine.targeted TEST=validation FILTER=issue_1952_r14
	$(NIX_RUN) node scripts/tests/staged-physical-r14-wasm.mjs $(CURDIR)/.1952-r14-cases
	rm -f $(CURDIR)/.1952-r14-cases-2.json $(CURDIR)/.1952-r14-cases-3.json

.PHONY: test.engine.containment-r17 test.engine.containment-r17-wasm

test.engine.containment-r17:
	$(NIX_RUN) cargo test -p dedaliano-engine --lib r17_ -- --nocapture $(if $(IGNORED),--ignored)
	$(NIX_RUN) cargo test -p dedaliano-engine --test validation issue_1952_r17 -- --nocapture $(if $(IGNORED),--ignored)

test.engine.containment-r17-wasm: wasm
	STABILEO_R17_CASES=$(CURDIR)/.1952-r17-cases $(MAKE) test.engine.containment-r17
	$(NIX_RUN) node scripts/tests/containment-r17-wasm.mjs $(CURDIR)/.1952-r17-cases
	rm -f $(CURDIR)/.1952-r17-cases-*.json

.PHONY: test.engine.containment-r18-wasm
test.engine.containment-r18-wasm: wasm
	STABILEO_R18_CASES=$(CURDIR)/.1952-r18-cases $(MAKE) test.engine.targeted TEST=validation FILTER=issue_1952_r18
	$(NIX_RUN) node scripts/tests/containment-r18-wasm.mjs $(CURDIR)/.1952-r18-cases
	rm -f $(CURDIR)/.1952-r18-cases-*.json
.PHONY: test.engine.prescribed-master-2008 test.engine.prescribed-master-2008-wasm
test.engine.prescribed-master-2008:
	$(NIX_RUN) cargo test -p dedaliano-engine --test integration prescribed_master_2008 -- --nocapture $(if $(IGNORED),--include-ignored)

test.engine.prescribed-master-2008-wasm: wasm
	$(NIX_RUN) node scripts/tests/prescribed-master-2008-wasm.mjs

.PHONY: test.engine.prescribed-master-2008-internals
test.engine.prescribed-master-2008-internals:
	$(NIX_RUN) cargo test -p dedaliano-engine --lib solver::constraints::tests -- --nocapture

.PHONY: test.engine.time-history-2009 test.engine.time-history-2009-wasm

test.engine.time-history-2009:
	$(NIX_RUN) cargo test -p dedaliano-engine --test integration time_history_2009 -- --nocapture $(if $(IGNORED),--include-ignored)

test.engine.time-history-2009-wasm: wasm
	$(NIX_RUN) node scripts/tests/time-history-2009-wasm.mjs

.PHONY: test.engine.arc-corrector-2009-wasm

test.engine.arc-corrector-2009-wasm: wasm
	ARC_CORRECTOR_2009_CASES=$(CURDIR)/.arc-corrector-2009.json $(MAKE) test.engine.targeted TEST=integration FILTER=prescribed_master_2008::arc_corrector_preserves_motion_and_free_equilibrium
	$(NIX_RUN) node scripts/tests/arc-corrector-2009-wasm.mjs $(CURDIR)/.arc-corrector-2009.json
	rm -f $(CURDIR)/.arc-corrector-2009.json

.PHONY: test.engine.released-load-work-2023-wasm

test.engine.released-load-work-2023-wasm: wasm
	$(NIX_RUN) bash -eu -c 'cases=$$(mktemp "$(CURDIR)/.released-load-work.XXXXXX"); trap '\''rm -f -- "$$cases"'\'' EXIT; RELEASED_LOAD_CASES="$$cases" $(MAKE) test.engine.targeted TEST=metamorphic FILTER="released_load_work::native_and_wasm_share_released_load_models --release"; node scripts/tests/released-load-work-2023-wasm.mjs "$$cases"'

.PHONY: test.engine.released-load-work-2023

test.engine.released-load-work-2023:
	$(MAKE) test.engine.targeted TEST=metamorphic FILTER='released_load_work:: --release'
	$(MAKE) test.engine.targeted TEST=metamorphic FILTER='released_rotation_load --release'
	$(NIX_RUN) cargo test -p dedaliano-engine --release --lib solver::load_work::tests -- --nocapture
	$(NIX_RUN) cargo test -p dedaliano-engine --release --lib solver::stability::tests -- --nocapture
	$(NIX_RUN) cargo test -p dedaliano-engine --release --lib staged_round8 -- --nocapture

.PHONY: test.engine.released-load-work-2023-parallel

test.engine.released-load-work-2023-parallel:
	$(NIX_RUN) cargo test -p dedaliano-engine --release --features parallel --test metamorphic released_load_work:: -- --nocapture
.PHONY: test.engine.containment-r19 test.engine.containment-r19-wasm
test.engine.containment-r19:
	$(NIX_RUN) cargo test -p dedaliano-engine --lib r19_ -- --nocapture $(if $(IGNORED),--ignored)
	$(NIX_RUN) cargo test -p dedaliano-engine --test metamorphic issue_1952_r19 -- --nocapture $(if $(IGNORED),--ignored)
	$(NIX_RUN) cargo test -p dedaliano-engine --test validation issue_1952_r19 -- --nocapture

test.engine.containment-r19-wasm: wasm
	R19_CANTILEVERS=$(CURDIR)/.1952-r19-cantilevers R19_SSI_CASES=$(CURDIR)/.1952-r19-ssi $(MAKE) test.engine.containment-r19
	$(NIX_RUN) node scripts/tests/containment-r19-wasm.mjs $(CURDIR)/.1952-r19-cantilevers $(CURDIR)/.1952-r19-ssi
	rm -f $(CURDIR)/.1952-r19-cantilevers-*.json $(CURDIR)/.1952-r19-ssi-*.json

.PHONY: test.engine.staged-r20-wasm

test.engine.staged-r20-wasm: wasm
	$(NIX_RUN) node scripts/tests/staged-r20-wasm.mjs

.PHONY: test.engine.staged-r23 test.engine.staged-r23-wasm

test.engine.staged-r23:
	$(NIX_RUN) cargo test -p dedaliano-engine --lib staged_r23 -- --nocapture $(if $(IGNORED),--include-ignored)
	$(NIX_RUN) cargo test -p dedaliano-engine --test validation issue_1952_r23 -- --nocapture $(if $(IGNORED),--include-ignored)

test.engine.staged-r23-wasm: wasm
	$(NIX_RUN) node scripts/tests/staged-determined-r23-wasm.mjs

.PHONY: test.engine.ssi-elastic-2011 test.engine.ssi-elastic-2011-wasm

test.engine.ssi-elastic-2011:
	$(NIX_RUN) cargo test -p dedaliano-engine --lib refinement_scope_2072 --release -- $(if $(IGNORED),--include-ignored) --nocapture
	$(MAKE) test.engine.targeted TEST=metamorphic FILTER='ssi_elastic_2011:: --release $(if $(IGNORED),-- --include-ignored)'
	$(MAKE) test.engine.targeted TEST=metamorphic FILTER='nightly_1113::issue_2011 --release $(if $(IGNORED),-- --ignored)'
	$(MAKE) test.engine.targeted TEST=core FILTER='units_3d_ssi_wrapper --release'

test.engine.ssi-elastic-2011-wasm: wasm
	SSI_ELASTIC_2011_CASES=$(CURDIR)/.2011-cases $(MAKE) test.engine.ssi-elastic-2011
	$(NIX_RUN) node scripts/tests/ssi-elastic-2011-wasm.mjs $(CURDIR)/.2011-cases.2.json $(CURDIR)/.2011-cases.3.json $(CURDIR)/.2011-cases.4.json $(CURDIR)/.2011-cases.5.json $(CURDIR)/.2011-cases.6.json $(CURDIR)/.2011-cases.7.json $(CURDIR)/.2011-cases.8.json $(CURDIR)/.2011-cases.9.json
	rm -f $(CURDIR)/.2011-cases.*.json

.PHONY: test.engine.released-orphan-2074

test.engine.released-orphan-2074:
	$(NIX_RUN) cargo test -p dedaliano-engine --release --lib released_orphan_2074_tests -- --nocapture $(if $(IGNORED),--include-ignored)

test.engine.released-load-work-2023: test.engine.released-orphan-2074

.PHONY: test.engine.released-assembly-2074 test.released-load-work-outcomes

test.engine.released-assembly-2074:
	$(NIX_RUN) cargo test -p dedaliano-engine --release --lib solver::load_work::tests -- --nocapture $(if $(IGNORED),--include-ignored)
	$(MAKE) test.engine.targeted TEST=metamorphic FILTER='released_load_work:: --release $(if $(IGNORED),-- --include-ignored)'

test.released-load-work-outcomes: scripts/tests/released-load-work-outcome.mjs scripts/tests/released-load-work-unresolved.json scripts/tests/released-load-work-pdelta-outcomes.json
	$(NIX_RUN) node --test scripts/tests/released-load-work-outcome.test.mjs

.PHONY: test.released-load-work-physics

test.released-load-work-physics: scripts/tests/released-load-work-physics.mjs
	$(NIX_RUN) node --test scripts/tests/released-load-work-physics.test.mjs
.PHONY: test.engine.constraint-rounding-2013 test.engine.constraint-rounding-2013-wasm

test.engine.constraint-rounding-2013:
	$(NIX_RUN) cargo test -p dedaliano-engine --lib constraint_2013 --release -- --nocapture $(if $(IGNORED),--include-ignored)
	$(MAKE) test.engine.targeted TEST=metamorphic FILTER='constraint_rounding_2013:: --release $(if $(IGNORED),-- --include-ignored)'
	$(MAKE) test.engine.targeted TEST=metamorphic FILTER='constrained_release --release $(if $(IGNORED),-- --include-ignored)'

test.engine.constraint-rounding-2013-wasm: wasm
	CONSTRAINT_2013_CASES=$(CURDIR)/.2013-cases $(MAKE) test.engine.constraint-rounding-2013
	$(NIX_RUN) node scripts/tests/constraint-rounding-2013-wasm.mjs $(CURDIR)/.2013-cases.2.false.json $(CURDIR)/.2013-cases.2.true.json $(CURDIR)/.2013-cases.3.false.json $(CURDIR)/.2013-cases.3.true.json
	rm -f $(CURDIR)/.2013-cases.*.json

.PHONY: test.web.feher-result-state
test.web.feher-result-state:
	nix develop .\#e2e --command node --test web/scripts/tests/feher-result-state.test.mjs

.PHONY: test.web.public-policy-isolation
test.web.public-policy-isolation:
	nix develop .\#e2e --command bash -c 'cd web && NODE_OPTIONS=--max-old-space-size=8192 node --test scripts/landing-isolation.test.mjs scripts/public-link-policy.test.mjs scripts/prune-public-build-branches.test.mjs scripts/build-switches-2099.test.mjs scripts/public-features-config.test.mjs'

.PHONY: test.web.landing-footer-2099
test.web.landing-footer-2099:
	$(NIX_RUN) node --test web/scripts/tests/landing-footer-2099.test.mjs

.PHONY: test.web.ci-runtime-2099
test.web.ci-runtime-2099:
	$(NIX_RUN) node --test web/scripts/research-locale-build.test.mjs web/scripts/site-nav-node-env-2099.test.mjs

.PHONY: test.web.tool-current-result-2099
test.web.tool-current-result-2099:
	nix develop .\#e2e --command node --test web/scripts/tests/tool-current-result-2099.test.mjs

.PHONY: test.web.e2e-features
test.web.e2e-features:
	$(NIX_RUN) bash -c 'cd web && env -u STABILEO_E2E_PROFILE node --experimental-strip-types --test scripts/e2e-feature-build.test.mjs scripts/release-notes-index.test.mjs'

.PHONY: replay.advisory.steel-cb
replay.advisory.steel-cb:
	$(NIX_RUN) python3 -B scripts/replay-steel-cb-advisory.py

.PHONY: test.replay-steel-cb
test.replay-steel-cb:
	$(NIX_RUN) python3 -B -I scripts/tests/test_steel_cb_replay.py

.PHONY: check.testing-map test.testing-map

check.testing-map:
	python3 -B -I scripts/check-testing-map.py

test.testing-map:
	python3 -B -I testing/scripts/tests/test_testing_map.py

.PHONY: check.docs-links

check.docs-links:
	python3 -B -I scripts/check-docs-links.py

## The numbers in README.md and README.es.md, measured from the repository (scripts/readme-facts.py)
.PHONY: check.readme-facts readme.facts test.readme-facts

check.readme-facts:
	python3 -B -I scripts/readme-facts.py

readme.facts:
	python3 -B -I scripts/readme-facts.py --write

test.readme-facts:
	python3 -B -I scripts/tests/test_readme_facts.py

.PHONY: test.testing-move

test.testing-move:
	python3 -B -I scripts/tests/test_testing_move.py $(FILTER)

.PHONY: test.engine.snow-audit test.web.loads

test.engine.snow-audit:
	$(NIX_RUN) cargo test -p dedaliano-engine --lib audit_snow_tests -- --nocapture $(if $(IGNORED),--ignored)

test.web.loads:
	$(MAKE) test.web.unit FILE=src/lib/engine/loads/__tests__ VITEST_WORKERS=2
.PHONY: test.design.completeness-2096

test.design.completeness-2096:
	$(SUBMAKE) test.web.unit FILE='src/lib/engine/__tests__/issue-2096-completeness.test.ts src/lib/engine/__tests__/issue-2096-solved-entries.test.ts src/lib/engine/__tests__/issue-2096-reference.test.ts src/lib/store/__tests__/issue-2096-active-scope.test.ts' VITEST_WORKERS=$(or $(VITEST_WORKERS),2)

.PHONY: test.engine.kinematics-2222

test.engine.kinematics-2222:
	$(NIX_RUN) cargo test -p dedaliano-engine --test integration issue_2222_kinematics_identifies -- --nocapture $(if $(IGNORED),--ignored)

.PHONY: test.web.pro-plates-switch
test.web.pro-plates-switch:
	$(NIX_RUN) bash -c 'cd web && node --test scripts/pro-plates-switch.test.mjs scripts/plate-foundation-ownership.test.mjs scripts/result-checks-disclosure.test.mjs scripts/plate-mesh-clear.test.mjs scripts/footing-inputs.test.mjs scripts/sheet-scope.test.mjs scripts/property-line-drafts.test.mjs scripts/beam-layer-inputs.test.mjs'

.PHONY: test.web.production-mesher
test.web.production-mesher:
	nix develop .\#e2e --command node --test --test-concurrency=1 web/scripts/tests/pro-mesher-inputs.test.mjs web/scripts/tests/plate-mesh-preview.test.mjs

.PHONY: test.engine.nonlinear-drivers-2510-wasm
test.engine.nonlinear-drivers-2510-wasm: wasm scripts/tests/arc-review-wasm.mjs scripts/tests/planar-exact-member-actions.mjs scripts/tests/fixtures/planar-exact-member-actions.json scripts/tests/fixtures/planar-member-rotation.json scripts/tests/fixtures/planar-chord-equilibrium.json
	$(NIX_RUN) node --test scripts/tests/nonlinear-drivers-2510-wasm.mjs

.PHONY: test.engine.prescribed-motion-2227-wasm
test.engine.prescribed-motion-2227-wasm: wasm
	$(NIX_RUN) node --test scripts/tests/prescribed-motion-2227-wasm.mjs

.PHONY: test.engine.truss-screen-1927-wasm
test.engine.truss-screen-1927-wasm: wasm
	$(NIX_RUN) bash -eu -c 'cases=$$(mktemp -d "$(CURDIR)/target/truss-screen-1927.XXXXXX"); trap '\''rm -rf -- "$$cases"'\'' EXIT; TRUSS_SCREEN_1927_CASES="$$cases/truss" $(MAKE) test.engine.targeted TEST=robustness FILTER=review_1927; node scripts/tests/truss-screen-1927.mjs "$$cases/truss"'
