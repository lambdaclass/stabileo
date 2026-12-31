# How Stabileo adds and verifies a building code

Stabileo generates loads from a country's load code and designs members with its design codes. This page is
the method we follow for every code, and the one we ask contributors to follow: companies, universities and
independent engineers who want their country's codes in Stabileo.

## What a "code" is here

Countries split their codes differently. Stabileo treats each one as a set of **roles**, and a project picks a
code for each role on its own:

| Group | Roles | Examples of how countries split them |
|---|---|---|
| Loads | basis and combinations; dead and imposed loads; wind; snow; seismic; thermal; earth and fluid pressure | ASCE 7 puts them all in one book; the Eurocodes use EN 1990 plus one EN 1991 part per action and EN 1998 for seismic; Argentina has CIRSOC 101, 102, 103 and 104 |
| Concrete | reinforced concrete members; seismic detailing; prestressed and post-tensioned concrete; bridges | ACI 318 covers buildings with its seismic chapter inside; EN 1992 splits buildings (1-1), fire (1-2) and bridges (2); some countries publish seismic detailing separately (INPRES-CIRSOC 103 Part II) |
| Steel | members; bolted connections; welded connections; cold-formed sections; seismic provisions | AISC 360 with AISC 341 for seismic and AWS D1.1 for welding; EN 1993-1-1, 1-3, 1-8 and 1-5 |
| Timber | members; connections | NDS; EN 1995-1-1 |
| Masonry, glass, aluminium | members and connections | TMS 402; EN 1996; EN 1999 |

Because the roles are independent, a user can design concrete with their national code and use another
country's code for steel connections or for the seismic action, when their own is silent or when the project
asks for it. Every result says which code, edition and clause produced it.

## The circuit of a code

Every code goes through the same seven steps. The files they produce are listed under each step.

### 1. Find it

Look for public sources first, in this order:
1. the issuing body or the official gazette that puts the code in force;
2. the publisher's free viewer;
3. legal repositories: Public.Resource.Org, archive.org, open government portals;
4. university repositories;
5. third-party copies.

Buying is the last resort. A code we cannot find by any route is marked inaccessible until it is bought.
The repository never holds a code's text, tables as images or PDFs (CIRSOC, which INTI publishes for free, is
the exception), only values, formulas and clause numbers.

### 2. Evaluate it

- **In force:** the decree or resolution, amendments and transition rules (Peru's E.030-2026 still allows the
  2018 edition for projects already filed).
- **Mother code:** which code and edition it derives from (SNI 2847:2019 derives from ACI 318-14).
- **Scope useful to Stabileo:** combinations, gravity loads, seismic, wind, snow, concrete, seismic detailing.
- **Units, notation and sign conventions.**

### 3. Analyse it against its mother

Map each clause into one of four classes: identical; a value changes; a formula changes; a new procedure.
The map decides what becomes data in the code's profile and what needs a procedure written in code (a hook).

### 4. Break it down, with three sources for every value

Each value, table and formula goes into the code's profile with its clause, and is confirmed in three sources
or more, weighted by how faithful each is to the official text. The rule and the weights are in
[the profile guide](../../../../docs/code-profiles/README.md#three-sources-for-every-value); the validator refuses to mark a
value `checked` until its sources reach the weight. When sources disagree the official text rules, and the
disagreement is written down: it usually reveals an amendment one copy lacks.

Sources count only when they are independent and were actually read:
- a reproduction of the official text adds no weight beside the official text itself;
- two titles or chapters of one code are one source;
- a search-engine summary or a value recalled from memory counts zero;
- a national annex supported only by university notes stays to confirm, whatever their total, until an official or
  legal text of the annex is read.

### Filling what a code leaves out

Every code descends from others; the graph in [README.md](README.md#how-the-codes-derive-from-each-other) and `web/src/lib/codes/lineage.ts`
are the same list, and a test keeps them so.

1. **The code's own clause rules.** A value the code sets is never replaced by a parent's.
2. **A silent code looks to its mother**, in the edition it follows: CIRSOC 101-2025 to ASCE 7-10 and 7-16, CIRSOC 201-2025
   to ACI 318-19, CIRSOC 301-2018 to AISC 360-10. A code drawn from two mothers looks to each only for the part it
   took (BNBC 2020: ASCE 7-05 for loads, EN 1998 for the spectrum). A code that only resembles another (TS 500 and
   EN 1992-1-1) takes nothing from it.
3. **A document the code names must exist and match its edition.** CIRSOC 201-2025 §18.1 sends seismic concrete
   to INPRES-CIRSOC 103 Part II 2026, which is not published. The edition in force is that of 2021 (Res. MOP 112/2023
   and 170/2023), written for CIRSOC 201-2005 as that of 2005 was. The project chooses among the two and ACI 318-19
   chapter 18, the mother; the sheets start from the one in force and name the edition in every clause.
4. **Every filled value says so.** The row names the code and clause it came from and stays unverified until the
   engineer of record accepts it.
5. **When the mother's edition is not implemented**, the nearest implemented edition may be used only with the
   differences between the two written next to the value.

### 5. Encode it

A profile (data) plus registered procedures (hooks), transcribed twice and checked by CI. See
[the profile guide](../../../../docs/code-profiles/README.md) and [its template](../../../../docs/code-profiles/TEMPLATE.md).

### 6. Validate it

- At least one external worked example per section, reproduced by a test.
- An engineer from the country rereads every citation.
- Maturity (`draft`, `provisional`, `validated`) is computed from the evidence, never declared.

### 7. Maintain it

Each code records the date of its last check of being in force, and is reviewed once a year or when the
issuing body announces a change. A new edition is a new profile that extends the old one, and every project
keeps the edition it was calculated with.

## What we document for every code

Each code has a page under this folder with:

1. **Identity:** title, edition in force, issuing body, legal instrument, amendments, mother code.
2. **Scope:** which roles it covers and which it leaves to other codes.
3. **Inputs:** site data (zones, maps, soil), geometry, occupancy, materials, importance or risk category.
4. **Outputs:** loads and combinations, or design strengths and detailing requirements.
5. **Procedures:** the methods it allows (equivalent static, modal, response history; strength or limit state).
6. **Checks and limits:** what it verifies, minimums and maximums, applicability limits.
7. **What Stabileo implements:** yes, partly or not yet, with the module and the test that covers it.
8. **Relations:** where it is stricter or more lenient than its mother and siblings, and where it covers what
   others leave silent.
9. **Sources:** official and legal ones with their links.

[`README.md`](README.md) has the index, the coverage of each family and the graph of which code derives from
which.

## Contributing a code

1. Open an issue naming the code, the edition and how you can access it.
2. Fill in [the template](../../../../docs/code-profiles/TEMPLATE.md), or copy the closest profile and change what differs.
3. Open a pull request with values and clause numbers only, never the code's text.
4. Three reviews: the author; an engineer who works with that code, ideally from the country, who checks
   every value against the sources; and a maintainer, who checks the schema, the formulas and the tests.
