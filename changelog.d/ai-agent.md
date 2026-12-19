### Added
#### Stabileo AI drafts that say what they assume, ask first, and are checked and sized before Apply (2026-12-11)

A draft from Stabileo AI now lists what it assumed and where each value came from: given by you,
chosen by the AI, or a Stabileo rule. Any value can be edited on the card without asking the AI
again, and only the values you changed count as yours. Before Apply the draft runs the model
checks, and once applied the model stays marked as an AI draft (status bar, panel, report cover).
"Copy for another assistant" hands the model over as the AI drafted it.

When a request leaves out what decides the structure, the AI first shows what it read and asks
those few data with options to pick. A draft is corrected in words while it is still pending, and a
model drawn member by member is changed in part (`edit_model`) instead of being written again.

Sheds, roof trusses, the panel's structures and footbridges are built with the app's own
generators: a 40 × 50 m shed went from about five minutes to 22 seconds. Steel the AI drafts is a
catalogued grade (F-24 unless told otherwise) with its connections declared, so the CIRSOC 301
checks and the optimiser run on it. A shed takes where it stands (wind speed, exposure, seismic
zone, soil) and gets the CIRSOC 101/102/103 loads and combinations for it; bracing uses round-bar
ties, checked as CIRSOC 301 reads a «tensor». In PRO the AI compares two to four shed options,
building, sizing and weighing each, and "Use this one" takes the chosen one to the canvas. It also
reads the current selection: each member's section, forces and check.

After every applied draft, and in the Review tab for any solved model, a card lists what a senior
engineer would check. Sizing runs pass by pass in the solver pool, large groups in stretches.

Requests use the provider's prompt cache, so a correction costs a few cents. An answer cut off
half way says so instead of failing with no reason.

While buying balance is off, an account without Stabileo AI balance can ask for trial tokens from
the AI panel. The request reaches the admin site's feedback inbox as "AI tokens", where staff add
balance from the request itself and it is marked done; the panel says the request is pending
until then. Design in `specs/services/ai.md` and `specs/services/insights.md`.
