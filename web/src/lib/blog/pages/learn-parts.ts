/** What every exercise page shares: its order, its links and its headings. */
import type { Block, Localized } from '../types';
import type { StandingPage } from './cirsoc';

type Body = StandingPage['i18n']['en'];
type Lang = 'en' | 'es' | 'pt';

/** The exercises in the order of the workbook, by the last segment of their address. */
export const LESSON_ORDER = [
  'simple-beam', 'continuous-beam', 'truss', 'portal-frame', 'settlement-temperature',
  'influence-lines', 'space-frame', 'vibration', 'steel-shed', 'concrete-building',
] as const;
export type LessonSlug = (typeof LESSON_ORDER)[number];

const WORKSPACE: Partial<Record<LessonSlug, 'space' | 'pro'>> = { 'space-frame': 'space', 'steel-shed': 'pro', 'concrete-building': 'pro' };

const SHARED = {
  en: {
    eyebrow: (n: number) => `Exercise ${n} of ${LESSON_ORDER.length}`,
    statement: 'The problem', steps: 'Step by step', compare: 'Compare your results', hand: 'Check it by hand', next: 'Now change it',
    start: { t: 'Start from the empty project of this exercise. It fixes the materials, load combinations and codes, which otherwise follow your country:', label: 'Open the empty project' },
    done: { t: 'If something does not match, open the finished model and look for the difference:', label: 'Open the finished model' },
    head: ['Result', 'Stabileo', 'By hand'], caption: 'What you should read on screen, and the same result from a formula.',
    following: 'The next exercise:', back: 'All the exercises:',
  },
  es: {
    eyebrow: (n: number) => `Ejercicio ${n} de ${LESSON_ORDER.length}`,
    statement: 'El problema', steps: 'Paso a paso', compare: 'Compará tus resultados', hand: 'Verificalo a mano', next: 'Ahora cambialo',
    start: { t: 'Empezá desde el proyecto en blanco de este ejercicio. Deja fijos los materiales, las combinaciones de carga y los reglamentos, que si no dependen de tu país:', label: 'Abrir el proyecto en blanco' },
    done: { t: 'Si algo no te coincide, abrí el modelo terminado y buscá la diferencia:', label: 'Abrir el modelo terminado' },
    head: ['Resultado', 'Stabileo', 'A mano'], caption: 'Lo que tenés que leer en pantalla y el mismo resultado con una fórmula.',
    following: 'El ejercicio siguiente:', back: 'Todos los ejercicios:',
  },
  pt: {
    eyebrow: (n: number) => `Exercício ${n} de ${LESSON_ORDER.length}`,
    statement: 'O problema', steps: 'Passo a passo', compare: 'Compare os seus resultados', hand: 'Confira à mão', next: 'Agora mude',
    start: { t: 'Comece pelo projeto em branco deste exercício. Ele fixa os materiais, as combinações de carga e as normas, que de outro modo dependem do seu país:', label: 'Abrir o projeto em branco' },
    done: { t: 'Se algo não coincidir, abra o modelo pronto e procure a diferença:', label: 'Abrir o modelo pronto' },
    head: ['Resultado', 'Stabileo', 'À mão'], caption: 'O que você deve ler na tela e o mesmo resultado com uma fórmula.',
    following: 'O próximo exercício:', back: 'Todos os exercícios:',
  },
} satisfies Record<Lang, unknown>;

type Picture = { base: string; alt: string; caption: string };

export interface LessonText {
  title: string;
  /** ≤ 160 characters. */
  description: string;
  lead: string;
  statement: string[];
  /** A name in straight quotes is a label of the app, as it reads in this language. */
  steps: string[];
  pictures: Picture[];
  /** [what, by hand]; `stabileo` in the lesson gives the middle column. */
  rows: [string, string][];
  hand: string[];
  next: string[];
}

/** `stabileo`: the results column, the same in every language. */
export function lessonPage(slug: LessonSlug, stabileo: string[], texts: Record<Lang, LessonText>): StandingPage['i18n'] {
  const n = LESSON_ORDER.indexOf(slug);
  const workspace = WORKSPACE[slug] ?? 'plane';
  const mode = workspace === 'pro' ? 'pro' : 'basic';
  const following = LESSON_ORDER[n + 1];
  const body = (lang: Lang): Body => {
    const x = texts[lang], s = SHARED[lang];
    const picture = (p: Picture): Block => ({ k: 'img', w: 1600, h: 1000, ...p });
    const [first, ...rest] = x.pictures;
    return {
      title: x.title, description: x.description, eyebrow: s.eyebrow(n + 1), lead: x.lead, faqTitle: '', faq: [],
      blocks: [
        { k: 'h', t: s.statement },
        { k: 'ul', items: x.statement },
        { k: 'app', mode, query: `example=learn-start-${workspace}`, ...s.start },
        { k: 'h', t: s.steps },
        { k: 'ol', items: x.steps },
        ...(first ? [picture(first)] : []),
        { k: 'h', t: s.compare },
        { k: 'table', caption: s.caption, head: s.head, rows: x.rows.map(([what, hand], i) => [what, stabileo[i]!, hand]), text: true },
        ...rest.map(picture),
        { k: 'app', mode, query: `example=learn-${slug}`, ...s.done },
        { k: 'h', t: s.hand },
        ...x.hand.map((t): Block => ({ k: 'p', t })),
        { k: 'h', t: s.next },
        { k: 'ul', items: x.next },
        ...(following ? [{ k: 'link', slug: `/learn/${following}`, t: s.following } satisfies Block] : []),
        { k: 'link', slug: '/learn', t: s.back },
      ],
    };
  };
  return { en: body('en'), es: body('es'), pt: body('pt') } satisfies Localized<Body>;
}
