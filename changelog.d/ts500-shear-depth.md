### Fixed

#### TS 500 beam stirrups work over the shallowest tension face (2026-11-30)

A TS 500 beam's shear resistance and stirrup spacing limit read the effective depth of the bottom bars alone. At a hogging support with two layers of top bars the real depth is smaller, so the resistance and the allowed spacing were overstated. The depth is now the least the adopted bars give on every face that can be in tension, as the Eurocode 2 row already did, and the row reports the stirrup limits of its final check instead of its first trial.
