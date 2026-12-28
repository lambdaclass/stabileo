import { i18n, t, tp } from '../../i18n';
import { gradeById } from '../../data/structural-grades';
import { STEEL_SHEET_CODES } from '../../steel-sheets/codes';
import { APP_SHAPE, type AtlasTypology } from './atlas';
import { shapeName } from './shapes';
import { builtShape, hypothesisKeys, optionToUse, startingKgM2, staysSaving } from './option-facts';
import type { Alternative, Knowledge } from './alternatives';
import type { OptionRow } from '../../review/compare-run';
import type { KnowledgeBrief } from './brief';

const num = (v: number, d = 1) => v.toLocaleString(i18n.locale, { maximumFractionDigits: d });

const READ_ONLY: Partial<Record<AtlasTypology, string>> = { warren: 'Warren', k: 'K', fink: 'Fink' };
const typologyName = (typ: AtlasTypology): string => { const shape = APP_SHAPE[typ]; return shape ? shapeName(shape) : READ_ONLY[typ]!; };

export function referenceLine(k: Knowledge): { text: string; readOnly: boolean } | null {
  const best = k.atlas.inDomain ? k.atlas.rows[0] : undefined;
  if (!best) return null;
  const s = best.scenario;
  const text = tp('knowledge.studied', {
    typology: typologyName(best.typology), r: num(best.spanOverDepth), min: num(best.band[0]), max: num(best.band[1]), kg: num(best.kgM2, 2),
    fy: num(s.fyMPa), code: s.code === 'cirsoc301' ? STEEL_SHEET_CODES['cirsoc301-2018'].name : s.code,
  });
  return { text, readOnly: APP_SHAPE[best.typology] === null };
}

export function buildsLines(b: KnowledgeBrief, k: Knowledge): string[] {
  const { index, settled } = optionToUse(k.alternatives, b.objective), a = k.alternatives[index];
  if (!a) return [];
  const { depthM, panels, steel } = builtShape(a.spec);
  const kg = a.startingKgM2 ?? startingKgM2(a.spec);
  const shape = depthM === null ? steel : tp('knowledge.builds.shape', { depth: num(depthM, 2), panels: panels!, steel });
  return [
    tp('knowledge.builds', { option: a.label, shape, kg: kg === null ? '—' : num(kg, 2) }),
    ...(settled ? [] : [t('knowledge.objective.byComparing')]),
    ...(a.adapted?.includes('depth') ? [tp('knowledge.adapted.depth', { depth: num(b.maxDepthM ?? 0, 2) })] : []),
    ...(a.adapted?.includes('steel') ? [tp('knowledge.adapted.steel', { steel, study: gradeSaid(a.atlas!.scenario.fyMPa) })] : []),
    ...(a.adapted?.includes('interpolated') ? [t('knowledge.adapted.interpolated')] : []),
  ];
}

/** What the option the button builds takes as given. */
export const hypothesisLines = (b: KnowledgeBrief, k: Knowledge): string[] => hypothesisKeys(k.alternatives.filter((_, i) => i === optionToUse(k.alternatives, b.objective).index)).map((key) => t(key));

/** What counting on the stays takes off the portal, and that it holds only once they are designed. */
export function staysLines(alts: readonly Alternative[], results: readonly OptionRow[]): string[] {
  const s = staysSaving(alts, results);
  return s ? [tp('knowledge.staysSaving', { from: num(s.from), to: num(s.to) })] : [];
}

const gradeSaid = (fyMPa: number): string => (gradeById(`en-s${fyMPa}`) ? `S${fyMPa}` : `fy ${fyMPa} MPa`);

export function unmodelledLines(b: KnowledgeBrief, k: Knowledge): string[] {
  return (k.unmodelled ?? []).map((u) => (u === 'suction' ? tp('knowledge.unmodelled.suction', { q: num(b.suctionKnM2 ?? 0, 2) }) : t('knowledge.unmodelled.bottomBracing')));
}
