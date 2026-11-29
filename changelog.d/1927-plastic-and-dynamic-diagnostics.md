### Fixed

#### Plastic certification and truss dynamics

Planar plastic certification reports the failing member when its capacity is missing. Bending confirmation requires the published lower endpoint. Truss-only dynamic models with constraints or connectors no longer receive a beam rotary-inertia advisory.

Plastic analysis refuses invalid declared yield strengths. The Basic envelope draws both distinct bounds when they lie on the same side of the member. The project recheck distinguishes equal yield strengths from different grades.

Partially loaded diagonals now use the signed axial force at the physical load stations. The plastic history tracks distinct end sections under shallow transverse loading and uses the certified motion when a step history ends early. Exercise marking clears revealed answers after a new solve. Assignment admission checks the authored model and marking fields before starting a timer, and released marking keys cannot be reused for a new admission window.
