# Tapered beams on the level reference

A beam whose section changes along it now stands by its own section at each end when the project places it: by the level reference (**Top of the slab** or **Slab mid-plane**), or by the slab's edges. Beams with one section, beams with a height of their own and projects without a level reference keep their results.

## What was wrong

The project's placement read the section at the beam's start and used it for both ends. A beam from 50 to 90 cm deep, with its top meant to be level with the slab, hung 25 cm below it at both ends. At the deep end it should hang 45 cm, so 20 cm of it stood out of the slab. The same happened across, by half the difference in width, with the edges flush.

## What changes

An 8 m frame with 30 × 50 cm columns, 3.5 m high, and a beam from 30 × 50 to 30 × 90 cm, under 30 kN/m:

| Case | Moment at the deep end, kN·m | Moment in the span, kN·m | Axial force of the beam, kN | Top of the column at the deep end, kN·m |
|---|---|---|---|---|
| No slab | 91.2 → 79.3 | 148.7 → 153.3 | −41.7 → −40.4 | 101.6 → 96.1 |
| 15 cm slab, nodes on its top | 103.2 → 117.8 | 138.3 → 131.0 | 74.2 → 117.2 | 88.8 → 71.2 |
| 15 cm slab, nodes on its middle | 105.3 → 118.9 | 136.5 → 129.7 | 70.6 → 113.3 | 88.8 → 71.6 |
| 15 cm slab, nodes on its top, and 60 kN across each frame | 151.7 → 163.7 | 134.1 → 128.4 | 65.3 → 100.8 | 144.1 → 128.4 |

With a slab, the moment at the deep end read 8 to 14 % low and the tension in the beam about a third low. The column at the deep end was on the safe side. Drawing the beam from either end gives the same values.

No example of the gallery has a beam of this kind.

## When a saved model changes

Opening a model moves nothing. The beam moves the next time the model is calculated, within the step that came before, so undoing takes one step as always. Models with such a beam are told to calculate again.
