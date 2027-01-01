# Differential testing of the design codes

The solver has its own differential harnesses (`testing/differential`, `testing/opensees`): they
catch a wrong stiffness, not a wrong clause. This one runs every code Stabileo offers (loads and
combinations, steel, reinforced concrete, and the choice of code itself) against a second
implementation of the same rules that owes nothing to the product, and fails when the two part.

What it looks for first: a member the product verifies and the reference fails, a load or a
combination the product leaves out, and a code applied under another code's name.

The policy that makes this a requirement for every new or changed code is in
[docs/CODE_VALIDATION.md](../../docs/CODE_VALIDATION.md).

## Run

```sh
make test.code-differential                          # fast tier: what every pull request runs, about 15 s of tests
make test.code-differential.nightly SEED=7 COUNT=40  # fast tier plus COUNT seeded cases per group
make test.code-differential.case CASE=steel/beam/IPE300-L6-fy275/en1993-1-1
make test.code-differential.case CASE=HEA300-L2.77-fy420 SEED=20261230 COUNT=30   # a case of a seeded bank
make code-differential.bank                          # rewrite bank/ from the reference
make code-differential.matrix                        # rewrite validation/ from the comparisons that ran
make code-differential.baseline                      # move the baseline to the coverage of today
make check.code-evidence BASE=origin/main            # what CI asks of a change to code logic; lists its exceptions
make test.code-evidence                              # the tests of that gate
make test.code-differential.mutations                # plant known defects, one at a time, in the product and in this harness
```

Needs `make wasm` and `make web.deps`; the reference needs Python 3.9 or later and nothing else.
`CASE` is any part of a case id. A seeded bank is deterministic: the same `SEED` and `COUNT` give
the same cases on every machine.

## How a comparison is made

```
reference/*.py        independent rules, by standard: sections from nominal dimensions, steel,
                      concrete, loads, the code each country designs to, whole routes
reference/build.py    the cases: inputs that owe nothing to the product, the expected values, and
                      for each one its unit, standard, clause, source and tolerance  ->  bank/*.json
web/src/lib/code-differential/adapters/*.ts
                      hand each case to the product's own route and read what it answers
web/src/lib/code-differential/compare.ts
                      compare before any rounding and classify
known.json            the differences on record, each with its class and its cause
```

A case carries its id, area, code, inputs with units, hypotheses, the checks it is evidence for
and its expected rows. An expected row is a number with a kind (`resistance`, `demand`, `action`,
`geometry`, `neutral`), a verdict, a set of combinations or a statement that must hold.

Cases come in threes where a verdict is at stake: one at half the reference resistance, where the
resistance itself is compared, and one on each side of it, outside the tolerance, where only the
verdict is. Each code also has a case with data missing and one that cannot pass.

## What a result means

| Outcome | Meaning |
|---|---|
| `match` | within the tolerance, or the same verdict |
| `unsafe` | the product gives more resistance, less action or fewer combinations than the reference, or passes what the reference fails |
| `contained` | the reference expects a failure and the product withholds or refuses: no pass, and no completed check either. Counted apart, never as agreement |
| `conservative` | the other way round, or the product withholds or refuses what the reference passes |
| `indeterminate` | they differ and the direction carries no safety meaning |
| `missing` | the product gave nothing to read. Never a match |
| `error` | the route threw, or answered something the comparison does not know. Never a match |

A verdict is one of `ok`, `fail`, `withheld` (the product declares it cannot complete the check)
and `refused` (the route gives no answer for the case). Each adapter maps the product's own words
onto those four through `verdictOf`, which throws on a word it does not know, and the bank is
rejected on an expected verdict outside them.

A tolerance is set per kind of magnitude before any result is seen (`TOL` in `build.py`, with the
reason for each) and is never widened to make a difference go away. A verdict is never compared
through a tolerance: the cases on each side of a limit sit four tolerances away from it.

Every difference is one of:

| Class in `known.json` | |
|---|---|
| `product-defect` | the product is wrong. Stays on record, with its advisory or issue, until it is fixed |
| `declared-limitation` | the product refuses, and says so |
| `different-hypothesis` | both are right under different assumptions the case could not align |
| `pending-review` | not yet decided |
| `reference` or `adapter` | ours: fixed here, never recorded |

An entry of `known.json` lists its rows: one case each, with the value the product gave when it
was recorded. A row covers that case at that value and nothing else. The suite fails when

- a case differs and is not on record, whatever another entry says of its neighbours;
- a recorded case gives another value, larger or smaller, or changes side (`PIN_REL` allows for
  floating-point noise only);
- a recorded row no longer differs: retire it in the same change as the fix. The case stays in the
  bank and goes on being compared.

Seeded cases have no stable identity, so an entry may add a `seeded` pattern for them, with the
codes it applies to and either bounds on the relative difference or the one answer it covers, and
the reason for those bounds. A seeded difference outside them fails the nightly run.
`__tests__/exceptions.test.ts` holds these rules on data of its own.

## The registry, the matrix and the baseline

`registry.json` gives every option of the catalogue (`codes/roles.ts`) one of four states:
`differential` (the bank compares it with an independent reference), `experimental` (it does not:
pending validation), `reserved` or `unsupported`. It also lists the design modules that have no
option of their own. The suite computes the catalogue from the product's registries and fails on an
option, a sheet code, a load family or a design module the registry does not list, and on a state
the bank does not back.

`validation/matrix.json`, `matrix.csv` and `MATRIX.md` are written from the comparisons that ran:
per option, its standard, edition and country, what the product says of it, its state here, the
checks covered out of the checks the area offers, the comparisons by outcome, the differences on
record and the sources with what was read of each. `matrix.json` is the data a public validation
page would read.

`baseline.json` holds, per option, its state, its number of comparisons, the checks it covers and
each difference on record by case, quantity and side, and what its evidence still lacks (`gaps`).
The suite fails when any of them goes backwards, and on a difference or a gap the baseline does
not name. An option that is not
in the baseline is new: it is `differential` only with a numeric comparison, a pair of cases on
both sides of a verdict (design codes), a case with invalid or missing data and a source read
against its text; otherwise it is `experimental`. The list `grandfatheredClaims` names
the options the product shows as validated with no comparison here; it can only shrink.

`sources.json` says of every standard whether clauses were read against the text in this suite
and which, whether a text is held and was not read, or whether the rule is quoted from general
knowledge. The clauses read are fewer than the clauses used. The matrix reports this apart from
the numeric comparison: `differential` means compared numerically, and says nothing of how much of
the text was read. Agreement between the product and the reference shows that two implementations
of the same reading agree. It does not certify the standard.

## Adding a code, or changing one

1. Write its rules in `reference/` from the standard, not from the product. Do not import, copy or
   read off product code, tables or outputs to get an expected value. Name the clause of each row.
2. Add its cases in `build.py`: a normal case, both sides of every verdict and of every change of
   formula the standard has, data missing, data that cannot pass. `make code-differential.bank`.
3. Route them: an adapter per area already exists; a new area needs one.
4. Register the standard in `sources.json`, honestly, and the option in `registry.json`.
5. Run the fast tier. Investigate every difference down to the first step that diverges, and
   reduce it to the smallest case that still shows it. If the reference is wrong, fix the
   reference. If the product is wrong, record it in `known.json` as `product-defect` with its
   record and the value of each case, keep the smallest case in the fast tier next to one that
   passes, and follow `docs/SAFETY_ADVISORIES.md` when it is serious. Recording it is an exception
   that somebody else approves (`docs/CODE_VALIDATION.md`). Never change product logic, a tolerance or an
   expected value to make the suite pass.
6. `make code-differential.matrix`, and `make code-differential.baseline` when coverage grew.

## Limits

- Section properties, materials and member data are aligned with the reference case by case
  (rolled or welded, load at the shear centre, K = 1, hot-finished tubes). A product default that
  is more cautious than the declared case shows as `conservative`.
- The concrete cases hand the sheet rows their forces directly, and the steel cases solve a
  one-member model through the store and the engine. The whole path (country, generated loads,
  combinations, engine, demand, sheet, verdict, export) runs in six cases of the `journeys`
  bank only. Where the product stops a journey, the stop is the observation, and the stretch
  after it is a case of its own that says so. The other journeys are single columns solved by
  P-Delta, drawn from the base up and from the top down, against the differential equation of
  the deflected column: at the nodes, between them, and as the steel sheet reads them.
- A member is one element unless the case says otherwise. `steel/beam-column-second-order-split`
  is the same member in four.
- A member between two profiles has no resistance of its own in the reference. Its verdict is
  bounded: it fails what the uniform member of the deeper profile fails, and passes half of what
  the shallower one resists. `steel/tapered-same-ends` is a taper between two copies of one
  profile, which owes the resistance of the uniform member under the code of the sheet.
- The checks without any comparison are listed per option in `validation/MATRIX.md`, under
  "Not covered".
- A numeric comparison is not a reading of the standard. Most sources are quoted from memory or
  held and not read (`sources.json`); where a text was read, only the clauses listed were. The
  national choices of the Eurocode countries were read for Spain and Italy only, and only for the
  fundamental combination.
- The reference writes more rows than are compared: rows of kind `reference` are kept for the
  record and the matrix counts them apart.
- `Code Evidence` can tell that a case was added or changed for the code a pull request touches.
  It cannot tell that the case exercises the line that changed: that is what the review is for.
- `tools/paths.json` is a list. A file of code logic that is not on it is not seen by the gate:
  add the file to the list in the change that creates it. Seeded cases stay under the limits of
  slenderness and of reinforcement; what lies beyond a limit is compared by the fixed cases only.
