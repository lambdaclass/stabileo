# Task: audit one family of building codes as Stabileo implements it, and map the code itself

Stabileo is an open-source structural analysis and design web app. It generates loads (gravity, wind, snow,
seismic, combinations) from a country's load code and designs members (today reinforced concrete; later steel,
timber, masonry) with a design code. Codes derive from each other: most of the world follows the US family
(ASCE 7 for loads, ACI 318 for concrete, AISC 360 for steel) or the European one (EN 1990-1999 with national
annexes); Argentina's CIRSOC derives from the US one. We want every value we implement to be right, and a precise
map of what each code asks for, so engineers worldwide can later contribute their national codes.

Repository (read only, do not edit): /Users/batui/claude/stabileo-branches/stabileo-code-audit
Output folder (write only here): /private/tmp/claude-501/-Users-batui-claude/f080889e-0767-4ec5-9e29-971b0a0ea082/scratchpad/codes-audit/<TOPIC>/
Background to read first:
- web/src/lib/code-profiles/types.ts and docs/code-profiles/README.md (the profile schema: Val, Table, Formula, Cite, Source, Status)
- /Users/batui/claude/stabileo-branches/_docs/10 · Perfil de normativa — esquema para adaptar cualquier norma.md (in Spanish)
- /Users/batui/claude/stabileo-branches/_docs/15 · Expansión por país — idiomas, cargas y diseño.md (in Spanish; §2 the
  circuit and the three-source rule, §3 where each code is found)
- /Users/batui/claude/stabileo-branches/_referencias/normas/RELEVAMIENTO-2026-11-28.md (sources already found)

## The three-source rule
Every value, table or formula must be confirmed in 3 sources or more, weighted: official text 3; legal repository
or university 2; handbook, textbook, official commentary or worked example 2; faithful third-party copy of the
official text (header, edition and licence visible) 2; third party of unclear provenance 1. A value is "checked"
at weight ≥ 6 with at least one official or legal source when one exists. When sources disagree, the official text
rules and the disagreement is recorded. Look for public sources first: the issuing body, official gazettes, free
viewers (ICC, ASCE Hazard Tool, BSI/CEN national annex pages, JRC Eurocodes site), Public.Resource.Org, archive.org,
government and university repositories, FEMA/NEHRP documents, national annex PDFs published by ministries,
reputable blogs and worked examples. Never paste copyrighted code text into the outputs beyond the short value or
formula; cite clause numbers. Record third-party copies only to cross-check values.

## What to produce (Markdown, English)
Write everything into ONE file, <TOPIC>/AUDIT.md, with these five sections in order (the harness may refuse a second report file).
If even that write is refused, return the full text of the five sections in your final message instead.
1. Section AUDIT — every parameter, table, formula and rule the repository implements for this family, one row each:
   file:line, what it is, our value, the code's clause, the sources you checked (with kind and weight), total
   weight, verdict (OK / MISMATCH / UNVERIFIED / OUTDATED EDITION), and a note. Be exhaustive: read every module
   and profile JSON listed in your topic, and any Rust in engine/src that the topic names.
2. Section FINDINGS — only the MISMATCH, OUTDATED and risky UNVERIFIED rows, each with file:line, the correct value with
   its clause and sources, the consequence for a user, and the smallest fix. Order by severity.
3. Section COVERAGE — what the code itself covers, independent of Stabileo: its parts/books, scope, inputs (site,
   geometry, occupancy, materials), outputs, procedures, checks and limits, and which of them Stabileo implements
   (yes / partly / no). This is the basis of public documentation, so make it precise and structured.
4. Section RELATIONS — how this code relates to others: which code it derives from and which derive from it (with
   editions), where it is stricter or more lenient than its mother or siblings (with numbers), and where it
   covers something others leave silent (so a user could borrow that rule). Keep it factual and sourced.
5. Section SOURCES — every source you used: title, edition, issuing body, URL, kind (official / legal / university /
   handbook / thirdParty), access (free / paid / free viewer / login), and what you checked in it.

Do not run builds, tests or git. Do not edit the repository. Work carefully and say "not verified" rather than
guess. Final message: counts of OK / MISMATCH / UNVERIFIED / OUTDATED, the five most important findings, and the
list of files you wrote.
