/** Plain TypeScript with no import from the store, so Playwright can load it in Node. */

export type CopyLocale = 'es' | 'en' | 'pt' | 'de' | 'fr' | 'tr' | 'hu' | 'it' | 'zh' | 'nl' | 'ru' | 'id' | 'ja' | 'vi' | 'ko' | 'pl';

const UNFINISHED: Record<CopyLocale, RegExp> = {
  es: /desarrollo|\bbeta\b/i,
  en: /development|\bbeta\b/i,
  pt: /desenvolvimento|\bbeta\b/i,
  de: /Entwicklung|\bBeta\b/i,
  fr: /développement|\bb[eê]ta\b/i,
  tr: /geliştirme aşamas|geliştiriliyor|\bbeta\b/i,
  hu: /fejlesztés alatt|fejlesztési fázis|fejleszt(jük|ik)\b|\bb[eé]t[aá](?:ban\b|verzió|változat|\b)/i,
  it: /\b(?:in (?:(?:corso|fase) di )?sviluppo|sviluppando\s+(?:(?:il piano|la modalità|la versione)\s+)?(?:Stabileo\s+)?PRO|in via di sviluppo|beta)\b/i,
  zh: /开发中|正在开发|开发阶段|测试版|\b[Bb]eta\b/,
  nl: /in ontwikkeling\b|ontwikkelfase|wordt\s+(?:(?:nog|momenteel|verder|volop|nu|steeds)\s+)*ontwikkeld|\bb[eè]ta(?:versie|fase|product)?\b/i,
  ru: /в разработке|стади[ия] разработки|разрабатывается|\bbeta\b|бета-верси/i,
  id: /dalam pengembangan|sedang dikembangkan|tahap pengembangan|\bbeta\b/i,
  ja: /開発中|開発段階|ベータ|\bbeta\b/i,
  vi: /đang phát triển|giai đoạn phát triển|\bbeta\b/i,
  ko: /개발 중|개발 단계|베타|\bbeta\b/i,
  pl: /w przygotowaniu|w fazie (?:rozwoju|budowy)|w trakcie (?:rozwoju|tworzenia)|jest rozwijan|\bbeta\b/i,
};

const DESIGN_OR_AI: Record<CopyLocale, RegExp> = {
  es: /diseño|armadura|detallado|\bIA\b/i,
  en: /design|reinforcement|detailing|\bAI\b/i,
  pt: /dimensionamento|projeto|armadura|detalhamento|\bIA\b/i,
  de: /Bemessung|Bewehrung|\bKI\b/,
  fr: /dimensionnement|ferraillage|armature|\bIA\b/i,
  tr: /tasarım|donatı|yapay zek|\bYZ\b/i,
  hu: /[Mm]éretez|[Vv]asal|[Rr]észletez|[Mm]esterséges intelligenci|\b(MI|AI)\b/,
  it: /dimensionament|progettazione|progetto (?:secondo norma(?:tiva)?|normativo)|armatur/i,
  zh: /设计|配筋|详图|人工智能|\bAI\b/,
  nl: /ontwerp|dimensioneren|dimensionering|wapening|detaillering|kunstmatige intelligentie|\b(AI|KI)\b/i,
  ru: /проектировани|подбор сечени|армировани|конструировани|искусственн(ый|ого) интеллект|\b(AI|ИИ)\b/i,
  id: /\bdesain\b|perancangan|penulangan|pendetailan|kecerdasan buatan|\bAI\b/i,
  ja: /設計|配筋|断面算定|人工知能|\bAI\b/i,
  vi: /thiết kế|bố trí cốt thép|chi tiết hóa|trí tuệ nhân tạo|\bAI\b/i,
  ko: /설계|배근|인공지능|\bAI\b/i,
  pl: /wymiarowani|zbrojeni|sztuczn\w* inteligencj|\bAI\b/i,
};

const italianAISubject = String.raw`(?:\b(?:modulo|chatbot|chat|assistente|strument[oi]|funzion[ei])\s+(?:AI|IA)|\bl[’'](?:AI|IA)|\bintelligenza artificiale|\bIA\b)`;
const aiModifier = String.raw`(?:\s+(?:di PRO|integrat[oaie]|per (?:il|la|lo) \p{L}+))*`;
const designSubject = String.raw`(?:progetto (?:secondo norma(?:tiva)?|normativo)|dimensionamento(?:\s+dell[’']acciaio)?|progettazione|armatur[ae])`;
const article = String.raw`(?:(?:il|la|lo|gli|le)\s+|l[’'])?`;
const subject = article + '(?:' + italianAISubject + '|' + designSubject + ')';
const exemptSubject = subject + '(?:\\s+e\\s+' + subject + ')*';
const modifiers = aiModifier + String.raw`(?:\s+in (?:PRO|Stabileo))?(?:\s*\((?:(?:AI|IA)|intelligenza artificiale|armature, dettagli costruttivi e (?:unioni|collegamenti)|opzionale|facoltativ[oa])\))?(?:\s+si attiva a parte ed)?`;
const beforeClaim = new RegExp(String.raw`(?:^|[.!?;:",]|\bin PRO\s+)\s*` + exemptSubject + modifiers +
  String.raw`[,(]?\s*(?:(?:è|sono|resta|ancora|attualmente|in|versione)\s+)*$`, 'iu');
const afterClaim = new RegExp('^\\s+' + exemptSubject + String.raw`(?=\s*(?:[.!?;:",]|$))`, 'iu');

const italianPredicates = new RegExp(UNFINISHED.it.source, 'gi');

function allItalianClaimsExempt(sentence: string): boolean {
  for (const claim of sentence.matchAll(italianPredicates)) {
    const before = sentence.slice(0, claim.index);
    const after = sentence.slice(claim.index + claim[0].length);
    if (!beforeClaim.test(before) && !afterClaim.test(after)) return false;
  }
  return true;
}

function followsItalianProHeading(previous: string, clause: string): boolean {
  if (previous !== 'PRO:' && !previous.endsWith(' PRO:')) return false;
  const lower = clause.toLocaleLowerCase('it');
  return ['il piano', 'la modalità', 'la versione'].some(subject => lower.startsWith(subject + ' '));
}

function sentences(text: string): string[] {
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .split(/(?<=[.!?;:])\s+|(?<=[。！？；：])|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * The sentences of `text` that call something unfinished without naming code design or the AI.
 * `aboutPro`: the whole text describes PRO, so every such sentence counts; otherwise only the
 * sentences that name PRO do.
 */
export function unfinishedProClaims(text: string, locale: CopyLocale, { aboutPro }: { aboutPro: boolean }): string[] {
  const clauses = sentences(text);
  return clauses.filter(
    (s, index) => UNFINISHED[locale].test(s) && !(locale === 'it' ? allItalianClaimsExempt(s) : DESIGN_OR_AI[locale].test(s) && !(locale === 'nl' && /\b(?:het\s+)?PRO(?:-abonnement|-pakket|-lidmaatschap)?\s+(?:voor|met)\s+[^.!?;]+?\s+(?:is|wordt|blijft)\b/i.test(s))) && (aboutPro || /\bPRO\b/.test(s) ||
        (locale === 'it' && followsItalianProHeading(clauses[index - 1] ?? '', s))),
  );
}
