### Fixed

#### The concrete deflection check no longer re-sums the whole frame for each beam (2026-12-04)

Reading a concrete beam's added deflection summed the service load results of every member of the frame once per beam, so the check grew with the square of the model's size: on the 408-member example frame, the document, the calculation report, the IFC export and the design workbook each took about four times as long as before. Each beam's sum now covers only its own span; every deflection and verdict is unchanged.
