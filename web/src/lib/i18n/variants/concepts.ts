import { LETTER, casings, escape } from './apply';

/**
 * A technical term a country's codes name otherwise, replaced only where the English text of the same entry
 * is about that concept: «corte» is a shear in one entry and a drawing's section in the next.
 */
export interface TermRule {
  /** Singular and plural, as the base dictionary writes them. */
  from: readonly [string, string];
  to: readonly [string, string];
  when: RegExp;
  /** Left alone where the base text already has this word: «tabiques y muros» would read «muros y muros». */
  unless?: RegExp;
  /** The new noun's gender when it is not the old one's: articles and adjectives beside it follow. */
  becomes?: 'm' | 'f';
}

const TO_MASCULINE: Record<string, string> = {
  la: 'el', las: 'los', una: 'un', unas: 'unos', 'de la': 'del', 'a la': 'al',
  esta: 'este', estas: 'estos', esa: 'ese', esas: 'esos', ninguna: 'ningún', alguna: 'algún', otra: 'otro', otras: 'otros',
  mucha: 'mucho', poca: 'poco', toda: 'todo', misma: 'mismo', nueva: 'nuevo', primera: 'primer', última: 'último', segunda: 'segundo', sola: 'solo', próxima: 'próximo',
  'la mayor': 'el mayor', 'la menor': 'el menor', 'las dos': 'los dos', ambas: 'ambos', 'ninguna de las': 'ninguno de los', 'una sola': 'un solo',
  'la primera': 'el primer', 'la segunda': 'el segundo', 'la última': 'el último', 'la próxima': 'el próximo',
  'toda la': 'todo el', 'todas las': 'todos los', 'la misma': 'el mismo', 'las mismas': 'los mismos',
};
const TO_FEMININE: Record<string, string> = {
  el: 'la', los: 'las', un: 'una', unos: 'unas', del: 'de la', al: 'a la',
  este: 'esta', estos: 'estas', ese: 'esa', esos: 'esas', ningún: 'ninguna', algún: 'alguna', otro: 'otra', otros: 'otras', todo: 'toda',
  'el mayor': 'la mayor', 'el menor': 'la menor', 'los dos': 'las dos', ambos: 'ambas', 'ninguno de los': 'ninguna de las', 'un solo': 'una sola',
  'todo el': 'toda la', 'todos los': 'todas las', 'los mismos': 'las mismas',
};

const ADJECTIVE_STEMS = [
  '\\p{L}+[ai]d', 'mínim', 'máxim', 'necesari', 'opuest', 'provisori', 'positiv', 'negativ', 'continu', 'propuest', 'previ', 'físic', 'complet', 'dispuest', 'secundari',
  'primari', 'mism', 'nul', 'intern', 'extern', 'extrem', 'últim', 'cort', 'pesad', 'esbelt', 'rectangul', 'vací', 'metálic', 'mixt', 'efectiv', 'característic', 'crud', 'nuev',
  'hiperestátic', 'incógnit', 'simultáne', 'medi', 'únic', 'rell?en', 'típic', 'anch', 'medianer', 'traser', 'delanter', 'elástic', 'plástic', 'sol', 'críti?c', 'roscad', 'inscript', 'escrit', 'prescript', 'concéntric', 'sísmic', 'direct', 'tangencial', 'just', 'baj', 'alt',
];

/** Words that end like a participle and are not one agreeing with the noun. */
const NOT_ADJECTIVES = 'cada|cabriadas?|entradas?|salidas?|medidas?|fachadas?|llegadas?|lados?|grados?|apoyos?|estados?|resultados?|tejidos?|nodos?';
/** What may stand between the noun and the adjective that agrees with it. */
const BETWEEN = 'superior|inferior|transversal|longitudinal|vertical|horizontal|normal|interior|exterior|X|Y|de piel|de corte|de cortante|que|no|más|ya|muy|fue|es|está|están|queda|quedan|se toma|son|CHS \\d+(?:,\\d+)?(?: × \\d+(?:,\\d+)?)?|HEB \\d+|IPE \\d+';

const upperFirst = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

/** Every rule in one pass, so that México's tracción → tensión and tensión → esfuerzo do not chain. */
export function applyTermRules(text: string, english: string, rules: readonly TermRule[]): string {
  const lower = text.toLocaleLowerCase();
  const live = rules.filter((r) => r.from.some((f) => lower.includes(f.toLocaleLowerCase())) && r.when.test(english) && !r.unless?.test(text));
  if (live.length === 0) return text;
  const target = new Map<string, { to: string; becomes?: 'm' | 'f' }>();
  for (const { from, to, becomes } of live) {
    const forms = [[from[0], to[0]], [from[1], to[1]], [`${from[0]}(s)`, `${to[0]}(${to[1].slice(to[0].length) || 's'})`]] as const;
    for (const [one, other] of forms) for (const [f, t] of casings(one, other)) target.set(f, { to: t, becomes });
  }
  const nouns = [...target.keys()].sort((a, b) => b.length - a.length).map(escape).join('|');
  const before = [...new Set([...Object.keys(TO_MASCULINE), ...Object.keys(TO_FEMININE)])].sort((a, b) => b.length - a.length).join('|');
  const adjective = `(?!(?:${NOT_ADJECTIVES})(?![${LETTER}]))(?:${ADJECTIVE_STEMS.join('|')})[ao]s?`;
  const pattern = new RegExp(
    `(?<![${LETTER}])(?:(${before})(\\s+))?(${nouns})(?![${LETTER}])((?:,?(?: y| o| e)?(?: (?:${BETWEEN})(?![${LETTER}]))* ${adjective}(?![${LETTER}]))*)`, 'giu',
  );
  return text
    .split(/(\{[^}]*\}|`[^`]*`|https?:\/\/\S+|<[^>]+>)/u)
    .map((part, i) => (i % 2 ? part : part.replace(pattern, (all, lead: string | undefined, gap: string | undefined, noun: string, tail: string) => {
      const hit = target.get(noun);
      if (!hit) return all;
      if (!hit.becomes) return `${lead ?? ''}${gap ?? ''}${hit.to}${tail}`;
      const map = hit.becomes === 'm' ? TO_MASCULINE : TO_FEMININE;
      const swapped = lead && map[lead.toLocaleLowerCase()];
      const head = swapped ? (lead[0] === lead[0].toLocaleUpperCase() ? upperFirst(swapped) : swapped) : lead ?? '';
      const [wrong, right] = hit.becomes === 'm' ? ['a', 'o'] : ['o', 'a'];
      const agreed = tail.replace(new RegExp(`(?<= )(${ADJECTIVE_STEMS.join('|')})${wrong}(s?)(?![${LETTER}])`, 'giu'), (_, stem: string, s: string) => stem + right + s);
      return `${head}${gap ?? ''}${hit.to}${agreed}`;
    })))
    .join('');
}
