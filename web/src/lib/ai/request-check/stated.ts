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
  | { t: 'length'; v: number }
  | { t: 'role' }
  | { t: 'line'; v: number }
  | { t: 'force'; v: number }
  | { t: 'noun'; v: 'line' | 'force' }
  | { t: 'direction'; v: Direction }
  | { t: 'place'; v: 'tip' | 'end' | 'mid' }
  | { t: 'selfWeight'; v: boolean; only: boolean }
  | { t: 'filler' }
  | { t: 'break' }
);
type Without<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type Kind = Without<Token, 'from'>;

const fold = (s: string) => [...s].map((c) => c.normalize('NFD').replace(/\p{M}/gu, '')).join('');

const PHRASES: Array<[Kind, string[]]> = [
  [{ t: 'structure', v: 'cantilever' }, ['voladizo', 'ménsula', 'viga en voladizo', 'viga en ménsula', 'cantilever', 'cantilever beam', 'cantilevered beam', 'balanço', 'viga em balanço']],
  [{ t: 'structure', v: 'beam' }, ['viga', 'beam']],
  [{ t: 'supports' }, ['simplemente apoyada', 'simplemente apoyado', 'biapoyada', 'biapoyado', 'bi-apoyada', 'simply supported', 'simply-supported', 'simplesmente apoiada', 'simplesmente apoiado', 'biapoiada', 'biapoiado', 'bi-apoiada']],
  [{ t: 'role' }, ['luz', 'largo', 'longitud', 'span', 'spanning', 'long', 'length', 'vão', 'comprimento']],
  [{ t: 'noun', v: 'line' }, ['carga distribuida', 'carga uniformemente distribuida', 'carga uniforme', 'carga repartida', 'carga uniformemente repartida', 'carga lineal', 'distributed load', 'uniformly distributed load', 'uniform load', 'line load', 'udl', 'carga linear']],
  [{ t: 'noun', v: 'force' }, ['carga puntual', 'carga concentrada', 'fuerza puntual', 'fuerza', 'point load', 'concentrated load', 'point force', 'force', 'carga pontual', 'força', 'força concentrada']],
  [{ t: 'direction', v: 'down' }, ['hacia abajo', 'downward', 'downwards', 'para baixo']],
  [{ t: 'direction', v: 'up' }, ['hacia arriba', 'upward', 'upwards', 'para cima']],
  [{ t: 'place', v: 'tip' }, ['en la punta', 'en su punta', 'en el extremo libre', 'en su extremo libre', 'at the tip', 'at its tip', 'at the free end', 'at its free end', 'na ponta', 'na extremidade livre']],
  [{ t: 'place', v: 'end' }, ['en el extremo', 'at the end', 'na extremidade']],
  [{ t: 'place', v: 'mid' }, [
    'en el centro', 'en el medio', 'al centro', 'en el centro de la luz', 'en el medio de la luz', 'en la mitad de la luz', 'a mitad de la luz', 'en el centro del vano',
    'at midspan', 'at mid-span', 'at mid span', 'at the midspan', 'in the middle', 'at the middle', 'at the center', 'at the centre', 'at the middle of the span', 'in the middle of the span', 'at the center of the span', 'at the centre of the span',
    'no meio do vão', 'no meio', 'no centro', 'a meio vão', 'no centro do vão',
  ]],
  [{ t: 'selfWeight', v: true, only: false }, [
    'con peso propio', 'con su peso propio', 'con el peso propio', 'incluyendo el peso propio', 'incluyendo su peso propio', 'incluido el peso propio',
    'with self-weight', 'with self weight', 'with its self-weight', 'including self-weight', 'including self weight', 'including its self-weight', 'plus self-weight',
    'com peso próprio', 'com o peso próprio', 'incluindo o peso próprio', 'incluindo peso próprio',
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
  [{ t: 'break' }, [',', 'y', 'e', 'and']],
  [{ t: 'filler' }, [
    'de', 'del', 'con', 'una', 'un', 'la', 'el', 'su', 'carga', 'creá', 'crear', 'armá', 'armame', 'hacé', 'haceme', 'generá', 'modelá', 'dibujá', 'necesito', 'quiero', 'calculá', 'calculame', 'resolvé', 'resuelve', 'por favor',
    'a', 'an', 'the', 'of', 'with', 'load', 'create', 'build', 'make', 'model', 'draw', 'i need', 'i want', 'give me', 'please', 'carrying', 'under', 'analyze', 'analyse', 'solve',
    'do', 'da', 'com', 'uma', 'um', 'crie', 'criar', 'faça', 'gere', 'modele', 'desenhe', 'preciso de', 'preciso', 'quero', 'calcule', 'resolva',
  ]],
];

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replace(/ /g, '\\s+');
const END = String.raw`(?![\p{L}\p{N}²³^/·*-])`;
const FORCE_UNIT = String.raw`(kn|kgf|n)`;

function patterns() {
  return {
    words: PHRASES
      .flatMap(([kind, list]) => list.map((phrase) => ({ phrase: fold(phrase), kind })))
      .sort((a, b) => b.phrase.length - a.phrase.length)
      .map(({ phrase, kind }) => ({ re: new RegExp(`${escaped(phrase)}${/[\p{L}\p{N}]$/u.test(phrase) ? '(?![\\p{L}\\p{N}])' : ''}`, 'yu'), kind })),
    number: /(\d+)(?:[.,](\d+))?/yu,
    line: new RegExp(String.raw`\s*${FORCE_UNIT}\s*(?:\/\s*ml|\/\s*m|por\s+metro|per\s+meter|per\s+metre|por\s+m|per\s+m)${END}`, 'yu'),
    force: new RegExp(String.raw`\s*${FORCE_UNIT}${END}`, 'yu'),
    length: new RegExp(String.raw`\s*(millimetres|millimeters|centimetres|centimeters|milimetros|centimetros|metros|meters|metres|metro|meter|metre|mts|mm|cm|mt|m)${END}`, 'yu'),
  };
}
let built: ReturnType<typeof patterns> | undefined;

const KN: Record<string, number> = { kn: 1, n: 0.001, kgf: 0.00980665 };
const METRES: Record<string, number> = { mm: 0.001, millimetres: 0.001, millimeters: 0.001, milimetros: 0.001, cm: 0.01, centimetres: 0.01, centimeters: 0.01, centimetros: 0.01 };

const MAX_LENGTH = 240;

function lex(original: string): Token[] | null {
  const text = fold(original.toLowerCase());
  if (text.length !== original.length) return null;
  const { words, number: NUMBER, line: LINE, force: FORCE, length: LENGTH } = (built ??= patterns());
  const at = (re: RegExp, i: number) => { re.lastIndex = i; return re.exec(text); };
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    if (/\s/u.test(text[i]!)) { i++; continue; }
    const start = i;
    const n = at(NUMBER, i);
    if (n) {
      // A separator before exactly three digits may group thousands or mark decimals: 6.000 mm is not read.
      if (n[2]?.length === 3) return null;
      const value = Number(n[2] ? `${n[1]}.${n[2]}` : n[1]);
      const after = i + n[0].length;
      const line = at(LINE, after), force = line ? null : at(FORCE, after), length = line || force ? null : at(LENGTH, after);
      const unit = line ?? force ?? length;
      if (!unit || !(value > 0)) return null;
      i = after + unit[0].length;
      const from = original.slice(start, i);
      if (line) tokens.push({ t: 'line', v: value * KN[line[1]!]!, from });
      else if (force) tokens.push({ t: 'force', v: value * KN[force[1]!]!, from });
      else tokens.push({ t: 'length', v: value * (METRES[length![1]!] ?? 1), from });
      continue;
    }
    const word = words.find((entry) => at(entry.re, i));
    if (!word) return null;
    i += at(word.re, i)![0].length;
    tokens.push({ ...word.kind, from: original.slice(start, i) } as Token);
  }
  return tokens;
}

const only = <T extends Token['t']>(tokens: Token[], t: T) => tokens.filter((x): x is Extract<Token, { t: T }> => x.t === t);

/** Null unless every word typed is one the reader knows and no value is left open. */
export function readRequest(typed: string): StatedRequest | null {
  const original = typed.normalize('NFC').trim().replace(/\.$/u, '').trimEnd();
  if (!original || original.length > MAX_LENGTH) return null;
  const tokens = lex(original);
  if (!tokens) return null;

  const structures = only(tokens, 'structure'), lengths = only(tokens, 'length'), supports = only(tokens, 'supports'), weights = only(tokens, 'selfWeight');
  if (structures.length !== 1 || lengths.length !== 1 || supports.length > 1 || weights.length > 1) return null;
  const structure = structures[0]!;
  if (structure.v === 'cantilever' && supports.length) return null;

  const loads: StatedLoad[] = [];
  const clauses = tokens.reduce<Token[][]>((all, token) => { if (token.t === 'break') all.push([]); else all.at(-1)!.push(token); return all; }, [[]]);
  for (const clause of clauses) {
    const lines = only(clause, 'line'), forces = only(clause, 'force'), directions = only(clause, 'direction'), places = only(clause, 'place'), nouns = only(clause, 'noun');
    if (only(clause, 'role').length && !only(clause, 'length').length) return null;
    const load = lines[0] ?? forces[0];
    if (lines.length + forces.length > 1 || directions.length > 1 || places.length > 1) return null;
    if (!load) { if (directions.length || places.length || nouns.length) return null; continue; }
    if (nouns.some((noun) => noun.v !== load.t)) return null;
    const direction = directions[0];
    const base = { value: load.v, from: load.from, direction: direction?.v ?? 'down', directionFrom: direction?.from ?? null } as const;
    if (load.t === 'line') {
      if (places.length) return null;
      loads.push({ kind: 'line', ...base, place: 'span' });
      continue;
    }
    const place = places[0];
    if (!place) return null;
    const cantilever = structure.v === 'cantilever';
    if (place.v !== 'mid' && !cantilever) return null;
    loads.push({ kind: 'point', ...base, from: `${load.from} ${place.from}`, place: place.v === 'mid' ? 'mid' : 'tip' });
  }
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
