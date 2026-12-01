import { card as dk1981 } from '../derKiureghian1981/card';
import { card as msrs1992 } from '../derKiureghianNeuenhofer1992/card';

type Card = { title: string; hook: string };
type Dictionary = Record<string, { title: string; lead: string }>;

const PAGES: Record<string, Dictionary> = {
  'der-kiureghian-1981': dk1981,
  'der-kiureghian-neuenhofer-1992': msrs1992,
};

/** Gallery title and lead of the response-spectrum pages, in the reader's language. */
export function spectraCard(paperId: string, locale: string): Card | undefined {
  const dictionary = PAGES[paperId];
  if (!dictionary) return undefined;
  const s = dictionary[locale] ?? dictionary.en;
  return { title: s.title, hook: s.lead };
}
