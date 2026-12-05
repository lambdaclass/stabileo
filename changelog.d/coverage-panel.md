### Added
#### A coverage page that counts Stabileo's languages, sections, materials and codes as they ship (2026-12-05)

A new page at /coverage, in nine languages, shows six panels: languages, steel sections, materials,
reinforced concrete codes, steel codes and bridge codes. What is available is counted from the
program's own registries every time the site is built (the published languages, the section and
grade catalogues, the codes the concrete sheets and the member checks apply, and the bridge codes
once that module exists), so it changes with each merge and nobody edits it by hand. What is on the
way and what is planned comes from a short list in `web/src/lib/coverage/roadmap.ts`; an entry
disappears from it on its own once the registries count it. The footer links the page under Product.
