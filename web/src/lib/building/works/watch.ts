import { covers, inForce, isPour, isRebar } from './state';
import type { Pour, RebarCheck, WorksData } from './types';

/** Delivered over modelled concrete outside this range asks for a look: a little waste is ordinary, a shortfall is not. */
export const DELIVERED_RANGE = { least: 0.97, most: 1.15 };

export type VolumeWatch = { sense: 'over' | 'under'; ratio: number };
export function volumeWatch(delivered: number, modelled: number): VolumeWatch | null {
  if (!(delivered > 0 && modelled > 0)) return null;
  const ratio = delivered / modelled;
  return ratio > DELIVERED_RANGE.most ? { sense: 'over', ratio } : ratio < DELIVERED_RANGE.least ? { sense: 'under', ratio } : null;
}

export interface PourWatch { volume: VolumeWatch | null; /** Marks poured with no reinforcement released by then, and those of them released later. */ noSteel: string[]; lateSteel: string[] }
export const isQuiet = (w: PourWatch): boolean => !w.volume && !w.noSteel.length && !w.lateSteel.length;

/** What a pour's own record shows out of order. It is read from the records each time, so a correction clears it and nothing can hide it. */
export function pourWatch(p: Pour, d: WorksData): PourWatch {
  const released = inForce(d.records, d.withdrawn).filter(isRebar).filter((r) => r.result === 'released');
  const without = p.elements.filter((e) => !released.some((r) => covers(r, e.uid) && r.date <= p.date)), later = without.filter((e) => released.some((r) => covers(r, e.uid)));
  return {
    volume: volumeWatch(p.deliveries.reduce((s, x) => s + x.volume, 0), p.elements.reduce((s, e) => s + e.volume, 0)),
    noSteel: without.filter((e) => !later.includes(e)).map((e) => e.mark), lateSteel: later.map((e) => e.mark),
  };
}

/** The marks a reinforcement check of that date names which were poured before it. */
export function pouredBefore(uids: readonly string[], date: string, d: WorksData): string[] {
  const pours = inForce(d.records, d.withdrawn).filter(isPour).filter((p) => p.date < date);
  return [...new Set(uids.flatMap((u) => { const e = pours.flatMap((p) => p.elements).find((x) => x.uid === u); return e ? [e.mark] : []; }))];
}
export const checkedLate = (r: RebarCheck, d: WorksData): string[] => pouredBefore(r.elements.map((e) => e.uid), r.date, d);
