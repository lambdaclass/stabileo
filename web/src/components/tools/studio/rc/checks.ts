import type { CheckLine } from '../../../../lib/rc-sheets/types';

/** What a check is about, in the words the page has for it. */
export const TOPICS = ['bending', 'axial', 'shear', 'crushing', 'brittle', 'minimum', 'sag', 'cracks', 'fit', 'stirrups', 'ties', 'size', 'slender'] as const;
export type Topic = typeof TOPICS[number];

export type Check = { topic: Topic; ratio: number; ok: boolean };

const LABELS: Record<Topic, string> = {
  bending: 'flexPos flexNeg biaxial',
  axial: 'axialOnly axialLimit',
  shear: 'shear stirrupsVT shearX shearY',
  crushing: 'shearMax vrd2 torsionSection',
  brittle: 'ductility xd rhoMax rhoBal asMax',
  minimum: 'rhoMin barDia colMinBar colBarMin',
  sag: 'deflection deflectionDepth deflLong deflNoTable',
  cracks: 'crack',
  fit: 'fitBottom fitTop colSpacing colMaxPitch colCornerLargest longList lapDia',
  stirrups: 'stirrupSpacing seisBeamHoops heldSpacing heldDia stirrupLegs wideLegs transverseMin linkMin legs',
  ties: 'tieSpacing tieDia tieList crossties',
  size: 'beamSize colMinSide colSize mainCover',
  slender: 'slenderMax secondOrderLimit swayStable slenderLimit slender90 unsupported',
};
const TOPIC = new Map(TOPICS.flatMap((topic) => LABELS[topic].split(' ').map((key) => [key, topic] as const)));

/** Side bars, which the page asks for beside the drawing and does not place. */
const SIDE_BARS = new Set(['skin', 'sideBars', 'skinNotDrawn']);
/** What follows from other checks, and what to call it when none of them fails: bending and shear together, and no set of bars being enough. */
const FOLLOWS = new Map<string, Topic>([['everyCombo', 'bending'], ['concurrentBeamStations', 'bending'], ['colNoLayout', 'fit']]);
/** The steel a face needs, for its strength or as the minimum. */
const NEEDED = new Set(['minBottom', 'minTop']);
/** Laps, torsion, and answers that the page gave nothing to read. */
const OUTSIDE = new Set(['colSpliceC', 'colSpliceT', 'colSpliceTension', 'colLap', 'deflectionNoService', 'crackNoService', 'torsionNeglect', 'torsionMin', 'torsionMinOnly', 'torsionCompat', 'al', 'alSpacing', 'alDia']);

/** The name of a verification without its code: `rcSheets.nbr6118.u.barDia` and `rcSheets.v.barDia` are both `barDia`. */
const keyOf = (label: string) => label.replace(/^rcSheets\.(?:[a-z0-9]+\.)?[uv]\./, '').replace(/\..*$/, '');

/** The topic of a verification; null for one that is not about this member, undefined for one the page does not know. */
export function topicOf(label: string): Topic | null | undefined {
  const key = keyOf(label);
  if (NEEDED.has(key)) return 'minimum';
  return OUTSIDE.has(key) || SIDE_BARS.has(key) || FOLLOWS.has(key) ? null : TOPIC.get(key);
}

export const asksSideBars = (lines: readonly CheckLine[]) => lines.some((l) => SIDE_BARS.has(keyOf(l.label)));

/** One check per topic, its worst, the failing ones first and then the most used. A failing check the page does not know still fails. */
export function gather(lines: readonly CheckLine[], more: readonly Check[] = []): Check[] {
  const worst = new Map<Topic, Check>();
  const add = (c: Check) => {
    const old = worst.get(c.topic);
    worst.set(c.topic, old ? { topic: c.topic, ok: old.ok && c.ok, ratio: Math.max(old.ratio, c.ratio) } : c);
  };
  more.forEach(add);
  for (const line of lines) {
    const topic = topicOf(line.label);
    if (topic === null || (topic === undefined && line.ok) || NEEDED.has(keyOf(line.label))) continue;
    add({ topic: topic ?? 'size', ratio: line.ok && topic === 'minimum' ? 0 : line.ratio ?? (line.ok ? 0 : Infinity), ok: line.ok });
  }
  const failed = (topic: Topic) => worst.get(topic)?.ok === false;
  const needed = lines.filter((l) => NEEDED.has(keyOf(l.label))), short = needed.filter((l) => !l.ok);
  if (short.length && !failed('bending')) add({ topic: 'minimum', ratio: Math.max(...short.map((l) => l.ratio ?? Infinity)), ok: false });
  else if (needed.length && !short.length) add({ topic: 'minimum', ratio: 0, ok: true });
  const follows = lines.filter((l) => !l.ok).flatMap((l) => FOLLOWS.get(keyOf(l.label)) ?? []);
  if (follows.length && ![...worst.values()].some((c) => !c.ok)) add({ topic: follows[0]!, ratio: Infinity, ok: false });
  return [...worst.values()].sort((a, b) => Number(a.ok) - Number(b.ok) || b.ratio - a.ratio);
}

const STRENGTH: ReadonlySet<Topic> = new Set(['bending', 'axial', 'shear', 'crushing']);

/** What to say first: a failure of strength, any other failure, or how much of the strength is in use. */
export function headline(checks: readonly Check[]): Check {
  const failed = checks.filter((c) => !c.ok), strength = (list: readonly Check[]) => list.filter((c) => STRENGTH.has(c.topic)).sort((a, b) => b.ratio - a.ratio)[0];
  return failed.find((c) => c.topic === 'brittle') ?? strength(failed) ?? failed[0] ?? strength(checks) ?? { topic: 'bending', ratio: 0, ok: true };
}
