### Fixed

#### The punching Vu step shows the moment transfer in the stress (2026-11-30)

The punching sheet's Vu step read "Vu = ΔN − q·A (+ γv·Mu)", which adds a moment to a force. It now reads "Vu = ΔN − q·A; vu = Vu/(bo·d) + γv·Mu·c/Jc", the stress the check computes.
