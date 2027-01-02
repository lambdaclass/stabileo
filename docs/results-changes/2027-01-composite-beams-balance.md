# Composite beams with the neutral axis in the steel

The positive moment of a composite beam, in the material checks by NBR 8800 Annex L and AISC 360 Chapter I, now comes from forces that balance. Beams whose neutral axis lies in the slab keep their strength.

## What was wrong

With the axis in the steel shape, as with partial interaction or a slab that governs, part of the shape is compressed and the rest pulled. The compressed part was found from the whole area of the shape, root fillets included. The pulled part was then taken from the plates below the axis, without the fillets. The tension fell short of the compression by the force of the fillets, and a couple whose forces do not balance depends on the point moments are taken about. Taken about the underside, it came out high.

The tension is now the whole section less what is compressed. The moment no longer jumps where the axis leaves the slab.

IPE 300 of 250 MPa under 1.5 × 0.08 m of 25 MPa concrete, twelve 19 mm studs to the support, NBR 8800:2024: 240.9 kN·m before, 234.4 kN·m now.

Strength before over strength now, less one, for a degree of interaction between 0.25 and 0.95:

| Shapes | Median | Largest |
|---|---|---|
| IPE | 2.4 % | 4.3 % |
| HEA | 2.8 % | 5.3 % |
| HEB | 2.2 % | 3.7 % |
| HEAA | 3.7 % | 6.2 % |
| W | 0.7 % | 2.8 % |
| IPN | −0.4 % | −0.2 % |

The lower the degree of interaction, the larger the difference. The tabled area of an IPN is smaller than that of its plates, so its strength was slightly low.

## Concrete modulus by NBR 8800

NBR 8800:2024 4.6.3.1 gives Ec = 0.85·Eci. The checks used the factor of NBR 6118, which grows with fck: 0.8625 at 25 MPa and 0.925 at 50 MPa. The modulus is now 1 % lower at 25 MPa and 8 % lower at 50 MPa. It enters the deflection and the elastic stresses of composite beams, the slenderness of composite columns, the deflection of composite deck slabs and, for studs of strong steel in weak concrete, their strength.

## What to do

Run the material checks again in projects with composite beams, and with composite columns under NBR 8800.
