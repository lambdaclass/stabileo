export type Structure = 'beam' | 'cantilever';
export type Direction = 'down' | 'up';
export type Place = 'span' | 'tip' | 'mid';

export interface Stated<T> { value: T; from: string }

export interface StatedLoad {
  kind: 'line' | 'point';
  /** kN/m for a line load and kN for a point load, as a magnitude. */
  value: number;
  from: string;
  direction: Direction;
  /** Null when the direction was not written: downward is then an assumption. */
  directionFrom: string | null;
  place: Place;
}

export interface StatedRequest {
  structure: Stated<Structure>;
  /** Metres. */
  length: Stated<number>;
  /** Null when the supports were not written. */
  supports: Stated<'simple'> | null;
  selfWeight: Stated<boolean> | null;
  loads: StatedLoad[];
}

type Token = { from: string } & (
  | { t: 'structure'; v: Structure }
  | { t: 'supports' }
  | { t: 'fixity' }
  | { t: 'length'; v: number }
  | { t: 'role' }
  | { t: 'line'; v: number }
  | { t: 'force'; v: number }
  | { t: 'noun'; v: 'line' | 'force' }
  | { t: 'direction'; v: Direction }
  | { t: 'place'; v: 'tip' | 'end' | 'mid' }
  | { t: 'cover' }
  | { t: 'selfWeight'; v: boolean; only: boolean }
  | { t: 'verb' }
  | { t: 'all' }
  | { t: 'filler' }
  | { t: 'break' }
  | { t: 'stop' }
);
type Without<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type Kind = Without<Token, 'from'>;

const fold = (s: string) => [...s].map((c) => c.normalize('NFD').replace(/\p{M}/gu, '')).join('');

/**
 * Every word the reader knows. A fixed end is known on the left only, where the tools put it, a
 * load "over" something only as the whole member, and no word of negation, of part or of another
 * place is here: such a sentence is left unread, never read without it.
 */
const PHRASES: Array<[Kind, string[]]> = [
  [{ t: 'structure', v: 'cantilever' }, [
    'voladizo', 'ménsula', 'viga en voladizo', 'viga en ménsula', 'viga empotrada en un extremo y libre en el otro', 'viga empotrada a la izquierda y libre a la derecha',
    'cantilever', 'cantilever beam', 'cantilevered beam', 'beam cantilevering', 'cantilevering beam', 'beam fixed at one end and free at the other', 'beam fixed at the left and free at the right', 'beam fixed at the left end and free at the right end',
    'balanço', 'viga em balanço', 'viga engastada à esquerda e livre à direita', 'viga engastada numa extremidade e livre na outra',
  ]],
  [{ t: 'structure', v: 'beam' }, ['viga', 'beam']],
  [{ t: 'supports' }, [
    'simplemente apoyada', 'simplemente apoyado', 'biapoyada', 'biapoyado', 'bi-apoyada', 'entre dos apoyos simples', 'entre dos apoyos', 'sobre dos apoyos simples', 'sobre dos apoyos',
    'simply supported', 'simply-supported', 'on two simple supports', 'on two supports', 'between two simple supports', 'between two supports', 'pinned at one end and on a roller at the other', 'with a pin at one end and a roller at the other', 'on a pin and a roller',
    'simplesmente apoiada', 'simplesmente apoiado', 'biapoiada', 'biapoiado', 'bi-apoiada', 'sobre dois apoios simples', 'sobre dois apoios', 'entre dois apoios simples', 'entre dois apoios',
  ]],
  [{ t: 'fixity' }, [
    'empotrada a la izquierda', 'empotrado a la izquierda', 'empotrada en el extremo izquierdo', 'empotrado en el extremo izquierdo', 'empotrada en su extremo izquierdo', 'empotrado en su extremo izquierdo', 'libre a la derecha',
    'fixed at the left', 'fixed at the left end', 'fixed at its left end', 'free at the right', 'free at the right end', 'from a wall',
    'engastada à esquerda', 'engastado à esquerda', 'engastada na extremidade esquerda', 'engastado na extremidade esquerda', 'livre à direita',
  ]],
  [{ t: 'role' }, ['luz', 'largo', 'longitud', 'span', 'spanning', 'long', 'length', 'vão', 'comprimento']],
  [{ t: 'noun', v: 'line' }, [
    'carga distribuida', 'carga uniformemente distribuida', 'carga uniforme', 'carga repartida', 'carga uniformemente repartida', 'carga lineal', 'uniforme', 'uniformes', 'uniformemente', 'distribuida', 'distribuidas', 'repartida', 'repartidas',
    'distributed load', 'uniformly distributed load', 'uniform load', 'line load', 'udl', 'uniform', 'uniformly', 'uniformly at', 'distributed',
    'carga linear', 'q',
  ]],
  [{ t: 'noun', v: 'force' }, ['carga puntual', 'carga concentrada', 'fuerza puntual', 'fuerza', 'point load', 'concentrated load', 'point force', 'force', 'carga pontual', 'força', 'força concentrada', 'p']],
  [{ t: 'direction', v: 'down' }, [
    'hacia abajo', 'para abajo', 'descendente', 'descendentes', 'de arriba hacia abajo',
    'downward', 'downwards', 'down', 'straight down', 'acting downward', 'acting downwards', 'acting down',
    'para baixo', 'de cima para baixo',
  ]],
  [{ t: 'direction', v: 'up' }, [
    'hacia arriba', 'para arriba', 'ascendente', 'ascendentes', 'de abajo hacia arriba', 'succión', 'de succión',
    'upward', 'upwards', 'up', 'straight up', 'acting upward', 'acting upwards', 'acting up', 'uplift', 'suction',
    'para cima', 'de baixo para cima', 'sucção', 'de sucção',
  ]],
  [{ t: 'place', v: 'tip' }, [
    'en la punta', 'en su punta', 'en la punta libre', 'en el extremo libre', 'en su extremo libre', 'en su extremo', 'donde termina',
    'at the tip', 'at its tip', 'at the very tip', 'on the tip', 'at the free end', 'at its free end', 'on the free end', 'on its free end', 'at the very end',
    'na ponta', 'na ponta livre', 'na extremidade livre', 'no extremo livre',
  ]],
  [{ t: 'place', v: 'end' }, ['en el extremo', 'at the end', 'na extremidade']],
  [{ t: 'place', v: 'mid' }, [
    'en el centro', 'en el medio', 'al centro', 'en el centro de la luz', 'en el medio de la luz', 'en la mitad de la luz', 'a mitad de la luz', 'en el centro del vano',
    'at midspan', 'at mid-span', 'at mid span', 'at the midspan', 'in the middle', 'at the middle', 'at the center', 'at the centre', 'at the middle of the span', 'in the middle of the span', 'at the center of the span', 'at the centre of the span',
    'no meio do vão', 'no meio', 'no centro', 'a meio vão', 'no centro do vão',
  ]],
  [{ t: 'cover' }, [
    'en todo el largo', 'en toda la luz', 'en toda su longitud', 'en toda la longitud', 'en toda la viga', 'en todo el vano', 'a lo largo de toda la viga', 'a lo largo de toda la luz', 'sobre toda la luz',
    'throughout', 'along its full length', 'along the full length', 'along its whole length', 'along the whole span', 'along the full span', 'along the entire span', 'over the whole beam', 'over the entire beam', 'over the full span', 'over the whole span', 'over the entire span', 'over its full length', 'over the full length',
    'em todo o vão', 'em todo o comprimento', 'em toda a viga', 'em toda a extensão', 'ao longo de todo o vão', 'ao longo de toda a viga', 'ao longo de todo o comprimento',
  ]],
  [{ t: 'selfWeight', v: true, only: false }, [
    'peso propio', 'el peso propio', 'su peso propio', 'con peso propio', 'con su peso propio', 'con el peso propio', 'incluyendo el peso propio', 'incluyendo su peso propio', 'incluido el peso propio',
    'self-weight', 'self weight', 'its self-weight', 'the self-weight', 'own weight', 'its own weight', 'with self-weight', 'with self weight', 'with its self-weight', 'including self-weight', 'including self weight', 'including its self-weight', 'plus self-weight',
    'peso próprio', 'o peso próprio', 'com peso próprio', 'com o peso próprio', 'incluindo o peso próprio', 'incluindo peso próprio',
  ]],
  [{ t: 'selfWeight', v: true, only: true }, [
    'solo con su peso propio', 'solo con el peso propio', 'solo con peso propio', 'solamente con su peso propio',
    'under its self-weight only', 'under self-weight only', 'under its own weight only', 'with self-weight only', 'with its self-weight only',
    'apenas com o peso próprio', 'apenas com peso próprio', 'só com o peso próprio', 'somente com o peso próprio',
  ]],
  [{ t: 'selfWeight', v: false, only: false }, [
    'sin peso propio', 'sin el peso propio', 'sin su peso propio', 'sin considerar el peso propio',
    'no self-weight', 'no self weight', 'without self-weight', 'without self weight', 'without its self-weight', 'ignoring self-weight', 'neglecting self-weight',
    'sem peso próprio', 'sem o peso próprio', 'sem considerar o peso próprio', 'desprezando o peso próprio',
  ]],
  [{ t: 'verb' }, [
    'aplicá', 'aplicar', 'aplicale', 'poné', 'ponele', 'colocá', 'colocale', 'cargá', 'cargala', 'cargalo', 'repartí', 'repartile',
    'apply', 'put', 'place', 'load it',
    'aplique', 'coloque', 'ponha', 'carregue',
  ]],
  [{ t: 'all' }, [
    'ambas cargas actúan', 'las dos cargas actúan', 'ambas actúan', 'actúan',
    'both loads act', 'both act', 'both loads acting', 'both acting',
    'ambas as cargas atuam', 'as duas cargas atuam', 'ambas atuam', 'atuam',
  ]],
  [{ t: 'break' }, [',', 'y', 'e', 'and', 'plus', 'quanto']],
  [{ t: 'stop' }, ['.', '?', '!', ';', ':']],
  [{ t: 'filler' }, [
    'de', 'del', 'con', 'una', 'un', 'la', 'el', 'su', 'en un', 'en una', 'carga', 'creá', 'crear', 'armá', 'armar', 'armame', 'hacé', 'hacer', 'haceme', 'generá', 'modelá', 'modelar', 'modelame', 'dibujá', 'dibujar', 'dibujame', 'necesito', 'quiero', 'calculá', 'calculame', 'resolvé', 'resuelve', 'por favor',
    'podés', 'puedes', 'podrías', 'nuevo', 'nueva', 'vertical', 'verticales', '=', '¿', '¡',
    'a', 'an', 'the', 'of', 'with', 'load', 'create', 'build', 'make', 'model', 'draw', 'i need', 'i want', 'give me', 'please', 'carrying', 'under', 'analyze', 'analyse', 'solve',
    'can you', 'could you', 'would you', 'set up', 'new', 'vertically',
    'do', 'da', 'com', 'uma', 'um', 'crie', 'criar', 'faça', 'fazer', 'gere', 'modele', 'modelar', 'desenhe', 'desenhar', 'preciso de', 'preciso', 'quero', 'calcule', 'resolva',
    'pode', 'poderia', 'novo', 'nova', 'verticais', 'tanto',
  ]],
];

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replace(/ /g, '\\s+');
const END = String.raw`(?![\p{L}\p{N}²³^/·*-])`;
const FORCE_UNIT = String.raw`(kn|kgf|n)`;
const JOINED = String.raw`(?:\s*|-)`;

/** Read as a number only before a unit: "dos metros" is 2 m and "dos vigas" is left unread. */
const NUMBER_WORDS: Record<string, number> = {
  un: 1, uno: 1, una: 1, um: 1, uma: 1, one: 1, dos: 2, dois: 2, duas: 2, two: 2, tres: 3, three: 3, cuatro: 4, quatro: 4, four: 4, cinco: 5, five: 5, seis: 6, six: 6,
  siete: 7, sete: 7, seven: 7, ocho: 8, oito: 8, eight: 8, nueve: 9, nove: 9, nine: 9, diez: 10, dez: 10, ten: 10, once: 11, onze: 11, eleven: 11, doce: 12, doze: 12, twelve: 12,
};

function patterns() {
  return {
    words: PHRASES
      .flatMap(([kind, list]) => list.map((phrase) => ({ phrase: fold(phrase), kind })))
      .sort((a, b) => b.phrase.length - a.phrase.length)
      .map(({ phrase, kind }) => ({ re: new RegExp(`${escaped(phrase)}${/[\p{L}\p{N}]$/u.test(phrase) ? '(?![\\p{L}\\p{N}])' : ''}`, 'yu'), kind })),
    number: /(\d+)(?:[.,](\d+))?/yu,
    numberWord: new RegExp(String.raw`(${Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length).join('|')})(?![\p{L}\p{N}])`, 'yu'),
    nextNumber: new RegExp(String.raw`\s*(?:\d|(?:${Object.keys(NUMBER_WORDS).join('|')})(?![\p{L}\p{N}]))`, 'yu'),
    halfBefore: /\s+and\s+a\s+half(?![\p{L}\p{N}])/yu,
    halfAfter: /\s+(?:y\s+medi[oa]|e\s+mei[oa])(?![\p{L}\p{N}])/yu,
    line: new RegExp(String.raw`${JOINED}${FORCE_UNIT}\s*(?:\/\s*ml|\/\s*m|por\s+metro|per\s+meter|per\s+metre|por\s+m|per\s+m)${END}`, 'yu'),
    force: new RegExp(String.raw`${JOINED}${FORCE_UNIT}${END}`, 'yu'),
    length: new RegExp(String.raw`${JOINED}(millimetres|millimeters|centimetres|centimeters|milimetros|centimetros|metros|meters|metres|metro|meter|metre|mts|mm|cm|mt|m)${END}`, 'yu'),
  };
}
let built: ReturnType<typeof patterns> | undefined;

const KN: Record<string, number> = { kn: 1, n: 0.001, kgf: 0.00980665 };
const METRES: Record<string, number> = { mm: 0.001, millimetres: 0.001, millimeters: 0.001, milimetros: 0.001, cm: 0.01, centimetres: 0.01, centimeters: 0.01, centimetros: 0.01 };

const MAX_LENGTH = 240;

function lex(original: string): Token[] | null {
  const text = fold(original.toLowerCase());
  if (text.length !== original.length) return null;
  const { words, number: NUMBER, numberWord: NUMBER_WORD, nextNumber: NEXT_NUMBER, halfBefore: HALF_BEFORE, halfAfter: HALF_AFTER, line: LINE, force: FORCE, length: LENGTH } = (built ??= patterns());
  const at = (re: RegExp, i: number) => { re.lastIndex = i; return re.exec(text); };
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    if (/\s/u.test(text[i]!)) { i++; continue; }
    const start = i;
    const digits = at(NUMBER, i), spelled = digits ? null : at(NUMBER_WORD, i);
    const n = digits ?? spelled;
    if (n) {
      // A separator before exactly three digits may group thousands or mark decimals: 6.000 mm is not read.
      if (digits?.[2]?.length === 3) return null;
      let value = digits ? Number(digits[2] ? `${digits[1]}.${digits[2]}` : digits[1]) : NUMBER_WORDS[spelled![1]!]!;
      let after = i + n[0].length;
      const half = at(HALF_BEFORE, after);
      if (half) { value += 0.5; after += half[0].length; }
      const line = at(LINE, after), force = line ? null : at(FORCE, after), length = line || force ? null : at(LENGTH, after);
      const unit = line ?? force ?? length;
      if (unit && value > 0) {
        i = after + unit[0].length;
        const andHalf = length && !half && METRES[length[1]!] === undefined ? at(HALF_AFTER, i) : null;
        if (andHalf) { value += 0.5; i += andHalf[0].length; }
        const from = original.slice(start, i);
        if (line) tokens.push({ t: 'line', v: value * KN[line[1]!]!, from });
        else if (force) tokens.push({ t: 'force', v: value * KN[force[1]!]!, from });
        else tokens.push({ t: 'length', v: value * (METRES[length![1]!] ?? 1), from });
        continue;
      }
      // "un 7 metro" is not an article before a length: a number in words is never followed by another.
      if (digits || at(NEXT_NUMBER, after)) return null;
    }
    const word = words.find((entry) => at(entry.re, i));
    if (!word) return null;
    i += at(word.re, i)![0].length;
    tokens.push({ ...word.kind, from: original.slice(start, i) } as Token);
  }
  return tokens;
}

const only = <T extends Token['t']>(tokens: Token[], t: T) => tokens.filter((x): x is Extract<Token, { t: T }> => x.t === t);
const split = (tokens: Token[], t: 'break' | 'stop') => tokens.reduce<Token[][]>((all, token) => { if (token.t === t) all.push([]); else all.at(-1)!.push(token); return all; }, [[]]);

type Sense = Extract<Token, { t: 'direction' }>;
interface Read { load: StatedLoad; own: boolean }

/** One sense for the clause, or `false` when it names two that differ. */
function sense(directions: Sense[]): Sense | null | false {
  return directions.every((d) => d.v === directions[0]!.v) ? directions[0] ?? null : false;
}

/**
 * The loads of one sentence. A sense written right after the verb ("apply downward 2 kN/m and
 * 4 kN at the tip") is that of every load after it that names none; one alone in its clause
 * ("…, upward") is that of the only load of the sentence. `false`: the sentence is not read.
 */
function loadsOf(sentence: Token[], cantilever: boolean): { loads: Read[]; all: Sense | null } | false {
  let lead: Sense | null = null, all: Sense | null = null, leadFrom = 0;
  const rest: Token[] = [];
  for (let k = 0; k < sentence.length; k++) {
    const token = sentence[k]!, next = sentence[k + 1];
    if (token.t === 'all') {
      if (all || next?.t !== 'direction') return false;
      all = next;
      k++;
    } else if (token.t === 'verb' && next?.t === 'direction') {
      if (lead) return false;
      lead = next;
      leadFrom = rest.length;
      k++;
    } else {
      rest.push(token);
    }
  }
  const loads: Read[] = [];
  let trailing: Sense | null = null;
  for (const clause of split(rest, 'break')) {
    const lines = only(clause, 'line'), forces = only(clause, 'force'), places = only(clause, 'place'), nouns = only(clause, 'noun'), covers = only(clause, 'cover');
    const direction = sense(only(clause, 'direction'));
    if (direction === false) return false;
    if (only(clause, 'role').length && !only(clause, 'length').length) return false;
    const load = lines[0] ?? forces[0];
    if (lines.length + forces.length > 1 || places.length > 1 || covers.length > 1) return false;
    if (!load) {
      if (places.length || nouns.length || covers.length) return false;
      if (direction) {
        if (trailing || clause.some((x) => x.t !== 'direction' && x.t !== 'filler')) return false;
        trailing = direction;
      }
      continue;
    }
    if (nouns.some((noun) => noun.v !== load.t)) return false;
    // "self-weight of 2 kN/m" gives the weight as a load: it is neither the switch nor a load to add.
    const weight = clause.findIndex((x) => x.t === 'selfWeight');
    if (weight !== -1 && weight < clause.indexOf(load)) return false;
    const said = direction ?? (rest.indexOf(load) >= leadFrom ? lead : null);
    const base = { value: load.v, from: load.from, direction: said?.v ?? 'down', directionFrom: said?.from ?? null } as const;
    if (load.t === 'line') {
      if (places.length) return false;
      loads.push({ load: { kind: 'line', ...base, place: 'span' }, own: !!direction });
      continue;
    }
    const place = places[0];
    if (!place || covers.length) return false;
    if (place.v === 'mid' ? cantilever : !cantilever) return false;
    loads.push({ load: { kind: 'point', ...base, from: `${load.from} ${place.from}`, place: place.v === 'mid' ? 'mid' : 'tip' }, own: !!direction });
  }
  if (lead && !loads.length) return false;
  if (trailing) {
    const [one, ...more] = loads;
    if (!one || more.length || one.load.directionFrom !== null) return false;
    one.load = { ...one.load, direction: trailing.v, directionFrom: trailing.from };
    one.own = true;
  }
  return { loads, all };
}

/** Null unless every word typed is one the reader knows and no value is left open. */
export function readRequest(typed: string): StatedRequest | null {
  const original = typed.normalize('NFC').trim().replace(/\.$/u, '').trimEnd();
  if (!original || original.length > MAX_LENGTH) return null;
  const tokens = lex(original);
  if (!tokens) return null;

  const structures = only(tokens, 'structure'), lengths = only(tokens, 'length'), supports = only(tokens, 'supports'), weights = only(tokens, 'selfWeight');
  if (structures.length !== 1 || lengths.length !== 1 || supports.length > 1 || weights.length > 1) return null;
  const structure = structures[0]!, cantilever = structure.v === 'cantilever';
  if (cantilever ? supports.length : only(tokens, 'fixity').length) return null;

  const read: Read[] = [];
  let all: Sense | null = null;
  for (const sentence of split(tokens, 'stop')) {
    const got = loadsOf(sentence, cantilever);
    if (!got || (got.all && all)) return null;
    all ??= got.all;
    read.push(...got.loads);
  }
  if (all) {
    // "Both loads act downward" is said of two loads, and of none that names another sense.
    if (read.length < 2 || read.some((r) => r.own && r.load.direction !== all!.v)) return null;
    for (const r of read) if (!r.own) r.load = { ...r.load, direction: all.v, directionFrom: all.from };
  }
  const loads = read.map((r) => r.load);
  if (loads.filter((l) => l.kind === 'line').length > 1 || loads.filter((l) => l.kind === 'point').length > 1) return null;
  const weight = weights[0];
  if (weight?.only && loads.length) return null;

  return {
    structure: { value: structure.v, from: structure.from },
    length: { value: lengths[0]!.v, from: lengths[0]!.from },
    supports: supports[0] ? { value: 'simple', from: supports[0].from } : null,
    selfWeight: weight ? { value: weight.v, from: weight.from } : null,
    loads,
  };
}
