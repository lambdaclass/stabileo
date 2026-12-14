### Fixed

#### EC2 beam combinations include the torsion checks (2026-11-29)

Under Eurocode 2, a beam's per-combination verdict looked at bending, stirrups and shear only, so a combination with torsion could be marked OK with no longitudinal torsion steel or beyond the combined shear and torsion strut limit. Each combination now also checks the longitudinal torsion steel and the strut interaction for its own torsion and shear.
