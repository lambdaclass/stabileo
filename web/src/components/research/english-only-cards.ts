type Card = { title: string; hook: string };

export const ENGLISH_ONLY_CARDS: Record<string, Partial<Record<string, Card>>> = {
  'shell-obstacle-course': {
    nl: { title: 'Hindernisbaan voor schalen — Belytschko et al. (1985)', hook: 'Verfijn het dak, de cilinder en de halve bol en zie live hoe nauwkeurig de productie-engine is, inclusief de mislukkingen.' },
  },
};

export function englishOnlyCard(paperId: string, locale: string): Card | undefined {
  return ENGLISH_ONLY_CARDS[paperId]?.[locale];
}
