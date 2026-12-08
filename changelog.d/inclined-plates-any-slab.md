### Fixed
#### A plate typed a stair is listed with the stairs, and a straight stair can be any inclined slab (2026-12-04)

An inclined plate typed a stair or a ramp in Specifications › Surfaces kept a slab's data, so the
Building mode listed it among the slabs as one more slab, counted it as one, and its review
reported its free sides as a slab's. It is now listed in the «Stairs and ramps» step, edited there
with the same card as in Specifications, and deleting it takes the loads of its steps and its live
load with it.

A stair or ramp drawn in the Building mode could only be a stair or a ramp in Specifications. A
straight one, one flight with no landing, now takes any slab as well: ribbed, waffle, hollow-core,
composite and the rest. It becomes one inclined plate over its flight, with its waist as thickness
and its material. A stair that turns or has landings stays a stair or a ramp.
