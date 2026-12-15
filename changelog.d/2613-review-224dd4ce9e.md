### Fixed
#### Analysis

The note shown when a temperature gradient acts on a section with no stated depth now gives the size of the error: for an IPE 300 the equivalent rectangle √(12·I/A) is about 44 % too deep, so the gradient moment comes out about 31 % low. It used to say a quarter too deep.

#### Research

The Italian Fehér page writes its decimals with a comma and its coordinate pairs as (a; b), and no longer says the strip could snap where the solver finds no nearby equilibrium.

#### Translations

Italian calls skin reinforcement "armatura di pelle" and the plane workspace "Base" in the 0.6.4 notes. The Dutch steel results say an individual limit state can pass while professional validation remains pending. The Spanish, English and Portuguese lumped-mass captions say only the segments give the rotations no mass.

#### Build

The route size meter no longer counts the export locale module as a user action when its import runs at startup through a called function, an immediately invoked function or a startup callback.
