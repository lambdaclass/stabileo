### BREAKING (results)

#### Loads on members with rigid ends (2027-01-02)

Area loads, loads generated from a code and loads read from SAP2000 or ETABS give their distances between nodes. On a member with rigid ends they were taken as measured from where the member bends: part loads stood further along by the rigid end, a load over the whole member made the analysis refuse the model, and imported ones lost what lies on the rigid ends. Each now stands in its place, and what lies on a rigid end reaches the node with its moment. Files written to SAP2000 and ETABS place them right too. A vehicle written as load cases now runs along beams with offsets, which it could not. Generate code loads again, and import again the models that came from those programs. Loads entered by hand keep their place. [Results change](../docs/results-changes/2027-01-loads-on-rigid-ends.md)
