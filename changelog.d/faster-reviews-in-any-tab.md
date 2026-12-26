### Changed
#### Reviews are faster, and go on with the tab out of sight (2026-12-26)

Models with members that only pull and rigid links kept their structure from being reused between
combinations, so each one was prepared again several times. It is now prepared once per set of slack
members, and the set each combination ends in is foreseen from the load cases and then checked by the
full solve. The steel sheet asks each distinct check once instead of once per combination. The results
are the same to the last bit: on a 1,405-member shed the solve takes under half the time and the steel
sheet less than half.

A review, a solve, a correction of the profiles, automatic loads, moving loads, bridges, drawings and
exports of tables no longer slow down when the tab is minimised or left for another.
