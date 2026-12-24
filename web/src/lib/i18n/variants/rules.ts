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
