import type { Num, Test } from '../logic';
import type { Check, PermitCode, Rule, Source } from '../rules';
import { AR_CABA_WORDS } from './ar-caba-words';

const CU = '2024-12-26', CE = '2021-08-17';
const cu = (article: string, page: string): Source => ({ doc: 'cu', article, page }), ce = (article: string, page: string): Source => ({ doc: 'ce', article, page });
const length = (as: string, measure: Num, limit: Pick<Check, 'least' | 'most'>): Check => ({ as, measure, unit: 'length', ...limit });
const area = (as: string, measure: Num, limit: Pick<Check, 'least' | 'most'>): Check => ({ as, measure, unit: 'area', ...limit });
const count = (as: string, measure: Num, limit: Pick<Check, 'least' | 'most'>): Check => ({ as, measure, unit: 'count', ...limit });
const byUnit = (ca: number, cm: number, usaa: number, usam: number, usab2: number, usab1: number, usab0: number): Num => ({ by: 'unit', table: { ca, cm, usaa, usam, usab2, usab1, usab0 } });

const LOW: Test = ['is', 'unit', 'usab2', 'usab1', 'usab0'];
const HEIGHT = byUnit(38, 31.2, 22.8, 17.2, 14.6, 12, 9);
const LIMIT_PLANE: Num = ['+', HEIGHT, byUnit(7, 7, 7, 7, 0, 0, 0)];
const NARROW: Test = ['<=', 'lotWidth', 8.66];
const PERMANENT: Test = ['is', 'purpose', 'living', 'bedroom', 'study'];
/** A stair is measured by the headroom over its flights and a lift by its shaft, not as rooms. */
const INDOORS: Test = ['not', ['is', 'purpose', 'court', 'open', 'stair', 'lift']];
const SECOND_SETBACK: Test = ['and', ['>=', 'front', 4], ['or', ['<=', 'rearLine', 16], ['>=', ['-', 'rearLine', 'rear'], 4]]];
const OVER_HEIGHT: Test = ['>=', 'base', HEIGHT];
/** Light and air a first-class room may count: from urban space, and from a court too over the maximum height. */
const firstClass = (open: Num, court: string): Num => ({ if: OVER_HEIGHT, then: ['+', open, court], else: open });
const LONG: Test = ['>', 'ratio', 2];

const rules: Rule[] = [
  { id: 'height', source: cu('6.2', '137'), from: CU, of: 'storey', when: ['and', ['is', 'serves', false], ['or', LOW, ['<', 'front', 2]]], ways: [[length('top', 'top', { most: HEIGHT })]] },
  { id: 'firstSetback', source: cu('6.3 a', '143'), from: CU, of: 'storey', when: ['and', ['is', 'serves', false], ['not', LOW], ['>=', 'front', 2], ['not', SECOND_SETBACK]], ways: [[length('top', 'top', { most: ['+', HEIGHT, 3] })]] },
  { id: 'limitPlane', source: cu('6.3 a', '143'), from: CU, of: 'storey', when: ['and', ['is', 'serves', false], ['not', LOW], SECOND_SETBACK], ways: [[length('top', 'top', { most: LIMIT_PLANE })]] },
  { id: 'overLimit', source: cu('6.3.1', '144'), from: CU, of: 'storey', when: ['is', 'serves', true], ways: [[length('top', 'top', { most: ['+', LIMIT_PLANE, byUnit(3.25, 3.25, 3.25, 3.25, 2.5, 2.5, 2.5)] })]] },
  { id: 'groundHeight', source: cu('6.2', '137'), from: CU, of: 'storey', when: ['is', 'ground', true], ways: [[length('freeHeight', 'freeHeight', { least: byUnit(3, 3, 3, 3, 2.6, 2.6, 2.6) })]], yields: [{ when: ['>=', 'storeyHeight', byUnit(3, 3, 3, 3, 2.6, 2.6, 2.6)], why: 'howHeightIsMeasured' }] },
  { id: 'groundLevel', source: cu('6.2', '137'), from: CU, of: 'storey', when: ['and', ['is', 'ground', true], ['<', 'front', 8]], ways: [[length('base', 'base', { least: 0 })]] },
  { id: 'street', source: cu('6.4.1', '147'), from: CU, of: 'storey', ways: [[length('front', 'front', { least: 0 })]] },
  { id: 'frontLine', source: cu('6.4.1.2', '148'), from: CU, of: 'storey', when: ['is', 'ground', true], ways: [[length('front', 'front', { most: 0 })]], yields: [{ when: ['>', 'front', 0], why: 'frontSetback' }] },
  { id: 'rear', source: cu('6.4.2', '152'), from: CU, of: 'storey', ways: [[length('rear', 'rear', { most: 'rearLine' })], [length('top', 'top', { most: byUnit(6, 6, 0, 0, 0, 0, 0) }), length('rear', 'rear', { most: 'podiumLine' })]] },
  { id: 'basement', source: cu('6.6', '182'), from: CU, of: 'basement', ways: [[length('rear', 'rear', { most: 'basementLine' })]], yields: [{ when: ['is', 'parking', true], why: 'councilParking' }] },
  { id: 'sides', source: cu('6.5.1', '171'), from: CU, of: 'storey', when: ['<', 'front', 2], ways: [[length('left', 'left', { least: 0, most: 0 }), length('right', 'right', { least: 0, most: 0 })]] },
  { id: 'court', source: cu('6.4.4.4.1', '165'), from: CU, of: 'court', ways: [[area('area', 'area', { least: byUnit(26, 26, 26, 26, 20, 20, 20) }), length('side', 'side', { least: 4 })]] },
  { id: 'frontBalcony', source: cu('6.3.2 a', '145'), from: CU, of: 'balcony', when: ['is', 'faces', 'street'], ways: [[length('out', 'reach', { most: ['min', { if: ['<', 'street', 30], then: 1.5, else: 2 }, ['/', 'street', 12]] }), length('toSide', 'toSide', { least: 0.3 })]] },
  { id: 'rearBalcony', source: cu('6.3.2 b', '145'), from: CU, of: 'balcony', when: ['and', ['is', 'faces', 'rear'], ['>', 'reach', 'rearLine']], ways: [[length('out', ['-', 'reach', 'rearLine'], { most: { if: ['<', 'inner', 'lotDepth'], then: 1.5, else: 0 } }), length('toBack', 'toBack', { least: 3 }), length('toSide', 'toSide', { least: 0.3 })]] },

  { id: 'roomHeight', source: ce('3.3.1.2.1', '89'), from: CE, of: 'room', when: INDOORS, ways: [[length('height', 'height', { least: { if: ['is', 'class', '1'], then: 2.6, else: { if: ['is', 'class', '2'], then: { if: ['<=', 'area', 3], then: 2.1, else: 2.3 }, else: { if: ['is', 'class', '3'], then: { if: ['<=', 'area', 16], then: 2.4, else: 2.6 }, else: { if: ['<=', 'area', 16], then: 2.1, else: { if: ['<=', 'area', 30], then: 2.3, else: 2.6 } } } } } }), length('underBeams', 'underBeams', { least: 2.1 })]], yields: [{ when: ['and', ['>=', 'height', 2.3], ['>=', 'underBeams', 2.1], ['is', 'uneven', true]], why: 'averageHeight' }] },
  { id: 'needs', source: ce('3.8.9.1 a 1', '381'), from: CE, of: 'dwelling', ways: [[count('firstRooms', 'firstRooms', { least: 1 }), count('kitchens', 'kitchens', { least: 1 }), count('baths', 'baths', { least: 1 })]] },
  { id: 'onlyRoom', source: ce('3.8.9.1 a 2', '382'), from: CE, of: 'dwelling', when: ['<=', ['+', 'firstRooms', 'thirdRooms'], 1], ways: [[area('permanent', 'permanent', { least: 18 }), length('firstSide', 'firstSide', { least: 2.8 })]] },
  { id: 'rooms', source: ce('3.8.9.1 a 2', '382'), from: CE, of: 'dwelling', when: ['and', ['>=', ['+', 'firstRooms', 'thirdRooms'], 2], ['is', 'minimal', false]],
    ways: [
      [length('firstSide', 'firstSide', { least: 2.8 }), length('thirdSide', 'thirdSide', { least: 2.5 }), area('permanent', 'permanent', { least: ['+', ['*', 9, 'firstRooms'], ['*', 7.5, 'thirdRooms']] })],
      [area('firstArea', 'firstArea', { least: 9 }), area('thirdArea', 'thirdArea', { least: 7.5 }), length('thirdSide', 'thirdSide', { least: 2.25 }), length('firstSide', 'firstSide', { least: 2.8 })],
    ],
    yields: [{ when: ['and', ['>=', 'firstArea', 9], ['>=', 'thirdArea', 7.5], ['>=', 'thirdSide', 2.25]], why: 'firstSideByArea' }] },
  { id: 'minimalRooms', source: ce('3.8.9.1 a 2', '382'), from: CE, of: 'dwelling', when: ['and', ['>=', ['+', 'firstRooms', 'thirdRooms'], 2], ['is', 'minimal', true]], ways: [[area('permanent', 'permanent', { least: 18 }), area('firstArea', 'firstArea', { least: 9 }), area('thirdArea', 'thirdArea', { least: 7.5 }), length('firstSide', 'firstSide', { least: 2.8 }), length('thirdSide', 'thirdSide', { least: 2.5 })]] },
  { id: 'expansion', source: ce('3.8.9.1 a 1', '381'), from: CE, of: 'dwelling', when: ['is', 'minimal', true], ways: [[area('openArea', 'openArea', { least: 1.5 }), length('openSide', 'openSide', { least: 1.2 })]] },
  { id: 'minimalShare', source: ce('3.8.9.1 a 2', '382'), from: CE, of: 'project', when: ['>=', 'dwellings', 2], ways: [[count('minimalDwellings', 'minimalDwellings', { most: ['*', 0.5, 'dwellings'] })]] },
  { id: 'storage', source: ce('3.8.9.1 a 2', '383'), from: CE, of: 'dwelling', ways: [[area('storageArea', 'storageArea', { least: 1 }), length('storageSide', 'storageSide', { least: 0.6 })]] },
  { id: 'kitchen', source: ce('3.3.1.6.5', '99'), from: CE, of: 'room', when: ['is', 'purpose', 'kitchen', 'cooking'], ways: [[area('area', 'area', { least: 3 }), length('side', 'side', { least: 1.5 })]] },
  { id: 'kitchenAir', source: ce('3.3.2.4', '116'), from: CE, of: 'room', when: ['is', 'purpose', 'kitchen'], ways: [[area('light', ['+', 'litOpen', 'litCovered', 'litCourt'], { least: 0.5 }), area('air', ['+', 'airOpen', 'airCourt'], { least: 0.35 })]] },
  { id: 'firstLight', source: ce('3.3.2.3, 3.8.9.1 d', '114, 384'), from: CE, of: 'room', when: ['and', PERMANENT, ['is', 'class', '1']],
    ways: [[area('light', firstClass(['+', 'litOpen', 'litCovered'], 'litCourt'), { least: ['/', ['*', 'area', { if: ['and', LONG, ['is', 'litFromShortSide', true]], then: ['-', 'ratio', 1], else: 1 }], { if: ['or', ['is', 'minimal', true], LONG], then: 4.5, else: 5 }] }), length('overhang', 'overhang', { most: ['*', 1.5, 'height'] })]] },
  { id: 'thirdLight', source: ce('3.3.2.5', '116'), from: CE, of: 'room', when: ['and', PERMANENT, ['is', 'class', '3']],
    ways: [[area('light', ['+', 'litOpen', 'litCovered', 'litCourt'], { least: ['/', 'area', { if: ['>', 'litCourt', 0], then: 5, else: { if: ['>', 'litCovered', 0], then: 8, else: 10 } }] }), length('facing', 'facing', { least: 5 }), length('overhang', 'overhang', { most: ['*', 1.5, 'height'] })]],
    yields: [{ when: ['and', ['>=', 'facing', 5], ['<=', 'overhang', ['*', 1.5, 'height']], ['>=', ['+', ['*', 10, 'litOpen'], ['*', 8, 'litCovered'], ['*', 5, 'litCourt']], 'area']], why: 'mixedLight' }] },
  { id: 'air', source: ce('3.8.9.1 d III', '385'), from: CE, of: 'room', when: PERMANENT,
    ways: [[area('air', { if: ['is', 'class', '1'], then: firstClass('airOpen', 'airCourt'), else: ['+', 'airOpen', 'airCourt'] }, { least: ['*', 0.05, 'area'] })]],
    yields: [{ when: ['and', ['is', 'cross', true], ['>=', { if: ['is', 'class', '1'], then: firstClass('airOpen', 'airCourt'), else: ['+', 'airOpen', 'airCourt'] }, ['*', 0.0425, 'area']]], why: 'crossAir' }] },
  { id: 'door', source: ce('3.4.3', '127'), from: CE, of: 'door', ways: [[length('hole', 'hole', { least: 0.8 }), length('clearWidth', 'clearWidth', { least: 0.8 }), length('clearHeight', 'clearHeight', { least: 2 })]] },
  { id: 'corridor', source: ce('3.4.7.3', '156'), from: CE, of: 'room', when: ['is', 'purpose', 'hall'], ways: [[length('width', 'width', { least: ['+', { if: NARROW, then: 1, else: 1.1 }, { if: ['<=', 'persons', 30], then: 0, else: ['+', 0.1, ['*', 0.15, ['max', 0, ['ceil', ['/', ['-', 'persons', 50], 50]]]]] }] })]] },
  { id: 'passage', source: ce('3.8.9.1 b I', '383'), from: CE, of: 'room', when: ['is', 'purpose', 'passage'], ways: [[length('width', 'width', { least: 1 })], [length('lotWidth', 'lotWidth', { most: 8.66 }), length('width', 'width', { least: 0.95 }), length('doorsClear', 'doorsClear', { least: 0.85 })]] },
  { id: 'stairWidth', source: ce('3.4.6.1 e', '139'), from: CE, of: 'stair', ways: [[length('width', 'width', { least: { if: ['is', 'within', 'dwelling'], then: 0.9, else: { if: ['<=', 'dwellings', 4], then: 1, else: { if: NARROW, then: 1.1, else: 1.2 } } } })]], yields: [{ when: ['and', ['is', 'within', 'dwelling'], ['>=', 'width', 0.7]], why: 'innerStair' }] },
  { id: 'steps', source: ce('3.4.6.1 b, c', '138'), from: CE, of: 'stair', ways: [[length('stepSum', ['+', ['*', 2, 'riserHigh'], 'treadLong'], { most: 0.63 }), length('stepSum', ['+', ['*', 2, 'riserLow'], 'treadShort'], { least: 0.6 }), length('riser', 'riserHigh', { most: 0.18 }), length('riser', 'riserLow', { least: 0.15 }), length('tread', 'treadShort', { least: 0.26 }), length('tread', 'treadLong', { most: 0.3 }), count('flightRisers', 'flightRisers', { most: { if: ['<=', 'storeysOver', 3], then: 21, else: 16 } })]] },
];

/** Housing between party walls in the City of Buenos Aires: its urban planning and building codes, as read from the official texts. */
export const AR_CABA: PermitCode = {
  id: 'ar-caba', place: 'Ciudad Autónoma de Buenos Aires', lang: 'es',
  units: { ca: 'Corredor Alto (CA)', cm: 'Corredor Medio (CM)', usaa: 'Altura Alta (USAA)', usam: 'Altura Media (USAM)', usab2: 'Altura Baja 2 (USAB2)', usab1: 'Altura Baja 1 (USAB1)', usab0: 'Altura Baja 0 (USAB0)' },
  words: AR_CABA_WORDS,
  docs: {
    cu: { title: 'Código Urbanístico', edition: 'Ley 6.099, con la Ley 6.776 (BOCBA 7.026)', url: 'https://static.buenosaires.gob.ar/sites/default/files/2026-05/cu_cuerpo_principal.pdf', read: '2027-01-01' },
    ce: { title: 'Código de Edificación', edition: 'Ley 6.100, con la Ley 6.438 (BOCBA 6.194)', url: 'https://buenosaires.gob.ar/sites/default/files/2026-07/C%C3%B3digo%20de%20Edificaci%C3%B3n.pdf', read: '2027-01-01' },
  },
  classes: { living: 'chosen', bedroom: 'chosen', study: 'chosen', kitchen: '2', cooking: '2', bath: '2', toilet: '2', laundry: '2', passage: '4', hall: '4', entrance: '4', stair: '4', storage: '5', plant: '5', lift: '5' },
  derived: [
    { fact: 'inner', of: 'project', source: cu('6.4.2, 6.4.2.1', '152'), cases: [{ when: ['is', 'innerGiven', true], value: 'innerAct' }, { when: ['is', 'blockSpecial', true], ask: 'innerAct' }, { value: ['/', 'blockDepth', 4] }] },
    { fact: 'basementLine', of: 'project', source: cu('6.4.3, 6.4.3.2', '160'), cases: [{ when: ['is', 'basementGiven', true], value: 'basementAct' }, { when: ['is', 'blockSpecial', true], ask: 'basementAct' }, { value: ['/', 'blockDepth', 3] }] },
    { fact: 'podiumLine', of: 'project', source: cu('6.4.3.3, 6.4.3.5', '161'), cases: [{ when: ['<', 'basementLine', 'lotDepth'], value: 'basementLine' }, { value: ['-', 'lotDepth', 4] }] },
    { fact: 'rearLine', of: 'project', source: cu('6.4, 6.4.2.3, 6.4.2.4', '147'), cases: [
      { when: ['is', 'corner', true], person: 'cornerLot' },
      { when: ['is', 'nearCorner', true], person: 'nearCorner' },
      { when: ['>=', ['-', 'lotDepth', ['max', 'inner', 16]], 3], value: ['max', 'inner', 16] },
      { when: ['and', ['<', 'inner', 'lotDepth'], ['>=', ['-', 'lotDepth', 3], 16]], value: ['-', 'lotDepth', 3] },
      { when: ['<=', ['-', 'inner', 'lotDepth'], 2], person: 'linkedToBlock' },
      { value: ['-', 'lotDepth', byUnit(8, 8, 6, 6, 4, 4, 4)] },
    ] },
  ],
  rules,
};
