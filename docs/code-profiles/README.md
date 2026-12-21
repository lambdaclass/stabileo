# Code profiles

A code profile describes one national code, edition and annex as data: the numbers, tables and
formula coefficients the app uses, each with the clause it comes from. Stabileo reads loads
(the load generator) and reinforced-concrete design (the reinforcement sheets) from profiles,
so adapting the app to a new country starts with filling one in. You do not need to program.

Profiles live in `web/src/lib/code-profiles/profiles/`, one JSON file per code:

| Profile | Role | Extends |
|---|---|---|
| `loads/cirsoc-101-2025.json` | loads | |
| `loads/en-1990-1991.json` | loads | |
| `loads/en-1990-1991-uk.json` | loads | `en-1990-1991` |
| `loads/asce7-22.json` | loads | |
| `loads/ts498-1997.json` | loads | |
| `rc/en-1992-1-1.json` | rc | |
| `rc/bs-en-1992-1-1.json` | rc | `en-1992-1-1` |

The schema is `web/src/lib/code-profiles/types.ts`. The loader (`load.ts`) applies `extends`,
validates (`validate.ts`) and converts imperial units to SI.

## What a profile holds

- **meta**: id, title, edition, revision, country, maturity, maintainers and the sources it cites.
  Every source has a `kind` (below) and may have a `url`. A code text's `id` is the regulation id
  the app prints in citations (`EN 1990`, `cirsoc-101`).
- **Values** `{ "v": 1.5, "unit": "-", "cite": { "clause": "2.4.2.4(1)", "alsoIn": ["guide", "notes"] }, "status": "checked" }`.
  `cite.source` names the code text the clause belongs to, one of the meta's sources; without it,
  the first one. `cite.alsoIn` names the other sources where the same value was read.
- **Tables** with axes, and **keyed tables** with named rows (the ψ factors), so that an annex
  replaces single rows.
- **Formulas** by id from a closed catalog (`formulas.ts`), with named coefficients:
  `{ "f": "punching.vmax", "k": { "c": 0.4 }, "cite": { "clause": "6.4.5(3)" } }`. A form enters
  the catalog when two codes share it. A procedure that differs in its steps, not its numbers,
  is code a maintainer writes and registers by id (a hook).
- **Occupancy tables**: one row per use, with uniform load `q`, concentrated load `Q`, and the
  flags the reduction rules read. Units go once per table (`psf` and `lbf` are accepted).

### `extends`

A profile can extend another and state only what its annex or edition changes. Objects merge
key by key, a list or a number replaces the parent's, and `null` removes a section. The meta is
never inherited, except that the sources add up. The UK annex to EN 1992-1-1 is four values:
see `rc/bs-en-1992-1-1.json`. Most codes derive from the ACI codes, the Eurocodes, or a British
or German code, so start from the closest parent.

## Status of each value

| Status | Meaning |
|---|---|
| `transcribed` (or no status) | Read from one source. |
| `checked` | Confirmed in sources that weigh 6 or more, one of them official or legal. |
| `toConfirm` | Not yet compared with the text, or the sources disagree. The app may use it, flagged. |

### Three sources for every value

A value is confirmed in three sources or more, weighted by how faithful each is to the official
text. A source's `kind` sets its weight:

| `kind` | What it is | Weight |
|---|---|---|
| `official` | The issuing body's text | 3 |
| `legal` | A repository allowed to publish it (a government portal, Public.Resource.Org) | 2 |
| `faithfulCopy` | A third party's copy of the official text, with its header, edition and licence visible | 2 |
| `university` | A course or thesis that reproduces or applies the clause | 2 |
| `handbook` | A manual, textbook, official commentary or published worked example | 2 |
| `thirdParty` | Anything of unclear provenance | 1 |

The validator adds the weights of the independent works a value's cites name (its own source and
`alsoIn`) and refuses `checked` below 6 or without an official or legal source. A source declares its
`work`, the text it is an edition, a reproduction or a part of: every edition of a code, its copy in a
gazette and a faithful copy of it are one work, and count once, at the weight of the strongest. When the sources
disagree, the official text rules, the value stays `toConfirm`, and the disagreement goes in the
code's file under
[`research/papers/building-codes/docs/`](../../research/papers/building-codes/docs/README.md): it
usually reveals an amendment one copy lacks. A cite's own source is always the code text (`official`, `legal` or `faithfulCopy`); the
other kinds can only corroborate it.

The own source names the code text the value was transcribed from, and the validator weighs it like
any other source, because that text was read. Where the code text itself could not be read (the UK
annex to BS EN 1991-1-1 is withdrawn from Public.Resource.Org), the value is not marked `checked`,
whatever its other sources weigh: it keeps `transcribed`, and its `alsoIn` still lists every source
that agrees, so the next reader sees how far it was checked.

A profile with `"maturity": "validated"` cannot hold any `toConfirm` value. Maturity goes from
`draft` to `provisional` with a valid schema and a second transcription, and to `validated` when
published worked examples reproduce.

## What to find in any code

**Identity**: edition, amendments, national annexes, whether it is mandatory, language, which
code it derives from, safety format (limit states or allowable stresses), published worked examples.

**Loads**

1. Combinations: an enumerated list or ψ factors; exceptions; service, seismic and accidental combinations.
2. Imposed loads: uniform and concentrated by occupancy, reduction by area or floors, partitions, roofs.
3. Wind: return period, basic speed (gust or mean) and map, profile with height, topography, air density, factors, pressure coefficients, minimum load.
4. Snow: map or formula, altitude, exposure, importance, roof shapes, drifts.
5. Seismic: parameters, soil classes, spectrum, importance, systems and their reduction factors, period, methods, mass, vertical component, torsion, drift.

**Reinforced concrete**

1. Materials: specimen (cylinder or cube), concrete grades, steel grades, bar diameters.
2. Stress block; strength reduction factors φ or partial factors γ.
3. Minimum and maximum steel ratios.
4. Shear, torsion and punching.
5. Anchorage, laps, hooks and bend diameters.
6. Cover by exposure, bar spacing, cracking, deflections.
7. Columns and slenderness.
8. Walls.
9. Seismic detailing by ductility class.

For a first survey, the identity alone tells which profile a country would extend and how much is left.

## Review workflow

1. Fill in [`TEMPLATE.md`](TEMPLATE.md) for the code, or copy the closest profile and edit it.
2. Open a pull request with the profile (a maintainer converts the template if you prefer).
   Include values and clause numbers only: the repository is public, so never paste the code's
   text, tables as images, or the PDF.
3. Three reviews: the author; another engineer who works with that code, ideally from the
   country, who checks every cite against the text and the other sources, and marks as `checked`
   what reaches the weight above;
   a maintainer, who checks the schema, the formula forms and the tests.
4. CI validates the profile: units, axes, ordered ψ factors and, for generated combinations, `gamma.gSup`, `gamma.gInf` and `gamma.q` in [1, 2]. It checks a cite on every value and forbids
   `toConfirm` in a validated profile. Enumerated combinations carry their own action factors.
5. A new edition is a new profile that extends the old one. Each correction raises `revision`.
