### Added
#### A coverage page that counts Stabileo's languages, sections, materials and codes as they ship (2026-12-05)

A new page at /coverage, in nine languages, shows a world map and one card per area: languages,
steel sections, materials, loads and combinations, wind, seismic, reinforced concrete, steel,
masonry, timber and bridges. A selector picks the area the map shows; each country is green when
something is available, amber when it is on the way and blue when it is planned. What is available
is counted from the program's own registries every time the site is built (the published languages,
the section and grade catalogues, the load codes a project can bind in production, the codes the
concrete sheets and the member checks apply, the masonry and timber checks of the design desk, and
the bridge codes once that module exists), so it changes with each merge. Load codes that are built
but switched off in production are counted as on the way until the switch is turned on. What else is
on the way and what is planned comes from a short list in `web/src/lib/coverage/roadmap.ts`; an entry
leaves it on its own once the registries count it. The footer links the page under Product.
