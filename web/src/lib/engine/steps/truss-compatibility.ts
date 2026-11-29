/**
 * The matrix method written with a compatibility matrix, p = A q,
 * K = Aᵀ k A, for plane trusses and frames alike (the numbers come from
 * truss-compatibility-solve). One switchable assumption: frame members that
 * keep their length (the classical hand formulation), with the dependent
 * joint displacements following the independent ones.
 */
import type { MethodContext, MethodOption } from './registry';
import type { Applicability, Block, Cell, CompareRow, Step, StepDoc, Tex } from './doc';
import { tx } from './doc';
import { num, numText, par } from './format';
import type { PlaneModel, PMember } from './plane-model';
import { hasSpecialSupports, hasThermal, loadsOn, membersAt, nodalLoadAt } from './plane-model';
import { curveExtrema, diagramCurvePoints, memberDiagram } from '../member-diagram';
import { sketchOf } from './sketch';
import { momentAbout, type Act } from './cuts-statics';
import { fixedEnd, fixedEndBlocks } from './fem';
import type { ETerm, Eq, Known } from './truss-common';
import {
  EPS, KN, KNM, MM, P, nodeName, memberKey, nTex,
  rTex, reactionComps, forceScale, snapper, structureSketch, freeBodySketch,
  axialSketch, memberForceTable, reactionTable, refuse, sizeOf, substTex,
} from './truss-common';
import type { Compat, Dof, DofKind } from './truss-compatibility-solve';
import { compatSolve, memberShape, nodeForces, momentAlong, momentCurve, rigidAt } from './truss-compatibility-solve';

export { compatSolve, momentAlong };

// ─── The compatibility-matrix method ─────────────────────────────────

const MAX_DOFS = 40;

/** Frame members that keep their length: off by default, so the document matches the matrix solve. */
export const INEXT_OPTION: MethodOption = { id: 'inextensible', default: false };
const inextOn = (ctx: MethodContext) => ctx.options?.[INEXT_OPTION.id] ?? INEXT_OPTION.default;

export function compatApplies(ctx: MethodContext): Applicability {
  const { pm, input } = ctx;
  if (pm.members.size === 0) return refuse('steps.req.noMembers');
  if ((input.constraints?.length ?? 0) > 0 || (input.connectors?.size ?? 0) > 0) return refuse(`${P}req.constraints`);
  if (hasSpecialSupports(pm)) return refuse('steps.req.special');
  if (hasThermal(pm)) return refuse('steps.req.thermal');
  if (input.loads.some(load => load.type === 'axialDistributed' && (load.data.qI !== 0 || load.data.qJ !== 0))) {
    return refuse('steps.trusses.req.axialDistributedCompat');
  }
  for (const s of pm.supports.values()) {
    if (!['fixed', 'pinned', 'rollerX', 'rollerZ'].includes(s.type)) return refuse(`${P}req.supportTypeCompat`, { n: nodeName(pm, s.node) });
  }
  for (const l of pm.memberLoads) {
    const m = pm.members.get(l.member);
    if (m?.truss) return refuse(`${P}req.trussSpanLoad`, { m: m.name });
  }
  for (const id of pm.nodeOrder) {
    const at = membersAt(pm, id);
    if (at.length === 0) return refuse(`${P}req.looseNode`, { n: nodeName(pm, id) });
    if (Math.abs(nodalLoadAt(pm, id).my) > EPS && !at.some((m) => rigidAt(m, id)) && !pm.supports.get(id)?.ry) return refuse(`${P}req.momentAtPin`, { n: nodeName(pm, id) });
  }
  if (!ctx.ref) return refuse('steps.req.unstable');
  let n = 0;
  for (const id of pm.nodeOrder) {
    const s = pm.supports.get(id);
    if (!s?.ux) n++;
    if (!s?.uz) n++;
    if (!s?.ry && membersAt(pm, id).some((m) => rigidAt(m, id))) n++;
  }
  if (n > MAX_DOFS) return refuse(`${P}req.tooManyDofs`, { n, max: MAX_DOFS });
  if (!compatSolve(pm)) return refuse('steps.req.unstable');
  return { ok: true };
}

const dofTex = (pm: PlaneModel, d: Dof) => (d.kind === 'ry' ? `\\theta_{\\mathrm{${nodeName(pm, d.node)}}}` : `u_{${d.kind === 'ux' ? 'x' : 'z'},\\mathrm{${nodeName(pm, d.node)}}}`);
const dofWord = (d: Dof) => tx(`${P}compat.dir.${d.kind}`);
const coordMeaning = (pm: PlaneModel, m: PMember, l: 1 | 2 | 3): Tex => {
  const a = nodeName(pm, m.i), b = nodeName(pm, m.j);
  return l === 3 ? `\\delta_{\\mathrm{${a}${b}}}` : l === 1 ? `\\theta_{\\mathrm{${a}}} - \\psi_{\\mathrm{${a}${b}}}` : `\\theta_{\\mathrm{${b}}} - \\psi_{\\mathrm{${a}${b}}}`;
};
const forceMeaning = (pm: PlaneModel, m: PMember, l: 1 | 2 | 3): Tex => {
  const a = nodeName(pm, m.i), b = nodeName(pm, m.j);
  return l === 3 ? `N_{\\mathrm{${a}${b}}}` : l === 1 ? `M_{\\mathrm{${a}${b}}}` : `M_{\\mathrm{${b}${a}}}`;
};

/** K₁₁ written out: the products A·k·A that are not zero (the first six). */
function k11Terms(cm: Compat): Tex {
  const nz = cm.coords.map((_, r) => r).filter((r) => Math.abs(cm.A[r][0]) > 1e-14);
  const parts: string[] = [];
  for (const r of nz) for (const s of nz) {
    const k = cm.k[r][s];
    if (Math.abs(k) < 1e-12) continue;
    parts.push(r === s ? `${par(cm.A[r][0])}^2 \\cdot ${num(k)}` : `${par(cm.A[r][0])} \\cdot ${num(k)} \\cdot ${par(cm.A[s][0])}`);
  }
  return parts.length > 6 ? `${parts.slice(0, 6).join(' + ')} + \\dots` : parts.join(' + ') || '0';
}

/**
 * The rigid members' axial forces from the joints: at each free translation,
 * the member end forces already known (shears, truss members) and the load,
 * plus the unknown N entering along the member axes, add up to zero.
 */
function axialBlocks(pm: PlaneModel, cm: Compat): Block[] {
  const out: Block[] = [{ kind: 'p', text: tx(`${P}compat.axialLead`) }, { kind: 'p', text: tx(`${P}compat.axialWhy`), detail: true }];
  const none: Known = new Map();
  for (const row of cm.axialRows) {
    const d = cm.all[row.dof];
    const dir = d.kind === 'ux' ? 'x' : 'z';
    const terms: ETerm[] = [...row.coefs].map(([id, c]) => ({ unk: `n${id}`, sym: nTex(pm, pm.members.get(id)!), coef: c }));
    if (row.known !== 0) terms.push({ sym: '', val: row.known, coef: 1 });
    const eq: Eq = { terms, formula: '' };
    const single = row.coefs.size === 1 ? [...row.coefs][0] : null;
    out.push({
      kind: 'calc', label: tx(`${P}compat.axialEq`, { n: nodeName(pm, d.node), d: dir }),
      formula: `\\textstyle\\sum F_${dir} = \\sum_k F^{(k)}_${dir} - P_{\\mathrm{${nodeName(pm, d.node)}}${dir}} = 0`,
      subst: `${substTex(eq, none)} = 0`,
      result: single ? `\\boxed{${nTex(pm, pm.members.get(single[0])!)} = ${num(cm.ends.get(single[0])!.Ni)}\\ ${KN}}` : `${substTex(eq, none)} = 0`,
    });
  }
  const rigid = pm.memberOrder.filter((id) => cm.rigid.has(id));
  out.push({ kind: 'calc', label: tx(`${P}compat.axialSolved`), formula: '\\mathbf C^{\\mathsf T}\\,\\mathbf N = -\\mathbf r', result: rigid.map((id) => `\\boxed{${nTex(pm, pm.members.get(id)!)} = ${num(cm.ends.get(id)!.Ni)}\\ ${KN}}`).join(',\\ ') });
  return out;
}

function equilibriumScales(pm: PlaneModel, cm: Compat) {
  const scale = { force: forceScale(pm), moment: 1 };
  const include = (dof: Dof, value: number) => {
    const unit = dof.kind === 'ry' ? 'moment' : 'force';
    scale[unit] = Math.max(scale[unit], Math.abs(value));
  };
  cm.all.forEach((dof, i) => {
    include(dof, cm.QjAll[i]);
    include(dof, cm.QeAll[i]);
  });
  cm.dofs.forEach((dof, i) => include(dof, cm.Q[i]));
  return scale;
}

function appliedActions(pm: PlaneModel): Act[] {
  const actions = pm.nodalLoads.map(l => ({ ...pm.nodes.get(l.node)!, fx: l.fx, fz: l.fz, m: l.my }));
  for (const load of pm.memberLoads) {
    if (load.kind === 'thermal') continue;
    const member = pm.members.get(load.member)!;
    const start = pm.nodes.get(member.i)!;
    const length = load.kind === 'dist' ? load.b - load.a : 0;
    const transverse = load.kind === 'dist' ? length * (load.qa + load.qb) / 2 : load.p;
    const axial = load.kind === 'point' ? load.px : 0;
    const couple = load.kind === 'dist' ? length ** 2 * (load.qa + 2 * load.qb) / 6 : load.m;
    actions.push({
      ...start, x: start.x + load.a * member.c, z: start.z + load.a * member.s,
      fx: member.c * axial - member.s * transverse, fz: member.s * axial + member.c * transverse, m: couple,
    });
  }
  return actions;
}

export function buildCompat(ctx: MethodContext): StepDoc {
  const { pm, ref } = ctx;
  const asked = inextOn(ctx);
  const cm = compatSolve(pm, asked)!;
  const on = cm.inext === 'on';
  const scales = equilibriumScales(pm, cm);
  const members = pm.memberOrder.map((id) => pm.members.get(id)!);
  const hasFrame = members.some((m) => cm.kinds.get(m.id) !== 'truss');
  const n = cm.dofs.length, M = cm.coords.length;
  const qLab = cm.dofs.map((_, k) => `q${k + 1}`);
  const pLab = cm.coords.map((_, k) => `p${k + 1}`);

  const intro: Block[] = [
    { kind: 'p', text: tx(`${P}compat.intro`) },
    { kind: 'eq', tex: '\\mathbf p = \\mathbf A\\,\\mathbf q, \\qquad \\mathbf P = \\mathbf k\\,\\mathbf p + \\mathbf P^0, \\qquad \\mathbf K = \\mathbf A^{\\mathsf T}\\mathbf k\\,\\mathbf A, \\qquad \\mathbf K\\,\\mathbf q = \\mathbf Q', note: tx(`${P}compat.equations`) },
    { kind: 'p', text: tx(`${P}compat.signs`), detail: true },
    { kind: 'fig', sketch: structureSketch(pm), caption: tx('steps.common.structureCaption') },
    { kind: 'p', text: tx('steps.common.units') },
  ];
  if (members.some((m) => m.hingeI || m.hingeJ)) intro.push({ kind: 'note', tone: 'info', text: tx(`${P}compat.hinges`) });
  // The assumption, as applied, or why it could not be.
  if (asked) intro.push({ kind: 'note', tone: on ? 'info' : 'warn', text: tx(`${P}compat.inext.${cm.inext}`) });
  if (on && members.some((m) => !cm.rigid.has(m.id))) intro.push({ kind: 'note', tone: 'info', text: tx(`${P}compat.inext.mixed`) });
  const steps: Step[] = [];
  const depTex = (i: number) => `${dofTex(pm, cm.all[i])}${cm.deps.includes(i) ? '^{\\dagger}' : ''}`;
  /** A dependent displacement in terms of q: Σ T_ij q_j. */
  const relation = (i: number): Tex => {
    const parts = cm.dofs.map((_, j) => cm.T[i][j]).map((c, j) => ({ c, j })).filter((t) => t.c !== 0)
      .map(({ c, j }, k) => {
        const qj = `q_{${j + 1}}`;
        const body = Math.abs(Math.abs(c) - 1) < 1e-12 ? qj : `${num(Math.abs(c))}\\,${qj}`;
        return c < 0 ? (k === 0 ? `-${body}` : ` - ${body}`) : (k === 0 ? body : ` + ${body}`);
      });
    return parts.length ? parts.join('') : '0';
  };

  // 1. Global coordinates.
  const dofSketch = sketchOf(pm);
  dofSketch.dofs = cm.dofs.map((d, k) => ({ node: d.node, kind: d.kind, label: String(k + 1) }));
  // The dependent displacements that move are drawn too, marked †.
  if (on) for (const i of cm.deps) if (relation(i) !== '0') dofSketch.dofs.push({ node: cm.all[i].node, kind: cm.all[i].kind, label: '†', color: 'muted' });
  const qBlocks1: Block[] = [
    { kind: 'p', text: on ? tx(`${P}compat.qLeadInext`, { n, d: cm.deps.length }) : tx(`${P}compat.qLead`, { n }) },
    { kind: 'p', text: tx(hasFrame ? `${P}compat.qWhyFrame` : `${P}compat.qWhyTruss`), detail: true },
  ];
  if (on) qBlocks1.push({ kind: 'p', text: tx(`${P}compat.qWhyInext`), detail: true });
  qBlocks1.push(
    { kind: 'fig', sketch: dofSketch, caption: tx(on ? `${P}compat.qCaptionInext` : `${P}compat.qCaption`) },
    { kind: 'table', head: [{ tex: 'q_i' }, tx('steps.common.node'), tx(`${P}compat.direction`)], rows: cm.dofs.map((d, k) => [{ tex: `q_{${k + 1}}` }, nodeName(pm, d.node), dofWord(d)]), caption: tx(`${P}compat.qTable`) },
  );
  if (on) {
    qBlocks1.push({ kind: 'eq', tex: '\\mathbf u = \\mathbf T\\,\\mathbf q', note: tx(`${P}compat.uTq`) });
    qBlocks1.push({ kind: 'table', head: [tx(`${P}compat.depDof`), tx('steps.common.node'), tx(`${P}compat.direction`), tx(`${P}compat.depRelation`)],
      rows: cm.deps.map((i) => [{ tex: depTex(i) }, nodeName(pm, cm.all[i].node), dofWord(cm.all[i]), { tex: `${depTex(i)} = ${relation(i)}` }]), caption: tx(`${P}compat.depTable`) });
  }
  steps.push({ title: tx(`${P}compat.qTitle`), blocks: qBlocks1 });

  // 2. Element coordinates.
  const pRows: Cell[][] = members.map((m) => {
    const idx = cm.byMember.get(m.id)!;
    return [m.name, tx(`${P}compat.kind.${cm.kinds.get(m.id)}`), { tex: num(m.L) }, { tex: num(m.c) }, { tex: num(m.s) },
      { tex: idx.map((r) => `p_{${r + 1}} = ${coordMeaning(pm, m, cm.coords[r].local)}`).join(',\\ ') }];
  });
  const pSketch = sketchOf(pm);
  pSketch.members = pSketch.members.map((mm) => ({ ...mm, label: cm.byMember.get(mm.id)!.map((r) => `p${r + 1}`).join(',') }));
  steps.push({
    title: tx(`${P}compat.pTitle`),
    blocks: [
      { kind: 'p', text: tx(on ? `${P}compat.pLeadInext` : hasFrame ? `${P}compat.pLeadFrame` : `${P}compat.pLeadTruss`, { m: M }) },
      { kind: 'eq', tex: '\\delta = (\\mathbf u_J - \\mathbf u_I)\\cdot\\hat{\\mathbf e} = \\Delta u_x\\cos\\alpha + \\Delta u_z\\sin\\alpha' + (hasFrame ? ', \\qquad \\psi = \\frac{-\\Delta u_x\\sin\\alpha + \\Delta u_z\\cos\\alpha}{L}' : ''), note: tx(hasFrame ? `${P}compat.pDefFrame` : `${P}compat.pDefTruss`) },
      { kind: 'fig', sketch: pSketch, caption: tx(`${P}compat.pCaption`) },
      { kind: 'table', head: [tx('steps.common.member'), tx(`${P}compat.type`), { tex: 'L\\ [\\mathrm m]' }, { tex: '\\cos\\alpha' }, { tex: '\\sin\\alpha' }, tx(`${P}compat.coords`)], rows: pRows, caption: tx(`${P}compat.pTable`) },
    ],
  });

  // 3. Uncoupled stiffness.
  const kBlocks: Block[] = [{ kind: 'p', text: tx(`${P}compat.kLead`) }];
  for (const m of members) {
    const kind = cm.kinds.get(m.id)!;
    const sub: Block[] = [];
    if (cm.rigid.has(m.id)) sub.push({ kind: 'p', text: tx(`${P}compat.kRigid`) });
    else sub.push({ kind: 'calc', label: tx(`${P}compat.kAxial`), formula: 'k_a = \\frac{EA}{L}', subst: `k_a = \\frac{${num(m.E)} \\cdot ${num(m.A)}}{${num(m.L)}}`, result: `\\boxed{k_a = ${num(m.EA / m.L)}\\ \\mathrm{kN/m}}` });
    if (kind === 'frame') {
      sub.push({ kind: 'calc', label: tx(`${P}compat.kBend`), formula: 'k_{11} = k_{22} = \\frac{4EI}{L}, \\qquad k_{12} = k_{21} = \\frac{2EI}{L}', subst: `k_{11} = \\frac{4 \\cdot ${num(m.EI)}}{${num(m.L)}}, \\qquad k_{12} = \\frac{2 \\cdot ${num(m.EI)}}{${num(m.L)}}`, result: `\\boxed{k_{11} = k_{22} = ${num((4 * m.EI) / m.L)}\\ \\mathrm{kN\\,m}}, \\qquad \\boxed{k_{12} = k_{21} = ${num((2 * m.EI) / m.L)}\\ \\mathrm{kN\\,m}}` });
    } else if (kind !== 'truss') {
      sub.push({ kind: 'calc', label: tx(`${P}compat.kBendHinge`), formula: '\\frac{3EI}{L}', subst: `\\frac{3 \\cdot ${num(m.EI)}}{${num(m.L)}}`, result: `\\boxed{${num((3 * m.EI) / m.L)}\\ \\mathrm{kN\\,m}}` });
      sub.push({ kind: 'p', text: tx(`${P}compat.condensed`, { n: nodeName(pm, kind === 'hingeI' ? m.i : m.j) }), detail: true });
    }
    const idx = cm.byMember.get(m.id)!;
    if (idx.length > 1) sub.push({ kind: 'matrix', name: `\\mathbf k_{\\mathrm{${memberKey(pm, m)}}}`, rows: cm.kBlock.get(m.id)!, rowLabels: idx.map((r) => pLab[r]), colLabels: idx.map((r) => pLab[r]) });
    kBlocks.push({ kind: 'sub', title: tx(`${P}compat.memberTitle`, { m: m.name }), blocks: sub });
  }
  kBlocks.push({ kind: 'p', text: tx(`${P}compat.kAssembly`), detail: true });
  if (M <= 12) kBlocks.push({ kind: 'matrix', name: '\\mathbf k', rows: cm.k, rowLabels: pLab, colLabels: pLab, caption: tx(`${P}compat.kCaption`) });
  else if (!hasFrame) kBlocks.push({ kind: 'table', head: [{ tex: 'p_i' }, tx('steps.common.member'), { tex: 'k_{ii}\\ [\\mathrm{kN/m}]' }], rows: cm.coords.map((c, r) => [{ tex: `p_{${r + 1}}` }, pm.members.get(c.member)!.name, { tex: num(cm.k[r][r]) }]), caption: tx(`${P}compat.kDiagonal`, { m: M }) });
  else kBlocks.push({ kind: 'p', text: tx(`${P}compat.kStructure`, { m: M }) });
  steps.push({ title: tx(`${P}compat.kTitle`), blocks: kBlocks });

  // 4. The compatibility matrix, column by column.
  const aBlocks: Block[] = [{ kind: 'p', text: tx(`${P}compat.aLead`) }, { kind: 'p', text: tx(`${P}compat.aWhy`), detail: true }];
  const size = sizeOf(pm);
  const shown = Math.min(6, n);
  for (let j = 0; j < shown; j++) {
    const d = cm.dofs[j];
    // The unit state: q_j = 1 and the dependent displacements it drags along (none when flexible).
    const unit = (node: number) => {
      const g = (kd: DofKind) => { const i = cm.allIndex.get(`${node}:${kd}`); return i === undefined ? 0 : cm.T[i][j]; };
      return { x: g('ux'), z: g('uz'), r: g('ry') };
    };
    // Drawn at a visible size: a tenth of the structure, or half a radian.
    const unitScale = d.kind === 'ry' ? 0.5 : 0.12 * size;
    const uAt = (node: number) => { const u = unit(node); return { x: u.x * unitScale, z: u.z * unitScale, r: u.r * unitScale }; };
    const moves = (node: number) => { const u = unit(node); return u.x !== 0 || u.z !== 0 || u.r !== 0; };
    const affected = members.filter((m) => moves(m.i) || moves(m.j));
    const sk = sketchOf(pm);
    const aff = new Set(affected.map((m) => m.id));
    sk.members = sk.members.map((mm) => ({ ...mm, style: aff.has(mm.id) ? 'solid' as const : 'faint' as const }));
    sk.deformed = affected.map((m) => ({ points: memberShape(pm, m, cm.kinds.get(m.id)!, uAt) }));
    sk.dofs = [{ node: d.node, kind: d.kind, label: `q${j + 1} = 1` }];
    const dragged = cm.deps.filter((i) => cm.T[i][j] !== 0);
    for (const i of dragged) sk.dofs.push({ node: cm.all[i].node, kind: cm.all[i].kind, label: `† ${numText(cm.T[i][j])}`, color: 'muted' });
    const sub: Block[] = [{ kind: 'fig', sketch: sk, caption: tx(`${P}compat.unitCaption`, { j: j + 1 }) }];
    for (const m of affected) {
      const ui = unit(m.i), uj = unit(m.j);
      const dux = uj.x - ui.x, duz = uj.z - ui.z;
      for (const r of cm.byMember.get(m.id)!) {
        const c = cm.coords[r];
        const v = cm.A[r][j];
        // A zero elongation shows the projection at work; a zero end rotation only adds noise.
        if (c.local !== 3 && v === 0) continue;
        const a = nodeName(pm, m.i), b = nodeName(pm, m.j);
        if (c.local === 3) {
          if (dux === 0 && duz === 0) continue;
          sub.push({ kind: 'calc', label: tx(`${P}compat.elong`, { m: m.name, p: r + 1 }), formula: `p_{${r + 1}} = \\delta_{\\mathrm{${a}${b}}} = \\Delta u_x\\cos\\alpha + \\Delta u_z\\sin\\alpha`, subst: `(${num(dux)})(${num(m.c)}) + (${num(duz)})(${num(m.s)})`, result: `\\boxed{A_{${r + 1},${j + 1}} = ${num(v)}}` });
        } else {
          const th = c.local === 1 ? ui.r : uj.r;
          const end = c.local === 1 ? a : b;
          sub.push({ kind: 'calc', label: tx(`${P}compat.rot`, { m: m.name, p: r + 1 }), formula: `p_{${r + 1}} = \\theta_{\\mathrm{${end}}} - \\psi, \\quad \\psi = \\frac{-\\Delta u_x\\sin\\alpha + \\Delta u_z\\cos\\alpha}{L}`, subst: `${num(th)} - \\frac{-(${num(dux)})(${num(m.s)}) + (${num(duz)})(${num(m.c)})}{${num(m.L)}}`, result: `\\boxed{A_{${r + 1},${j + 1}} = ${num(v)}}` });
        }
      }
    }
    const nz = cm.coords.map((_, r) => r).filter((r) => Math.abs(cm.A[r][j]) > 1e-14);
    sub.push({ kind: 'matrix', name: `\\mathbf A_{\\bullet ${j + 1}}`, rows: nz.map((r) => [cm.A[r][j]]), rowLabels: nz.map((r) => pLab[r]), colLabels: [qLab[j]], caption: tx(`${P}compat.columnCaption`, { j: j + 1 }) });
    const lead = dragged.length
      ? tx(`${P}compat.unitLeadInext`, { j: j + 1, n: nodeName(pm, d.node), list: dragged.map((i) => `${cm.all[i].kind === 'ux' ? 'u_x' : 'u_z'} ${nodeName(pm, cm.all[i].node)} = ${numText(cm.T[i][j])}`).join(', ') })
      : tx(`${P}compat.unitLead`, { j: j + 1, n: nodeName(pm, d.node) });
    aBlocks.push({ kind: 'sub', title: tx(`${P}compat.unitTitle`, { j: j + 1, n: nodeName(pm, d.node) }), blocks: [{ kind: 'p', text: lead }, ...sub] });
  }
  if (n > shown) aBlocks.push({ kind: 'p', text: tx(n === shown + 1 ? `${P}compat.aRestOne` : `${P}compat.aRest`, { k: shown + 1, n }) });
  if (n <= 15) aBlocks.push({ kind: 'matrix', name: '\\mathbf A', rows: cm.A, rowLabels: pLab, colLabels: qLab, caption: tx(`${P}compat.aCaption`, { m: M, n }) });
  else aBlocks.push({ kind: 'p', text: tx(`${P}compat.aSize`, { m: M, n }) });
  steps.push({ title: tx(`${P}compat.aTitle`), blocks: aBlocks });

  // 5. K = Aᵀ k A.
  const Kb: Block[] = [
    { kind: 'eq', tex: '\\mathbf K = \\mathbf A^{\\mathsf T}\\,\\mathbf k\\,\\mathbf A', note: tx(`${P}compat.KLead`) },
    { kind: 'p', text: tx(`${P}compat.KWhy`), detail: true },
  ];
  if (n > 0) Kb.push({ kind: 'calc', label: tx(`${P}compat.KEntry`), formula: 'K_{ij} = \\sum_{r,s} A_{ri}\\,k_{rs}\\,A_{sj}', subst: `K_{11} = ${k11Terms(cm)}`, result: `\\boxed{K_{11} = ${num(cm.K[0][0])}}` });
  if (n <= 14) Kb.push({ kind: 'matrix', name: '\\mathbf K', rows: cm.K, rowLabels: qLab, colLabels: qLab, caption: tx(`${P}compat.KCaption`) });
  else Kb.push({ kind: 'p', text: tx(`${P}compat.KSize`, { n }) });
  steps.push({ title: tx(`${P}compat.KTitle`), blocks: Kb });

  // 6. Loads.
  const qBlocks: Block[] = [{ kind: 'p', text: tx(`${P}compat.QLead`) }];
  const loadedMembers = members.filter((m) => cm.fe.get(m.id)!.loaded);
  if (loadedMembers.length) {
    qBlocks.push({ kind: 'p', text: tx(`${P}compat.QSpan`), detail: true });
    for (const m of loadedMembers) {
      const f = cm.fe.get(m.id)!;
      const names = { i: nodeName(pm, m.i), j: nodeName(pm, m.j) };
      const sub: Block[] = [...fixedEndBlocks(fixedEnd(m, loadsOn(pm, m.id).filter((l) => l.kind !== 'thermal'), names), names)];
      const kind = cm.kinds.get(m.id)!;
      if (kind !== 'frame') sub.push({ kind: 'p', text: tx(`${P}compat.feHinge`) });
      if (Math.abs(f.Ni) > EPS || Math.abs(f.Nj) > EPS) sub.push({ kind: 'p', text: tx(`${P}compat.feAxial`, { ni: numText(f.Ni), nj: numText(f.Nj) }) });
      sub.push({ kind: 'table', head: ['', { tex: `M\\ [${KNM}]` }, { tex: `V\\ [${KN}]` }, { tex: `N\\ [${KN}]` }], rows: [[names.i, { tex: num(f.Mi) }, { tex: num(f.Vi) }, { tex: num(f.Ni) }], [names.j, { tex: num(f.Mj) }, { tex: num(f.Vj) }, { tex: num(f.Nj) }]], caption: tx(`${P}compat.feTable`) });
      qBlocks.push({ kind: 'sub', title: tx(`${P}compat.memberTitle`, { m: m.name }), blocks: sub });
    }
  }
  qBlocks.push({ kind: 'table', head: [{ tex: 'q_i' }, tx('steps.common.node'), tx(`${P}compat.direction`), tx(`${P}compat.jointLoad`), tx(`${P}compat.spanLoad`), { tex: 'Q_i' }],
    rows: cm.dofs.map((d, k) => [{ tex: `q_{${k + 1}}` }, nodeName(pm, d.node), dofWord(d), { tex: num(cm.Qj[k]) }, { tex: num(cm.Qe[k]) }, { tex: num(cm.Q[k]) }]), caption: tx(`${P}compat.QTable`) });
  if (on) {
    // Q_j = Σ_i T_ij Q*_i: what the loads on every free displacement do through unit state j.
    qBlocks.push({ kind: 'p', text: tx(`${P}compat.QInext`) });
    cm.dofs.forEach((_, j) => {
      const terms = cm.all.map((__, i) => i).filter((i) => cm.T[i][j] !== 0 && Math.abs(cm.QjAll[i] + cm.QeAll[i]) > 0);
      if (!cm.all.some((__, i) => i !== cm.indep[j] && cm.T[i][j] !== 0)) return;
      const subst = terms.map((i) => `${par(cm.T[i][j])} \\cdot ${par(cm.QjAll[i] + cm.QeAll[i])}`).join(' + ') || '0';
      qBlocks.push({ kind: 'calc', label: tx(`${P}compat.QWork`, { j: j + 1 }), formula: `Q_{${j + 1}} = \\sum_i T_{i,${j + 1}}\\,Q^{*}_i`, subst: `Q_{${j + 1}} = ${subst}`, result: `\\boxed{Q_{${j + 1}} = ${num(cm.Q[j])}}` });
    });
  }
  qBlocks.push({ kind: 'matrix', name: '\\mathbf Q', rows: cm.Q.map((v) => [v]), rowLabels: qLab });
  steps.push({ title: tx(`${P}compat.QTitle`), blocks: qBlocks });

  // 7. Displacements.
  const umax = Math.max(1e-15, ...cm.all.map((d, k) => (d.kind === 'ry' ? 0 : Math.abs(cm.u[k]))));
  const mag = (0.08 * size) / umax;
  const disp = (node: number) => {
    const g = (kd: DofKind) => { const i = cm.allIndex.get(`${node}:${kd}`); return i === undefined ? 0 : cm.u[i]; };
    return { x: g('ux'), z: g('uz'), r: g('ry') };
  };
  const defSk = sketchOf(pm);
  defSk.members = defSk.members.map((mm) => ({ ...mm, style: 'faint' as const }));
  defSk.deformed = members.map((m) => ({ points: memberShape(pm, m, cm.kinds.get(m.id)!, (nd) => { const u = disp(nd); return { x: u.x * mag, z: u.z * mag, r: u.r * mag }; }) }));
  const dispRows: Cell[][] = pm.nodeOrder.filter((id) => membersAt(pm, id).length).map((id) => {
    const u = disp(id);
    const has = (kd: DofKind) => cm.allIndex.has(`${id}:${kd}`);
    return [nodeName(pm, id), has('ux') ? { tex: num(u.x * 1000) } : '0', has('uz') ? { tex: num(u.z * 1000) } : '0', ...(hasFrame ? [has('ry') ? { tex: num(u.r) } as Cell : '—'] : [])];
  });
  steps.push({
    title: tx(`${P}compat.solveTitle`),
    blocks: [
      { kind: 'eq', tex: '\\mathbf q = \\mathbf K^{-1}\\,\\mathbf Q', note: tx(`${P}compat.solveLead`) },
      { kind: 'matrix', name: '\\mathbf q', rows: cm.q.map((v) => [v]), rowLabels: qLab, caption: tx(`${P}compat.qUnits`) },
      ...(on ? [{ kind: 'eq' as const, tex: '\\mathbf u = \\mathbf T\\,\\mathbf q', note: tx(`${P}compat.depSolved`) }] : []),
      { kind: 'table', head: [tx('steps.common.node'), { tex: `u_x\\ [${MM}]` }, { tex: `u_z\\ [${MM}]` }, ...(hasFrame ? [{ tex: '\\theta\\ [\\mathrm{rad}]' } as Cell] : [])], rows: dispRows, caption: tx(`${P}compat.dispTable`) },
      { kind: 'fig', sketch: defSk, caption: tx(`${P}compat.deformedCaption`, { f: numText(mag, 3) }) },
    ],
  });

  // 8. Element deformations and forces.
  const Pb: Block[] = [
    { kind: 'eq', tex: '\\mathbf p = \\mathbf A\\,\\mathbf q', note: tx(`${P}compat.pqLead`) },
    { kind: 'eq', tex: '\\mathbf P = \\mathbf k\\,\\mathbf p + \\mathbf P^0', note: tx(`${P}compat.PLead`) },
  ];
  // One force written out: the first axial coordinate, or with every member rigid, the first end moment.
  const axialAt = cm.coords.findIndex((c) => c.local === 3);
  const exR = axialAt >= 0 ? axialAt : 0;
  const exC = cm.coords[exR], ex = pm.members.get(exC.member)!;
  const exRow = cm.k[exR].map((v, c) => ({ v, c })).filter((t) => t.v !== 0);
  Pb.push({
    kind: 'calc', label: tx(exC.local === 3 ? `${P}compat.PExample` : `${P}compat.PExampleM`, { m: ex.name }),
    formula: `P_{${exR + 1}} = ${exRow.map((t) => `k_{${exRow.length === 1 ? exR + 1 : `${exR + 1},${t.c + 1}`}}\\,p_{${t.c + 1}}`).join(' + ')} + P^0_{${exR + 1}}`,
    subst: `P_{${exR + 1}} = ${exRow.map((t) => `${num(t.v)} \\cdot ${par(cm.p[t.c])}`).join(' + ')} + ${par(cm.P0[exR])}`,
    result: `\\boxed{${forceMeaning(pm, ex, exC.local)} = ${num(cm.P[exR])}\\ ${exC.local === 3 ? KN : KNM}}`,
  });
  Pb.push({ kind: 'table', head: [{ tex: 'i' }, tx('steps.common.member'), tx(`${P}compat.meaning`), { tex: 'p_i' }, { tex: 'k\\,p' }, { tex: 'P^0_i' }, { tex: 'P_i' }],
    rows: cm.coords.map((c, r) => {
      const m = pm.members.get(c.member)!;
      const kp = cm.P[r] - cm.P0[r];
      return [{ tex: `${r + 1}` }, m.name, { tex: forceMeaning(pm, m, c.local) }, { tex: num(cm.p[r]) }, { tex: num(kp) }, { tex: num(cm.P0[r]) }, { tex: num(cm.P[r]) }];
    }), caption: tx(`${P}compat.PTable`) });
  steps.push({ title: tx(`${P}compat.PTitle`), blocks: Pb });

  // 8b. With the frame members rigid, their axial forces come from the joints.
  if (on) steps.push({ title: tx(`${P}compat.axialTitle`), blocks: axialBlocks(pm, cm) });

  // 9. End forces, reactions, equilibrium.
  const eb: Block[] = [{ kind: 'p', text: tx(hasFrame ? `${P}compat.endsLeadFrame` : `${P}compat.endsLeadTruss`) }];
  if (hasFrame) {
    eb.push({ kind: 'eq', tex: 'V_{I} = V^{s}_{I} + \\frac{M_{I} + M_{J}}{L}, \\qquad V_{J} = V^{s}_{J} - \\frac{M_{I} + M_{J}}{L}', note: tx(`${P}compat.shearNote`) });
    eb.push({ kind: 'table', head: [tx('steps.common.member'), { tex: `N_I\\ [${KN}]` }, { tex: `V_I\\ [${KN}]` }, { tex: `M_I\\ [${KNM}]` }, { tex: `N_J\\ [${KN}]` }, { tex: `V_J\\ [${KN}]` }, { tex: `M_J\\ [${KNM}]` }],
      rows: members.map((m) => { const e = cm.ends.get(m.id)!; return [m.name, { tex: num(e.Ni) }, { tex: num(e.Vi) }, { tex: num(e.Mi) }, { tex: num(e.Nj) }, { tex: num(e.Vj) }, { tex: num(e.Mj) }]; }), caption: tx(`${P}compat.endsTable`) });
  }
  const comps = reactionComps(pm);
  const known: Known = new Map();
  const moments = new Map<number, number>();
  for (const c of comps) { const r = cm.reactions.get(c.node)!; known.set(c.id, c.dir === 'x' ? r.rx : r.rz); }
  for (const s of pm.supports.values()) if (s.ry) moments.set(s.node, cm.reactions.get(s.node)!.my);
  for (const s of [...pm.supports.values()].sort((a, b) => pm.nodeOrder.indexOf(a.node) - pm.nodeOrder.indexOf(b.node))) {
    const at = membersAt(pm, s.node);
    const nm = nodeName(pm, s.node);
    const l = nodalLoadAt(pm, s.node);
    const r = cm.reactions.get(s.node)!;
    const contrib = (dir: 'x' | 'z') => at.map((m) => {
      const e = cm.ends.get(m.id)!;
      const atI = m.i === s.node;
      const N = atI ? -e.Ni : e.Nj, V = atI ? e.Vi : e.Vj;
      const v = dir === 'x' ? N * m.c - V * m.s : N * m.s + V * m.c;
      return par(v);
    }).join(' + ');
    const sub: Block[] = [];
    if (s.ux) sub.push({ kind: 'calc', label: tx(`${P}eq.sumFx`), formula: `R_{\\mathrm{${nm}}x} = \\sum_k F^{(k)}_x - P_{\\mathrm{${nm}}x}`, subst: `R_{\\mathrm{${nm}}x} = ${contrib('x')} - ${par(l.fx)}`, result: `\\boxed{R_{\\mathrm{${nm}}x} = ${num(r.rx)}\\ ${KN}}` });
    if (s.uz) sub.push({ kind: 'calc', label: tx(`${P}eq.sumFz`), formula: `R_{\\mathrm{${nm}}z} = \\sum_k F^{(k)}_z - P_{\\mathrm{${nm}}z}`, subst: `R_{\\mathrm{${nm}}z} = ${contrib('z')} - ${par(l.fz)}`, result: `\\boxed{R_{\\mathrm{${nm}}z} = ${num(r.rz)}\\ ${KN}}` });
    if (s.ry) {
      const ends = at.map(m => m.i === s.node ? cm.ends.get(m.id)!.Mi : cm.ends.get(m.id)!.Mj);
      const scale = Math.max(Math.abs(l.my), ...ends.map(Math.abs));
      const lostDigits = r.my && scale ? Math.max(0, Math.ceil(Math.log10(scale) - Math.log10(Math.abs(r.my)))) : 0;
      const digits = Math.min(17, 4 + lostDigits);
      sub.push({ kind: 'calc', label: tx(`${P}eq.sumM`), formula: `M_{\\mathrm{${nm}}} = \\sum_k M^{(k)} - M^{P}_{\\mathrm{${nm}}}`, subst: `M_{\\mathrm{${nm}}} = ${ends.map(value => par(value, digits, 0)).join(' + ')} - ${par(l.my, digits, 0)}`, result: `\\boxed{M_{\\mathrm{${nm}}} = ${num(r.my, 4, 0)}\\ ${KNM}}` });
    }
    eb.push({ kind: 'sub', title: tx(`${P}compat.supportTitle`, { n: nm }), blocks: sub });
  }
  eb.push(reactionTable(pm, comps, known, undefined, moments.size ? moments : undefined));
  const rsk = freeBodySketch(pm, comps, known);
  rsk.couples = [...(rsk.couples ?? []), ...[...moments].filter(([, v]) => v !== 0).map(([node, v]) => { const nd = pm.nodes.get(node)!; return { x: nd.x, z: nd.z, m: v, label: `M_${nd.name} = ${numText(Math.abs(v))} kN·m`, color: 'reaction' as const }; })];
  eb.push({ kind: 'fig', sketch: rsk, caption: tx(`${P}reactionsFig`) });
  // Global equilibrium of the whole structure: reactions against every load, span loads included.
  const origin = pm.nodes.get(pm.nodeOrder[0])!;
  const loads = appliedActions(pm);
  const reactions = [...cm.reactions].map(([node, r]) => ({ ...pm.nodes.get(node)!, fx: r.rx, fz: r.rz, m: r.my }));
  const totals = (actions: Act[]) => actions.reduce((sum, action) => ({
    x: sum.x + action.fx, z: sum.z + action.fz, m: sum.m + momentAbout(action, origin.x, origin.z),
  }), { x: 0, z: 0, m: 0 });
  const load = totals(loads), reaction = totals(reactions);
  const forceScaleFor = (direction: 'fx' | 'fz') =>
    Math.max(1, ...loads.map(a => Math.abs(a[direction])), ...reactions.map(a => Math.abs(a[direction])));
  const xScale = forceScaleFor('fx'), zScale = forceScaleFor('fz');
  const atNodes = nodeForces(members, cm.ends);
  let freeX = 0, freeZ = 0;
  let supportCouplesBalanced = true;
  for (const [id, end] of atNodes) {
    const applied = nodalLoadAt(pm, id), support = pm.supports.get(id);
    if (!support?.ux) freeX = Math.max(freeX, Math.abs(end.x - applied.fx));
    if (!support?.uz) freeZ = Math.max(freeZ, Math.abs(end.z - applied.fz));
    if (support?.ry) {
      const recovered = end.m - applied.my;
      const reported = cm.reactions.get(id)!.my;
      const scale = Math.max(1, Math.abs(recovered), Math.abs(reported));
      if (snapper(scale)(recovered - reported) !== 0) supportCouplesBalanced = false;
    }
  }
  const snapMoment = snapper(Math.max(scales.moment, ...loads.map(a => Math.abs(momentAbout(a, origin.x, origin.z)))));
  const totalX = snapper(xScale)(reaction.x + load.x), totalZ = snapper(zScale)(reaction.z + load.z);
  const momentResidual = reaction.m + load.m;
  const totalM = supportCouplesBalanced ? snapMoment(momentResidual) : momentResidual;
  const forcesBalanced = totalX === 0 && totalZ === 0;
  const globallyBalanced = forcesBalanced && totalM === 0 && supportCouplesBalanced;
  eb.push({ kind: 'calc', label: tx(`${P}compat.globalCheck`), formula: '\\textstyle\\sum R_x + \\sum P_x = 0, \\qquad \\sum R_z + \\sum P_z = 0', subst: `${par(reaction.x)} + ${par(load.x)}, \\qquad ${par(reaction.z)} + ${par(load.z)}`, result: `${num(totalX)}, \\qquad ${num(totalZ)}`, check: forcesBalanced ? '= 0\\ \\checkmark' : undefined });
  eb.push({ kind: 'calc', label: tx(`${P}eq.sumM`), formula: `\\textstyle\\sum M_{\\mathrm{${origin.name}}} = 0`, subst: `${par(reaction.m)} + ${par(load.m)}`, result: num(totalM), check: totalM === 0 && supportCouplesBalanced ? '= 0\\ \\checkmark' : undefined });
  eb.push({ kind: 'p', text: tx(`${P}compat.residual`, { force: numText(Math.max(freeX, freeZ, cm.forceResidual), 2), moment: numText(cm.momentResidual, 2) }) });
  const balanced = freeX < 1e-6 * xScale && freeZ < 1e-6 * zScale && cm.forceResidual < 1e-6 * scales.force && cm.momentResidual < 1e-6 * scales.moment;
  if (!balanced) eb.push({ kind: 'note', tone: 'warn', text: tx(`${P}compat.residualBad`) });
  if (!globallyBalanced) eb.push({ kind: 'note', tone: 'warn', text: tx(`${P}compat.globalUnbalanced`) });
  if (balanced && globallyBalanced) eb.push({ kind: 'note', tone: 'ok', text: tx(`${P}compat.residualOk`) });
  steps.push({ title: tx(`${P}compat.endsTitle`), blocks: eb });

  // 10. Diagrams.
  const sectionForces = members.map(m => {
    const points = loadsOn(pm, m.id).flatMap(load => load.kind === 'point' && load.px ? [{ a: load.a, jump: -load.px }] : []);
    const curve = memberDiagram(m.L, cm.ends.get(m.id)!.Ni, 0, [], points);
    const values = curve.cuts.flatMap((t): [number, number][] => {
      const left = curve.value({ t }), right = curve.value({ t, right: true });
      return left === right ? [[t, left]] : [[t, left], [t, right]];
    });
    return { member: m.id, values };
  });
  const Nmap = new Map(members.map((m) => [m.id, cm.ends.get(m.id)!.Ni]));
  const diag: Block[] = sectionForces.some(row => row.values.length > 2)
    ? [{ kind: 'fig', sketch: { ...sketchOf(pm), diagram: { color: 'diagram', marks: true, unit: 'kN', members: sectionForces } }, caption: tx('steps.frames.axial.caption') }]
    : [memberForceTable(pm, pm.memberOrder, Nmap), { kind: 'fig', sketch: axialSketch(pm, Nmap), caption: tx(`${P}axialCaption`) }];
  if (hasFrame) {
    const msk = sketchOf(pm);
    msk.diagram = { color: 'moment', marks: true, unit: 'kN·m', members: members.map(m => {
      const curve = momentCurve(pm, m, cm.ends.get(m.id)!);
      const values = diagramCurvePoints(curve, curveExtrema(curve, m.L), 'both').map(({ t, value }): [number, number] => [t, value]);
      return { member: m.id, values };
    }) };
    diag.push({ kind: 'fig', sketch: msk, caption: tx(`${P}compat.momentCaption`) });
  }
  steps.push({ title: tx('steps.common.diagrams'), blocks: diag });

  // 11. Comparison.
  const rows: CompareRow[] = [];
  if (ref) {
    for (const [k, d] of cm.all.entries()) {
      const u = ref.displacements.get(d.node);
      if (d.kind === 'ry') rows.push({ label: depTex(k), method: cm.u[k], matrix: u?.ry ?? NaN, unit: 'rad' });
      else rows.push({ label: depTex(k), method: cm.u[k] * 1000, matrix: ((d.kind === 'ux' ? u?.ux : u?.uz) ?? NaN) * 1000, unit: 'mm' });
    }
    for (const m of members) {
      rows.push({ label: nTex(pm, m), method: cm.ends.get(m.id)!.Ni, matrix: ref.axial.get(m.id) ?? NaN, unit: 'kN' });
      const em = ref.endMoments.get(m.id);
      if (cm.kinds.get(m.id) !== 'truss') {
        if (!m.hingeI) rows.push({ label: forceMeaning(pm, m, 1), method: cm.ends.get(m.id)!.Mi, matrix: em?.Mi ?? NaN, unit: 'kN·m' });
        if (!m.hingeJ) rows.push({ label: forceMeaning(pm, m, 2), method: cm.ends.get(m.id)!.Mj, matrix: em?.Mj ?? NaN, unit: 'kN·m' });
      }
    }
    for (const c of comps) {
      const r = ref.reactions.get(c.node);
      rows.push({ label: rTex(pm, c.node, c.dir), method: known.get(c.id)!, matrix: r ? (c.dir === 'x' ? r.rx : r.rz) : NaN, unit: 'kN' });
    }
    for (const [node, v] of moments) rows.push({ label: `M_{\\mathrm{${nodeName(pm, node)}}}`, method: v, matrix: ref.reactions.get(node)?.my ?? NaN, unit: 'kN·m' });
  }
  steps.push({ title: tx('steps.common.compare'), blocks: [{ kind: 'compare', rows, caption: tx(`${P}compareCaption`) }, { kind: 'p', text: tx(on ? `${P}compat.compareNoteInext` : `${P}compat.compareNote`) }] });

  return { method: 'compatibility', title: tx('steps.m.compatibility.title'), subtitle: tx(hasFrame ? `${P}compat.subtitleFrame` : `${P}subtitle`), intro, steps };
}
