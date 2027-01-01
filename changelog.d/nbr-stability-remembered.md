### Fixed

#### NBR 8800: what the stability analysis found is not lost on saving or on an edit

The stability analysis of NBR 8800 (4.10) is not saved with the project. A structure it had found without second-order equilibrium, or a member it made fail, could come back verified after saving and opening the project again, on the forces of the ordinary P-Delta. The project now remembers that its steel was checked with that analysis: until it is run again nothing in steel reads as verified, and verifying or correcting the steel sheet runs it. An edit made after the analysis left it behind the same way: the sheet, solved again, read the ordinary P-Delta forces with nothing to say so. Now the steel waits for an analysis of the model as it stands, each round of a correction reads its own, and undoing another step does not take the record away. A project saved before this change does not carry the record: run its stability analysis once.
