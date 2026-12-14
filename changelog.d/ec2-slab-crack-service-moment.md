### Fixed

#### EC2 slab crack control reads the steel stress from the service moment (2026-11-29)

Crack control of Eurocode 2 slabs thicker than 200 mm took the steel stress as the design yield stress, scaled by the required over the provided steel, divided by 1.35, as beams did. The stress now comes from the panel's stored sustained service moment on the cracked section, through the same reader the beams use. A face in tension with no stored service moment (a slab without service combinations, service switched off, or a face other than the strip the service state was read in) now fails with a line saying crack control was not verified.
