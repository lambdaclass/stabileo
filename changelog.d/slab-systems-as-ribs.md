### BREAKING (results)
#### Joist, waffle, hollow-core and composite slabs are analysed with their ribs (2026-12-02)

A ribbed or one-way slab was analysed as a solid plate of the same stiffness in every direction,
so turning its joists changed nothing in the results. Its plate is now only its topping, and its
ribs are members under it at their real spacing and direction, hung at their depth so that topping
and rib work as a T:

- joists and a composite deck's ribs one way, a waffle's ribs both ways (left out of its drop
  panels), hollow-core planks one way and pinned where they bear;
- the slab's mesh follows the ribs, also for slabs meshed at the first solve;
- the slab still weighs what it really weighs.

The load now goes along the ribs to what they bear on: on a 6 × 4 m panel, joists spanning the
short way send 76 % of the floor to the long beams, and turned the other way, 44 %. The floor
designs read each rib as its T (its moment plus its axial force at its lever), take the most loaded
rib, and leave the system's own weight out of the loads they add it to. Ribs are not designed as
members.
