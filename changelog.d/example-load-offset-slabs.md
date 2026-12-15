### Fixed
#### Concrete gallery buildings load with their generated loads (2026-12-01)

- The load generator projects a slab placed on the beams' top as one shell that keeps the slab's offset, as its mesh would, instead of refusing it. Four of the six generator-loaded gallery buildings load again with their loads, self-weight and combinations.
- An example whose loads cannot be generated now leaves the model that was open before it, with the error shown, instead of a drawn model that has no loads, self-weight or combinations.
