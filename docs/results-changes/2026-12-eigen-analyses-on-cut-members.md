# Eigen analyses on members cut into elements

## Modes and buckling factors found on members cut into elements

Modal, buckling, spectral, harmonic and time-history analyses now cut each straight frame member
into the project's elements per member before they look for modes: 4 unless the project states
1, 2 or 8 (PRO: the Advanced tab or Specifications › Analysis; Basic: the options under Dynamic
and Pcr). Truss bars, cables, members of variable section and curved members are left whole.
The model does not change: the modes, factors and histories come back on its own nodes and
members.

One element per member, as before, has only cubic shapes between its ends. The first mode comes
out right, but higher frequencies and buckling factors come out high, and modes with waves
inside a member are missing. A pinned-pinned column gives 12·EI/L² for π²·EI/L², 22 % too high;
with 4 elements the error is below 0.1 %. In the results corpus the PRO portal frame's third and
fourth buckling factors fall by 41 % and 34 % and its sixth frequency by 18 %; the braced tower's
first buckling factor falls by 18 %, the textbook ratio of member buckling between joints.

Choosing 1 element per member gives the earlier numbers.

Spectral load cases in combinations keep finding their modes on whole members. They ask for
modes until 90 % of the mass moves in each direction they act in, and on cut members much of
the vertical mass sits at nodes inside the beams: a vertical case then needed many more modes on
a larger model, about nine times the time in the spectral case tests.
