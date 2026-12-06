# Building codes of the world: inputs, process, checks and outputs

This folder collects the November 2026 audit of structural design codes: what each code asks the designer for,
what it computes, what it checks and what it hands back, plus how codes relate to each other (parent codes and
the national codes derived from them). It is the research companion to Stabileo's `docs/codes/`.

## Layout

| Folder | What it holds | Language |
|---|---|---|
| [`docs/`](docs/README.md) | The edited documentation, copied from Stabileo pull request #2678 (branch `feat/code-sources-audit`, commit `bf5b35e732`), maintained here since; corrections from `formal/` are applied only here. Values carry a status: checked, to confirm, or blocked | English |
| `docs/CIRSOC/` | The Argentine CIRSOC and INPRES-CIRSOC codes converted to Markdown from the free INTI publications, with clause and capability indexes | Spanish |
| [`stabileo-sources/`](stabileo-sources/) | The lineage registry and the tests that pin the documentation: the registry must match the README graph edge for edge, and the worked comparison cases C1 to C8 are recomputed by the app | TypeScript |
| [`formal/`](formal/README.md) | Machine checks of the docs: Lean 4 proofs about the lineage graph and the source-independence rule, and Z3 plus interval arithmetic for the numeric claims; what they found and fixed | Lean, Python |
| [`research-notes/`](research-notes/) | The raw research behind the edited pages: per-country access surveys, per-topic audit reports and the per-region agent reports, before the independence rule filtered them | Spanish and English |

## Where to start

- [`docs/README.md`](docs/README.md): index, code families and the lineage graph.
- [`docs/COMPARISON.md`](docs/COMPARISON.md): parent against derived codes (ACI 318 and CIRSOC 201), and different
  parents against each other (CIRSOC and the Eurocodes, ASCE 7 and TBDY), with worked cases.
- [`docs/roles/`](docs/roles/): seismic, concrete and wind, each read across every documented code.
- [`docs/METHOD.md`](docs/METHOD.md) and [`docs/VERIFICATION.md`](docs/VERIFICATION.md): how sources are weighted,
  when a value counts as checked, and what still needs independent collaborators.
- `research-notes/_auditorias/2026-11/ERRATAS.md`: errata found in the official texts, to be reported to the issuers.

## What to keep in mind

- Links in `docs/` that leave `docs/codes/` point into the Stabileo repository and do not resolve here.
- `research-notes/` lists where unauthorized copies of paid standards circulate. They were used only to cross-check
  values and are never a source on their own. Remove this folder before the repository goes public.
- No standard's PDF is stored here. The CIRSOC Markdown comes from texts INTI publishes for free.
