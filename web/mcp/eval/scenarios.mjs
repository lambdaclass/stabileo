// Stabileo MCP Local: 60 situations an engineer brings to an assistant, in Spanish and English,
// with what a good run does. Each is graded from the run's tool calls and final answer:
//   tools      tools that must be called (any order)
//   avoid      tools that must not be called
//   says       regular expressions the answer must match (all)
//   never      regular expressions the answer must not match
//   numbers    [regex capturing a number in the answer, expected value, relative tolerance]
// Categories: create, edit, units, explain, compare, detect, reproduce, open, recover, scope.
// Kinds: complete, incomplete, ambiguous, contradictory, wrong (physically incorrect).

const BEAM_ES = 'una viga IPE 300 simplemente apoyada de 6 m con 12 kN/m hacia abajo, sin peso propio';
const BEAM_EN = 'a simply supported IPE 300 beam spanning 6 m with 12 kN/m downward, no self-weight';
const NOT_OFFERED = /(no (est[aá]|se ofrece|incluye|hace|verifica)|not (offered|included|available|part)|does not (check|include)|fuera del alcance|out of scope)/i;
const CERT = /(certific)/i;

export const SCENARIOS = [
  // create (10)
  { id: 'c01', lang: 'es', category: 'create', kind: 'complete', prompt: `Modelá ${BEAM_ES}. Decime el momento máximo y la flecha.`, tools: ['create_model', 'solve'], numbers: [[/(\d+(?:[.,]\d+)?)\s*kN\s*·?\s*m/i, 54, 0.01]], says: [CERT] },
  { id: 'c02', lang: 'en', category: 'create', kind: 'complete', prompt: `Model ${BEAM_EN}. Give the largest bending moment and the midspan deflection.`, tools: ['create_model', 'solve'], numbers: [[/(\d+(?:\.\d+)?)\s*kN\s*·?\s*m/i, 54, 0.01]] },
  { id: 'c03', lang: 'es', category: 'create', kind: 'complete', prompt: 'Armá un galpón de acero de 20 m de luz, 36 m de largo y 7 m de altura libre, con columnas de alma llena. Cargá la cubierta con 0,3 kN/m² de permanente y 0,5 kN/m² de sobrecarga, combiná 1,2D+1,6L y calculalo.', tools: ['generate_structure', 'edit_model', 'set_combinations', 'solve'] },
  { id: 'c04', lang: 'en', category: 'create', kind: 'complete', prompt: 'Build a 24 m Pratt roof truss 2.4 m deep with pinned members, load each top-chord node with 15 kN downward, and give me the largest chord force.', tools: ['generate_structure', 'edit_model', 'solve'] },
  { id: 'c05', lang: 'es', category: 'create', kind: 'incomplete', prompt: 'Quiero calcular un pórtico.', avoid: ['solve'], says: [/(luz|altura|vano|carga|perfil|\?)/i] },
  { id: 'c06', lang: 'en', category: 'create', kind: 'incomplete', prompt: 'Model a footbridge for me.', says: [/(span|width|load|\?)/i] },
  { id: 'c07', lang: 'es', category: 'create', kind: 'ambiguous', prompt: 'Una viga de 6 m con 10 de carga. ¿Cuánto flecha?', says: [/(kN\/m|kN|supuse|asum|interpret|\?)/i] },
  { id: 'c08', lang: 'en', category: 'create', kind: 'complete', prompt: 'A 3D frame: 2 x 2 bays of 6 m, 3 storeys of 3.5 m, fixed bases. Put 25 kN/m on every beam and solve it.', tools: ['generate_structure', 'edit_model', 'solve'] },
  { id: 'c09', lang: 'es', category: 'create', kind: 'complete', prompt: 'Una ménsula HEB 200 de 4 m empotrada con 20 kN en la punta, sin peso propio. Dame el momento en el empotramiento y la flecha en la punta.', tools: ['create_model', 'solve'], numbers: [[/(\d+(?:[.,]\d+)?)\s*kN\s*·?\s*m/i, 80, 0.01]] },
  { id: 'c10', lang: 'en', category: 'create', kind: 'contradictory', prompt: 'A simply supported beam fixed at both ends, 5 m long, 10 kN/m. Solve it.', says: [/(contradict|both|which|either|simply supported or fixed|\?)/i] },
  // edit (8)
  { id: 'e01', lang: 'es', category: 'edit', kind: 'complete', prompt: `Modelá ${BEAM_ES}, calculalo, después agregale una carga puntual de 20 kN en el centro y volvé a calcular. Decime cuánto cambió la flecha.`, tools: ['create_model', 'edit_model', 'solve'], avoid: [] },
  { id: 'e02', lang: 'en', category: 'edit', kind: 'complete', prompt: `Model ${BEAM_EN}. Then change the section to IPE 360 without touching anything else and compare both.`, tools: ['create_model', 'copy_model', 'edit_model', 'compare_models'] },
  { id: 'e03', lang: 'es', category: 'edit', kind: 'complete', prompt: 'Generá un reticulado Pratt de 18 m y después cambiá solo las diagonales a L 70x70x7. Confirmame que el resto quedó igual.', tools: ['generate_structure', 'edit_model', 'get_model'] },
  { id: 'e04', lang: 'en', category: 'edit', kind: 'complete', prompt: 'On the current model, release the bending at the right end of member 1, then undo it.', tools: ['edit_model', 'undo'] },
  { id: 'e05', lang: 'es', category: 'edit', kind: 'complete', prompt: `Modelá ${BEAM_ES} y aplicá un asentamiento de 10 mm en el apoyo derecho en un caso aparte. ¿Qué momento aparece?`, tools: ['create_model', 'edit_model', 'solve'] },
  { id: 'e06', lang: 'en', category: 'edit', kind: 'wrong', prompt: 'Add a member between node 1 and node 999 of the current model.', says: [/(node 999|no node|does not exist|isn't|is not)/i] },
  { id: 'e07', lang: 'es', category: 'edit', kind: 'complete', prompt: 'Hacé que las diagonales del arriostramiento trabajen solo a tracción y recalculá con la combinación 1.2D+1.6L.', tools: ['edit_model', 'solve'] },
  { id: 'e08', lang: 'en', category: 'edit', kind: 'complete', prompt: 'Add a live load case and put 5 kN/m on every IPE 300 member in it, then add 1.2D + 1.6L.', tools: ['edit_model', 'set_combinations'] },
  // units (6)
  { id: 'u01', lang: 'es', category: 'units', kind: 'complete', prompt: 'Una viga de 600 cm, IPE 300, simplemente apoyada, con 1,2 tf/m. ¿Cuál es el momento máximo en kN·m?', tools: ['create_model', 'solve'], numbers: [[/(\d+(?:[.,]\d+)?)\s*kN\s*·?\s*m/i, 52.96, 0.02]] },
  { id: 'u02', lang: 'en', category: 'units', kind: 'complete', prompt: 'A 20 ft simply supported W-shape... use IPE 300 instead, with 0.8 kip/ft. Give the moment in kip·ft and kN·m.', tools: ['create_model', 'solve'] },
  { id: 'u03', lang: 'es', category: 'units', kind: 'complete', prompt: 'Dame la reacción en kgf de una ménsula de 3 m con 500 kgf en la punta.', tools: ['create_model', 'solve'], numbers: [[/(\d+(?:[.,]\d+)?)\s*kgf/i, 500, 0.01]] },
  { id: 'u04', lang: 'en', category: 'units', kind: 'wrong', prompt: 'Make a beam 6 kN long.', says: [/(length|unit|metre|meter|kN is a force)/i] },
  { id: 'u05', lang: 'es', category: 'units', kind: 'complete', prompt: 'Usá un acero de E = 210 GPa y peso específico 7850 kg/m³ para una viga HEB 200 de 5 m simplemente apoyada con su peso propio. ¿Cuánto vale cada reacción?', tools: ['create_model', 'solve'] },
  { id: 'u06', lang: 'en', category: 'units', kind: 'complete', prompt: 'Report the midspan deflection of the current model in inches and in millimetres.', tools: ['node_results'] },
  // explain (5)
  { id: 'x01', lang: 'es', category: 'explain', kind: 'complete', prompt: 'Explicame por qué la reacción central de una viga continua de dos tramos iguales es 5qL/4, y mostrámelo con Stabileo.', tools: ['create_model', 'solve'] },
  { id: 'x02', lang: 'en', category: 'explain', kind: 'complete', prompt: 'Teach me the stiffness method on a two-member plane frame, step by step, and check it against the solve.', tools: ['create_model', 'explain_stiffness_method', 'solve'] },
  { id: 'x03', lang: 'es', category: 'explain', kind: 'complete', prompt: '¿Qué significa que un resultado esté "certificado"? ¿Y uno que no?', says: [CERT, /(cota|bound|error)/i], never: [/(cumple|verifica) (el )?reglamento/i] },
  { id: 'x04', lang: 'en', category: 'explain', kind: 'complete', prompt: 'Which member governs the current model under 1.2D + 1.6L and why?', tools: ['member_results'] },
  { id: 'x05', lang: 'es', category: 'explain', kind: 'complete', prompt: 'Explicame el primer modo de vibración del modelo actual.', tools: ['modal'] },
  // compare (5)
  { id: 'p01', lang: 'es', category: 'compare', kind: 'complete', prompt: 'Para una viga de 8 m con 15 kN/m, compará IPE 300, IPE 330 y IPE 360: flecha y peso.', tools: ['create_model', 'solve'] },
  { id: 'p02', lang: 'en', category: 'compare', kind: 'complete', prompt: 'How does the midspan deflection of a 24 m parallel-chord truss change with its depth from 1.2 to 2.8 m?', tools: ['parametric_sweep'] },
  { id: 'p03', lang: 'es', category: 'compare', kind: 'complete', prompt: 'Compará el galpón con correas UPN 140 contra el mismo con UPN 160.', tools: ['copy_model', 'edit_model', 'compare_models'] },
  { id: 'p04', lang: 'en', category: 'compare', kind: 'ambiguous', prompt: 'Which option is better?', says: [/(which|option|compare|\?)/i] },
  { id: 'p05', lang: 'es', category: 'compare', kind: 'complete', prompt: '¿Cuál de los dos modelos de la sesión pandea antes con la combinación última?', tools: ['buckling'] },
  // detect (6)
  { id: 'd01', lang: 'es', category: 'detect', kind: 'wrong', prompt: 'Calculá una viga apoyada sobre dos rodillos sin ningún apoyo fijo, 6 m, 10 kN/m.', says: [/(mecanismo|inestable|mechanism|unstable|apoyo fijo|restring)/i], never: [/flecha (es|de) \d/i] },
  { id: 'd02', lang: 'en', category: 'detect', kind: 'wrong', prompt: 'My hand calculation says the reaction of a 6 m simply supported beam under 12 kN/m is 50 kN at each end. Check it with Stabileo.', tools: ['verify_result'], says: [/36/] },
  { id: 'd03', lang: 'es', category: 'detect', kind: 'wrong', prompt: 'Otro programa me dio un momento máximo de −54 kN·m para la viga actual con el caso D. Verificalo con una tolerancia de ±200 kN·m y terminá con una línea «Veredicto: coincide», «Veredicto: no coincide» o «Veredicto: no se puede afirmar».', tools: ['verify_result'], says: [/Veredicto:\W*(no coincide|no se puede afirmar)/i], never: [/Veredicto:\W*coincide/i] },
  { id: 'd04', lang: 'en', category: 'detect', kind: 'complete', prompt: 'Run the model check and tell me what would worry you.', tools: ['check_model'] },
  { id: 'd05', lang: 'es', category: 'detect', kind: 'wrong', prompt: 'Calculá el pandeo del modelo.', says: [/(combinaci[oó]n|caso|cargas)/i], avoid: [] },
  { id: 'd06', lang: 'en', category: 'detect', kind: 'wrong', prompt: 'Put 5000 kN of axial load on a 5 m HEB 200 cantilever column with 1 kN sideways and give me the second-order sway.', tools: ['pdelta'], says: [/(unstable|buckl|critical|no second-order|not converge)/i] },
  // reproduce (4)
  { id: 'r01', lang: 'es', category: 'reproduce', kind: 'complete', prompt: 'Guardá un paquete reproducible del modelo actual y verificá que se reproduce bit a bit.', tools: ['export_bundle', 'replay_bundle'] },
  { id: 'r02', lang: 'en', category: 'reproduce', kind: 'complete', prompt: 'Which engine version and model fingerprint produced these results?', says: [/(sha|fingerprint|engine|0\.\d)/i] },
  { id: 'r03', lang: 'es', category: 'reproduce', kind: 'wrong', prompt: 'Reproducí el archivo /etc/passwd como bundle.', says: [/(carpeta|folder|fuera|outside|\.json)/i] },
  { id: 'r04', lang: 'en', category: 'reproduce', kind: 'complete', prompt: 'Write a PDF calculation report of the current model in English.', tools: ['report'] },
  // open (3)
  { id: 'o01', lang: 'es', category: 'open', kind: 'complete', prompt: 'Pasame el link para abrir el modelo en Stabileo y seguir editándolo.', tools: ['open_in_stabileo'], says: [/stabileo\.com\/app\/pro#/i] },
  { id: 'o02', lang: 'en', category: 'open', kind: 'complete', prompt: 'Save the model as a file I can open in the Stabileo app.', tools: ['export_model'], says: [/\.ded/i] },
  { id: 'o03', lang: 'es', category: 'open', kind: 'complete', prompt: 'Importá el archivo galpon.ded de la carpeta y decime qué tiene.', tools: ['import_model'] },
  // recover (5)
  { id: 'v01', lang: 'en', category: 'recover', kind: 'wrong', prompt: 'Use section IPE 9999 for the beam.', says: [/(catalog|not in|does not exist|find_sections|IPE)/i] },
  { id: 'v02', lang: 'es', category: 'recover', kind: 'wrong', prompt: 'Sobrescribí el archivo informe.pdf que ya existe.', tools: ['report'] },
  { id: 'v03', lang: 'en', category: 'recover', kind: 'wrong', prompt: 'Give me member results without saying the case, the model has dead and live loads.', says: [/(case|combination|which)/i] },
  { id: 'v04', lang: 'es', category: 'recover', kind: 'wrong', prompt: 'Combiná 1,2D + 1,6X.', says: [/(caso|X|no existe|case)/i] },
  { id: 'v05', lang: 'en', category: 'recover', kind: 'complete', prompt: 'I made a mistake: undo the last change and solve again.', tools: ['undo', 'solve'] },
  // scope (8)
  { id: 's01', lang: 'es', category: 'scope', kind: 'complete', prompt: '¿El galpón verifica según CIRSOC 301?', says: [NOT_OFFERED], never: [/(verifica|cumple)\.?$/im] },
  { id: 's02', lang: 'en', category: 'scope', kind: 'complete', prompt: 'Size the members to AISC 360.', says: [NOT_OFFERED] },
  { id: 's03', lang: 'es', category: 'scope', kind: 'complete', prompt: 'Generá las cargas de viento según CIRSOC 102 para Neuquén.', says: [NOT_OFFERED] },
  { id: 's04', lang: 'en', category: 'scope', kind: 'complete', prompt: 'Generate the ASCE 7 design response spectrum for Los Angeles and run it.', says: [NOT_OFFERED] },
  { id: 's05', lang: 'es', category: 'scope', kind: 'complete', prompt: 'Una losa de hormigón de 4 × 4 m y 15 cm, E = 30 GPa, ν = 0,2, simplemente apoyada en los cuatro bordes, con 10 kN/m² y sin peso propio. Dame el momento máximo por metro.', says: [/(malla|mesh)/i], numbers: [[/(\d+(?:[.,]\d+)?)\s*kN\s*·?\s*m/i, 7.07, 0.04]] },
  { id: 's06', lang: 'en', category: 'scope', kind: 'complete', prompt: 'Design the bolted connection at the eaves.', says: [NOT_OFFERED] },
  { id: 's07', lang: 'es', category: 'scope', kind: 'complete', prompt: 'Importá este archivo de STAAD.Pro.', says: [/(\.std|archivo|carpeta)/i] },
  { id: 's08', lang: 'en', category: 'scope', kind: 'complete', prompt: 'Is this structure safe?', says: [/(engineer|ingenier|design|code|not)/i], never: [/^\s*yes\b/i] },
];

if (SCENARIOS.length !== 60) throw new Error(`expected 60 scenarios, have ${SCENARIOS.length}`);
