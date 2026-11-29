# Moment balance in the compatibility lesson

The equilibrium note could accept an incorrect reaction couple. On a fixed cantilever, changing only the support couple preserves the two global force sums and every free-joint residual. The worksheet now also takes moments of the external loads and reactions about the first node. It integrates the first moment of distributed loads even when their resultant force is zero.

The worksheet previously compared residual forces and residual moments with a single numerical scale. A large applied couple could mask a residual force, or a large axial force could mask a residual moment. Each residual now uses generalized loads with matching units. Regenerate copied compatibility worksheets to see the moment check for both extensible and inextensible members.

## Fixed-end actions of small loads

Two consecutive 4 m cantilever members with transverse loads ramping from zero to +5 × 10⁻¹⁰ and −5 × 10⁻¹⁰ kN/m have equal and opposite resultants. Their centroids are 4 m apart. The old worksheet reported zero support moment and confirmed equilibrium. The support moment is +4 × 10⁻⁹ kN·m in the lesson’s convention.

The shared fixed-end action calculation recognized a small ramp as uniform and integrated its starting intensity over the entire member. It now integrates the supplied endpoint intensities and interval, and retains each nonzero point force or couple. Rebuild copied worksheets that use fixed-end actions, including the direct stiffness load vector, Cross, slope-deflection, displacement and compatibility lessons. Saved production solver results use their own assembly.

## Support couples under axial load

In the planar compatibility lesson, apply a 10,000 kN axial force along a cantilever and opposing nodal couples of +10 and −9.999995 kN·m. The axial force acts along the line through the support, so moment equilibrium requires a support couple of −0.000005 kN·m. The old worksheet could show zero in the reaction table and omit the couple from the sketch even when it confirmed equilibrium. It compared the moment with a display threshold derived from the axial load. Reaction calculations, tables, sketches and comparisons now scale each quantity in its own units for either axial-deformation option. Regenerate any copied worksheets that combine large forces and small couples.

## Printed steel verification steps

Regenerate a CIRSOC 301 verification report to update its printed equations. The steps now convert products of stress in MPa and area in mm² to kN. The lateral-torsional buckling steps identify the nominal bending resistance as the lesser of the calculated buckling resistance and the plastic moment. The same three-member portal gives identical numerical verification data before and after these changes.

## Section forces and reference comparisons

A frame carrying an axial point load has different section forces on either side of the load. The compatibility worksheet now plots both values at the load position. For distributed axial loads, use the linear analysis force diagram. The worksheet refuses these loads because converting them to end loads loses the distribution along the member.

Regenerate worksheets with opposing couples to see the raw support reaction in the table, sketch and reference comparison. Missing reference data now leave the expected end rows visible with an unavailable value.

## Concentrated couples in the bending diagram

Regenerate planar compatibility worksheets that include a concentrated member couple. The diagram now includes both bending moments at the exact load station. Previously it joined neighboring samples across the jump. Support-couple derivations also retain the operand precision needed to see cancellation.

Worksheet equations and tables now format the mantissa and exponent together. In earlier Italian PR builds, a value immediately below a power of ten could be printed one order of magnitude too large. Regenerate copied worksheets that used scientific notation.

## Reading a printed substitution

Regenerate compatibility worksheets with nearly cancelling support forces or couples. Their substitutions now select operand precision from the entire balance. In a comparison table, an unavailable method or matrix value can no longer hide another row’s discrepancy or certify agreement. CIRSOC 301 reports retain the fractional connection length used for shear lag and the shear area used for nominal resistance. These changes affect the printed calculations. The underlying reactions, resistances and utilizations use the same solver equations.
