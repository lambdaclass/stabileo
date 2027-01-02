/**
 * A joint's typology, designed: the one asked for or the one proposed (`propose.ts`), sized from a
 * light start until every check holds or a limit is reached. Sizing raises one thing at a time in
 * a fixed order — the bolt diameter, the rows, the plate, the weld, then stiffeners where the
 * column asks for them — so the result is the first arrangement that holds, not the heaviest.
 * What cannot be resolved here says why.
 */
import { designBase } from './base';
import { designEndPlate } from './end-plate';
import { designGusset } from './gusset';
import { designShearTab } from './shear-tab';
import { designSplice } from './splice';
import { proposeTypology } from './propose';
import { arriving, passing } from './meeting';
import { endMoment, governing, laid, stateOf } from './shared';
import { NBR_ANCHORS } from '../base-plate-nbr8800';
import { nutFlats } from '../anchor-concrete';
import type { JointMember, Typology, TypologyCheck, TypologyContext, TypologyDesign, TypologyParams } from './types';

export * from './types';
export { proposeTypology } from './propose';
export { stood } from './shared';

const BOLTS = [16, 20, 24, 27];

export function defaultParams(kind: Typology): TypologyParams {
  const base = kind === 'basePinned' || kind === 'baseFixed';
  return { plateT: base ? 15 : 10, boltD: 16, boltGrade: 'A325', rows: kind === 'endPlate' || kind === 'knee' || kind === 'apex' ? 1 : 2, weldLeg: 5, anchors: 4, anchorD: 20 };
}

function unresolved(kind: Typology, key: string, p: TypologyParams): TypologyDesign {
  return { kind, params: p, checks: [], parts: [], state: 'unresolved', unresolvedKey: key };
}

const WEAK_MOMENT_FLOOR = 0.01;
const WEAK_MOMENT_RESIDUAL = 1e-6;

/**
 * One evaluation of a typology with given parameters. A fixed base carries the moments about both
 * axes of its column; the rest, the strong-axis one only: there, a weak-axis end moment beyond
 * round-off of the strong-axis one (and 0,01 kN·m) on any member but a column continuing through the
 * joint leaves the joint unresolved.
 */
export function designTypology(kind: Typology, ctx: TypologyContext, p: TypologyParams, mainId?: number): TypologyDesign {
  return settled(evaluate(kind, ctx, p, mainId));
}

/** The foot of a large tube that no plate here holds is another kind of base, not a plate that fails. */
const settled = (d: TypologyDesign): TypologyDesign => (d.state === 'exceeded' && d.unresolvedKey === 'joint.typ.unresolved.baseLarge' ? { ...d, state: 'unresolved' } : d);

function evaluate(kind: Typology, ctx: TypologyContext, p: TypologyParams, mainId?: number): TypologyDesign {
  const upright = designStrongAxis(kind, ctx, p, mainId);
  const d = ctx.flat ? { ...upright, parts: upright.parts.map((q) => ({ ...q, center: laid(q.center), u: laid(q.u), v: laid(q.v) })) } : upright;
  const main = ctx.members.find((m) => m.id === mainId) ?? ctx.members[0];
  const continuous = (m: JointMember) => kind !== 'splice' && m !== main && m.kind === 'column'
    && ctx.members.some((o) => o !== m && o.kind === 'column' && o.dir.x * m.dir.x + o.dir.y * m.dir.y + o.dir.z * m.dir.z < -1 + 1e-9);
  const weak = kind !== 'baseFixed' && ctx.members.some((m) => !continuous(m) && (m.Mw ?? 0) > Math.max(WEAK_MOMENT_FLOOR, WEAK_MOMENT_RESIDUAL * m.M));
  const loose = momentNotCarried(kind, ctx, mainId);
  if (loose && loose.key) return { ...d, state: 'unresolved', unresolvedKey: loose.key, unresolvedMoment: { member: loose.member.id, value: loose.member.M } };
  return weak || loose ? { ...d, state: 'unresolved', unresolvedKey: 'joint.typ.unresolved.weakAxisMoment' } : d;
}

/**
 * The member that brings a moment to a joint that carries none, a shear tab or a pinned base: no check
 * of theirs reads it, so the joint is never `designed` with one, however small. The girder that passes
 * under the beams it carries keeps its own. Without a key, the moment is about the weak axis.
 */
function momentNotCarried(kind: Typology, ctx: TypologyContext, mainId?: number): { member: JointMember; key?: string } | null {
  const main = ctx.members.find((m) => m.id === mainId) ?? ctx.members[0], column = ctx.members.find((m) => m.kind === 'column');
  const through = kind === 'shearTab' && main ? passing(ctx, main) : [];
  const ends = kind === 'basePinned' ? ctx.members.filter((m) => m.kind === 'column' || (!column && m === main))
    : kind === 'shearTab' ? ctx.members.filter((m) => m === main || (m.kind === 'beam' && !through.includes(m))) : [];
  const member = ends.reduce<JointMember | null>((worst, m) => (endMoment(m) > (worst ? endMoment(worst) : 0) ? m : worst), null);
  if (!member) return null;
  const strong = endMoment({ ...member, Mw: 0 }) > 0;
  return { member, ...(strong ? { key: `joint.typ.unresolved.${kind}Moment${kind === 'shearTab' && !column ? 'NoColumn' : ''}` } : {}) };
}

/** One detail for every member that arrives: the main one's, with each check at the member closest to its limit. */
function designStrongAxis(kind: Typology, ctx: TypologyContext, p: TypologyParams, mainId?: number): TypologyDesign {
  const main = ctx.members.find((m) => m.id === mainId) ?? ctx.members[0];
  if (!main) return unresolved(kind, 'joint.typ.unresolved.noMembers', p);
  const all = arriving(kind, ctx, main).map((m) => designFor(kind, ctx, m, p)), first = all[0]!;
  if (all.length === 1) return first;
  const open = all.find((d) => d.state === 'unresolved');
  if (open) return { ...first, state: 'unresolved', unresolvedKey: open.unresolvedKey };
  const checks = governing(all.map((d) => d.checks)), assumptions = [...new Set(all.flatMap((d) => d.assumptions ?? []))];
  return { ...first, checks, state: stateOf(checks), ...(assumptions.length ? { assumptions } : {}) };
}

function designFor(kind: Typology, ctx: TypologyContext, main: JointMember, p: TypologyParams): TypologyDesign {
  const col = ctx.members.find((m) => m.kind === 'column' && m.id !== main.id) ?? null;
  const need = (m: typeof main | null) => !!m?.section;
  switch (kind) {
    case 'shearTab': return need(main) ? designShearTab(ctx, main, p) : unresolved(kind, 'joint.typ.unresolved.noSection', p);
    case 'endPlate': case 'knee': case 'apex': return need(main) ? designEndPlate(ctx, main, col, p, kind) : unresolved(kind, 'joint.typ.unresolved.noSection', p);
    case 'splice': return need(main) ? designSplice(ctx, main, p) : unresolved(kind, 'joint.typ.unresolved.noSection', p);
    case 'gusset': return designGusset(ctx, main, p);
    case 'basePinned': case 'baseFixed': {
      const c = ctx.members.find((m) => m.kind === 'column' && m.dir.z > 0) ?? ctx.members.find((m) => m.kind === 'column') ?? main;
      if (c.kind === 'column' && c.dir.z < 0) return unresolved(kind, 'joint.typ.unresolved.baseHanging', p);
      return need(c) ? designBase(ctx, c, p, kind === 'baseFixed') : unresolved(kind, 'joint.typ.unresolved.noSection', p);
    }
  }
}


/** Size a typology: from `start` (or the defaults), the first arrangement that holds. */
const ANCHORS = [20, 24, 30, 36];
const DEEPEST = 600;

/** The next anchors of a base whose own do not hold: by what governs them, the head, the depth, the diameter or their number; null when none fails or nothing is left. */
function nextAnchors(ctx: TypologyContext, p: TypologyParams, checks: readonly TypologyCheck[]): Partial<TypologyParams> | null {
  const of = (...names: string[]) => Math.max(0, ...checks.filter((c) => names.includes(c.labelKey.replace('joint.typ.check.base.', ''))).map((c) => c.ratio));
  const steel = of('anchorTension', 'uplift', 'anchorShear', 'anchorSteelTension', 'anchorSteelShear'), head = of('pullout', 'sideFace'), cone = of('breakout', 'pryout', 'breakoutShear');
  const fails = Math.max(steel, head, cone, of('interaction'));
  if (fails <= 1 + 1e-9) return null;
  const sizes = ctx.code === 'nbr8800' ? NBR_ANCHORS.map((r) => r.d) : ANCHORS, d = p.anchorD ?? 20, flats = nutFlats(d), deep = p.anchorEmbed ?? 300;
  const wider = (p.anchorHead ?? flats) + 10, larger = sizes.find((x) => x > d);
  if (ctx.code !== 'nbr8800') {
    if (head >= steel && head >= cone && wider <= 3 * flats) return { anchorHead: Math.ceil(wider / 10) * 10 };
    if (cone >= steel && deep < DEEPEST) return { anchorEmbed: deep + 50 };
  }
  if (larger) return { anchorD: larger, ...(p.anchorHead ? { anchorHead: Math.max(p.anchorHead, Math.ceil((nutFlats(larger) + 10) / 10) * 10) } : {}) };
  return (p.anchors ?? 4) < 8 ? { anchors: (p.anchors ?? 4) + 2 } : null;
}

export function sizeTypology(kind: Typology, ctx: TypologyContext, mainId?: number, start?: Partial<TypologyParams>): TypologyDesign {
  let p: TypologyParams = { ...defaultParams(kind), ...start };
  let d = evaluate(kind, ctx, p, mainId);
  for (let k = 0; k < 90 && d.state === 'exceeded'; k++) {
    const fail = d.checks.filter((c) => c.ratio > 1 + 1e-9).map((c) => c.labelKey);
    const has = (s: string) => fail.some((f) => f.includes(s));
    if (fail.every((f) => f.endsWith('.panelZone'))) break;
    const next = { ...p };
    const base = kind === 'basePinned' || kind === 'baseFixed';
    if (base) {
      const anchors = nextAnchors(ctx, p, d.checks);
      // A base: the concrete by a larger plan, the plate by thickness, the anchors by diameter.
      if (has('base.bearing') && (d.params.plateN ?? 0) < 1200) { next.plateN = (d.params.plateN ?? 300) + 50; next.plateB = (d.params.plateB ?? 300) + 50; }
      else if (has('base.plate') && p.plateT < 60) next.plateT = p.plateT + 5;
      else if (anchors) Object.assign(next, anchors);
      else if ((has('weldMin') || has('check.weld')) && p.weldLeg < 25) next.weldLeg = p.weldLeg + 1;
      else break;
      p = next; d = evaluate(kind, ctx, p, mainId); continue;
    }
    if ((has('flangeBending') || has('webYielding') || has('webCrippling') || has('webBuckling')) && !p.stiffeners) next.stiffeners = true;
    else if (has('weldMax') && p.weldLeg > 3) next.weldLeg = p.weldLeg - 1;
    else if ((has('weldMin') || has('Weld') || has('check.weld')) && p.weldLeg < 16) next.weldLeg = p.weldLeg + 1;
    else if ((has('prying') || has('plate') || has('whitmore') || has('blockShear') || has('bearing')) && p.plateT < 50) next.plateT = p.plateT + 5;
    else if (has('bolt') && BOLTS.indexOf(p.boltD) < BOLTS.length - 1) next.boltD = BOLTS[BOLTS.indexOf(p.boltD) + 1]!;
    else if (p.rows < 8) next.rows = p.rows + 1;
    else break;
    p = next;
    d = evaluate(kind, ctx, p, mainId);
  }
  if (d.state === 'exceeded') {
    const over = ['panelZone', 'supportWeb'].find((k) => d.checks.some((c) => c.ratio > 1 + 1e-9 && c.labelKey.endsWith(`.${k}`)));
    return settled({ ...d, unresolvedKey: over || !d.unresolvedKey ? `joint.typ.unresolved.${over ?? 'limits'}` : d.unresolvedKey });
  }
  return d;
}

/** Propose a typology for the joint and size it. */
export function proposeAndSize(ctx: TypologyContext): TypologyDesign | { kind: null; reasonKey: string } {
  const pr = proposeTypology(ctx.members, ctx.support);
  if (!pr.kind) return { kind: null, reasonKey: pr.reasonKey ?? 'joint.typ.unresolved.unrecognized' };
  return sizeTypology(pr.kind, ctx, pr.mainId);
}
