import { card as dk1981 } from '../derKiureghian1981/card';
import { card as smeby1985 } from '../smebyDerKiureghian1985/card';
import { card as wang2014 } from '../wangDerKiureghian2014/card';
import { card as igusa1985 } from '../igusaDerKiureghian1985/card';
import { card as pozzi2015 } from '../pozziDerKiureghian2015/card';
import { envelopeCard as envelope2000 } from '../menunDerKiureghian/card';
import { cqc3Card as cqc31998 } from '../menunDerKiureghian/card';
import { card as msrs1992 } from '../derKiureghianNeuenhofer1992/card';

type Card = { title: string; hook: string };
type Dictionary = Record<string, { title: string; lead: string }>;

const PAGES: Record<string, Dictionary> = {
  'der-kiureghian-1981': dk1981,
  'smeby-der-kiureghian-1985': smeby1985,
  'wang-der-kiureghian-2014': wang2014,
  'igusa-der-kiureghian-1985': igusa1985,
  'pozzi-der-kiureghian-2015': pozzi2015,
  'menun-der-kiureghian-2000': envelope2000,
  'menun-der-kiureghian-1998': cqc31998,
  'der-kiureghian-neuenhofer-1992': msrs1992,
};

/** Gallery title and lead of the response-spectrum pages, in the reader's language. */
export function spectraCard(paperId: string, locale: string): Card | undefined {
  const dictionary = PAGES[paperId];
  if (!dictionary) return undefined;
  const s = dictionary[locale] ?? dictionary.en;
  return { title: s.title, hook: s.lead };
}
