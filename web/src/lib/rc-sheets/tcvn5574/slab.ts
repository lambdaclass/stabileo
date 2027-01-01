import { planSymbol } from '../../axes/plan-names';
import { CRITERION } from '../criteria';
import { meshArea, meshLabel, proposeMesh } from '../bars';
import type { Fmt } from '../format';
import { SLAB_FACES, slabSpan, withBase, type SlabComboForces, type SlabContext, type SlabDemand, type SlabFace, type SlabFaceResult, type SlabRow } from '../slab-row';
import { check, ratioOf, type CheckLine, type ComboTable, type MeshBars, type SlabAdopted, type Step, type StepGroup, isGenerous } from '../types';
import { designFlexure, stripCapacity } from '../nbr6118/section';
import { tcvnMat } from './basis';
import { leastSteel } from './beam-flexure';
import { materialSteps } from './steps';


export function slabRow(d: SlabDemand, c: SlabContext, adopted: SlabAdopted | undefined, fmt: Fmt): SlabRow {
  const t = tcvnMat(c.mat);
  const short = Math.min(d.lx, d.ly), long = Math.max(d.lx, d.ly);
  const sp = slabSpan(d, c, fmt), oneWay = sp.oneWay;
  const mainIsX = sp.mainIsX;
  const isMain = (face: SlabFace) => !oneWay || face.endsWith('X') === mainIsX;
  const depthOf = (face: SlabFace, outerDia: number, innerDia: number) => d.h - c.cover - (face.endsWith('X') ? outerDia / 2000 : outerDia / 1000 + innerDia / 2000);
  const sMax = d.h <= 0.15 + 1e-9 ? 0.2 : Math.min(1.5 * d.h, 0.4);
  const strength = (face: SlabFace, depth: number) => {
    const mu = Math.max(0, d.m[face].value);
    return { mu, as: mu > 1e-6 ? designFlexure({ b: 1, h: d.h }, t, mu, 0, depth, d.h - depth).as : 0 };
  };
  const mainOf = (face: SlabFace): SlabFace => (face.startsWith('bottom') ? (mainIsX ? 'bottomX' : 'bottomY') : (mainIsX ? 'topX' : 'topY'));
  const reqOf = (face: SlabFace, outerDia: number, innerDia: number, providedMain = 0): Omit<SlabFaceResult, 'phiMn' | 'ok'> => {
    const depth = depthOf(face, outerDia, innerDia);
    const { mu, as } = strength(face, depth);
    const bottom = face.startsWith('bottom');
    const needsSteel = bottom || mu > 1e-6;
    const least = leastSteel(t, 1, d.h, depth);
    const spread = isMain(face) ? 0 : 0.2 * Math.max(strength(mainOf(face), depthOf(mainOf(face), outerDia, innerDia)).as, providedMain);
    const asMin = needsSteel ? Math.max(least.at(as), spread) : 0;
    return { mu, d: depth, asStrength: as, asMin, asReq: Math.max(as, asMin), sMax };
  };

  const guessDia = c.diameters.includes(10) ? 10 : c.diameters.find((x) => x >= 8) ?? 10;
  const pool = c.diameters.filter((x) => x <= d.h * 1000 / 8 + 1e-9);
  const dias = pool.length ? pool : c.diameters;
  const proposeWith = (dia: (f: SlabFace) => number): SlabAdopted => {
    const reqAt = (f: SlabFace, providedMain = 0) => reqOf(f, dia(f.startsWith('bottom') ? 'bottomX' : 'topX'), dia(f.startsWith('bottom') ? 'bottomY' : 'topY'), providedMain);
    const pre = Object.fromEntries(SLAB_FACES.map((f) => [f, reqAt(f)])) as Record<SlabFace, ReturnType<typeof reqOf>>;
    const meshFor = (f: SlabFace): MeshBars => (pre[f].asReq > 0 ? proposeMesh(pre[f].asReq, pre[f].sMax, dias) : { dia: 0, spacing: 0 });
    const out = withBase({ bottomX: meshFor('bottomX'), bottomY: meshFor('bottomY'), topX: meshFor('topX'), topY: meshFor('topY') }, c.base);
    if (!oneWay) return out;
    for (const f of SLAB_FACES.filter((x) => !isMain(x))) pre[f] = reqAt(f, meshArea(out[mainOf(f)]));
    return withBase({ ...out, ...Object.fromEntries(SLAB_FACES.filter((x) => !isMain(x)).map((x) => [x, meshFor(x)])) }, c.base);
  };
  let proposed = proposeWith(() => guessDia);
  for (let k = 0; k < 6; k++) {
    const was = proposed;
    const next = proposeWith((f) => Math.max(was[f].dia || guessDia, guessDia));
    proposed = SLAB_FACES.reduce((m, f) => ({ ...m, [f]: meshArea(next[f]) >= meshArea(was[f]) - 1e-9 ? next[f] : was[f] }), was);
    if (SLAB_FACES.every((f) => proposed[f].dia === was[f].dia && proposed[f].spacing === was[f].spacing)) break;
  }
  const a = adopted ?? proposed;

  const faces = {} as Record<SlabFace, SlabFaceResult>;
  for (const f of SLAB_FACES) {
    const side = f.startsWith('bottom') ? 'bottom' : 'top';
    const r = reqOf(f, a[`${side}X` as SlabFace].dia || guessDia, a[`${side}Y` as SlabFace].dia || guessDia, meshArea(a[mainOf(f)]));
    const as = meshArea(a[f]);
    const phiMn = as > 0 ? stripCapacity({ b: 1, h: d.h, layers: [{ depth: r.d, area: as * 1e-4 }] }, t, 0) : 0;
    const spacingOk = a[f].dia === 0 || a[f].spacing <= r.sMax + 1e-6;
    faces[f] = { ...r, phiMn, ok: as >= r.asReq - 1e-6 && phiMn >= r.mu - 1e-6 && spacingOk };
  }
  const shearCap = (dir: 'X' | 'Y') => {
    const bottom: SlabFace = `bottom${dir}`, top: SlabFace = `top${dir}`;
    return 0.5 * t.rbt * 1000 * Math.min(faces[bottom].d, meshArea(a[top]) > 0 ? faces[top].d : Infinity);
  };
  const shear = { x: { vu: d.q?.x.value ?? 0, phiVc: shearCap('X') }, y: { vu: d.q?.y.value ?? 0, phiVc: shearCap('Y') } };
  const together = sp.shear.x && sp.shear.y ? (d.combos ?? []).filter((k) => k.qBoth) : [];
  const sharing = (k: SlabComboForces) => ratioOf(k.qBoth!.x, shear.x.phiVc) + ratioOf(k.qBoth!.y, shear.y.phiVc);
  const shared = together.reduce<SlabComboForces | undefined>((w, k) => (!w || sharing(k) > sharing(w) ? k : w), undefined);
  const verifications: CheckLine[] = [
    ...SLAB_FACES.filter((f) => faces[f].mu > 1e-6).map((f) => check(`rcSheets.v.slab.${f}`, faces[f].phiMn >= faces[f].mu - 1e-6, { clause: '8.1.2', demand: `${fmt(faces[f].mu)} kN·m/m`, capacity: `${fmt(faces[f].phiMn)} kN·m/m`, ratio: ratioOf(faces[f].mu, faces[f].phiMn) })),
    ...SLAB_FACES.filter((f) => faces[f].asReq > 0).map((f) => check(`rcSheets.v.slabMin.${f}`, meshArea(a[f]) >= faces[f].asReq - 1e-6, { clause: '8.1.1, 10.3.3', demand: `${fmt(faces[f].asReq)} cm²/m`, capacity: `${fmt(meshArea(a[f]))} cm²/m`, ratio: ratioOf(faces[f].asReq, meshArea(a[f])) })),
    check('rcSheets.v.slabSpacing', SLAB_FACES.every((f) => a[f].dia === 0 || a[f].spacing <= faces[f].sMax + 1e-6), { clause: '10.3.3', capacity: `≤ ${fmt(Math.min(...SLAB_FACES.map((f) => faces[f].sMax)) * 100, 0)} cm` }),
    ...(d.q ? [
      ...(sp.shear.x ? [check('rcSheets.v.slabShearX', shear.x.vu <= shear.x.phiVc + 1e-6, { clause: '8.1.7', demand: `${fmt(shear.x.vu)} kN/m`, capacity: `${fmt(shear.x.phiVc)} kN/m`, ratio: ratioOf(shear.x.vu, shear.x.phiVc) })] : []),
      ...(sp.shear.y ? [check('rcSheets.v.slabShearY', shear.y.vu <= shear.y.phiVc + 1e-6, { clause: '8.1.7', demand: `${fmt(shear.y.vu)} kN/m`, capacity: `${fmt(shear.y.phiVc)} kN/m`, ratio: ratioOf(shear.y.vu, shear.y.phiVc) })] : []),
      ...(shared ? [check('rcSheets.tcvn5574.v.slabShearBoth', sharing(shared) <= 1 + 1e-6, { clause: '8.1.7', demand: `${fmt(shared.qBoth!.x)} · ${fmt(shared.qBoth!.y)} kN/m (${shared.combo})`, capacity: `${planSymbol('Q', 'x')}/${planSymbol('Q', 'x')},ult + ${planSymbol('Q', 'y')}/${planSymbol('Q', 'y')},ult ≤ 1`, ratio: sharing(shared) })] : []),
    ] : []),
  ];
  const allOk = SLAB_FACES.every((f) => faces[f].ok) && verifications.every((v) => v.ok);
  const generous = isGenerous(verifications);
  const cap = (f: SlabFace) => faces[f].phiMn;
  const combos: ComboTable = {
    headers: ['rcSheets.face.bottomX', 'rcSheets.face.bottomY', 'rcSheets.face.topX', 'rcSheets.face.topY', planSymbol('q', 'x'), planSymbol('q', 'y')],
    rows: (d.combos ?? []).map((k) => {
      const ratio = Math.max(ratioOf(k.bottomX, cap('bottomX')), ratioOf(k.bottomY, cap('bottomY')), ratioOf(k.topX, cap('topX')), ratioOf(k.topY, cap('topY')),
        d.q && sp.shear.x ? ratioOf(k.qx, shear.x.phiVc) : 0, d.q && sp.shear.y ? ratioOf(k.qy, shear.y.phiVc) : 0, k.qBoth && sp.shear.x && sp.shear.y ? sharing(k) : 0);
      return { combo: k.combo, values: [fmt(k.bottomX, 1), fmt(k.bottomY, 1), fmt(k.topX, 1), fmt(k.topY, 1), fmt(k.qx, 1), fmt(k.qy, 1)], ratio, ok: ratio <= 1 + 1e-6 };
    }),
  };

  const steps: StepGroup[] = [
    {
      title: 'rcSheets.g.data',
      steps: [
        { label: 'rcSheets.s.panel', formula: 'ℓx × ℓy · h', value: `${fmt(d.lx)} × ${fmt(d.ly)} m · ${fmt(d.h * 100, 0)} cm` },
        sp.step ?? { label: oneWay ? 'rcSheets.s.oneWay' : 'rcSheets.s.twoWay', formula: 'ℓl/ℓs > 2', value: fmt(short > 0 ? long / short : 0) },
        ...materialSteps(t, fmt),
        { label: 'rcSheets.s.slabMin', formula: `max(0.1 %·b·h0; min(1.15·As; As(Mcrc)))${oneWay ? `; As2 ≥ 0.2·As1 (${CRITERION})` : ''} (10.3.3, 8.1.1)`, value: `${fmt(leastSteel(t, 1, d.h, d.h - c.cover - 0.005).ratio)} cm²/m` },
        { label: 'rcSheets.s.sMax', formula: d.h <= 0.15 + 1e-9 ? '200 mm (10.3.3)' : 'min(1.5·h; 400 mm) (10.3.3)', value: `${fmt(sMax * 100, 0)} cm` },
      ],
    },
    ...SLAB_FACES.map((f) => faceSteps(f, d, faces[f], a[f], fmt)),
    ...(d.q ? [{
      title: 'rcSheets.g.slabShear',
      steps: [
        { label: 'rcSheets.is456.s.slabShear', formula: 'Qult = 0.5·Rbt·b·h0 (8.1.7, b = 1 m)', value: '' },
        ...(sp.shear.x ? [{ label: 'rcSheets.s.slabShearX', formula: `${planSymbol('Q', 'x')} ≤ ${planSymbol('Q', 'x')},ult`, value: `${fmt(shear.x.vu)} ≤ ${fmt(shear.x.phiVc)} kN/m`, ok: shear.x.vu <= shear.x.phiVc + 1e-6 }] : []),
        ...(sp.shear.y ? [{ label: 'rcSheets.s.slabShearY', formula: `${planSymbol('Q', 'y')} ≤ ${planSymbol('Q', 'y')},ult`, value: `${fmt(shear.y.vu)} ≤ ${fmt(shear.y.phiVc)} kN/m`, ok: shear.y.vu <= shear.y.phiVc + 1e-6 }] : []),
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
    { label: 'rcSheets.s.muSlab', formula: 'M (Wood–Armer)', value: `${fmt(r.mu)} kN·m/m${src ? ` (${src.combo})` : ''}` },
    { label: 'rcSheets.s.d', formula: 'h0 = h − c − Ø/2', value: `${fmt(r.d * 100, 1)} cm` },
    { label: 'rcSheets.s.asStrength', formula: 'Mult(As) = M (8.1.2)', value: `${fmt(r.asStrength)} cm²/m` },
    { label: 'rcSheets.s.asReq', formula: 'max(As; As,min)', value: `${fmt(r.asReq)} cm²/m` },
    { label: 'rcSheets.s.sMax', formula: 's,max', value: `${fmt(r.sMax * 100, 0)} cm` },
    { label: 'rcSheets.s.adopted', formula: mesh.dia ? meshLabel(mesh) : '—', value: `${fmt(meshArea(mesh))} cm²/m`, ok: r.ok },
    ...(r.mu > 1e-6 ? [{ label: 'rcSheets.s.verifySlab', formula: 'Mult ≥ M', value: `${fmt(r.phiMn)} ≥ ${fmt(r.mu)} kN·m/m`, ok: r.phiMn >= r.mu - 1e-6 }] : []),
  ];
  return { title: `rcSheets.face.${f}`, steps };
}
