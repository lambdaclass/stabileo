/**
 * The command search's second pass: words that are not a command's name ("escalera", "casetonado",
 * "segundo orden") found in the texts of the panels and led to the panel that holds them. The index
 * is built when the search opens and dropped when it closes, so a closed search costs nothing.
 */
import { textsIn } from '../i18n/store.svelte';

/** Which panel a family of texts belongs to: the destination is a command id of the ribbon, or `tab:<id>`. */
const TOPICS: Record<string, string> = {
  building: 'building', stair: 'building', storeys: 'building', plan: 'building',
  fdn: 'foundations', fdnEd: 'foundations', footing: 'foundations', geotechnical: 'foundations',
  physical: 'tab:physical', sfl: 'tab:physical', joist: 'tab:physical',
  plates: 'shells', shell: 'shells', mesher: 'shells', surface: 'shells',
  mat: 'materials', material: 'materials',
  spec: 'specifications', behaviour: 'specifications',
  loads: 'loads', floorLoad: 'loads', writeLoad: 'loads', loadTarget: 'loads', caseDetails: 'loads', combos: 'loads',
  autoLoad: 'loads', wind: 'loads', snow: 'loads', seismic: 'loads', seisDes: 'loads', useZones: 'loads', lateral: 'loads', loadPlan: 'loads', codes: 'tab:project',
  code: 'code',
  adv: 'tab:advanced', advanced: 'tab:advanced', advHelp: 'tab:advanced', advCat: 'tab:advanced', moving: 'tab:advanced', kin: 'tab:advanced', kinematic: 'tab:advanced',
  diag: 'diagnostics', knownIssue: 'diagnostics', notices: 'diagnostics',
  results: 'tab:results', stress: 'tab:results', contour: 'tab:results', defl: 'tab:results', tables: 'tab:results',
  grid: 'grid', transform: 'transform', edit: 'edit', groups: 'groups', view: 'view', viewExport: 'view',
  rcSheets: 'rcSheets',
  design: 'design', desk: 'design', colEd: 'design', wallEd: 'design', frameEd: 'design', slabEd: 'design',
  designData: 'designData', detailing: 'detailing', despiece: 'detailing', conn: 'connections', joint: 'connections', otherCodes: 'otherCodes',
  config: 'tab:settings',
  regulations: 'tab:project', project: 'tab:project', projectInfo: 'tab:project', proExport: 'tab:project', report: 'tab:project', templates: 'tab:project', provenance: 'tab:project',
};

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** "casetonado" finds "casetonadas", "escalera" finds "escaleras": a long word loses its plural and its last vowel. */
const stem = (w: string) => (w.length >= 6 ? w.replace(/s$/, '').replace(/[aeiou]$/, '') : w);
const clean = (s: string) => s.replace(/\{[^}]*\}/g, '…').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

export interface DeepIndex { readonly rows: ReadonlyArray<{ dest: string; text: string; folded: string }> }
export interface DeepHit { dest: string; snippet: string }

export function buildDeepIndex(): DeepIndex {
  const rows: Array<{ dest: string; text: string; folded: string }> = [];
  for (const [key, raw] of textsIn(new Set(Object.keys(TOPICS)))) {
    const text = clean(raw);
    if (text.length < 3) continue;
    rows.push({ dest: TOPICS[key.slice(0, key.indexOf('.'))]!, text, folded: fold(text) });
  }
  return { rows };
}

function snippet(text: string, folded: string, word: string): string {
  const at = Math.max(0, folded.indexOf(word));
  if (text.length <= 90) return text;
  const from = Math.max(0, at - 30);
  const to = Math.min(text.length, from + 90);
  return `${from > 0 ? '…' : ''}${text.slice(from, to).trim()}${to < text.length ? '…' : ''}`;
}

/**
 * Panels whose texts hold every word typed (three letters or more), the best first: a short text,
 * a title, outranks a word buried in a paragraph. One hit per panel, with the text it matched.
 */
export function searchDeep(index: DeepIndex | null, query: string, limit = 8): DeepHit[] {
  if (!index) return [];
  const words = fold(query).split(/\s+/).filter(Boolean).map(stem);
  if (!words.length || words.join('').length < 3) return [];
  const best = new Map<string, { score: number; hit: DeepHit; count: number }>();
  for (const r of index.rows) {
    if (!words.every((w) => r.folded.includes(w))) continue;
    const score = (r.text.length < 40 ? 3 : r.text.length < 120 ? 2 : 1) + (r.folded.startsWith(words[0]!) ? 1 : 0);
    const prev = best.get(r.dest);
    if (!prev) best.set(r.dest, { score, count: 1, hit: { dest: r.dest, snippet: snippet(r.text, r.folded, words[0]!) } });
    else {
      prev.count++;
      if (score > prev.score) { prev.score = score; prev.hit = { dest: r.dest, snippet: snippet(r.text, r.folded, words[0]!) }; }
    }
  }
  return [...best.values()]
    .sort((a, b) => b.score - a.score || b.count - a.count)
    .slice(0, limit)
    .map((b) => b.hit);
}
