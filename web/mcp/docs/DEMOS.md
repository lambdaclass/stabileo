# Ten demonstrations (0.3.0-beta.2)

Each starts with the engineer's first message and ends with the model open in Stabileo. The tool calls are those in `mcp/demos/demos.mjs`; `node mcp/demos/run.mjs` plays them against an installed server and checks the numbers. Result of the run for beta.2: 10 of 10, each in under a second.

## simply-supported

- **Español:** Modelá una viga IPE 300 simplemente apoyada de 6 m con 12 kN/m, sin peso propio. ¿Momento máximo y flecha? Después pasame el link para abrirla en Stabileo.
- **English:** Model a simply supported IPE 300 beam of 6 m with 12 kN/m, no self-weight. Largest moment and deflection? Then give me the link to open it in Stabileo.
- **Calls:** create_model → solve → member_results → node_results → open_in_stabileo

## cantilever

- **Español:** Una ménsula HEB 200 de 4 m empotrada con 20 kN en la punta. Momento en el empotramiento, flecha en la punta, y el link.
- **English:** A 4 m HEB 200 cantilever with 20 kN at the tip. Moment at the support, tip deflection, and the link.
- **Calls:** create_model → solve → node_results → open_in_stabileo

## continuous

- **Español:** Viga continua IPE 300 de dos tramos de 5 m con 20 kN/m. Momento sobre el apoyo central y reacciones.
- **English:** A two-span continuous IPE 300 beam, spans of 5 m, 20 kN/m. Moment over the middle support and reactions.
- **Calls:** generate_structure → edit_model → solve → node_results → open_in_stabileo

## portal

- **Español:** Un pórtico de 6 m de luz y 4 m de altura, columnas HEB 200 empotradas y viga IPE 300, con 15 kN/m en la viga y 10 kN horizontales arriba. Combiná 1,2D + 1,6L con la horizontal como L.
- **English:** A portal 6 m wide and 4 m high, fixed HEB 200 columns and an IPE 300 beam, 15 kN/m on the beam and 10 kN sideways at the top. Combine 1.2D + 1.6L with the sideways load as L.
- **Calls:** create_model → set_combinations → solve → open_in_stabileo

## truss

- **Español:** Un reticulado Pratt de 18 m y 2 m de altura con barras articuladas, 10 kN en cada nudo inferior interior. Esfuerzo en el cordón inferior al centro.
- **English:** An 18 m Pratt truss, 2 m deep, pin-jointed, 10 kN at each inner bottom node. Force in the bottom chord at midspan.
- **Calls:** generate_structure → get_model → (then) ... → open_in_stabileo

## shed

- **Español:** Galpón de 20 m de luz, 30 m de largo y 7 m de altura, columnas de alma llena, 0,3 kN/m² de permanente y 0,5 de sobrecarga en la cubierta, correas cada 1,5 m. Combiná 1,2D + 1,6L, calculalo y mostrame los axiles.
- **English:** A shed 20 m wide, 30 m long and 7 m high, solid columns, 0.3 kN/m² dead and 0.5 live on the roof, purlins every 1.5 m. Combine 1.2D + 1.6L, solve it and show me the axial forces.
- **Calls:** generate_structure → (then) ... → open_in_stabileo

## compare-sections

- **Español:** Para una viga de 8 m simplemente apoyada con 15 kN/m, compará IPE 300 e IPE 360: flecha y peso.
- **English:** For an 8 m simply supported beam with 15 kN/m, compare IPE 300 and IPE 360: deflection and weight.
- **Calls:** create_model → copy_model → edit_model → compare_models → open_in_stabileo

## hand-check

- **Español:** A mano me dio 36 kN de reacción y 54 kN·m de momento para la viga de 6 m con 12 kN/m. ¿Coincide con Stabileo?
- **English:** By hand I got 36 kN of reaction and 54 kN·m of moment for the 6 m beam with 12 kN/m. Does Stabileo agree?
- **Calls:** create_model → set_combinations → solve → verify_result → open_in_stabileo

## modal

- **Español:** Frecuencia propia vertical de una viga IPE 300 simplemente apoyada de 8 m con solo su peso.
- **English:** First vertical natural frequency of an 8 m simply supported IPE 300 beam carrying only its own weight.
- **Calls:** create_model → modal → open_in_stabileo

## buckling

- **Español:** Una columna HEB 200 de 5 m articulada en ambos extremos con 300 kN. ¿Cuál es su factor de pandeo y qué limitaciones tiene ese número?
- **English:** A 5 m HEB 200 column pinned at both ends with 300 kN. What is its buckling factor, and what are the limits of that number?
- **Calls:** create_model → buckling → open_in_stabileo

## Readability audit (what someone who does not program sees)

| Area | Before (beta.1) | Now (beta.2) |
|---|---|---|
| Axes | No axes in the 3D view | X, Y and Z arrows with letters at the model's lowest corner, Z up |
| Member and node names | Only by clicking a member | "Ids" shows member numbers and node names (n1, n2…) for models of up to 300 members; above that, clicking a member identifies it |
| Deformed shape | "max 61.6 mm" | "max 61.6 mm · exagerada ×31.6", so the drawing is not read as true scale |
| Buckling | "Modo 1 · λ = 0.383" | Adds the combination, whether the first factor is certified, and "λ < 1: pandea con estas cargas" |
| A result that did not converge | Shown like any other | ⚠ in the case list and "sin equilibrio" in the legend |
| Units | Axial and moment legends in kN and kN·m | Same, plus mm and the exaggeration for the deformed shape; reports state units in every column |
| Error messages | Plain sentences naming what to do | Same; they name tools (`set_combinations`) because the assistant reads them and turns them into the next step, the engineer reads the assistant's sentence |

Known limits: labels crowd on dense models (the reason for the 300-member cut); the viewer's language follows the browser or host locale (es, en, pt).
