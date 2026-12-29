import type { TermRule } from './concepts';

const STRESS = /stress/i;
const SHEAR = /shear/i;
const BARS = /reinforc|rebar|\bbars?\b|\bsteel\b|stirrup/i;

/** A cap over piles, never a bridge pier's or a column's. */
const PILE_CAP = /^(?!cap (?:bars|of|depth|width))(?!.*(?:column cap|column bars|column: the cap|girders, caps)).*\bcaps?\b/is;

/** The columns of a table, a sheet or a matrix, which Spain does not call «pilares». */
const DATA_COLUMN = /columns?: name|\brows? and (?:its )?columns?\b|column in the \w+ table|\bcolumns required\b|columns from Excel|\bstation columns\b|single(?:-| )column (?:record|needs)|has no column (?:for|to name)\b|\bper column is|sort on this column|state is the last column|\bCSV\b.*column|spreadsheet.*column|\bheader\b|unit suffix|column supplies|column names in|contains data|column "\{|^Loads\. One sheet|empty column|sheets(?: and|,) columns|line \{line\}, column/is;

const reinforcement: TermRule = { from: ['armadura', 'armaduras'], to: ['refuerzo', 'refuerzos'], when: BARS, becomes: 'm' };
const stress: TermRule[] = [
  { from: ['tensión de corte', 'tensiones de corte'], to: ['esfuerzo cortante', 'esfuerzos cortantes'], when: STRESS, becomes: 'm' },
  { from: ['tensión', 'tensiones'], to: ['esfuerzo', 'esfuerzos'], when: STRESS, becomes: 'm' },
];
const force: TermRule[] = [
  { from: ['esfuerzo de corte', 'esfuerzos de corte'], to: ['fuerza cortante', 'fuerzas cortantes'], when: SHEAR, becomes: 'f' },
  { from: ['esfuerzo axil', 'esfuerzos axiles'], to: ['fuerza axial', 'fuerzas axiales'], when: /./, becomes: 'f' },
  { from: ['esfuerzo', 'esfuerzos'], to: ['fuerza', 'fuerzas'], when: /force/i, becomes: 'f' },
];
const axial: TermRule = { from: ['axil', 'axiles'], to: ['axial', 'axiales'], when: /./ };
const shear: TermRule[] = [
  { from: ['fuerza de corte', 'fuerzas de corte'], to: ['fuerza cortante', 'fuerzas cortantes'], when: SHEAR },
  { from: ['corte', 'cortes'], to: ['cortante', 'cortantes'], when: SHEAR },
];
const bolt = (one: string, many: string): TermRule => ({ from: ['bulón', 'bulones'], to: [one, many], when: /bolt/i });
const deflection: TermRule = { from: ['flecha', 'flechas'], to: ['deflexión', 'deflexiones'], when: /deflect/i, unless: /\bse flechan?\b/i };
const wall: TermRule = { from: ['tabique', 'tabiques'], to: ['muro', 'muros'], when: /^(?!.*partition).*wall/is, unless: /\bmuros?\b/i };
const frame: TermRule = { from: ['pórtico', 'pórticos'], to: ['marco', 'marcos'], when: /frame/i };
const purlin = (one: string, many: string, becomes?: 'm'): TermRule => ({ from: ['correa', 'correas'], to: [one, many], when: /purlin/i, unless: /largueros?/i, becomes });

/**
 * The words each country's codes use where the base dictionary (Argentina's) has another, from counts over the texts of
 * the codes the program covers: a term is here when it is at least five times as frequent as the base one there.
 */
export const VARIANT_TERMS: Record<string, readonly TermRule[]> = {
  'es-CL': [bolt('perno', 'pernos'), wall, frame, purlin('costanera', 'costaneras'), axial],
  'es-PE': [reinforcement, ...stress, ...force, ...shear, bolt('perno', 'pernos'), deflection, wall, axial],
  'es-CO': [reinforcement, ...stress, ...force, ...shear, bolt('perno', 'pernos'), deflection, wall, axial],
  'es-EC': [reinforcement, ...shear, bolt('perno', 'pernos'), deflection, wall, axial],
  'es-BO': [...shear, wall],
  'es-MX': [
    reinforcement, ...stress, ...force, ...shear, bolt('tornillo', 'tornillos'), deflection, wall, frame, purlin('larguero', 'largueros', 'm'), axial,
    { from: ['tracción', 'tracciones'], to: ['tensión', 'tensiones'], when: /./ },
    { from: ['momento flector', 'momentos flectores'], to: ['momento flexionante', 'momentos flexionantes'], when: /./ },
    { from: ['ala', 'alas'], to: ['patín', 'patines'], when: /flange/i, becomes: 'm' },
  ],
  'es-ES': [
    { from: ['columna', 'columnas'], to: ['pilar', 'pilares'], when: new RegExp(`^(?!.*(?:${DATA_COLUMN.source})).*(?<!table )columns?`, 'is'), becomes: 'm' },
    ...shear, bolt('tornillo', 'tornillos'), wall,
    { from: ['cabezal de pilotes', 'cabezales de pilotes'], to: ['encepado', 'encepados'], when: PILE_CAP },
    { from: ['cabezal', 'cabezales'], to: ['encepado', 'encepados'], when: PILE_CAP },
  ],
};

/** Agreement across a distance the rules do not reach, by the noun that came in: its pronouns and predicates. */
export const TERM_FIXES: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  refuerzo: [
    ['Refuerzo superior Ø{d} continua', 'Refuerzo superior Ø{d} continuo'],
    ['Refuerzo de piel: no verificada', 'Refuerzo de piel: no verificado'],
    ['Refuerzo superior: NO EVALUADA. Nada de lo anterior demuestra que sea innecesaria', 'Refuerzo superior: NO EVALUADO. Nada de lo anterior demuestra que sea innecesario'],
    ['refuerzo superior, que no fue evaluada', 'refuerzo superior, que no fue evaluado'],
    ['el refuerzo superior NO fue evaluada', 'el refuerzo superior NO fue evaluado'],
    ['el refuerzo SUPERIOR no fue evaluada', 'el refuerzo SUPERIOR no fue evaluado'],
    ['los refuerzos, no las calcula', 'los refuerzos, no los calcula'],
    ['el refuerzo son las que produjo', 'el refuerzo son los que produjo'],
    ['Refuerzo traccionado, como máximo 0,90 de la balanceada', 'Refuerzo traccionado, como máximo 0,90 del balanceado'],
  ],
  esfuerzo: [
    ['Esfuerzo principal máxima', 'Esfuerzo principal máximo'],
    ['Si es positiva = ', 'Si es positivo = '],
    [', negativa = ', ', negativo = '],
    ['Comparala con la normal', 'Comparalo con el normal'],
    ['la mayor y el menor esfuerzo', 'el mayor y el menor esfuerzo'],
    ['Von Mises máxima', 'Von Mises máximo'],
    ['Se aplica y es exacta: tubo circular. El esfuerzo crece linealmente con el radio, mínima en el diámetro interior y máxima en', 'Se aplica y es exacta: tubo circular. El esfuerzo crece linealmente con el radio, mínimo en el diámetro interior y máximo en'],
    ['esfuerzo tangencial máxima', 'esfuerzo tangencial máximo'],
    ['esfuerzos normales son máximas', 'esfuerzos normales son máximos'],
    ['El esfuerzo es nulo en el centro y máxima', 'El esfuerzo es nulo en el centro y máximo'],
  ],
  fuerza: [
    ['los tres fuerzas internas', 'las tres fuerzas internas'],
    ['su fuerza puede estar sobreestimado', 'su fuerza puede estar sobreestimada'],
    ['Fuerzas en el plano de la placa: los que gobiernan', 'Fuerzas en el plano de la placa: las que gobiernan'],
    ['Fuerzas de todas las combinaciones (faltan los de', 'Fuerzas de todas las combinaciones (faltan las de'],
  ],
  patín: [
    ['el negativo la inferior', 'el negativo el inferior'],
    ['sólo sujetan la superior: declarala', 'sólo sujetan el superior: declaralo'],
    ['«En los nudos»: sujeta', '«En los nudos»: sujeto'],
    ['Patín de losa no verificada', 'Patín de losa no verificado'],
    ['Los flujos de las dos patines', 'Los flujos de los dos patines'],
    ['el patín queda más angosta', 'el patín queda más angosto'],
    ['Dónde está sujeta cada patín', 'Dónde está sujeto cada patín'],
    ['patín {flange} comprimida', 'patín {flange} comprimido'],
    ['el patín cónica', 'el patín cónico'],
    ['se toma sujeta', 'se toma sujeto'],
    ['Patín superior de los largueros sujeta', 'Patín superior de los largueros sujeto'],
    ['patín compacta', 'patín compacto'],
    ['Patín no compacta', 'Patín no compacto'],
    ['patín no compacta', 'patín no compacto'],
  ],
  pilar: [
    ['rigidizá el pilar o arriostrala', 'rigidizá el pilar o arriostralo'],
    ['El pilar se lleva lo que llega a ella', 'El pilar se lleva lo que llega a él'],
    ['llega a los pilares que toca y comparte su malla con ellas', 'llega a los pilares que toca y comparte su malla con ellos'],
    ['quedan colgadas y se eliminaron', 'quedan colgados y se eliminaron'],
    ['Pilares circulares aproximadas', 'Pilares circulares aproximados'],
    ['el cuadro de pilares las dibuja como una', 'el cuadro de pilares los dibuja como uno'],
    ['cargas que nunca llegan a una', 'cargas que nunca llegan a uno'],
    ['pero sobre ellas hay {load}', 'pero sobre ellos hay {load}'],
    ['CHS 406 tangentes, arriostradas', 'CHS 406 tangentes, arriostrados'],
    ['pilares tangentes en el ecuador, arriostradas', 'pilares tangentes en el ecuador, arriostrados'],
    ['Pilar de acero articulada', 'Pilar de acero articulado'],
    ['7,1, curvada', '7,1, curvado'],
    ['sobre pilares cada 6 m retenidas', 'sobre pilares cada 6 m retenidos'],
    ['sobre pilares HEB empotradas', 'sobre pilares HEB empotrados'],
    ['60 cm empotradas', '60 cm empotrados'],
    ['Sin ella no hay huella', 'Sin él no hay huella'],
    ['pilar(es) renumeradas', 'pilar(es) renumerados'],
    ['pilares de H°A° de una planta, articuladas', 'pilares de H°A° de una planta, articulados'],
    ['pilares de acero de una planta, articuladas', 'pilares de acero de una planta, articulados'],
    ['Pilares rellenos compactas y embebidas', 'Pilares rellenos compactos y embebidos'],
    ['Pilar circular zunchada', 'Pilar circular zunchado'],
    ['a escala y giradas', 'a escala y girados'],
    ['los pilares que el importador no conoce las saltea', 'los pilares que el importador no conoce los saltea'],
  ],
};
