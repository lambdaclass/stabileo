/**
 * One checker per sheet code, read into the same rows: every check of a member with its clause and
 * ratio, the one that governs, and the member's verdict. A check the code requires and the checker
 * did not make keeps the member from passing, whatever the ratio of the rest.
 */
import type { CheckRow } from '../design-contract';
import { statusOfRatio } from '../design-contract/status';
import { steelCheckRows } from '../engine/design/check-rows';
import { EC3_SHEET } from '../engine/design/other-codes/steel-codes';
import { memberContexts, runOtherCode } from '../engine/design/other-codes/run';
import type { CheckKind, MemberContext, OtherCode, OtherCodeRow } from '../engine/design/other-codes/types';
import type { SteelSpec, SteelVerification } from '../engine/codes/argentina/cirsoc301';
import { I_FAMILIES, familyByWeight, mayPass, verdictFor } from '../engine/steel/profile-optimise';
import { profileToSectionFull, type ProfileFamily, type SteelProfile } from '../data/steel-profiles';
import { modelStore } from '../store/model.svelte';
import { verificationStore } from '../store/verification.svelte';
import { computeSteelVerifications, runSteelCheck } from '../store/steel-check';
import { membersFor } from '../store/steel-optimise.svelte';
import { activeCombinations, activePerCombo3D, activeResultSet3D } from '../store/active-results';
import { STEEL_SHEET_CODES, type SteelSheetCode } from './codes';

export type MemberVerdict = 'ok' | 'fail' | 'incomplete' | 'skipped';

export const VERDICT_RANK: Record<MemberVerdict, number> = { fail: 3, incomplete: 2, skipped: 1, ok: 0 };

export interface SheetMember {
  elementId: number;
  rows: CheckRow[];
  /** The largest ratio of the checks made; null when none was. */
  ratio: number | null;
  verdict: MemberVerdict;
  governing?: CheckRow;
  /** Why the member was not checked, or what keeps it from passing (i18n keys). */
  reasonKeys: string[];
}

/** How a group does with a profile: its largest ratio, and the worst verdict over its members. */
export interface Trial { ratio: number; verdict: MemberVerdict }

export interface SheetChecker {
  code: SteelSheetCode;
  /** Each member's verdict against the analysis on hand. */
  check(ids: readonly number[]): Map<number, SheetMember>;
  /** How the group would do with `profile` in place of its section, against the analysis on hand. */
  trial(ids: readonly number[], profile: SteelProfile): Trial | null;
  /** The lightest profile of `family` under which no member of the group fails, or null when there is none. */
  lightest(ids: readonly number[], family: ProfileFamily): SteelProfile | null;
}

const worstRow = (rows: readonly CheckRow[]): CheckRow | undefined =>
  rows.reduce<CheckRow | undefined>((w, r) => (r.ratio !== null && (!w || w.ratio === null || r.ratio > w.ratio) ? r : w), undefined);

/** A member's verdict from its rows: a failing row fails it, a row not evaluated leaves it incomplete. */
export function memberOf(elementId: number, rows: CheckRow[], reasonKeys: string[] = []): SheetMember {
  const governing = worstRow(rows);
  const ratio = governing?.ratio ?? null;
  const verdict: MemberVerdict = rows.some((r) => r.status === 'fail') || (ratio !== null && ratio > 1) ? 'fail'
    : rows.length === 0 ? 'skipped'
    : rows.some((r) => r.status === 'unsupported' || r.status === 'notVerified') || reasonKeys.length > 0 ? 'incomplete'
    : 'ok';
  return { elementId, rows, ratio, verdict, ...(governing ? { governing } : {}), reasonKeys };
}

/** A member from the app's own verification (CIRSOC 301-2018, or AISC 360-22 through the same checker). */
export function steelMember(v: SteelVerification, spec?: SteelSpec): SheetMember {
  const rows = steelCheckRows(v, spec);
  const held = (v.notEvaluated ?? []).map((n) => n.key);
  return memberOf(v.elementId, rows, v.overallStatus === 'held' && held.length === 0 ? ['steelSheet.reason.held'] : held);
}

/**
 * The app's own member checker under `spec`: shapes, held readings, engine gate and the working
 * line by line. CIRSOC's run is the one the design table and the 3D view read, so it is published.
 */
function appChecker(code: SteelSheetCode, spec: SteelSpec): SheetChecker {
  return {
    code,
    check(ids) {
      const out = new Map<number, SheetMember>();
      let byId: ReadonlyMap<number, SteelVerification>;
      if (spec === 'cirsoc301-2018') {
        runSteelCheck();
        byId = verificationStore.steelMap;
      } else {
        const run = computeSteelVerifications(spec);
        byId = new Map((Array.isArray(run) ? run : []).map((v) => [v.elementId, v]));
      }
      for (const id of ids) {
        const v = byId.get(id);
        out.set(id, v ? steelMember(v, spec) : memberOf(id, [], ['steelSheet.reason.noCheck']));
      }
      return out;
    },
    trial(ids, profile) {
      const { members, materialOf } = membersFor(ids);
      const material = members.length ? materialOf.get(members[0]!.elementId) : undefined;
      if (!material) return null;
      const v = verdictFor(profile, members, material, {}, false, spec);
      return v ? { ratio: v.ratio, verdict: v.ratio > 1 ? 'fail' : v.passes ? 'ok' : 'incomplete' } : null;
    },
    lightest(ids, family) {
      const { members, materialOf } = membersFor(ids);
      const material = members.length ? materialOf.get(members[0]!.elementId) : undefined;
      if (!material) return null;
      for (const p of familyByWeight(family)) {
        if (I_FAMILIES.includes(family) && !mayPass(p, members, material)) continue;
        const screen = verdictFor(p, members, material, {}, true, spec);
        if (!screen || screen.ratio > 1) continue;
        const v = verdictFor(p, members, material, {}, false, spec);
        if (v && v.ratio <= 1) return p;
      }
      return null;
    },
  };
}

const CHECK_TITLES: Record<CheckKind, string> = {
  tension: 'Tension', compression: 'Compression', flexureStrong: 'Flexure, strong axis', flexureWeak: 'Flexure, weak axis',
  flexure: 'Flexure', shear: 'Shear', interaction: 'Axial and flexure', noTensionSteel: 'Tension steel',
};

/** A code checked through the engine's checkers: its parts as rows, each against the worst demand read. */
export function otherCodeMember(code: SteelSheetCode, row: OtherCodeRow): SheetMember {
  if (row.status === 'skipped') return memberOf(row.elementId, [], [row.reasonKey]);
  const info = STEEL_SHEET_CODES[code];
  const r = row.reading;
  const at = { combination: row.comboName, location: `x = ${row.stationX.toFixed(2)} m` };
  const fromPart = (p: { kind: CheckKind; clause: string; ratio: number }): CheckRow => ({
    code: info.regulation, edition: info.edition, clause: p.clause, title: CHECK_TITLES[p.kind], titleKey: `steelSheet.check.${p.kind}`,
    inputs: [], ratio: p.ratio, status: statusOfRatio(p.ratio), ...at,
  });
  const parts = r.parts?.length ? r.parts : [{ kind: 'interaction' as CheckKind, clause: r.clause ?? '', ratio: r.ratio }];
  // A traced checker gives its rows; a resistance the adapter adds beside it (EC3 6.3.1.4) joins them.
  const rows: CheckRow[] = r.rows
    ? [...r.rows.map((x) => ({ ...x, ...at })), ...parts.filter((p) => !r.rows!.some((x) => x.clause === p.clause) && p.clause === '6.3.1.4').map(fromPart)]
    : parts.map(fromPart);
  return memberOf(row.elementId, rows, r.unevaluated.map((u) => `steelSheet.unevaluated::${u}`));
}

function contextsFor(ids: readonly number[]): MemberContext[] {
  let perCombo = activePerCombo3D();
  let combos = activeCombinations();
  const single = perCombo.size === 0 && combos.length === 0 ? activeResultSet3D() : null;
  if (single) { perCombo = new Map([[0, single]]); combos = [{ id: 0, name: '', factors: [] }] as never; }
  return memberContexts(modelStore.model as never, perCombo, combos, ids);
}

function engineChecker(code: SteelSheetCode, other: OtherCode): SheetChecker {
  return {
    code,
    check(ids) {
      const run = runOtherCode(other, contextsFor(ids));
      const out = new Map<number, SheetMember>();
      for (const row of run.rows) out.set(row.elementId, otherCodeMember(code, row));
      for (const id of ids) if (!out.has(id)) out.set(id, memberOf(id, [], [run.errorKey ?? 'steelSheet.reason.noCheck']));
      return out;
    },
    trial(ids, profile) {
      const full = profileToSectionFull(profile);
      const ctxs = contextsFor(ids).map((c) => ({ ...c, section: { ...c.section, ...full, name: profile.name, profileFamily: profile.family } }));
      if (ctxs.length === 0) return null;
      const run = runOtherCode(other, ctxs as never);
      let ratio = 0;
      let verdict: MemberVerdict = 'ok';
      for (const row of run.rows) {
        const m = otherCodeMember(code, row);
        if (VERDICT_RANK[m.verdict] > VERDICT_RANK[verdict]) verdict = m.verdict;
        ratio = Math.max(ratio, m.ratio ?? 0);
      }
      return run.errorKey ? null : { ratio, verdict };
    },
    lightest(ids, family) {
      const { members, materialOf } = membersFor(ids);
      const material = members.length ? materialOf.get(members[0]!.elementId) : undefined;
      for (const p of familyByWeight(family)) {
        if (material && I_FAMILIES.includes(family) && !mayPass(p, members, material)) continue;
        const v = this.trial(ids, p)?.verdict;
        if (v === 'ok' || v === 'incomplete') return p;
      }
      return null;
    },
  };
}

const CHECKERS: Record<SteelSheetCode, SheetChecker> = {
  'cirsoc301-2018': appChecker('cirsoc301-2018', 'cirsoc301-2018'),
  'aisc360-22': appChecker('aisc360-22', 'aisc360-22'),
  'en1993-1-1': engineChecker('en1993-1-1', EC3_SHEET),
};

export const checkerFor = (code: SteelSheetCode): SheetChecker => CHECKERS[code];
