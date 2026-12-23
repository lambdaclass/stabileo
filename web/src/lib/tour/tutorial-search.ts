export interface SearchEntry {
  id: string;
  title: string;
  desc: string;
  /** The walkthrough's cards, titles and text, as the reader would meet them. */
  body: string;
}

export function fold(text: string): string {
  return text
    .replace(/<[^>]*>/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * The entries that hold every word of `query`, best first: a word in the title outranks one in
 * the description, which outranks one only in the cards.
 */
export function searchTutorials(entries: readonly SearchEntry[], query: string): string[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return entries.map((e) => e.id);
  const scored: Array<{ id: string; score: number; at: number }> = [];
  entries.forEach((e, at) => {
    const title = fold(e.title), desc = fold(e.desc), body = fold(e.body);
    let score = 0;
    for (const w of words) {
      if (title.includes(w)) score += 100;
      else if (desc.includes(w)) score += 10;
      else if (body.includes(w)) score += 1;
      else return;
    }
    scored.push({ id: e.id, score, at });
  });
  return scored.sort((a, b) => b.score - a.score || a.at - b.at).map((s) => s.id);
}
