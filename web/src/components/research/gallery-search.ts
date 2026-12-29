export type ResearchOrder = 'curated' | 'newest' | 'oldest' | 'title';

export type ResearchQuery = { text: string; field: string; status: string; decade: string; order: ResearchOrder };

export const NO_RESEARCH_QUERY: ResearchQuery = { text: '', field: '', status: '', decade: '', order: 'curated' };

/** One paper as the search sees it: what is matched and what the filters and sorts read. */
export type Searchable = {
  id: string;
  title: string;
  year: number;
  field: string;
  statuses: string[];
  text: string[];
};

export function isDefaultResearchQuery(q: ResearchQuery): boolean {
  return q.text.trim() === '' && q.field === '' && q.status === '' && q.decade === '' && q.order === 'curated';
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export const decadeOf = (year: number) => String(Math.floor(year / 10) * 10);

/** The items matching every part of the query, each search word in any of their texts, in the order asked for. */
export function searchResearch<T>(items: T[], view: (item: T) => Searchable, q: ResearchQuery): T[] {
  const words = fold(q.text).split(/\s+/).filter(Boolean);
  const hits = items.filter((item) => {
    const v = view(item);
    if (q.field && v.field !== q.field) return false;
    if (q.status && !v.statuses.includes(q.status)) return false;
    if (q.decade && decadeOf(v.year) !== q.decade) return false;
    if (!words.length) return true;
    const hay = fold([v.title, String(v.year), ...v.text].join(' '));
    return words.every((w) => hay.includes(w));
  });
  if (q.order === 'curated') return hits;
  const collator = new Intl.Collator(undefined, { sensitivity: 'base' });
  const sorted = hits.map((item) => ({ item, v: view(item) }));
  sorted.sort((a, b) =>
    q.order === 'title' ? collator.compare(a.v.title, b.v.title) : (q.order === 'newest' ? -1 : 1) * (a.v.year - b.v.year) || collator.compare(a.v.title, b.v.title),
  );
  return sorted.map(({ item }) => item);
}

/** The decades the items were published in, newest first, with how many items fall in each. */
export function decades(years: number[]): [string, number][] {
  const n = new Map<string, number>();
  for (const y of years) n.set(decadeOf(y), (n.get(decadeOf(y)) ?? 0) + 1);
  return [...n].sort((a, b) => Number(b[0]) - Number(a[0]));
}
