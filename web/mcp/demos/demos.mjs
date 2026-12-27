// Ten first experiences, from the engineer's first message to the editable model in Stabileo. Each
// has the message in Spanish and English, the tool calls a good assistant makes, and the numbers the
// answer must show. run.mjs plays the calls against an installed server and checks the numbers, so
// every demo is known to work before anyone records it.
const STEEL = { id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5, fy: 250 };
const ROLLER = { tx: false, ty: true, tz: true, rx: true, ry: false, rz: false };
const line = (L, n, section) => ({
  nodes: Array.from({ length: n + 1 }, (_, i) => ({ id: i + 1, x: (L * i) / n, y: 0, z: 0 })),
  elements: Array.from({ length: n }, (_, i) => ({ id: i + 1, type: 'frame', nodeI: i + 1, nodeJ: i + 2, sectionId: 1, materialId: 1 })),
  materials: [STEEL], sections: [{ id: 1, name: section }],
});
const udl = (members, q) => members.map((elementId) => ({ type: 'distributed3d', data: { elementId, qZI: q, qZJ: q, frame: 'global', caseId: 1 } }));

export const DEMOS = [
  {
    id: 'simply-supported',
    es: 'Modelá una viga IPE 300 simplemente apoyada de 6 m con 12 kN/m, sin peso propio. ¿Momento máximo y flecha? Después pasame el link para abrirla en Stabileo.',
    en: 'Model a simply supported IPE 300 beam of 6 m with 12 kN/m, no self-weight. Largest moment and deflection? Then give me the link to open it in Stabileo.',
    calls: [
      ['create_model', { ...line(6, 2, 'IPE 300'), name: 'Viga 6 m', supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 3, type: 'custom3d', dofRestraints: ROLLER }], loads: udl([1, 2], -12) }],
      ['solve', { self_weight: false }],
      ['member_results', { members: [1, 2], case: 1 }],
      ['node_results', { nodes: [2], case: 1 }],
    ],
    check: (r) => ({ 'M max [kN·m]': [Math.max(...r.member_results.result.members.map((m) => m.extremes.My_kNm.max)), 54], 'flecha [mm]': [-r.node_results.result.displacements[0].uz_mm, 12.12] }),
  },
  {
    id: 'cantilever',
    es: 'Una ménsula HEB 200 de 4 m empotrada con 20 kN en la punta. Momento en el empotramiento, flecha en la punta, y el link.',
    en: 'A 4 m HEB 200 cantilever with 20 kN at the tip. Moment at the support, tip deflection, and the link.',
    calls: [
      ['create_model', { ...line(4, 1, 'HEB 200'), name: 'Ménsula 4 m', supports: [{ nodeId: 1, type: 'fixed3d' }], loads: [{ type: 'nodal3d', data: { nodeId: 2, fz: -20, caseId: 1 } }] }],
      ['solve', { self_weight: false }],
      ['node_results', { nodes: [1, 2], case: 1 }],
    ],
    check: (r) => ({ 'M empotramiento [kN·m]': [Math.abs(r.node_results.result.reactions[0].my_kNm), 80], 'flecha [mm]': [-r.node_results.result.displacements.find((d) => d.node === 2).uz_mm, 37.45] }),
  },
  {
    id: 'continuous',
    es: 'Viga continua IPE 300 de dos tramos de 5 m con 20 kN/m. Momento sobre el apoyo central y reacciones.',
    en: 'A two-span continuous IPE 300 beam, spans of 5 m, 20 kN/m. Moment over the middle support and reactions.',
    calls: [
      ['generate_structure', { kind: 'continuousBeam', params: { spans: '5; 5' }, profiles: { beam: 'IPE 300' }, name: 'Viga continua' }],
      ['edit_model', { add_member_loads: [{ section: 2, qz: -20, case: 'D' }] }],
      ['solve', { self_weight: false }],
      ['node_results', { supported: true, case: 'D' }],
    ],
    check: (r) => ({ 'reacción central [kN]': [Math.max(...r.node_results.result.reactions.map((x) => x.fz_kN)), 125] }),
  },
  {
    id: 'portal',
    es: 'Un pórtico de 6 m de luz y 4 m de altura, columnas HEB 200 empotradas y viga IPE 300, con 15 kN/m en la viga y 10 kN horizontales arriba. Combiná 1,2D + 1,6L con la horizontal como L.',
    en: 'A portal 6 m wide and 4 m high, fixed HEB 200 columns and an IPE 300 beam, 15 kN/m on the beam and 10 kN sideways at the top. Combine 1.2D + 1.6L with the sideways load as L.',
    calls: [
      ['create_model', {
        name: 'Pórtico', materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }, { id: 2, name: 'IPE 300' }],
        nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 4 }, { id: 3, x: 6, y: 0, z: 4 }, { id: 4, x: 6, y: 0, z: 0 }],
        elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, sectionId: 2, materialId: 1 }, { id: 3, type: 'frame', nodeI: 3, nodeJ: 4, sectionId: 1, materialId: 1 }],
        supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: 4, type: 'fixed3d' }],
        load_cases: [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }],
        loads: [{ type: 'distributed3d', data: { elementId: 2, qZI: -15, qZJ: -15, caseId: 1 } }, { type: 'nodal3d', data: { nodeId: 2, fx: 10, caseId: 2 } }],
      }],
      ['set_combinations', { combinations: [{ name: '1.2D + 1.6L', factors: { Dead: 1.2, Live: 1.6 } }] }],
      ['solve', { self_weight: false }],
    ],
    check: (r) => ({ 'reacción vertical [kN]': [r.solve.combinations[0].reactions_sum_kN.fz, 1.2 * 90], 'certificado': [r.solve.combinations[0].verification.status === 'certified' ? 1 : 0, 1] }),
  },
  {
    id: 'truss',
    es: 'Un reticulado Pratt de 18 m y 2 m de altura con barras articuladas, 10 kN en cada nudo inferior interior. Esfuerzo en el cordón inferior al centro.',
    en: 'An 18 m Pratt truss, 2 m deep, pin-jointed, 10 kN at each inner bottom node. Force in the bottom chord at midspan.',
    calls: [
      ['generate_structure', { kind: 'truss', params: { kind: 'parallelChord', spanM: 18, depthM: 2, riseM: 0, panelsPerHalf: 3, chordContinuity: 'truss', webContinuity: 'truss' }, name: 'Reticulado 18 m' }],
      ['get_model', { part: 'nodes' }],
    ],
    then: (r) => [['edit_model', { add_nodal_loads: r.get_model.entries.filter((n) => Math.abs(n[1]?.z ?? n.z ?? 0) < 1e-9 && (n[1]?.x ?? n.x) > 0.1 && (n[1]?.x ?? n.x) < 17.9).map((n) => ({ node: n[0] ?? n.id, fz: -10, case: 'D' })) }], ['solve', { self_weight: false }]],
    check: (r) => ({ 'axil máximo [kN]': [Math.abs(r.solve.cases[0].governing_forces.N_kN.value), (2.5 * 10 * 9 - 10 * (6 + 3)) / 2] }),
  },
  {
    id: 'shed',
    es: 'Galpón de 20 m de luz, 30 m de largo y 7 m de altura, columnas de alma llena, 0,3 kN/m² de permanente y 0,5 de sobrecarga en la cubierta, correas cada 1,5 m. Combiná 1,2D + 1,6L, calculalo y mostrame los axiles.',
    en: 'A shed 20 m wide, 30 m long and 7 m high, solid columns, 0.3 kN/m² dead and 0.5 live on the roof, purlins every 1.5 m. Combine 1.2D + 1.6L, solve it and show me the axial forces.',
    calls: [
      ['generate_structure', { kind: 'shed', params: { spanM: 20, bayM: 6, frames: 6, clearHeightM: 7, columnKind: 'solid' }, profiles: { chord: 'IPE 200', column: 'HEB 240', diagonal: 'L 70x70x7', post: 'L 70x70x7', purlin: 'UPN 140' }, name: 'Galpón 20 x 30' }],
    ],
    then: (r) => [
      ['edit_model', { add_load_cases: [{ name: 'Live', type: 'L' }], add_area_loads: [{ sections: [String(r.generate_structure.roles.purlin.section)], q: 0.3, case: 'D' }, { sections: [String(r.generate_structure.roles.purlin.section)], q: 0.5, acts: 'projected', case: 'Live' }] }],
      ['set_combinations', { combinations: [{ name: '1.2D + 1.6L', factors: { D: 1.2, Live: 1.6 } }] }],
      ['solve', {}],
      ['check_model', {}],
    ],
    check: (r) => ({ 'sobrecarga de cubierta, kN (0,5 × 20 × 30)': [r.edit_model.changed.some((x) => /300(\.0+)? kN/.test(x)) ? 300 : 0, 300], 'errores en Diagnósticos': [r.check_model.findings.errors, 0], 'certificado': [r.solve.combinations[0].verification.status === 'certified' ? 1 : 0, 1] }),
  },
  {
    id: 'compare-sections',
    es: 'Para una viga de 8 m simplemente apoyada con 15 kN/m, compará IPE 300 e IPE 360: flecha y peso.',
    en: 'For an 8 m simply supported beam with 15 kN/m, compare IPE 300 and IPE 360: deflection and weight.',
    calls: [
      ['create_model', { ...line(8, 2, 'IPE 300'), name: 'IPE 300', supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 3, type: 'custom3d', dofRestraints: ROLLER }], loads: udl([1, 2], -15) }],
      ['copy_model', { name: 'IPE 360' }],
      ['edit_model', { set_sections: [{ from_section: 1, section: 'IPE 360' }] }],
      ['compare_models', { a: 'm1', b: 'm2' }],
    ],
    check: (r) => ({ 'IPE 360 más rígida (1 = sí)': [r.compare_models.results[0].largest_displacement_mm[1] < 0.55 * r.compare_models.results[0].largest_displacement_mm[0] ? 1 : 0, 1], 'IPE 360 más pesada (1 = sí)': [r.compare_models.b.weight_kg > r.compare_models.a.weight_kg ? 1 : 0, 1] }),
  },
  {
    id: 'hand-check',
    es: 'A mano me dio 36 kN de reacción y 54 kN·m de momento para la viga de 6 m con 12 kN/m. ¿Coincide con Stabileo?',
    en: 'By hand I got 36 kN of reaction and 54 kN·m of moment for the 6 m beam with 12 kN/m. Does Stabileo agree?',
    calls: [
      ['create_model', { ...line(6, 2, 'IPE 300'), name: 'Viga 6 m', supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 3, type: 'custom3d', dofRestraints: ROLLER }], loads: udl([1, 2], -12) }],
      ['set_combinations', { combinations: [{ name: 'D', factors: { D: 1 } }] }],
      ['solve', { self_weight: false }],
      ['verify_result', { claims: [{ quantity: 'reaction', node: 1, component: 'fz', combination: 'D', value: 36 }, { quantity: 'member_force', member: 1, component: 'My', at: 'end', combination: 'D', value: 54 }] }],
    ],
    check: (r) => ({ 'coinciden': [r.verify_result.agree, 2] }),
  },
  {
    id: 'modal',
    es: 'Frecuencia propia vertical de una viga IPE 300 simplemente apoyada de 8 m con solo su peso.',
    en: 'First vertical natural frequency of an 8 m simply supported IPE 300 beam carrying only its own weight.',
    calls: [
      ['create_model', { ...line(8, 10, 'IPE 300'), name: 'Viga 8 m', supports: [{ nodeId: 1, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } }, { nodeId: 11, type: 'custom3d', dofRestraints: { tx: false, ty: true, tz: true, rx: true, ry: false, rz: false } }], loads: [{ type: 'nodal3d', data: { nodeId: 2, fz: 0, caseId: 1 } }] }],
      ['modal', { modes: 3 }],
    ],
    check: (r) => ({ 'f vertical [Hz]': [r.modal.first_global_mode.z.frequency_hz, (Math.PI / (2 * 64)) * Math.sqrt((2e8 * 8.357e-5) / ((78.5 * 53.82e-4) / 9.80665))] }),
  },
  {
    id: 'buckling',
    es: 'Una columna HEB 200 de 5 m articulada en ambos extremos con 300 kN. ¿Cuál es su factor de pandeo y qué limitaciones tiene ese número?',
    en: 'A 5 m HEB 200 column pinned at both ends with 300 kN. What is its buckling factor, and what are the limits of that number?',
    calls: [
      ['create_model', {
        name: 'Columna 5 m', materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
        nodes: Array.from({ length: 11 }, (_, i) => ({ id: i + 1, x: 0, y: 0, z: 0.5 * i })),
        elements: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, type: 'frame', nodeI: i + 1, nodeJ: i + 2, sectionId: 1, materialId: 1 })),
        supports: [{ nodeId: 1, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: true, rx: false, ry: false, rz: true } }, { nodeId: 11, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: false, rx: false, ry: false, rz: false } }],
        loads: [{ type: 'nodal3d', data: { nodeId: 11, fz: -300, caseId: 1 } }],
      }],
      ['buckling', { case: 1, modes: 2, self_weight: false }],
    ],
    check: (r) => ({ 'λ1': [r.buckling.load_factors[0], (Math.PI ** 2 * 2e8 * 2.003e-5) / 25 / 300] }),
  },
];
