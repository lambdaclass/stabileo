### Performance
#### PRO's nodes, members and loads tables draw a long list as it is read (2026-12-11)

A building whose slabs are meshed has thousands of nodes, and the nodes table drew a row of inputs for each one: 8,415 rows on the 7-storey example, which kept the browser about six seconds laying them out during the analysis. A table of more than 300 rows now draws a stretch of them and adds a batch when the reader scrolls to either end; a node, member or load selected in the model is drawn with the rows around it. The loads tables do the same over their rows taken together, 14,532 on that example. Tables of up to 300 rows are drawn whole, as before. A row not yet drawn is not found by the browser's page search.
