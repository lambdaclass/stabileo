### Added

#### Participating mass and response-spectrum cases with diaphragms and node links (2027-01-02)

In a PRO model with diaphragms, rigid links or any other node link, **Modal** now gives the participating mass of each mode and can ask for modes up to 90 % of the mass, and the response-spectrum load cases are worked out. Both were refused: the engine used to inflate the participation of tied nodes, which it stopped doing in September, and the app went on withholding them. Each mode is solved on the tied structure under its own inertia forces, so the reactions carry what reaches a support through a link. Frequencies and shapes do not change, nor does any result of a model without node links.

The engine's 3D modal result has a new field on each mode of a tied model, `inertia`: the nodal forces ω²·M·φ.
