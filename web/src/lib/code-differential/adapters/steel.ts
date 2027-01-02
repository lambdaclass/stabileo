import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { checkerFor } from '../../steel-sheets/checkers';
import type { SteelSheetCode } from '../../steel-sheets/codes';
import { verdictOf, type BankCase, type Observed } from '../compare';
import { runComposite } from './composite';

interface SteelInputs { profile: string; profile_end?: string; length_m: number; fy_MPa: number; fu_MPa: number; E_MPa: number; nu: number; weak_axis_unbraced_m?: number; fabrication?: 'rolled' | 'welded'; elements?: number; compression_flange_held?: 'none' | 'midspan' | 'quarters' | 'stays'; crossing?: string }

const ROLE: Array<[RegExp, string]> = [
  [/(^|\.)compression$|check\.steel\.E\.[34]$/, 'compression'],
  [/flexureStrong$|check\.steel\.F\.2$/, 'flexure.strong'],
  [/flexureWeak$|check\.steel\.F\.6$/, 'flexure.weak'],
  [/slenderness$|check\.steel\.E\.2$/, 'slenderness'],
  [/(^|\.)shear$|check\.steel\.G\.2$/, 'shear.strong'],
  [/(^|\.)tension$|check\.steel\.D\.2$/, 'tension'],
];

export function runSteel(code: string, cases: BankCase[]): Map<string, Observed | { error: string }> {
  const out = new Map<string, Observed | { error: string }>();
  for (const c of cases) {
    try { out.set(c.id, runOne(code, c)); } catch (err) { out.set(c.id, { error: (err as Error).message }); }
  }
  return out;
}

function runOne(code: string, c: BankCase): Observed | { error: string } {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear();
  uiStore.analysisMode = 'pro';
  if ('composite' in c.inputs) return runComposite(code, c);
  const input = c.inputs as unknown as SteelInputs;
  const p = profileByName(input.profile);
  if (!p) return { error: `the catalogue has no profile named ${input.profile}` };
  const mat = modelStore.addMaterial({ name: `S${input.fy_MPa}`, e: input.E_MPa, nu: input.nu, rho: 0, fy: input.fy_MPa, fu: input.fu_MPa } as never);
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p), ...(input.fabrication ? { fabrication: input.fabrication } : {}) } as never);
  const last = input.profile_end ? profileByName(input.profile_end) : undefined;
  if (input.profile_end && !last) return { error: `the catalogue has no profile named ${input.profile_end}` };
  const secEnd = last ? modelStore.addSection({ name: last.name, profileFamily: last.family, ...profileToSectionFull(last), ...(input.fabrication ? { fabrication: input.fabrication } : {}) } as never) : undefined;
  const parts = input.elements ?? 1;
  const nodes = Array.from({ length: parts + 1 }, (_, i) => modelStore.addNode((input.length_m * i) / parts, 0, 0));
  const a = nodes[0]!, b = nodes[parts]!;
  modelStore.addSupport(a, 'custom3d' as never, undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } } as never);
  modelStore.addSupport(b, 'custom3d' as never, undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } } as never);
  const held = input.compression_flange_held, half = input.length_m / 2;
  const bracing = (i: number) => (held ? { top: [], bottom: held === 'stays' ? 'stays' as const : held === 'midspan' ? [i === 0 ? half : 0] : held === 'quarters' ? [i % 2 ? 0 : half / 2] : [] } : undefined);
  if (held) {
    const purlin = modelStore.addElement(nodes[parts / 2]!, modelStore.addNode(half, 1, 0), 'frame');
    const small = profileByName(input.crossing ?? 'IPE 160')!;
    modelStore.updateElementMaterial(purlin, mat); modelStore.updateElementSection(purlin, modelStore.addSection({ name: small.name, profileFamily: small.family, ...profileToSectionFull(small) } as never));
  }
  const elements = nodes.slice(0, -1).map((n, i) => {
    const e = modelStore.addElement(n, nodes[i + 1]!, 'frame');
    modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
    modelStore.updateElement(e, { steelLoadHeight: 'web', ...(input.weak_axis_unbraced_m ? { bracing: { Ly: input.weak_axis_unbraced_m } } : held ? { bracing: bracing(i) } : {}), ...(secEnd !== undefined ? { variableSection: { sectionJ: secEnd } } : {}) } as never);
    if (c.load.qz_kN_m) modelStore.addDistributedLoad3D(e, 0, 0, -c.load.qz_kN_m, -c.load.qz_kN_m, undefined, undefined, 1);
    if (c.load.qy_kN_m) modelStore.addDistributedLoad3D(e, -c.load.qy_kN_m, -c.load.qy_kN_m, 0, 0, undefined, undefined, 1);
    return e;
  });
  if (c.load.N_kN) modelStore.addNodalLoad3D(b, c.load.N_kN, 0, 0, 0, 0, 0, 1);
  if (c.load.M_end_kNm) { modelStore.addNodalLoad3D(a, 0, 0, 0, 0, c.load.M_end_kNm, 0, 1); modelStore.addNodalLoad3D(b, 0, 0, 0, 0, -c.load.M_end_kNm, 0, 1); }
  modelStore.model.combinations = [];
  modelStore.addCombination('U1', [{ caseId: 1, factor: 1 }]);
  modelStore.setAnalysis({ perCombination: 'pdelta' } as never);
  const run = modelStore.solveCombinations3D(false, false, true);
  if (typeof run === 'string' && /second-order equilibrium|buckles/i.test(run)) return { 'member.verdict': 'refused', 'compression.verdict': 'refused', 'member.reasons': run };
  if (!run || typeof run === 'string') return { error: `the solve answered ${String(run)}` };
  resultsStore.setCombinationResults3D(run.perCase, run.perCombo, run.envelope);
  const read = checkerFor(code as SteelSheetCode).check(elements);
  const rank = { fail: 3, incomplete: 2, skipped: 1, ok: 0 } as Record<string, number>;
  const m = elements.map((e) => read.get(e)).filter((x): x is NonNullable<typeof x> => !!x)
    .reduce<ReturnType<typeof read.get>>((worst, x) => (!worst || (rank[x.verdict] ?? 2) > (rank[worst.verdict] ?? 2) || ((rank[x.verdict] ?? 2) === (rank[worst.verdict] ?? 2) && (x.ratio ?? 0) > (worst.ratio ?? 0)) ? x : worst), undefined);
  if (!m) return { error: 'the sheet returned no member' };
  const o: Observed = {};
  const axial = Math.abs(c.load.N_kN ?? 0);
  for (const r of m.rows) {
    const key = String(r.titleKey ?? '');
    const role = ROLE.find(([re]) => re.test(key))?.[1];
    if (!role) continue;
    const capacity = typeof r.capacity === 'number' ? r.capacity : role === 'compression' && axial > 0 && typeof r.ratio === 'number' && r.ratio > 0 ? axial / r.ratio : null;
    if (capacity === null) continue;
    const seen = o[`${role}.capacity`];
    if (typeof seen === 'number' && (role !== 'compression' || seen <= capacity)) continue;
    o[`${role}.capacity`] = capacity;
    o[`${role}.demand`] = typeof r.demand === 'number' ? Math.abs(r.demand) : null;
    o[`${role}.status`] = String(r.status);
    o[`${role}.clause`] = String(r.clause ?? '');
  }
  const interaction = m.rows.filter((r) => /interaction$|check\.steel\.H1$/.test(String(r.titleKey ?? '')) && typeof r.ratio === 'number').map((r) => r.ratio as number);
  o['interaction.ratio'] = interaction.length ? Math.max(...interaction) : null;
  const verdict = verdictOf('steelMember', m.verdict);
  o['member.verdict'] = verdict;
  o['compression.verdict'] = verdict;
  o['member.reasons'] = m.reasonKeys.join(', ') || null;
  o['member.ratio'] = m.ratio ?? null;
  return o;
}
