### Fixed

#### EC2 beam crack control reads the steel stress from the service moment (2026-11-29)

Crack control of Eurocode 2 beams took the steel stress as the design yield stress, scaled by the required over the provided steel, divided by 1.35. With user combinations whose factors are below that, the stress was understated and the bar spacing or diameter could pass when it should not. The stress now comes from the beam's stored sustained service moment on the cracked section. A face in tension with no stored service moment (the hogging face of a continuous beam, or a beam without service combinations) now fails with a line saying crack control was not verified.
