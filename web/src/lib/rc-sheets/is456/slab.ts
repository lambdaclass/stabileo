import { planSymbol } from '../../axes/plan-names';
import { meshArea, meshLabel, proposeMesh } from '../bars';
import type { Fmt } from '../format';
import { proposalWithin, SLAB_FACES, slabSpan, withBase, type SlabContext, type SlabDemand, type SlabFace, type SlabFaceResult, type SlabRow } from '../slab-row';
import { check, ratioOf, type CheckLine, type ComboTable, type MeshBars, type SlabAdopted, type Step, type StepGroup, isGenerous } from '../types';
import { is456Mat, slabK, tauC, type Is456Mat } from './basis';
import { designFlexure, momentWithinLimit, stripAtAxial } from './section';
import { materialSteps } from './steps';

/** 26.5.2.1: 0.12 % of the gross section each way with high-strength deformed bars, 0.15 % with mild steel. */
const minRatio = (t: Is456Mat): number => (t.mild ? 0.0015 : 0.0012);

/** 40.2.1.1: k·τc on the slab's own tension steel, kN/m. */
function slabShear(t: Is456Mat, h: number, d: number, as: number): number {
  const pt = 100 * as * 1e-4 / Math.max(d, 1e-3);
  return slabK(h) * tauC(t.fck, pt) * d * 1000;
}

export function slabRow(d: SlabDemand, c: SlabContext, adopted: SlabAdopted | undefined, fmt: Fmt): SlabRow {
  const t = is456Mat(c.mat);
  const short = Math.min(d.lx, d.ly), long = Math.max(d.lx, d.ly);
  const sp = slabSpan(d, c, fmt), oneWay = sp.oneWay;
  const mainIsX = sp.mainIsX;
  const rhoMin = minRatio(t);
  const isMain = (face: SlabFace) => !oneWay || face.endsWith('X') === mainIsX;
  const depthOf = (face: SlabFace, outerDia: number, innerDia: number) => d.h - c.cover - (face.endsWith('X') ? outerDia / 2000 : outerDia / 1000 + innerDia / 2000);
  const sMaxOf = (face: SlabFace, depth: number) => (isMain(face) ? Math.min(3 * depth, 0.3) : Math.min(5 * depth, 0.45));
  const strength = (face: SlabFace, depth: number) => {
    const mu = Math.max(0, d.m[face].value);
    return { mu, as: mu > 1e-6 ? designFlexure({ b: 1, h: d.h }, t, mu, 0, depth, d.h - depth).as : 0 };
  };
  const reqOf = (face: SlabFace, outerDia: number, innerDia: number): Omit<SlabFaceResult, 'phiMn' | 'ok'> => {
    const depth = depthOf(face, outerDia, innerDia);
    const { mu, as } = strength(face, depth);
    const needsSteel = face.startsWith('bottom') || mu > 1e-6;
    const asMin = needsSteel ? rhoMin * d.h * 1e4 : 0;
    return { mu, d: depth, asStrength: as, asMin, asReq: Math.max(as, asMin), sMax: sMaxOf(face, depth) };
  };

  const guessDia = c.diameters.includes(10) ? 10 : c.diameters.find((x) => x >= 8) ?? 10;
  const maxDia = d.h * 1000 / 8;
  const dias = c.diameters.filter((x) => x <= maxDia + 1e-9);
  const pool = dias.length ? dias : c.diameters;
  const proposeWith = (bars: number[], dia: (f: SlabFace) => number): SlabAdopted => {
    const reqAt = (f: SlabFace) => reqOf(f, dia(f.startsWith('bottom') ? 'bottomX' : 'topX'), dia(f.startsWith('bottom') ? 'bottomY' : 'topY'));
    const pre = Object.fromEntries(SLAB_FACES.map((f) => [f, reqAt(f)])) as Record<SlabFace, ReturnType<typeof reqOf>>;
    const meshFor = (f: SlabFace): MeshBars => (pre[f].asReq > 0 ? proposeMesh(pre[f].asReq, pre[f].sMax, bars) : { dia: 0, spacing: 0 });
    return withBase({ bottomX: meshFor('bottomX'), bottomY: meshFor('bottomY'), topX: meshFor('topX'), topY: meshFor('topY') }, c.base);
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
    for (const f of SLAB_FACES) {
      const side = f.startsWith('bottom') ? 'bottom' : 'top';
      const r = reqOf(f, a[`${side}X` as SlabFace].dia || guessDia, a[`${side}Y` as SlabFace].dia || guessDia);
      const as = meshArea(a[f]);
      const strip = { b: 1, h: d.h, layers: [{ depth: r.d, area: as * 1e-4 }] };
      const st = as > 0 ? stripAtAxial(strip, t, 0) : null;
      const phiMn = st ? Math.max(0, momentWithinLimit(strip, t, st)) : 0;
      const strain = r.mu > 1e-6 && st ? { epsT: st.epsT, epsTMin: t.epsLimit } : undefined;
      const ductile = !strain || strain.epsT >= strain.epsTMin - 1e-9;
      const spacingOk = a[f].dia === 0 || a[f].spacing <= r.sMax + 1e-6;
      faces[f] = { ...r, phiMn, ok: as >= r.asReq - 1e-6 && phiMn >= r.mu - 1e-6 && spacingOk && ductile, ...(strain ? { strain } : {}) };
    }
    return faces;
  };
  const proposed = proposalWithin(pool, propose, (p) => { const faces = read(p); return SLAB_FACES.every((f) => faces[f].ok); });
  const a = adopted ?? proposed;
  const faces = read(a);

  const shearCap = (dir: 'X' | 'Y') => {
    const top: SlabFace = `top${dir}`, bottom: SlabFace = `bottom${dir}`;
    const face: SlabFace = meshArea(a[top]) > 0 ? top : bottom;
    return slabShear(t, d.h, Math.min(faces[face].d, faces[bottom].d), Math.min(meshArea(a[face]), meshArea(a[bottom]) || meshArea(a[face])));
  };
  const shear = { x: { vu: d.q?.x.value ?? 0, phiVc: shearCap('X') }, y: { vu: d.q?.y.value ?? 0, phiVc: shearCap('Y') } };
  const thickest = Math.max(...SLAB_FACES.map((f) => a[f].dia));
  const verifications: CheckLine[] = [
    ...SLAB_FACES.filter((f) => faces[f].mu > 1e-6).map((f) => check(`rcSheets.v.slab.${f}`, faces[f].phiMn >= faces[f].mu - 1e-6, { clause: '38.1', demand: `${fmt(faces[f].mu)} kN·m/m`, capacity: `${fmt(faces[f].phiMn)} kN·m/m`, ratio: ratioOf(faces[f].mu, faces[f].phiMn) })),
    ...SLAB_FACES.filter((f) => faces[f].strain && faces[f].strain!.epsT < t.epsLimit - 1e-9).map((f) => check('rcSheets.is456.v.ductility', false, { clause: '38.1(f)', demand: `εs = ${fmt(faces[f].strain!.epsT * 1000, 2)} ‰`, capacity: `≥ 0.87·fy/Es + 0.002 = ${fmt(t.epsLimit * 1000, 2)} ‰` })),
    ...SLAB_FACES.filter((f) => faces[f].asReq > 0).map((f) => check(`rcSheets.v.slabMin.${f}`, meshArea(a[f]) >= faces[f].asReq - 1e-6, { clause: '26.5.2.1', demand: `${fmt(faces[f].asReq)} cm²/m`, capacity: `${fmt(meshArea(a[f]))} cm²/m`, ratio: ratioOf(faces[f].asReq, meshArea(a[f])) })),
    check('rcSheets.v.slabSpacing', SLAB_FACES.every((f) => a[f].dia === 0 || a[f].spacing <= faces[f].sMax + 1e-6), { clause: '26.3.3(b)', capacity: `≤ ${fmt(Math.min(...SLAB_FACES.map((f) => faces[f].sMax)) * 100, 0)} cm` }),
    check('rcSheets.is456.v.slabDia', thickest <= maxDia + 1e-9, { clause: '26.5.2.2', demand: `Ø${thickest}`, capacity: `≤ D/8 = ${fmt(maxDia, 1)} mm` }),
    ...(d.q ? [
      ...(sp.shear.x ? [check('rcSheets.v.slabShearX', shear.x.vu <= shear.x.phiVc + 1e-6, { clause: '40.2.1.1', demand: `${fmt(shear.x.vu)} kN/m`, capacity: `${fmt(shear.x.phiVc)} kN/m`, ratio: ratioOf(shear.x.vu, shear.x.phiVc) })] : []),
      ...(sp.shear.y ? [check('rcSheets.v.slabShearY', shear.y.vu <= shear.y.phiVc + 1e-6, { clause: '40.2.1.1', demand: `${fmt(shear.y.vu)} kN/m`, capacity: `${fmt(shear.y.phiVc)} kN/m`, ratio: ratioOf(shear.y.vu, shear.y.phiVc) })] : []),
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
        { label: 'rcSheets.s.panel', formula: 'Lx × Ly · D', value: `${fmt(d.lx)} × ${fmt(d.ly)} m · ${fmt(d.h * 100, 0)} cm` },
        sp.step ?? { label: oneWay ? 'rcSheets.s.oneWay' : 'rcSheets.s.twoWay', formula: 'ℓl/ℓs > 2', value: fmt(short > 0 ? long / short : 0) },
        ...materialSteps(t, fmt),
        { label: 'rcSheets.s.slabMin', formula: `As,x, As,y ≥ ${fmt(rhoMin * 100, 2)} %·b·D (26.5.2.1)`, value: `${fmt(rhoMin * d.h * 1e4)} cm²/m` },
        { label: 'rcSheets.s.sMax', formula: oneWay ? 's1 ≤ min(3·d; 300 mm); s2 ≤ min(5·d; 450 mm) (26.3.3(b))' : 'sx, sy ≤ min(3·d; 300 mm) (26.3.3(b))', value: '' },
      ],
    },
    ...SLAB_FACES.map((f) => faceSteps(f, d, faces[f], a[f], fmt)),
    ...(d.q ? [{
      title: 'rcSheets.g.slabShear',
      steps: [
        { label: 'rcSheets.is456.s.slabShear', formula: `V ≤ k·τc·b·d; k = ${fmt(slabK(d.h), 2)} (40.2.1.1, b = 1 m)`, value: '' },
        ...(sp.shear.x ? [{ label: 'rcSheets.s.slabShearX', formula: `${planSymbol('q', 'x')} ≤ k·τc·b·d`, value: `${fmt(shear.x.vu)} ≤ ${fmt(shear.x.phiVc)} kN/m`, ok: shear.x.vu <= shear.x.phiVc + 1e-6 }] : []),
        ...(sp.shear.y ? [{ label: 'rcSheets.s.slabShearY', formula: `${planSymbol('q', 'y')} ≤ k·τc·b·d`, value: `${fmt(shear.y.vu)} ≤ ${fmt(shear.y.phiVc)} kN/m`, ok: shear.y.vu <= shear.y.phiVc + 1e-6 }] : []),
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
    { label: 'rcSheets.s.muSlab', formula: 'Mu (Wood–Armer)', value: `${fmt(r.mu)} kN·m/m${src ? ` (${src.combo})` : ''}` },
    { label: 'rcSheets.s.d', formula: 'd = D − c − Ø/2', value: `${fmt(r.d * 100, 1)} cm` },
    { label: 'rcSheets.s.asStrength', formula: 'Mu,r(As) = Mu (38.1)', value: `${fmt(r.asStrength)} cm²/m` },
    { label: 'rcSheets.s.asReq', formula: 'max(As; As,min)', value: `${fmt(r.asReq)} cm²/m` },
    { label: 'rcSheets.s.sMax', formula: 's,max', value: `${fmt(r.sMax * 100, 0)} cm` },
    { label: 'rcSheets.s.adopted', formula: mesh.dia ? meshLabel(mesh) : '—', value: `${fmt(meshArea(mesh))} cm²/m`, ok: r.ok },
    ...(r.mu > 1e-6 ? [{ label: 'rcSheets.s.verifySlab', formula: 'Mu,r ≥ Mu', value: `${fmt(r.phiMn)} ≥ ${fmt(r.mu)} kN·m/m`, ok: r.phiMn >= r.mu - 1e-6 }] : []),
  ];
  return { title: `rcSheets.face.${f}`, steps };
}
