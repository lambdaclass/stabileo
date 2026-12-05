### Added
#### Bridge mode in PRO: girder, slab and box decks generated from their description and checked to CIRSOC 801/802 (2026-12-04)

A Bridge tool beside Building, under More tools, in seven steps:
- the axis: its plan drawn by vertices as in CAD, each corner rounded by a circular arc, a vertical profile with parabolic curves, and the ground under it, all draggable;
- the spans over abutments and piers: skew, fixed, guided, free or elastomeric bearings, continuity over each pier, pier columns and cap, the piers reaching down to the ground when there is one;
- the deck: precast AASHTO Type II–VI or a custom I under a composite slab, a solid slab, or a single-cell box, drawn to scale with its lanes, either the code's design lanes or lanes fixed where they are striped;
- the strands of precast girders, clicked onto the section, with sheathing and harping;
- or, for slab and box decks, the post-tensioning tendons and their profile;
- the loads and design data;
- the results.

Each step's drawing carries dimensions, which can be turned off, named like the fields they measure and lit while one is edited. A curve tighter than the deck is wide, or a span of precast girders turning more than 12° in plan, is refused.

Every check, the report and the load hints cite the code chosen, CIRSOC 802/801 or AASHTO LRFD 2012. The analysis runs in the solver's Web Workers, so the page keeps drawing while it runs: a 10-span bridge of 8 girders (5511 members) takes about 9 s instead of 35 s.

It is written into the model as ordinary nodes, members, sections, supports and load cases in one undo step; applying again replaces only what it wrote, keeps the nodes members drawn by hand still use, and leaves the bridge out of the project's self-weight rules. The roadway and lanes are drawn on the deck in 3D.

The analysis, of the bridge alone:
- solves the dead loads by construction stage: the girders alone carry their weight and the wet slab, the composite deck the barriers and the wearing surface;
- puts the tendons' pull into the model, so continuous decks get their secondary moments;
- envelopes the design live load, HL-13_AR of CIRSOC 801 or HL-93 of AASHTO LRFD, over influence surfaces of the deck:
  - the truck with variable spacing and the tandem, both directions, with dynamic allowance;
  - the lane load where it adds;
  - lanes placed across the roadway with multiple presence;
  - two trucks for negative moment and interior reactions;
  - the ADTT reduction and pedestrians;
- adds braking and uniform temperature for the bearings' forces and movements.

Pretensioned girders and post-tensioned deck lines are checked to CIRSOC 802, and reinforced concrete slab and box decks for flexure and shear with their bars:
- strand stresses and losses;
- stresses at transfer and in service;
- flexure with strand development, both ways;
- minimum reinforcement;
- shear by Vci/Vcw or with the tendons' vertical component, interface shear between girder and deck, longitudinal reinforcement for shear (also at the inside edge of each simple end's bearing), least stirrups and their largest spacing;
- camber;
- the design load rating factor of AASHTO MBE.

The girder workbench, docked under the model, picks a girder from a map of girders by spans with each one's governing ratio, selects it in the model, draws its checks along the span and exports them to CSV, and the bridge prints to an HTML calculation report.

The engine gains `compute_influence_matrix_3d`, the responses at chosen member ends to a unit load at each of many nodes from one direct factorization, recovering only the members asked for.
