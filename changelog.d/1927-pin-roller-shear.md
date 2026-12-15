### Fixed

#### Include shear flexibility in the local second-order warning

Linear frame results and load combinations now account for the section’s shear area when checking compressed braced and clamped members in 2D and 3D.

The same shear contribution is checked before treating compression in an unbraced member as numerical round-off.

Reopened projects use the original solve stamp and saved member evidence when deciding whether this warning change applies, including notices saved by earlier builds.
