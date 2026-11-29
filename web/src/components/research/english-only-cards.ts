type Card = { title: string; hook: string };

export const ENGLISH_ONLY_CARDS: Record<string, Partial<Record<string, Card>>> = {
  'shell-obstacle-course': {
    it: { title: 'Percorso a ostacoli per i gusci — Belytschko et al. (1985)', hook: 'Raffina la copertura, il cilindro e l’emisfero; osserva dal vivo la precisione del motore di produzione, errori compresi.' },
    nl: { title: 'Hindernisbaan voor schalen — Belytschko et al. (1985)', hook: 'Verfijn het dak, de cilinder en de halve bol en zie live hoe nauwkeurig de productie-engine is, inclusief de mislukkingen.' },
  },
};

export function englishOnlyCard(paperId: string, locale: string): Card | undefined {
  return ENGLISH_ONLY_CARDS[paperId]?.[locale];
}
