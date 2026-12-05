### Fixed

#### The reinforcement sheets stay open, marked out of date, after an edit made in them (2026-12-01)

Choosing a column's fixed point in the sheets moves the column, which clears the analysis results. The sheets read the missing results as another project opened and dropped every row, so the workspace went back to "Solve the model to see the sheets." The rows now stay, marked out of date, and "Design again" solves and designs again when there are no results. Opening another project or clearing the model still lets them go, and the drawings and the workbook still refuse rows that are out of date.
