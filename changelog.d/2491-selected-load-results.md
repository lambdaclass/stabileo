### Fixed

#### Keep the selected load state through diagram and Explore updates

Plane diagrams show the applied loads for their selected case or combination. Spatial named envelopes retain their contributors after a live solve. Explore reads planar envelope curves and withholds member peaks when a member is missing. Thermal fixture replay preserves an omitted expansion coefficient when the supplied default declares one. (#2491)
