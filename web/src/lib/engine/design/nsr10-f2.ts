/**
 * NSR-10 Título F.2, which adopts ANSI/AISC 360-10 chapter by chapter, read through the member
 * checker's AISC 360-22 branch. Each row takes the NSR clause (D2 → F.2.4.2, E3 → F.2.5.3, …,
 * H1-1a → F.2.8.1-1a); the checks where the 2016 and 2022 editions changed what 360-10 says are
 * held, never passed or failed with the newer expressions.
 */
import type { CheckRow } from '../../design-contract';
import { msg, type EngineMessage } from '../../codes/message';

const CHAPTER: Readonly<Record<string, number>> = { B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, I: 9, J: 10, K: 11 };
/** AISC 360-16 moved shear: 360-22 G2.2, G3 … G7 are 360-10 G3, G4 … G8 (NSR-10 F.2.7.3 to F.2.7.8). */
export const SHEAR_SECTION: Readonly<Record<string, string>> = { 3: '4', 4: '5', 5: '6', 6: '7', 7: '8' };

export const NSR_CODE = 'nsr-10-f';
export const NSR_EDITION = '2010';
/** kv of an unstiffened web: 5 in 360-10 G2.1(b), 5.34 in 360-22. */
export const KV_NSR = 5;
export const KV_AISC22 = 5.34;

export function nsrClause(aisc: string | undefined): string {
  if (aisc === undefined) return '';
  const m = /^([B-K])(\d+)(.*)$/.exec(aisc);
  if (!m) return aisc;
  const [, letter, sec, rest] = m as unknown as [string, string, string, string];
  if (letter === 'G' && sec === '2' && /^\.2(?!\d)/.test(rest)) return `F.2.7.3${rest.slice(2)}`;
  const section = letter === 'G' ? (SHEAR_SECTION[sec] ?? sec) : sec;
  return `F.2.${CHAPTER[letter]}.${section}${rest}`;
}

/** 360-22 sections that rewrote 360-10: slender compression by effective width, single angles and built-up members, slender webs in flexure, tees, angles, rectangular bars and rounds, unsymmetric shapes, and the shear of angles and tees. */
const CHANGED: ReadonlySet<string> = new Set(['E5', 'E6', 'E7', 'F4', 'F5', 'F9', 'F10', 'F11', 'F12', 'F13', 'G3']);
const E4_OTHER = /\.e\.e4(Geometry|Ftb|AngleSym|AngleAsym|Tee)$/;
const F7_NEW = /\.f\.box(Wlb|Ltb)$/;

const sectionOf = (clause: string | undefined = '') => /^[B-K]\d+/.exec(clause)?.[0] ?? clause;
const keys = (r: CheckRow) => (r.derivationMessages ?? []).map((m) => m.key);

function heldReason(r: CheckRow): boolean {
  const s = sectionOf(r.clause);
  if (CHANGED.has(s)) return true;
  if (s === 'E4' && keys(r).some((k) => E4_OTHER.test(k))) return true;
  if (s === 'F7' && keys(r).some((k) => F7_NEW.test(k))) return true;
  if (s === 'G2') {
    const cv = (r.derivationMessages ?? []).find((m) => m.key.endsWith('.g.aiscCv1'));
    const htw = Number(cv?.params?.htw), lim = Number(cv?.params?.lim);
    if (cv && !(htw <= lim * Math.sqrt(KV_NSR / KV_AISC22) + 1e-9)) return true;
  }
  return false;
}

/** A national code that takes AISC 360-10 as it is: how it cites a clause and the notes its rows open with. */
export interface Aisc10Code { code: string; edition: string; clauseOf: (aisc: string | undefined) => string; basisKey: string; heldKey: string }

/** The AISC 360-22 rows of a member as those of a code on AISC 360-10; the interaction is held with any check it combines. */
export function aisc10Rows(rows: readonly CheckRow[], as: Aisc10Code): CheckRow[] {
  const held = rows.map(heldReason);
  const combined = rows.some((r, i) => held[i] && r.titleKey !== 'steelSheet.check.shear' && r.titleKey !== 'steelSheet.check.interaction');
  return rows.map((r, i) => {
    const clause = as.clauseOf(r.clause);
    const base = { ...r, code: as.code, edition: as.edition, ...(r.clause !== undefined ? { clause } : {}) };
    const hold = held[i] || (combined && r.titleKey === 'steelSheet.check.interaction');
    if (hold) {
      const note: EngineMessage = msg(as.heldKey, { clause, aisc: r.clause ?? '' });
      const { demand: _d, capacity: _c, ...rest } = base;
      return { ...rest, ratio: null, status: 'unsupported' as const, derivationMessages: [note] };
    }
    return { ...base, derivationMessages: [msg(as.basisKey, { clause, aisc: r.clause ?? '' }), ...(r.derivationMessages ?? [])] };
  });
}

const NSR: Aisc10Code = { code: NSR_CODE, edition: NSR_EDITION, clauseOf: nsrClause, basisKey: 'steelSheet.nsr.basis', heldKey: 'steelSheet.nsr.held' };

export const nsrRows = (rows: readonly CheckRow[]): CheckRow[] => aisc10Rows(rows, NSR);
