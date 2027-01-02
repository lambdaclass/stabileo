### Fixed
#### Slabs whose corners have more than six decimals are calculated (2027-01-02)

A rectangular slab on columns had its corners rounded to the micron when it was meshed. With sides such as 22/3 m, or feet and sixteenths of an inch, its edge no longer fell on the beam under it and the calculation was refused. The mesh now takes the corners as they are drawn. Slabs with up to six decimals keep the mesh they had.
