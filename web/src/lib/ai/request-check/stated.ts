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
  /** Null when the end that is fixed was not written; written, it is the left one: no other is read. */
  fixedEnd: Stated<'left'> | null;
  /** Null when the supports were not written. */
  supports: Stated<'simple'> | null;
  selfWeight: Stated<boolean> | null;
  loads: StatedLoad[];
}

type Token = { from: string } & (
  | { t: 'structure'; v: Structure; left?: true }
  | { t: 'cantilevered' }
  | { t: 'supports' }
  | { t: 'fixity'; left: boolean }
  | { t: 'length'; v: number }
  | { t: 'role' }
  | { t: 'line'; v: number }
  | { t: 'force'; v: number }
  | { t: 'noun'; v: 'line' | 'force' | 'any' }
  | { t: 'direction'; v: Direction }
  | { t: 'place'; v: 'tip' | 'end' | 'mid'; beside: boolean }
  | { t: 'cover' }
  | { t: 'selfWeight'; v: boolean; only: boolean; bare: boolean; within?: true }
  | { t: 'verb'; sense: boolean }
  | { t: 'all'; both: boolean }
  | { t: 'with' }
  | { t: 'filler' }
  | { t: 'unread' }
  | { t: 'break' }
  | { t: 'stop' }
);
type Without<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type Kind = Without<Token, 'from'>;

const fold = (s: string) => [...s].map((c) => c.normalize('NFD').replace(/\p{M}/gu, '')).join('');

/** Every way of saying one part after another: `each(['sin', 'sin contar'], ['', 'el'], ['peso propio'])`. */
const each = (...parts: string[][]) => parts.reduce<string[]>((all, part) => all.flatMap((a) => part.map((b) => `${a} ${b}`.trim())), ['']);

/**
 * Every word the reader knows. A fixed end is known on the left only, where the tools put it, a
 * load "over" something only as the whole member, and no word of negation, of part or of another
 * place is here: such a sentence is left unread, never read without it. A word that leaves
 * something out is known only together with the self-weight it leaves out, and "load" only beside
 * a value: "ignore the self-weight and the load" is not read as the first half of itself.
 *
 * Built when first read and not when the module loads: a call at the top of the module cannot be
 * dropped from a build that has the reader's switch off, and its lists would stay in it.
 */
function phrases(): Array<[Kind, string[]]> {
  const WEIGHT = [
    ...each(['', 'el', 'su'], ['peso propio']),
    ...each(['', 'its', 'the'], ['self-weight', 'self weight', 'own weight']),
    ...each(['', 'o', 'seu', 'o seu'], ['peso próprio']),
  ];
  const COUNTED = [
    ...each(['con', 'considerando', 'considerá', 'contando', 'más', 'teniendo en cuenta'], ['', 'el', 'su'], ['peso propio']),
    ...each(['with', 'plus', 'considering', 'consider', 'counting'], ['', 'its', 'the'], ['self-weight', 'self weight', 'own weight']),
    ...each(['com', 'considerando', 'considere', 'contando', 'mais'], ['', 'o', 'seu', 'o seu'], ['peso próprio']),
    ...each(WEIGHT, ['considerado', 'considered']),
  ];
  const WITHIN = [
    ...each(['incluyendo', 'incluido', 'incluí', 'que incluye', 'que incluyen'], ['', 'el', 'su'], ['peso propio']),
    ...each(['including', 'include', 'inclusive of', 'that includes', 'which includes'], ['', 'its', 'the'], ['self-weight', 'self weight', 'own weight']),
    ...each(['incluindo', 'inclua', 'que inclui', 'que incluem'], ['', 'o', 'seu', 'o seu'], ['peso próprio']),
    ...each(WEIGHT, ['incluido', 'included', 'incluído']),
  ];
  const LEFT_OUT = [
    ...each(['sin', 'sin considerar', 'sin contar', 'sin incluir', 'sin tener en cuenta', 'despreciando', 'despreciá', 'ignorando', 'ignorá', 'excluyendo'], ['', 'el', 'su'], ['peso propio']),
    ...each(['without', 'without considering', 'without counting', 'ignoring', 'ignore', 'neglecting', 'neglect', 'excluding', 'exclude', 'disregarding', 'disregard', 'not counting', 'not including'], ['', 'its', 'the'], ['self-weight', 'self weight', 'own weight']),
    ...each(['sem', 'sem considerar', 'sem contar', 'sem incluir', 'desprezando', 'despreze', 'desconsiderando', 'desconsidere', 'ignorando', 'ignore', 'excluindo'], ['', 'o', 'seu', 'o seu'], ['peso próprio']),
    ...each(WEIGHT, ['excluido', 'despreciado', 'excluded', 'neglected', 'ignored', 'excluído', 'desprezado']),
    'no self-weight', 'no self weight',
  ];
  const ACTING = ['', 'actuando', 'apuntando', 'dirigida', 'dirigido', 'dirigidas', 'dirigidos', 'orientada', 'orientado', 'que actúa', 'que actúan', 'que apunta', 'acting', 'pointing', 'directed', 'straight', 'acting straight', 'pointing straight', 'that acts', 'atuando', 'apontando', 'que atua', 'que atuam'];
  const OF_THE_BEAM = ['', 'de la luz', 'de la viga', 'del vano', 'del tramo'];

  return [
    [{ t: 'structure', v: 'cantilever' }, [
      'voladizo', 'ménsula', 'viga en voladizo', 'viga en ménsula', 'viga empotrada en un extremo y libre en el otro',
      'cantilever', 'cantilever beam', 'cantilevered beam', 'beam cantilevering', 'cantilevering beam', 'beam fixed at one end and free at the other',
      'balanço', 'viga em balanço', 'viga engastada numa extremidade e livre na outra',
    ]],
    [{ t: 'structure', v: 'cantilever', left: true }, [
      'viga empotrada a la izquierda y libre a la derecha', 'beam fixed at the left and free at the right', 'beam fixed at the left end and free at the right end', 'viga engastada à esquerda e livre à direita',
    ]],
    [{ t: 'structure', v: 'beam' }, ['viga', 'beam']],
    [{ t: 'cantilevered' }, ['en voladizo', 'en ménsula', 'cantilevered', 'em balanço']],
    [{ t: 'supports' }, [
      'simplemente apoyada', 'simplemente apoyado', 'biapoyada', 'biapoyado', 'bi-apoyada', ...each(['', 'entre', 'sobre'], ['dos apoyos simples', 'dos apoyos']),
      'simply supported', 'simply-supported', ...each(['', 'on', 'between'], ['two simple supports', 'two supports']), 'pinned at one end and on a roller at the other', 'with a pin at one end and a roller at the other',
      ...each(['', 'on'], ['a pin and a roller', 'a pin and roller', 'pin and roller', 'pin and roller supports']),
      'simplesmente apoiada', 'simplesmente apoiado', 'biapoiada', 'biapoiado', 'bi-apoiada', ...each(['', 'sobre', 'entre'], ['dois apoios simples', 'dois apoios']),
    ]],
    [{ t: 'fixity', left: false }, ['from a wall']],
    [{ t: 'fixity', left: true }, [
      'empotrada a la izquierda', 'empotrado a la izquierda', 'empotrada en el extremo izquierdo', 'empotrado en el extremo izquierdo', 'empotrada en su extremo izquierdo', 'empotrado en su extremo izquierdo', 'libre a la derecha',
      'fixed at the left', 'fixed at the left end', 'fixed at its left end', 'free at the right', 'free at the right end',
      'engastada à esquerda', 'engastado à esquerda', 'engastada na extremidade esquerda', 'engastado na extremidade esquerda', 'livre à direita',
    ]],
    [{ t: 'role' }, ['luz', 'largo', 'longitud', 'separados', 'separadas', 'span', 'spanning', 'long', 'length', 'apart', 'projecting', 'extending', 'vão', 'comprimento', 'l =', 'l=']],
    [{ t: 'noun', v: 'line' }, [
      'carga distribuida', 'carga uniformemente distribuida', 'carga uniforme', 'carga repartida', 'carga uniformemente repartida', 'carga lineal', 'uniforme', 'uniformes', 'uniformemente',
      'distribuida', 'distribuidas', 'distribuido', 'distribuidos', 'repartida', 'repartidas', 'repartido', 'repartidos',
      'distributed load', 'uniformly distributed load', 'uniform load', 'line load', 'udl', 'uniform', 'uniformly', 'uniformly at', 'distributed',
      'carga linear', 'distribuída', 'distribuídas', 'distribuído', 'distribuídos', 'q',
    ]],
    [{ t: 'noun', v: 'force' }, [
      'carga puntual', 'carga concentrada', 'fuerza puntual', 'fuerza', 'puntual', 'puntuales', 'concentrada', 'concentradas',
      'point load', 'concentrated load', 'point force', 'force',
      'carga pontual', 'força', 'força concentrada', 'pontual', 'pontuais', 'p',
    ]],
    // Without its accent "cargá" is this same word: the two are read alike, beside a value.
    [{ t: 'noun', v: 'any' }, ['carga', 'load']],
    [{ t: 'direction', v: 'down' }, [
      ...each(ACTING, ['hacia abajo', 'para abajo', 'downward', 'downwards', 'down', 'para baixo']),
      'descendente', 'descendentes', 'de arriba hacia abajo', 'de cima para baixo', '↓',
    ]],
    [{ t: 'direction', v: 'up' }, [
      ...each(ACTING, ['hacia arriba', 'para arriba', 'upward', 'upwards', 'up', 'para cima']),
      'ascendente', 'ascendentes', 'de abajo hacia arriba', 'succión', 'de succión', 'uplift', 'suction', 'de baixo para cima', 'sucção', 'de sucção', '↑',
    ]],
    [{ t: 'place', v: 'tip', beside: false }, [
      'en la punta', 'en su punta', 'en la punta libre', 'en el extremo libre', 'en su extremo libre', 'en su extremo', 'donde termina', ...each(['en la punta', 'en el extremo', 'en el extremo libre'], ['del voladizo']),
      'at the tip', 'at its tip', 'at the very tip', 'on the tip', 'at the free end', 'at its free end', 'on the free end', 'on its free end', 'at the very end', ...each(['at the tip', 'at the end', 'at the free end'], ['of the cantilever']),
      'na ponta', 'na ponta livre', 'na extremidade livre', 'no extremo livre', ...each(['na ponta', 'na extremidade', 'na extremidade livre'], ['do balanço']),
    ]],
    [{ t: 'place', v: 'end', beside: false }, ['en el extremo', 'at the end', 'na extremidade']],
    [{ t: 'place', v: 'tip', beside: true }, ['tip']],
    [{ t: 'place', v: 'mid', beside: true }, ['centrada', 'centrado', 'central', 'midspan', 'mid-span', 'centred', 'centered']],
    [{ t: 'place', v: 'mid', beside: false }, [
      ...each(['en el centro', 'en el medio', 'en la mitad', 'en el punto medio', 'en su centro', 'en su punto medio', 'al centro', 'al medio', 'a la mitad', 'a mitad'], OF_THE_BEAM),
      'at midspan', 'at mid-span', 'at mid span', 'at the midspan',
      ...each(['in the middle', 'at the middle', 'at the center', 'at the centre', 'in the center', 'in the centre', 'at the midpoint'], ['', 'of the span', 'of the beam']),
      ...each(['halfway along'], ['', 'the span', 'the beam', 'it']), 'at its center', 'at its centre', 'at its middle', 'at its midpoint', 'halfway',
      'no meio do vão', 'no meio', 'no centro', 'a meio vão', 'no centro do vão', 'no meio da viga', 'no centro da viga', 'na metade do vão', 'na metade da viga', 'no ponto médio',
    ]],
    [{ t: 'cover' }, [
      'en todo el largo', 'en toda la luz', 'en toda su longitud', 'en toda la longitud', 'en toda la viga', 'en todo el vano', 'a lo largo de toda la viga', 'a lo largo de toda la luz', 'sobre toda la luz',
      'throughout', 'along its full length', 'along the full length', 'along its whole length', 'along the whole span', 'along the full span', 'along the entire span', 'over the whole beam', 'over the entire beam', 'over the full span', 'over the whole span', 'over the entire span', 'over its full length', 'over the full length',
      'em todo o vão', 'em todo o comprimento', 'em toda a viga', 'em toda a extensão', 'ao longo de todo o vão', 'ao longo de toda a viga', 'ao longo de todo o comprimento',
    ]],
    [{ t: 'selfWeight', v: true, only: false, bare: true }, WEIGHT],
    [{ t: 'selfWeight', v: true, only: false, bare: false }, COUNTED],
    [{ t: 'selfWeight', v: true, only: false, bare: false, within: true }, WITHIN],
    [{ t: 'selfWeight', v: true, only: true, bare: false }, [
      'solo con su peso propio', 'solo con el peso propio', 'solo con peso propio', 'solamente con su peso propio',
      'under its self-weight only', 'under self-weight only', 'under its own weight only', 'with self-weight only', 'with its self-weight only',
      'apenas com o peso próprio', 'apenas com peso próprio', 'só com o peso próprio', 'somente com o peso próprio',
    ]],
    [{ t: 'selfWeight', v: false, only: false, bare: false }, LEFT_OUT],
    [{ t: 'verb', sense: false }, [
      'aplicá', 'aplicar', 'aplicale', 'poné', 'ponele', 'colocá', 'colocale', 'cargala', 'cargalo', 'repartí', 'repartile',
      'apply', 'put', 'place', 'load it',
      'aplique', 'coloque', 'ponha', 'carregue',
    ]],
    [{ t: 'verb', sense: true }, ['tirá', 'tirale', 'tirar', 'empujá', 'empujale', 'empujar', 'pull', 'push', 'puxe', 'puxar', 'empurre', 'empurrar']],
    [{ t: 'all', both: true }, [
      'ambas cargas actúan', 'las dos cargas actúan', 'ambas actúan', 'ambas van', 'las dos van',
      'both loads act', 'both act', 'both loads acting', 'both acting',
      'ambas as cargas atuam', 'as duas cargas atuam', 'ambas atuam',
    ]],
    [{ t: 'all', both: false }, ['actúan', 'van', 'atuam']],
    // "Draw up a beam" and "put down 2 kN/m" name no sense of a load for certain.
    [{ t: 'unread' }, each(['draw', 'make', 'build', 'model', 'create', 'put', 'place'], ['up', 'down'])],
    [{ t: 'break' }, [',', 'y', 'e', 'and', 'plus', 'quanto']],
    [{ t: 'stop' }, ['.', '?', '!', ';']],
    [{ t: 'with' }, ['con', 'with', 'com']],
    [{ t: 'filler' }, [
      'de', 'del', 'una', 'un', 'la', 'el', 'su', 'en un', 'en una', 'creá', 'crear', 'armá', 'armar', 'armame', 'hacé', 'hacer', 'haceme', 'generá', 'modelá', 'modelar', 'modelame', 'dibujá', 'dibujar', 'dibujame', 'necesito', 'quiero', 'calculá', 'calculame', 'resolvé', 'resuelve', 'por favor',
      'podés', 'puedes', 'podrías', 'nuevo', 'nueva', 'vertical', 'verticales', '=', ':', '¿', '¡',
      'me', 'hacés', 'haces', 'armás', 'armas', 'dibujás', 'dibujas', 'modelás', 'modelas', 'generás', 'generas', 'creás', 'creas', 'calculás', 'calculas',
      ...each(['como', 'por', 'de', 'para un', 'para este', 'para el'], ['ejemplo']), 'sometida a', 'sujeta a', 'soportando', 'que soporta',
      'a', 'an', 'the', 'of', 'create', 'build', 'make', 'model', 'draw', 'i need', 'i want', 'give me', 'please', 'carrying', 'under', 'analyze', 'analyse', 'solve',
      'can you', 'could you', 'would you', 'set up', 'new', 'vertically',
      ...each(['can', 'could', 'may'], ['i'], ['get', 'have']), 'i would like', "i'd like", ...each(['as an', 'for', 'for this', 'for an'], ['example']), 'taking', 'supporting', 'bearing', 'subjected to', 'loaded with',
      'do', 'da', 'uma', 'um', 'crie', 'criar', 'faça', 'fazer', 'gere', 'modele', 'modelar', 'desenhe', 'desenhar', 'preciso de', 'preciso', 'quero', 'calcule', 'resolva',
      'pode', 'poderia', 'novo', 'nova', 'verticais', 'tanto',
      ...each(['como', 'por', 'para um', 'para este', 'para o'], ['exemplo']), 'submetida a', 'sujeita a', 'suportando',
    ]],
  ];
}

const END = String.raw`(?![\p{L}\p{N}²³^/·*-])`;
const FORCE_UNIT = String.raw`(kn|kgf|n)`;
const JOINED = String.raw`(?:\s*|-)`;

/** Read as a number only before a unit: "dos metros" is 2 m and "dos vigas" is left unread. */
const NUMBER_WORDS: Record<string, number> = {
  un: 1, uno: 1, una: 1, um: 1, uma: 1, one: 1, dos: 2, dois: 2, duas: 2, two: 2, tres: 3, three: 3, cuatro: 4, quatro: 4, four: 4, cinco: 5, five: 5, seis: 6, six: 6,
  siete: 7, sete: 7, seven: 7, ocho: 8, oito: 8, eight: 8, nueve: 9, nove: 9, nine: 9, diez: 10, dez: 10, ten: 10, once: 11, onze: 11, eleven: 11, doce: 12, doze: 12, twelve: 12,
};

const WORD_CHAR = /[\p{L}\p{N}]/u;

function patterns() {
  // By first letter, the longest first: the phrases are over a thousand and each is tried as plain text.
  const words = new Map<string, Array<{ phrase: string; closed: boolean; kind: Kind }>>();
  for (const { phrase, kind } of phrases().flatMap(([kind, list]) => list.map((phrase) => ({ phrase: fold(phrase), kind }))).sort((a, b) => b.phrase.length - a.phrase.length)) {
    const sameStart = words.get(phrase[0]!) ?? [];
    words.set(phrase[0]!, sameStart);
    sameStart.push({ phrase, closed: WORD_CHAR.test(phrase.at(-1)!), kind });
  }
  return {
    words,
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

// Divided, not multiplied: 4800 mm is 4.8 m to the last digit, and 4800 × 0.001 is not.
const PER_KN: Record<string, number> = { kn: 1, n: 1000, kgf: 1 / 0.00980665 };
const PER_METRE: Record<string, number> = { mm: 1000, millimetres: 1000, millimeters: 1000, milimetros: 1000, cm: 100, centimetres: 100, centimeters: 100, centimetros: 100 };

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
        const andHalf = length && !half && PER_METRE[length[1]!] === undefined ? at(HALF_AFTER, i) : null;
        if (andHalf) { value += 0.5; i += andHalf[0].length; }
        const from = original.slice(start, i);
        if (line) tokens.push({ t: 'line', v: value / PER_KN[line[1]!]!, from });
        else if (force) tokens.push({ t: 'force', v: value / PER_KN[force[1]!]!, from });
        else tokens.push({ t: 'length', v: value / (PER_METRE[length![1]!] ?? 1), from });
        continue;
      }
      // "un 7 metro" is not an article before a length: a number in words is never followed by another.
      if (digits || at(NEXT_NUMBER, after)) return null;
    }
    const word = words.get(text[i]!)?.find((entry) => text.startsWith(entry.phrase, i) && !(entry.closed && WORD_CHAR.test(text[i + entry.phrase.length] ?? '')));
    if (!word || word.kind.t === 'unread') return null;
    i += word.phrase.length;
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

/** "A central load of 10 kN" places the load; "a central beam with a load of 10 kN" does not. */
function besideLoad(clause: Token[], place: Token): boolean {
  const passed = (x: Token | undefined) => x?.t === 'filler' || x?.t === 'direction';
  let before = clause.indexOf(place) - 1, after = clause.indexOf(place) + 1;
  while (passed(clause[before])) before--;
  while (passed(clause[after])) after++;
  return [clause[before], clause[after]].some((x) => x?.t === 'noun' || x?.t === 'force');
}

/**
 * The loads of one sentence. A sense written right after the verb ("apply downward 2 kN/m and
 * 4 kN at the tip") is that of every load after it that names none; one alone in its clause
 * ("…, upward") is that of the only load of the sentence; one beside a verb the loads share
 * ("downward act 2 kN/m and 4 kN at the tip") is that of every load that names none. A verb of
 * pushing or pulling says nothing without its sense. A sense after the verb that the next load does
 * not take, or that no load follows, leaves the sentence unread: nothing written is dropped. `false`: the sentence is not read.
 */
function loadsOf(sentence: Token[], cantilever: boolean): { loads: Read[]; all: { sense: Sense; both: boolean } | null } | false {
  let lead: Sense | null = null, all: { sense: Sense; both: boolean } | null = null, leadFrom = 0;
  const rest: Token[] = [];
  for (let k = 0; k < sentence.length; k++) {
    const token = sentence[k]!, next = sentence[k + 1];
    if (token.t === 'all' || (token.t === 'direction' && next?.t === 'all')) {
      const [shared, sense] = token.t === 'all' ? [token, next] : [next as Extract<Token, { t: 'all' }>, token];
      // "…act 2 kN/m downward" says no more than "…2 kN/m downward"; "both act" needs its sense.
      if (sense?.t !== 'direction' && !shared.both) continue;
      if (all || sense?.t !== 'direction') return false;
      all = { sense, both: shared.both };
      k++;
    } else if ((token.t === 'verb' || (token.t === 'noun' && token.v === 'any')) && next?.t === 'direction') {
      if (lead) return false;
      lead = next;
      leadFrom = rest.length;
      k++;
    } else if (token.t === 'verb' && token.sense) {
      return false;
    } else {
      rest.push(token);
    }
  }
  const loads: Read[] = [];
  let trailing: Sense | null = null, followed = false;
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
        if (trailing || clause.some((x) => x.t !== 'direction' && x.t !== 'filler' && x.t !== 'with')) return false;
        trailing = direction;
      }
      continue;
    }
    if (nouns.some((noun) => noun.v !== 'any' && noun.v !== load.t)) return false;
    // "self-weight of 2 kN/m" and "2 kN/m of self-weight" give the weight as a load: neither the switch nor a load to add.
    const weight = clause.findIndex((x) => x.t === 'selfWeight'), at = clause.indexOf(load);
    if (weight !== -1) {
      const apart = clause.slice(Math.min(weight, at) + 1, Math.max(weight, at)).some((x) => x.t === 'with');
      if (!apart && (weight < at || (clause[weight] as Extract<Token, { t: 'selfWeight' }>).bare)) return false;
    }
    const led = !!lead && rest.indexOf(load) >= leadFrom;
    const said = direction ?? (led ? lead : null);
    if (led && !followed && said!.v !== lead!.v) return false;
    followed ||= led;
    const base = { value: load.v, from: load.from, direction: said?.v ?? 'down', directionFrom: said?.from ?? null } as const;
    if (load.t === 'line') {
      if (places.length) return false;
      loads.push({ load: { kind: 'line', ...base, place: 'span' }, own: !!said });
      continue;
    }
    const place = places[0];
    if (!place || covers.length || (place.beside && !besideLoad(clause, place))) return false;
    if (place.v === 'mid' ? cantilever : !cantilever) return false;
    loads.push({ load: { kind: 'point', ...base, from: `${load.from} ${place.from}`, place: place.v === 'mid' ? 'mid' : 'tip' }, own: !!said });
  }
  if (lead && !followed) return false;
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
  const original = typed.normalize('NFC').trim().replace(/\.$/u, '').trimEnd().replace(/\s+/gu, ' ');
  if (!original || original.length > MAX_LENGTH) return null;
  const tokens = lex(original);
  if (!tokens) return null;

  const structures = only(tokens, 'structure'), lengths = only(tokens, 'length'), supports = only(tokens, 'supports'), weights = only(tokens, 'selfWeight'), cantilevered = only(tokens, 'cantilevered');
  if (structures.length !== 1 || lengths.length !== 1 || supports.length > 1 || weights.length > 1 || cantilevered.length > 1) return null;
  // "A 2 m beam, cantilevered" is a cantilever; a cantilever said to be cantilevered again is left unread.
  if (cantilevered.length && structures[0]!.v !== 'beam') return null;
  const structure: Stated<Structure> = cantilevered[0] ? { value: 'cantilever', from: `${structures[0]!.from} ${cantilevered[0].from}` } : { value: structures[0]!.v, from: structures[0]!.from };
  const cantilever = structure.value === 'cantilever';
  if (cantilever ? supports.length : only(tokens, 'fixity').length) return null;

  const read: Read[] = [];
  let all: { sense: Sense; both: boolean } | null = null;
  for (const sentence of split(tokens, 'stop')) {
    const got = loadsOf(sentence, cantilever);
    if (!got || (got.all && all)) return null;
    all ??= got.all;
    read.push(...got.loads);
  }
  if (all) {
    // "Both loads act downward" is said of two loads; "downward act…" of the loads there are; neither of one that names another sense.
    const { sense: shared, both } = all;
    if (read.length < (both ? 2 : 1) || read.some((r) => r.own && r.load.direction !== shared.v)) return null;
    for (const r of read) if (!r.own) r.load = { ...r.load, direction: shared.v, directionFrom: shared.from };
  }
  const loads = read.map((r) => r.load);
  if (loads.filter((l) => l.kind === 'line').length > 1 || loads.filter((l) => l.kind === 'point').length > 1) return null;
  const weight = weights[0];
  if (weight?.only && loads.length) return null;
  // A load «including self-weight» may already hold the weight, or have it added: which one is not read.
  if (weight?.within && loads.length) return null;

  const left = structures[0]!.left ? structures[0]! : only(tokens, 'fixity').find((x) => x.left);
  return {
    structure,
    fixedEnd: left ? { value: 'left', from: left.from } : null,
    length: { value: lengths[0]!.v, from: lengths[0]!.from },
    supports: supports[0] ? { value: 'simple', from: supports[0].from } : null,
    selfWeight: weight ? { value: weight.v, from: weight.from } : null,
    loads,
  };
}
