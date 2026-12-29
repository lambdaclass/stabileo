/**
 * Welded truss joints between tubes by CIRSOC 302-2005, 9.4: T, Y, X and K, gapped or overlapped, round on round
 * (Tablas 9.4.1 and 9.4.2) and any branch on a rectangular chord (Tablas 9.4.6, 9.4.7 and 9.4.9), under
 * the branches' axial forces. The text prints design strengths, φ already in its constants.
 *
 * Units: mm, MPa, kN and kN·m. Branch force positive in tension. Not covered:
 * moments in the branches (Tablas 9.4.4 and 9.4.11) and multiplanar joints.
 */
import { statusOfRatio, type CheckInput, type CheckRow } from '../../../design-contract';
import { chordProperties, chordUtilization, type HssBranch, type HssTrussInput } from './hss-truss';
import { flatOf, gapAndEccentricity, overlapOf, overlapStrengths, type Overlap } from './hss-overlap';

const base = { code: 'cirsoc-302', edition: '2005' } as const;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const inp = (symbol: string, value: number, unit?: string): CheckInput => ({ symbol, value: r3(value), ...(unit ? { unit } : {}) });
const sin = (b: HssBranch) => Math.sin((b.theta * Math.PI) / 180);
const sum = (v: readonly number[]) => v.reduce((a, b) => a + b, 0);

function row(key: string, title: string, clause: string, formula: string, demand: number, newtons: number, inputs: CheckInput[], derivation?: string[]): CheckRow {
  const capacity = newtons / 1000, ratio = capacity > 0 ? demand / capacity : Number.POSITIVE_INFINITY;
  return { ...base, clause, title, titleKey: `check.hss.${key}`, formula, inputs, demand: r3(demand), capacity: r3(capacity), unit: 'kN', ratio: r3(ratio), status: statusOfRatio(ratio), ...(derivation ? { derivation } : {}) };
}

const width = (b: HssBranch) => b.D ?? b.B!;
const betaOf = (i: HssTrussInput) => sum(i.branches.map(width)) / (i.branches.length * i.chord.B!);

/** 9.4.6 (c): a K whose gap passes 1,5·(1 − β)·B works as separate T or Y joints. */
const wideGap = (i: HssTrussInput) => i.joint === 'K' && i.shape === 'rect' && (i.gap ?? 0) / i.chord.B! > 1.5 * (1 - betaOf(i));

function limits(i: HssTrussInput, over: Overlap | null): { failed: string[]; checked: string[] } {
  const E = i.E ?? 200000, c = i.chord, round = i.shape === 'round', failed: string[] = [], checked: string[] = [];
  const test = (ok: boolean, text: string) => { (ok ? checked : failed).push(text); };
  for (const [name, m] of [['o', c] as const, ...i.branches.map((b, n) => [`${n + 1}`, b] as const)]) {
    test(m.Fy <= 355 && m.Fy / m.Fu <= 0.8, `Fy${name} = ${m.Fy} MPa ≤ 355 MPa, Fy${name}/Fu${name} = ${r3(m.Fy / m.Fu)} ≤ 0,8`);
    test(m.t >= 2.5, `t${name} = ${r3(m.t)} mm ≥ 2,5 mm`);
  }
  for (const b of i.branches) test(b.theta >= 30, `θ = ${r3(b.theta)}° ≥ 30°`);
  if (i.joint === 'K') {
    if (i.branches.length !== 2 || !(i.branches.some((b) => b.P < 0) && i.branches.some((b) => b.P >= 0))) failed.push('K joint: one branch in compression and one in tension');
    const g = i.gap ?? 0, t = sum(i.branches.map((b) => b.t)), ratio = (i.e ?? 0) / (round ? c.D! : c.H!);
    if (over) test(over.ratio >= 25 && over.ratio <= 100, `25 % ≤ λov = q/p = ${r3(over.q)}/${r3((over.q / over.ratio) * 100)} = ${r3(over.ratio)} % ≤ 100 %`);
    else test(g >= t, `g = ${r3(g)} mm ≥ tb1 + tb2 = ${r3(t)} mm`);
    const between = 180 - sum(i.branches.map((b) => b.theta));
    test(between >= 30, `180° − θ1 − θ2 = ${r3(between)}° ≥ 30°`);
    test(ratio >= -0.55 && ratio <= 0.25, `−0,55 ≤ e/${round ? 'D' : 'H'} = ${r3(ratio)} ≤ 0,25`);
  }
  if (round) {
    const gamma = c.D! / (2 * c.t), top = i.joint === 'X' ? 20 : 25;
    test(gamma >= 5 && gamma <= top, `5 ≤ γ = ${r3(gamma)} ≤ ${top}`);
    for (const b of i.branches) {
      if (!b.D) { failed.push('rectangular branch on a round chord: no expression in 9.4'); continue; }
      const beta = b.D / c.D!, slender = b.D / (2 * b.t);
      test(beta >= 0.2 && beta <= 1, `0,2 ≤ Db/D = ${r3(beta)} ≤ 1,0`);
      test(slender >= 5 && slender <= 25, `5 ≤ Db/(2·tb) = ${r3(slender)} ≤ 25`);
    }
    return { failed, checked };
  }
  const B = c.B!, H = c.H!, k = i.joint === 'K' && !wideGap(i), least = k && !over ? 0.1 + (0.01 * B) / c.t : 0.25, wall = over ? 40 : 35;
  test(B / c.t <= wall && H / c.t <= wall, `B/t = ${r3(B / c.t)}, H/t = ${r3(H / c.t)} ≤ ${wall}`);
  if (over) {
    const [a, b] = [width(over.over) / width(over.under), over.over.t / over.under.t];
    test(a >= 0.75 && b <= 1, `Bbi/Bbj = ${r3(a)} ≥ 0,75, tbi/tbj = ${r3(b)} ≤ 1,0`);
  }
  for (const b of i.branches) {
    const root = Math.sqrt(E / b.Fy);
    if (b.D) {
      const top = b.P < 0 ? 1.5 * root : 50;
      test(b.D / B >= 0.4 && b.D / B <= 0.8, `0,4 ≤ Db/B = ${r3(b.D / B)} ≤ 0,8`);
      test(b.D / b.t <= top, `Db/tb = ${r3(b.D / b.t)} ≤ ${r3(top)}`);
      continue;
    }
    const top = b.P < 0 ? Math.min((over ? 1.1 : 1.25) * root, 35) : 35;
    test(b.B! / B <= 1 && Math.min(b.B!, b.H!) / B >= least, `Bb/B = ${r3(b.B! / B)}, Hb/B = ${r3(b.H! / B)} ≥ ${r3(least)}`);
    test(Math.max(b.B!, b.H!) / b.t <= top, `Bb/tb = ${r3(b.B! / b.t)}, Hb/tb = ${r3(b.H! / b.t)} ≤ ${r3(top)}`);
    test(b.H! / b.B! >= 0.5 && b.H! / b.B! <= 2, `0,5 ≤ Hb/Bb = ${r3(b.H! / b.B!)} ≤ 2,0`);
  }
  if (k && !over) {
    const beta = betaOf(i), z = (i.gap ?? 0) / B;
    test(beta >= 0.35, `β = ${r3(beta)} ≥ 0,35`);
    test(z >= 0.5 * (1 - beta), `g/B = ${r3(z)} ≥ 0,5·(1 − β) = ${r3(0.5 * (1 - beta))}`);
  }
  return { failed, checked };
}

/** np, the chord's stress over Fyo, positive in compression (9.4.2.1). */
const prestress = (i: HssTrussInput) => { const { U, tension } = chordUtilization(i); return tension ? 0 : U; };

export function cirsoc302TrussRows(joint: HssTrussInput): CheckRow[] {
  const i = joint.joint === 'K' ? { ...joint, ...gapAndEccentricity(joint) } : joint, over = overlapOf(i);
  const lim = limits(i, over), bad = lim.failed.length > 0;
  const head: CheckRow = { ...base, clause: i.shape === 'round' ? 'Tabla 9.4.1' : 'Tabla 9.4.6', title: 'Limits of applicability', titleKey: 'check.hss.limits', formula: 'joint within the limits of the table', inputs: [], ratio: null,
    status: bad ? 'unsupported' : 'ok', derivation: bad ? lim.failed : lim.checked };
  if (bad) return [head];
  if (i.shape === 'round') return [head, ...roundRows(i, over)];
  if (over) return [head, ...overlapRows(i, over)];
  return [head, ...(i.joint === 'K' && !wideGap(i) ? gapRows(i) : i.branches.flatMap((b) => crossRows(i, b)))];
}

function roundRows(i: HssTrussInput, over: Overlap | null): CheckRow[] {
  const { D: chordD, t, Fy } = i.chord, D = chordD!, gamma = D / (2 * t), np = prestress(i), kp = 1 - 0.3 * np * (1 + np), unit = Fy * t * t;
  const shared = [inp('γ', gamma), inp('np', np), inp('kp', kp)];
  return i.branches.flatMap((b) => {
    const s = sin(b), beta = b.D! / D, P = Math.abs(b.P), out: CheckRow[] = [];
    if (i.joint === 'K') {
      const share = over ? sum(i.branches.map((x) => x.D!)) / (2 * D) : i.branches.find((x) => x.P < 0)!.D! / D;
      const kg = gamma ** 0.2 * (1 + (0.024 * gamma ** 1.2) / (Math.exp((0.5 * (i.gap ?? 0)) / t - 1.33) + 1));
      out.push(row('plastification', 'Chord plastification', 'Tabla 9.4.2 (9.4.7)', 'Pd·senθ = Fyo·t²·(1,71 + 9,69·Db1/D)·kg·kp', P, (unit * (1.71 + 9.69 * share) * kg * kp) / s, [inp(over ? '(Db1 + Db2)/(2·D)' : 'Db1/D', share), inp('kg', kg), inp('g', i.gap ?? 0, 'mm'), ...shared]));
    } else if (i.joint === 'X') {
      out.push(row('plastification', 'Chord plastification', 'Tabla 9.4.2 (9.4.5)', 'Pd·senθ = Fyo·t²·[4,94/(1 − 0,81·β)]·kp', P, ((unit * 4.94) / (1 - 0.81 * beta)) * (kp / s), [inp('β', beta), ...shared]));
      const Qb = beta <= 0.6 ? 1 : 0.3 / (beta * (1 - 0.833 * beta)), Qg = 1 - 0.03 * gamma * np * np;
      out.push(row('collapse', 'General collapse', 'Tabla 9.4.2 (9.4.6)', 'Pd·senθ = Fyo·t²·(1,52 + 5,76·β)·Qγ·Qβ', P, (unit * (1.52 + 5.76 * beta) * Qg * Qb) / s, [inp('β', beta), inp('Qγ', Qg), inp('Qβ', Qb)]));
    } else {
      out.push(row('plastification', 'Chord plastification', 'Tabla 9.4.2 (9.4.4)', 'Pd·senθ = Fyo·t²·(2,66 + 13,49·β²)·γ^0,2·kp', P, (unit * (2.66 + 13.49 * beta * beta) * gamma ** 0.2 * kp) / s, [inp('β', beta), ...shared]));
    }
    if (!over && b.D! <= D - 2 * t) out.push(row('punching', 'Punching shear', 'Tabla 9.4.2 (9.4.9)', 'Pd = 0,57·Fyo·t·π·Db·(1 + senθ)/(2·sen²θ)', P, (0.57 * Fy * t * Math.PI * b.D! * (1 + s)) / (2 * s * s), [inp('Db', b.D!, 'mm'), inp('t', t, 'mm')]));
    return out;
  });
}

const spread = (i: HssTrussInput, b: HssBranch, Bb: number) => {
  const c = i.chord, k = 10 / (c.B! / c.t);
  return { bei: Math.min(((k * c.Fy * c.t) / (b.Fy * b.t)) * Bb, Bb), bep: Math.min(k * Bb, Bb) };
};
const functionQf = (i: HssTrussInput, beta: number) => { const np = prestress(i); return np > 0 ? Math.min(1, 1.3 - (0.4 * np) / beta) : 1; };

/** 9.4.25 and 4.2 with Q = 1: the wall of the chord as a strut. */
function sidewallStress(i: HssTrussInput, s: number): number {
  const c = i.chord, lam = ((3.46 * (c.H! / c.t - 4)) / Math.sqrt(s) / Math.PI) * Math.sqrt(c.Fy / (i.E ?? 200000));
  return lam <= 1.5 ? 0.658 ** (lam * lam) * c.Fy : (0.877 / (lam * lam)) * c.Fy;
}

function crossRows(i: HssTrussInput, b: HssBranch): CheckRow[] {
  const c = i.chord, B = c.B!, t = c.t, s = sin(b), f = flatOf(b), beta = width(b) / B, P = Math.abs(b.P), Qf = functionQf(i, beta), out: CheckRow[] = [];
  const face = (x: number) => ((c.Fy * t * t) / ((1 - x) * s)) * ((2 * f.H) / B / s + 4 * Math.sqrt(1 - x)) * functionQf(i, x);
  if (beta <= 0.85) {
    out.push(row('plastification', 'Chord wall plastification', 'Tabla 9.4.7 (9.4.23)', 'Pd·senθ = Fyo·t²/(1 − β)·[2·(Hb/B)/senθ + 4·√(1 − β)]·Qf', P, face(beta), [inp('β', beta), inp('Qf', Qf)]));
    return out;
  }
  const Fd = b.P >= 0 ? c.Fy : (i.joint === 'X' ? 0.85 * s : 1) * sidewallStress(i, s);
  const wall = ((Fd * t) / s) * ((2 * f.H) / s + 15 * t), low = face(0.85);
  out.push(row('sidewall', 'Chord side wall', 'Tabla 9.4.7 (9.4.23, 9.4.24)', 'Pd = Fd·t/senθ·(2·Hb/senθ + 15·t), β = 1 ↔ (9.4.23), β = 0,85', P, low + ((wall - low) * (beta - 0.85)) / 0.15, [inp('β', beta), inp('Fd', Fd, 'MPa')]));
  const { bei, bep } = spread(i, b, f.B);
  out.push(row('branchYield', 'Branch yielding, uneven load', 'Tabla 9.4.7 (9.4.26)', 'Pd = 0,95·Fyi·tb·(2·Hb − 4·tb + 2·bei)', P, 0.95 * b.Fy * b.t * (2 * f.H - 4 * b.t + 2 * bei), [inp('bei', bei, 'mm')]));
  if (beta <= 1 - (2 * t) / B) out.push(row('punching', 'Punching shear', 'Tabla 9.4.7 (9.4.27)', 'Pd = 0,57·Fyo·t/senθ·(2·Hb/senθ + 2·bep)', P, ((0.57 * c.Fy * t) / s) * ((2 * f.H) / s + 2 * bep), [inp('bep', bep, 'mm')]));
  return out;
}

/** Tabla 9.4.9: uneven load in the branch on top, the same efficiency in the one below; the chord's shear where it is wider than deep (Tabla 9.4.7). */
function overlapRows(i: HssTrussInput, o: Overlap): CheckRow[] {
  const c = i.chord, r = overlapStrengths(i, o), clause = o.ratio < 50 ? '9.4.34' : o.ratio <= 80 ? '9.4.35' : '9.4.36';
  const out = [
    row('branchYield', 'Branch yielding, uneven load', `Tabla 9.4.9 (${clause})`, `Pd = 0,95·Fyi·tbi·(${o.ratio < 50 ? '(λov/50)·(2·Hbi − 4·tbi) + bei' : `2·Hbi − 4·tbi + ${o.ratio <= 80 ? 'bei' : 'Bbi'}`} + bei(ov))`, Math.abs(o.over.P), r.over, [inp('λov', o.ratio, '%'), inp('bei', r.bei, 'mm'), inp('bei(ov)', r.beiOv, 'mm')]),
    row('overlapped', 'Overlapped branch', 'Tabla 9.4.9 (a)', 'Pdj = Pdi·(Abj·Fyj)/(Abi·Fyi)', Math.abs(o.under.P), r.under, [inp('λov', o.ratio, '%')]),
  ];
  if (c.H! < c.B!) {
    const V = Math.max(...i.branches.map((b) => Math.abs(b.P) * sin(b)));
    out.push(row('chordShear', 'Chord shear', 'Tabla 9.4.7 (9.4.29)', 'Vuo = máx(P·senθ) ≤ 0,57·Fyo·2·H·t', V, 0.57 * c.Fy * 2 * c.H! * c.t, [inp('Avo', 2 * c.H! * c.t, 'mm²')]));
  }
  return out;
}

function gapRows(i: HssTrussInput): CheckRow[] {
  const c = i.chord, B = c.B!, t = c.t, gamma = B / (2 * t), beta = betaOf(i), Qf = functionQf(i, beta), g = i.gap ?? 0;
  const flats = i.branches.map(flatOf), spreadSum = sum(flats.map((f) => f.B + f.H)) / (4 * B);
  const alpha = i.branches.some((b) => b.D) ? 0 : Math.sqrt(1 / (1 + (4 * g * g) / (3 * t * t)));
  const Av = (2 * c.H! + alpha * B) * t, Vd = 0.57 * c.Fy * Av;
  const out = i.branches.flatMap((b, n) => {
    const s = sin(b), P = Math.abs(b.P), f = flats[n]!, { bei, bep } = spread(i, b, f.B);
    const rows = [
      row('plastification', 'Chord wall plastification', 'Tabla 9.4.7 (9.4.28)', 'Pd·senθ = 8,9·Fyo·t²·[(Bb1 + Bb2 + Hb1 + Hb2)/(4·B)]·γ^0,5·Qf', P, (8.9 * c.Fy * t * t * spreadSum * Math.sqrt(gamma) * Qf) / s, [inp('β', beta), inp('γ', gamma), inp('Qf', Qf)]),
      row('gapShear', 'Chord shear in the gap', 'Tabla 9.4.7 (9.4.29)', 'Pd·senθ = 0,57·Fyo·Avo, Avo = (2·H + α·B)·t', P, Vd / s, [inp('α', alpha), inp('Avo', Av, 'mm²')]),
      row('branchYield', 'Branch yielding, uneven load', 'Tabla 9.4.7 (9.4.30)', 'Pd = 0,95·Fyi·tb·(2·Hb − 4·tb + Bb + bei)', P, 0.95 * b.Fy * b.t * (2 * f.H - 4 * b.t + f.B + bei), [inp('bei', bei, 'mm')]),
    ];
    if (beta <= 1 - 1 / gamma) rows.push(row('punching', 'Punching shear', 'Tabla 9.4.7 (9.4.31)', 'Pd = 0,57·Fyo·t/senθ·(2·Hb/senθ + Bb + bep)', P, ((0.57 * c.Fy * t) / s) * ((2 * f.H) / s + f.B + bep), [inp('bep', bep, 'mm')]));
    return rows;
  });
  const V = Math.max(...i.branches.map((b) => Math.abs(b.P) * sin(b))), N = Math.abs(i.gapForce ?? i.chordForce?.P ?? 0);
  const { A } = chordProperties(c, 'rect'), share = Math.min(1, (V * 1000) / Vd);
  out.push(row('gapAxial', 'Chord axial force in the gap', 'Tabla 9.4.7', 'Pdo = (Ago − Avo)·Fyo + Avo·Fyo·√(1 − (Vuo/Vdpo)²)', N, Math.max(0, A - Av) * c.Fy + Math.min(A, Av) * c.Fy * Math.sqrt(1 - share * share), [inp('Vuo', V, 'kN'), inp('Vdpo', Vd / 1000, 'kN')]));
  return out;
}
