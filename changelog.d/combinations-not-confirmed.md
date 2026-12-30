### Fixed
#### PRO says when the design does not stand on the project code's combinations (2026-12-29)

A new project opens with four general combinations, the same in every country. With wind or an earthquake loaded afterwards, or under a code that factors gravity more, the design could read «verifies» on combinations that fall short of the project's code. A project with no combination for strength designed every load at factor 1 and said the same.

PRO now compares the active combinations with the ones the project's code asks for over the loads there are, and says what is missing. It also says when there is nothing to compare with (the code has no combinations here, or they could not be generated), when no combination for strength is active, and when wind was typed by hand under combinations that take it at 1.0, as CIRSOC 101-2025 and ASCE 7-22 do: a pressure worked out at service level falls short there, so its level has to be confirmed. Under codes that multiply the wind by a factor of their own a note says so and nothing is held. Until that is settled no sheet, workbook, CSV, drawing, report, review or assistant answer says an element verifies; what fails is still said. A button writes the code's combinations, as one undo step.

A load that arrives after the code's combinations are written is held too. A new case that no active combination takes brings the notice back, and the button adds only the combinations that take it. A case whose type changes is compared again, and a load the code has no combination for is named. Options chosen in the generator are not reported as missing.

No result changes and no saved project is altered. Combinations written, renamed or edited by the user are kept and are not reported. Re-check projects with wind, an earthquake, or a code other than CIRSOC, ACI or ASCE 7 whose combinations were the starting ones.
