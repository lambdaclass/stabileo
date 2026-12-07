### Fixed

#### Slab corners on thin supports no longer get redundant corner bars

At an exterior corner of a two-way slab held by a wall or beam narrower than the cover, the corner reinforcement check (CIRSOC 201-2025 §8.7.3.1) read the steel inside the edge cover, where no bar can lie, found none, and added corner bars over the bars already there. It now reads from where the bars end, so a mesh that already carries the panel's largest bottom steel through the corner is accepted as the corner reinforcement, and the plan has no extra packages.
