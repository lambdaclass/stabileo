import { planSymbol } from '../../axes/plan-names';
import { meshArea, meshLabel, proposeMesh } from '../bars';
import type { Fmt } from '../format';
import { proposalWithin, SLAB_FACES, slabSpan, withBase, type SlabContext, type SlabDemand, type SlabFace, type SlabFaceResult, type SlabRow } from '../slab-row';
import { check, ratioOf, type CheckLine, type ComboTable, type MeshBars, type SlabAdopted, type Step, type StepGroup, isGenerous } from '../types';
import { withCriterion } from '../criteria';
import { ts500Mat, vcrOf } from './basis';
import { balancedArea, designFlexure, stripCapacity } from './section';
import { crossesShortBeams, edgeOfContinuous, leastThickness, slabMinima } from './slab-rules';
import { materialSteps } from './steps';

type Given = Partial<Record<SlabFace, number>>;

export function slabRow(d: SlabDemand, c: SlabContext, adopted: SlabAdopted | undefined, fmt: Fmt): SlabRow {
  const t = ts500Mat(c.mat);
  const short = Math.min(d.lx, d.ly), long = Math.max(d.lx, d.ly);
  const sp = slabSpan(d, c, fmt), oneWay = sp.oneWay;
  const mainIsX = sp.mainIsX;
  const cantilever = c.span?.kind === 'cantilever' ? { dir: c.span.dir, length: c.span.length } : undefined;
  const mins = slabMinima(t);
  const thickness = (d as { serviceOff?: true }).serviceOff ? null : leastThickness(d, { oneWay, mainIsX, ...(cantilever ? { cantilever } : {}) }, fmt);
  const overShortBeams = oneWay && !cantilever && crossesShortBeams(d.edges, mainIsX);
  const overEdge = oneWay && !cantilever && edgeOfContinuous(d.edges, mainIsX);
  const isMain = (face: SlabFace) => face.endsWith('X') === mainIsX;
  const sMaxOf = (face: SlabFace) => (oneWay ? (isMain(face) ? Math.min(1.5 * d.h, 0.2) : 0.3) : Math.min(1.5 * d.h, isMain(face) ? 0.2 : 0.25));
  const depthOf = (face: SlabFace, outerDia: number, innerDia: number) => d.h - c.cover - (face.endsWith('X') ? outerDia / 2000 : outerDia / 1000 + innerDia / 2000);
  const strength = (face: SlabFace, depth: number) => {
    const mu = Math.max(0, d.m[face].value);
    return { mu, as: mu > 1e-6 ? designFlexure({ b: 1, h: d.h }, t, mu, 0, depth, d.h - depth).as : 0 };
  };
  const mainOf = (face: SlabFace): SlabFace => (face.startsWith('bottom') ? (mainIsX ? 'bottomX' : 'bottomY') : (mainIsX ? 'topX' : 'topY'));
  const [spanFace, crossTop]: [SlabFace, SlabFace] = mainIsX ? ['bottomX', 'topY'] : ['bottomY', 'topX'];
  const reqOf = (face: SlabFace, outerDia: number, innerDia: number, given: Given = {}): Omit<SlabFaceResult, 'phiMn' | 'ok'> => {
    const depth = depthOf(face, outerDia, innerDia);
    const { mu, as } = strength(face, depth);
    const mainMin = mins.main * d.h * 1e4;
    const required = (f: SlabFace) => Math.max(strength(f, depthOf(f, outerDia, innerDia)).as, mainMin, given[f] ?? 0);
    let asMin = 0;
    if (!oneWay) asMin = face.startsWith('bottom') || mu > 1e-6 ? mins.each * d.h * 1e4 : 0;
    else if (isMain(face)) {
      asMin = face.startsWith('bottom') || mu > 1e-6 ? mainMin : 0;
      if (overEdge && face.startsWith('top')) asMin = Math.max(mainMin, 0.5 * required(spanFace));
    } else {
      const main = mainOf(face);
      const carries = main.startsWith('bottom') || mu > 1e-6 || Math.max(0, d.m[main].value) > 1e-6 || (given[main] ?? 0) > 1e-9;
      if (carries) asMin = mins.distribution * required(main);
      if (overShortBeams && face === crossTop) asMin = Math.max(asMin, mins.crossTop, 0.6 * required(spanFace));
    }
    return { mu, d: depth, asStrength: as, asMin, asReq: Math.max(as, asMin), sMax: sMaxOf(face) };
  };

  const guessDia = c.diameters.includes(10) ? 10 : c.diameters.find((x) => x >= 8) ?? 10;
  const sumMin = oneWay ? 0 : mins.sum * d.h * 1e4;
  const shortBottom: SlabFace = mainIsX ? 'bottomX' : 'bottomY';
  const proposeWith = (bars: number[], dia: (f: SlabFace) => number): SlabAdopted => {
    const reqAt = (f: SlabFace, given: Given = {}) => reqOf(f, dia(f.startsWith('bottom') ? 'bottomX' : 'topX'), dia(f.startsWith('bottom') ? 'bottomY' : 'topY'), given);
    const pre = Object.fromEntries(SLAB_FACES.map((f) => [f, reqAt(f)])) as Record<SlabFace, ReturnType<typeof reqOf>>;
    const shortfall = Math.max(0, sumMin - pre.bottomX.asReq - pre.bottomY.asReq);
    const target = (f: SlabFace) => pre[f].asReq + (f === shortBottom ? shortfall : 0);
    const meshFor = (f: SlabFace): MeshBars => (target(f) > 0 ? proposeMesh(target(f), pre[f].sMax, bars) : { dia: 0, spacing: 0 });
    let out = withBase({ bottomX: meshFor('bottomX'), bottomY: meshFor('bottomY'), topX: meshFor('topX'), topY: meshFor('topY') }, c.base);
    if (!oneWay) return out;
    for (const faces of [[mainIsX ? 'topX' : 'topY'], SLAB_FACES.filter((x) => !isMain(x))] as SlabFace[][]) {
      const given: Given = { [spanFace]: meshArea(out[spanFace]), [mainOf(faces[0]!)]: meshArea(out[mainOf(faces[0]!)]), [mainOf(crossTop)]: meshArea(out[mainOf(crossTop)]) };
      for (const f of faces) pre[f] = reqAt(f, given);
      out = withBase({ ...out, ...Object.fromEntries(faces.map((x) => [x, meshFor(x)])) }, c.base);
    }
    return out;
  };
  const propose = (bars: number[]): SlabAdopted => {
    let proposed = proposeWith(bars, () => guessDia);
    for (let k = 0; k < 6; k++) {
      const was = proposed;
      const next = proposeWith(bars, (f) => Math.max(was[f].dia || guessDia, guessDia));
      proposed = SLAB_FACES.reduce((m, f) => ({ ...m, [f]: meshArea(next[f]) >= meshArea(was[f]) - 1e-9 ? next[f] : was[f] }), was);
      if (SLAB_FACES.every((f) => proposed[f].dia === was[f].dia && proposed[f].spacing === was[f].spacing)) break;
    }
    return proposed;
  };
  const read = (a: SlabAdopted) => {
    const faces = {} as Record<SlabFace, SlabFaceResult>;
    const over: Partial<Record<SlabFace, { as: number; most: number }>> = {};
    const provided: Given = { [spanFace]: meshArea(a[spanFace]), [mainOf(crossTop)]: meshArea(a[mainOf(crossTop)]) };
    for (const f of SLAB_FACES) {
      const side = f.startsWith('bottom') ? 'bottom' : 'top';
      const r = reqOf(f, a[`${side}X` as SlabFace].dia || guessDia, a[`${side}Y` as SlabFace].dia || guessDia, provided);
      const as = meshArea(a[f]);
      const strip = { b: 1, h: d.h, layers: [{ depth: r.d, area: as * 1e-4 }] };
      const phiMn = as > 0 ? stripCapacity(strip, t, 0) : 0;
      const most = 0.85 * balancedArea(strip, t, r.d) * 1e4;
      if (r.mu > 1e-6 && as > most + 1e-6) over[f] = { as, most };
      const spacingOk = a[f].dia === 0 || a[f].spacing <= r.sMax + 1e-6;
      faces[f] = { ...r, phiMn, ok: as >= r.asReq - 1e-6 && phiMn >= r.mu - 1e-6 && spacingOk && !over[f] };
    }
    return { faces, over };
  };
  const proposed = proposalWithin(c.diameters, propose, (p) => { const faces = read(p).faces; return SLAB_FACES.every((f) => faces[f].ok); });
  const a = adopted ?? proposed;
  const { faces, over } = read(a);

  const shearCap = (dir: 'X' | 'Y') => {
    const face: SlabFace = meshArea(a[`top${dir}`]) > 0 ? `top${dir}` : `bottom${dir}`;
    return vcrOf(t, 1, Math.min(faces[face].d, faces[`bottom${dir}`].d), 0, d.h);
  };
  const shear = { x: { vu: d.q?.x.value ?? 0, phiVc: shearCap('X') }, y: { vu: d.q?.y.value ?? 0, phiVc: shearCap('Y') } };
  const minClause = oneWay ? '11.2.3' : '11.4.5';
  const minClauseOf = (f: SlabFace) => (oneWay && f === crossTop && !overShortBeams ? withCriterion() : minClause);
  const sumProvided = meshArea(a.bottomX) + meshArea(a.bottomY);
  const verifications: CheckLine[] = [
    ...(thickness ? [check('rcSheets.v.wallThickness', d.h >= thickness.h - 1e-6, { clause: thickness.clause, demand: `${fmt(thickness.h * 100, 1)} cm`, capacity: `h = ${fmt(d.h * 100, 1)} cm` })] : []),
    ...SLAB_FACES.filter((f) => faces[f].mu > 1e-6).map((f) => check(`rcSheets.v.slab.${f}`, faces[f].phiMn >= faces[f].mu - 1e-6, { clause: '7.1', demand: `${fmt(faces[f].mu)} kN·m/m`, capacity: `${fmt(faces[f].phiMn)} kN·m/m`, ratio: ratioOf(faces[f].mu, faces[f].phiMn) })),
    ...SLAB_FACES.flatMap((f) => (over[f] ? [{ ...over[f]!, d: faces[f].d }] : [])).map((x) => check('rcSheets.ts500.v.rhoBal', false, { clause: '7.3', demand: `ρ = ${fmt(x.as / x.d / 100, 3)} %`, capacity: `≤ 0.85·ρb = ${fmt(x.most / x.d / 100, 3)} %`, ratio: ratioOf(x.as, x.most) })),
    ...SLAB_FACES.filter((f) => faces[f].asReq > 0).map((f) => check(`rcSheets.v.slabMin.${f}`, meshArea(a[f]) >= faces[f].asReq - 1e-6, { clause: minClauseOf(f), demand: `${fmt(faces[f].asReq)} cm²/m`, capacity: `${fmt(meshArea(a[f]))} cm²/m`, ratio: ratioOf(faces[f].asReq, meshArea(a[f])) })),
    ...(oneWay ? [] : [check('rcSheets.ts500.v.slabSum', sumProvided >= sumMin - 1e-6, { clause: minClause, demand: `${fmt(sumMin)} cm²/m`, capacity: `${fmt(sumProvided)} cm²/m`, ratio: ratioOf(sumMin, sumProvided) })]),
    check('rcSheets.v.slabSpacing', SLAB_FACES.every((f) => a[f].dia === 0 || a[f].spacing <= faces[f].sMax + 1e-6), { clause: minClause, capacity: `≤ ${fmt(Math.min(...SLAB_FACES.map((f) => faces[f].sMax)) * 100, 0)} cm` }),
    ...(d.q ? [
      ...(sp.shear.x ? [check('rcSheets.v.slabShearX', shear.x.vu <= shear.x.phiVc + 1e-6, { clause: '8.1.3', demand: `${fmt(shear.x.vu)} kN/m`, capacity: `${fmt(shear.x.phiVc)} kN/m`, ratio: ratioOf(shear.x.vu, shear.x.phiVc) })] : []),
      ...(sp.shear.y ? [check('rcSheets.v.slabShearY', shear.y.vu <= shear.y.phiVc + 1e-6, { clause: '8.1.3', demand: `${fmt(shear.y.vu)} kN/m`, capacity: `${fmt(shear.y.phiVc)} kN/m`, ratio: ratioOf(shear.y.vu, shear.y.phiVc) })] : []),
    ] : []),
  ];
  const allOk = SLAB_FACES.every((f) => faces[f].ok) && verifications.every((v) => v.ok);
  const generous = isGenerous(verifications);
  const cap = (f: SlabFace) => faces[f].phiMn;
  const combos: ComboTable = {
    headers: ['rcSheets.face.bottomX', 'rcSheets.face.bottomY', 'rcSheets.face.topX', 'rcSheets.face.topY', planSymbol('q', 'x'), planSymbol('q', 'y')],
    rows: (d.combos ?? []).map((k) => {
      const ratio = Math.max(ratioOf(k.bottomX, cap('bottomX')), ratioOf(k.bottomY, cap('bottomY')), ratioOf(k.topX, cap('topX')), ratioOf(k.topY, cap('topY')),
        d.q && sp.shear.x ? ratioOf(k.qx, shear.x.phiVc) : 0, d.q && sp.shear.y ? ratioOf(k.qy, shear.y.phiVc) : 0);
      return { combo: k.combo, values: [fmt(k.bottomX, 1), fmt(k.bottomY, 1), fmt(k.topX, 1), fmt(k.topY, 1), fmt(k.qx, 1), fmt(k.qy, 1)], ratio, ok: ratio <= 1 + 1e-6 };
    }),
  };

  const steps: StepGroup[] = [
    {
      title: 'rcSheets.g.data',
      steps: [
        { label: 'rcSheets.s.panel', formula: 'Lx × Ly · h', value: `${fmt(d.lx)} × ${fmt(d.ly)} m · ${fmt(d.h * 100, 0)} cm` },
        sp.step ?? { label: oneWay ? 'rcSheets.s.oneWay' : 'rcSheets.s.twoWay', formula: 'ℓl/ℓs > 2', value: fmt(short > 0 ? long / short : 0) },
        ...materialSteps(t, fmt),
        oneWay
          ? { label: 'rcSheets.s.slabMin', formula: `ρ ≥ ${fmt(mins.main, 3)}; As⊥ ≥ As/5${overShortBeams ? `; As⊥,sup ≥ max(0.6·As; ${fmt(mins.crossTop)} cm²/m)` : ''}${overEdge ? '; As,sup ≥ As/2' : ''}; ρ = As/(b·h) (11.2.3)`, value: `${fmt(mins.main * d.h * 1e4)} cm²/m` }
          : { label: 'rcSheets.s.slabMin', formula: `ρx + ρy ≥ ${fmt(mins.sum, 4)}; ρx, ρy ≥ ${fmt(mins.each, 4)}; ρ = As/(b·h)`, value: `${fmt(sumMin)} · ${fmt(mins.each * d.h * 1e4)} cm²/m` },
        { label: 'rcSheets.s.sMax', formula: oneWay ? 'ℓs ≤ min(1.5·h; 200 mm); ℓl ≤ 300 mm (11.2.3)' : 'ℓs ≤ min(1.5·h; 200 mm); ℓl ≤ min(1.5·h; 250 mm) (11.4.5)', value: '' },
        ...(thickness ? [{ label: 'rcSheets.v.wallThickness', formula: `h ≥ ${thickness.formula} (${thickness.clause})`, value: `${fmt(d.h * 100, 1)} ≥ ${fmt(thickness.h * 100, 1)} cm`, ok: d.h >= thickness.h - 1e-6 }] : []),
      ],
    },
    ...SLAB_FACES.map((f) => faceSteps(f, d, faces[f], a[f], fmt)),
    ...(d.q ? [{
      title: 'rcSheets.g.slabShear',
      steps: [
        ...(sp.shear.x ? [{ label: 'rcSheets.s.slabShearX', formula: `${planSymbol('q', 'x')} ≤ Vcr = 0.65·fctd·b·d (b = 1 m)`, value: `${fmt(shear.x.vu)} ≤ ${fmt(shear.x.phiVc)} kN/m`, ok: shear.x.vu <= shear.x.phiVc + 1e-6 }] : []),
        ...(sp.shear.y ? [{ label: 'rcSheets.s.slabShearY', formula: `${planSymbol('q', 'y')} ≤ Vcr = 0.65·fctd·b·d (b = 1 m)`, value: `${fmt(shear.y.vu)} ≤ ${fmt(shear.y.phiVc)} kN/m`, ok: shear.y.vu <= shear.y.phiVc + 1e-6 }] : []),
        { label: 'rcSheets.s.punchingOut', value: '' },
      ],
    }] : []),
  ];

  return {
    family: 'slab', key: d.key, name: d.name, level: d.level, h: d.h, lx: d.lx, ly: d.ly, oneWay, demand: d, faces, shear, verifications, combos,
    proposed, adopted: a, isAdopted: !!adopted, status: allOk ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
  };
}

function faceSteps(f: SlabFace, d: SlabDemand, r: SlabFaceResult, mesh: MeshBars, fmt: Fmt): StepGroup {
  const src = d.m[f].source;
  const steps: Step[] = [
    { label: 'rcSheets.s.muSlab', formula: 'Md (Wood–Armer)', value: `${fmt(r.mu)} kN·m/m${src ? ` (${src.combo})` : ''}` },
    { label: 'rcSheets.s.d', formula: 'd = h − c − Ø/2', value: `${fmt(r.d * 100, 1)} cm` },
    { label: 'rcSheets.s.asStrength', formula: 'Mr(As) = Md (7.1)', value: `${fmt(r.asStrength)} cm²/m` },
    { label: 'rcSheets.s.asReq', formula: 'max(As; As,min)', value: `${fmt(r.asReq)} cm²/m` },
    { label: 'rcSheets.s.sMax', formula: 's,max', value: `${fmt(r.sMax * 100, 0)} cm` },
    { label: 'rcSheets.s.adopted', formula: mesh.dia ? meshLabel(mesh) : '—', value: `${fmt(meshArea(mesh))} cm²/m`, ok: r.ok },
    ...(r.mu > 1e-6 ? [{ label: 'rcSheets.s.verifySlab', formula: 'Mr ≥ Md', value: `${fmt(r.phiMn)} ≥ ${fmt(r.mu)} kN·m/m`, ok: r.phiMn >= r.mu - 1e-6 }] : []),
  ];
  return { title: `rcSheets.face.${f}`, steps };
}
