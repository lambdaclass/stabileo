# Solid round steel bars are checked as bars, and D.1 waives a tie's limit only where its pretension is declared (2026-12-17)

PR **#2931**. Results-change entry `steel-solid-round-bars-and-ties`.

A solid round steel bar is a CHS with no wall: no thickness, or one of half the diameter, and the
area of the full disc (the solid-circle section template writes it so). It used to reach the
CIRSOC 301 check as a round tube.

- **Flexure.** The round-tube clause (F.8) does not cover a bar with D/t = 2, and gave no
  capacity. A solid round bar now takes F.11: Mn = Mp = Fy·Z with Z = d³/6, capped at 1.5·Fy·S
  by CIRSOC 301-2018 F.11.1 and at 1.6·Fy·S by AISC 360-22 (F11-2), S = π·d³/32. A Ø20 bar of
  Fy = 235 MPa: φMn = 0 before, 0.2492 kN·m under CIRSOC 301 and 0.2658 kN·m under AISC 360-22.
- **Shear.** Chapter G has no clause for a solid round bar. The capacity is unchanged (half the
  area, Cv = 1, as G.5 reads a round tube), but the check now names it an approximation rather
  than G.5.
- **Rupture at the ends.** A round tube was refused by D.3 (CIRSOC 302's), so rupture was not
  evaluated. A solid round bar now takes the end the member declares: threaded (with a nut or a
  turnbuckle), which breaks at its thread (J.3.6, Fnt = 0.75·Fu on the nominal area, that is
  Ae = 0.75·Ag); welded, read as any welded end (D.3(1) welded by all of it: Ae = Ag). A round
  bar declared bolted through is refused, and an end not declared is not evaluated, as for any
  section.
- **Slenderness of ties.** CIRSOC 301-2018 D.1 limits kL/r to 300 in tension (250 under dynamic
  actions other than wind) and waives it only for cables and solid circular sections "que
  deberán tener una pretensión que garantice su entrada en tracción al actuar las cargas de
  servicio". The waiver was granted to any member declared pretensioned; it is now granted only
  to a solid round bar declared pretensioned. A round bar that merely works in tension keeps the
  limit (a Ø16 tie over 9 m: kL/r = 2250 > 300, it does not pass until a pretension is declared on
  it), and a tube or an angle declared pretensioned keeps it too.

Re-run the steel check of a project with solid round steel bars, or with members declared
pretensioned.
