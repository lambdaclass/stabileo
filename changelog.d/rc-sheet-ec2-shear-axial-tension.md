### Fixed

#### EC2 wall, column and beam-line shear counts axial tension (2026-11-29)

The Eurocode 2 shear resistance of a wall or column dropped an axial tension before adding k1·σcp to VRd,c, so a member in tension and shear was credited the concrete resistance it has without axial force and could pass. The wall's horizontal shear steel was also sized against VRd,c with no axial force at all, and the beam-line cut-off check ignored the axial force it is given. Every EC2 shear check now takes σcp = NEd/Ac with its sign, per combination, and the wall sizes its shear steel from the combination that needs most.
