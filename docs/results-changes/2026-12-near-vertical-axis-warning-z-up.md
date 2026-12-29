# Measure the near-vertical member notice against global Z (2026-12-10)

A 3D frame member without an orientation vector takes its local axes from global Z, the vertical: its local z is Z projected perpendicular to the member. A member within about 2.56° of vertical (|cos| > 0.999 against Z) takes global X instead. A member tilted near that switch has local axes that a small change of tilt turns by 90°, and the pre-solve check warns about it.

That check still measured against global Y, the vertical of the convention the engine used before. Every horizontal member along Y raised the notice. Members tilted near the real switch, about Z, raised none. The 3D examples carried dozens of such notices: 45 on each building example and 161 on the industrial shed.

The check now measures against Z. It warns when 0.995 < |cos| < 0.9999 against Z, the tilts of about 0.8° to 5.7° on either side of the switch. A plumb column is not warned about: it takes global X on every side of the switch.

Only the notices change. Displacements, forces and every other result are the same. Models with members tilted near vertical and no orientation vector now get the notice they should have had.
