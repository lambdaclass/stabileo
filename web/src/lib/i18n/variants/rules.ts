import type { VariantRule } from './apply';

const BRITISH_SPELLING: VariantRule[] = [
  ['color', 'colour'], ['colors', 'colours'], ['colored', 'coloured'], ['coloring', 'colouring'],
  ['center', 'centre'], ['centers', 'centres'], ['centered', 'centred'], ['centerline', 'centreline'], ['centerlines', 'centrelines'],
  ['meter', 'metre'], ['meters', 'metres'], ['millimeter', 'millimetre'], ['millimeters', 'millimetres'],
  ['centimeter', 'centimetre'], ['centimeters', 'centimetres'], ['kilometer', 'kilometre'], ['kilometers', 'kilometres'],
  ['behavior', 'behaviour'], ['behaviors', 'behaviours'],
  ['story', 'storey'], ['stories', 'storeys'], ['multistory', 'multistorey'],
  ['fiber', 'fibre'], ['fibers', 'fibres'],
  ['catalog', 'catalogue'], ['catalogs', 'catalogues'],
  ['canceled', 'cancelled'], ['canceling', 'cancelling'],
  ['labeled', 'labelled'], ['labeling', 'labelling'],
  ['modeling', 'modelling'], ['modeled', 'modelled'],
  ['gray', 'grey'],
];

const ANALYSE: VariantRule[] = [
  ['analyze', 'analyse'], ['analyzes', 'analyses'], ['analyzed', 'analysed'], ['analyzing', 'analysing'], ['analyzer', 'analyser'],
];

const ALUMINIUM: VariantRule[] = [['aluminum', 'aluminium']];

const CONCRETE: VariantRule[] = [['hormigón', 'concreto'], ['hormigones', 'concretos']];
const MAT: VariantRule[] = [['platea de fundación', 'losa de cimentación'], ['plateas de fundación', 'losas de cimentación'], ['platea', 'losa de cimentación'], ['plateas', 'losas de cimentación']];
const ALBANILERIA: VariantRule[] = [['mampostería', 'albañilería'], ['mamposterías', 'albañilerías']];

/** What each variant changes in its language's base dictionary. The base variants (es-AR, en-US, pt-BR) change nothing. */
export const VARIANT_RULES: Record<string, readonly VariantRule[]> = {
  'es-UY': [...ALBANILERIA],
  'es-CL': [
    ['encofrado', 'moldaje'], ['encofrados', 'moldajes'],
    ['cielorraso', 'cielo falso'], ['cielorrasos', 'cielos falsos'],
    ...ALBANILERIA,
  ],
  'es-PE': [
    ['hormigón armado', 'concreto armado'], ...CONCRETE, ...MAT, ...ALBANILERIA,
    ['viga de fundación', 'viga de cimentación'], ['vigas de fundación', 'vigas de cimentación'],
  ],
  'es-CO': [
    ['hormigón armado', 'concreto reforzado'], ...CONCRETE, ...MAT,
    ['viga de fundación', 'viga de cimentación'], ['vigas de fundación', 'vigas de cimentación'],
    ['cielorraso', 'cielo raso'], ['cielorrasos', 'cielos rasos'],
  ],
  'es-EC': [['viga de fundación', 'viga de cimentación'], ['vigas de fundación', 'vigas de cimentación'], ...MAT],
  'es-BO': [['platea', 'losa de fundación'], ['plateas', 'losas de fundación'], ['platea de fundación', 'losa de fundación'], ['plateas de fundación', 'losas de fundación']],
  'es-MX': [
    ['hormigón armado', 'concreto reforzado'], ...CONCRETE, ...MAT,
    ['viga de fundación', 'contratrabe'], ['vigas de fundación', 'contratrabes'],
    ['cielorraso', 'plafón'], ['cielorrasos', 'plafones'],
    ['vereda', 'banqueta'], ['veredas', 'banquetas'],
  ],
  'es-ES': [
    ...MAT,
    ['viga de fundación', 'viga de atado'], ['vigas de fundación', 'vigas de atado'],
    ['cielorraso', 'falso techo'], ['cielorrasos', 'falsos techos'],
    ['vereda', 'acera'], ['veredas', 'aceras'],
  ],
  'en-GB': [...BRITISH_SPELLING, ...ANALYSE, ...ALUMINIUM],
  'en-IN': [...BRITISH_SPELLING, ...ANALYSE, ...ALUMINIUM],
  'en-AU': [...BRITISH_SPELLING, ...ANALYSE, ...ALUMINIUM],
  'en-CA': [...BRITISH_SPELLING],
  'pt-PT': [
    ['concreto armado', 'betão armado'], ['concreto', 'betão'], ['concretos', 'betões'],
    ['fôrma', 'cofragem'], ['fôrmas', 'cofragens'],
    ['arquivo', 'ficheiro'], ['arquivos', 'ficheiros'],
    ['usuário', 'utilizador'], ['usuários', 'utilizadores'], ['usuária', 'utilizadora'], ['usuárias', 'utilizadoras'],
    ['registro', 'registo'], ['registros', 'registos'],
    ['equipe', 'equipa'], ['equipes', 'equipas'],
    ['contato', 'contacto'], ['contatos', 'contactos'],
    ['salvar', 'guardar'], ['baixar', 'transferir'],
  ],
};

/** Member forces as the reader's country writes them, for the symbols the code draws itself (`force-symbols.ts`). */
export const FORCE_SYMBOLS: Record<string, Readonly<Record<string, string>>> = {
  'en-IN': { N: 'Fx', Vy: 'Fy', Vz: 'Fz', T: 'Mx' },
};

const SPACE_FORCES: VariantRule[] = Object.entries(FORCE_SYMBOLS['en-IN']);
const PLANE_FORCES: VariantRule[] = [...SPACE_FORCES, ['V', 'Fz'], ['M', 'My']];

/** Rules that hold only in the named entries: N and T are also newtons, nodes, periods and tee sections. */
export const VARIANT_KEY_RULES: Record<string, readonly { keys: readonly string[]; rules: readonly VariantRule[] }[]> = {
  'es-ES': [{ rules: [['Pilar', 'Columna']], keys: ['tables.column'] }],
  'en-IN': [
    {
      rules: SPACE_FORCES,
      keys: [
        'admin.metrics.v.diagram.shearY', 'admin.metrics.v.diagram.shearZ', 'axes.diagNote', 'help.diagramShear', 'demo.basics2d.resultsDesc', 'demo.basics3d.resultsDesc',
        'viewport3d.shearY', 'viewport3d.shearZ', 'viewport3d.axial', 'dsm.step9.axial', 'dsm.step9.shearY', 'dsm.step9.shearZ',
        'stress.rotDecompHelp', 'stress.forces3dHelp', 'stress.note2dNoTorsion', 'results.shearZTooltip', 'results.shearYTooltip', 'results.axialNTooltip',
        'excel.maxN', 'excel.maxVy', 'excel.maxVz', 'wb.conv.memberForces', 'conn.gap.torsion.exists',
        'list.col.n', 'list.col.vy', 'list.col.vz', 'list.col.t', 'ribbon.shearZ', 'calcReport.shearY', 'calcReport.shearZ',
        'tooltip.diagAxial.title', 'exam.force.axial', 'figures.axial', 'proExport.dxf.axial',
      ],
    },
    { rules: [...SPACE_FORCES, ['V (shear y/z)', 'Fy / Fz (shear)'], ['M / T (label)', 'M (label)']], keys: ['despiece.legendAxial', 'despiece.legendShear', 'despiece.legendMoment'] },
    { rules: PLANE_FORCES, keys: ['despiece.basisLocalHint', 'dsm.step9.shearV', 'dsm.step9.momentM', 'ctxHelp.results.step2', 'proReport.figForces', 'advHelp.despiece.text'] },
  ],
};
