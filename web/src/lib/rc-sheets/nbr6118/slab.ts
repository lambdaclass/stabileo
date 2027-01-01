import { planSymbol } from '../../axes/plan-names';
import { meshArea, meshLabel, proposeMesh } from '../bars';
import { thickestOfLeast } from '../ec2/crack-width';
import type { Fmt } from '../format';
import { proposalWithin, SLAB_FACES, slabSpan, withBase, type SlabContext, type SlabDemand, type SlabFace, type SlabFaceResult, type SlabRow } from '../slab-row';
import { check, ratioOf, type CheckLine, type ComboTable, type MeshBars, type SlabAdopted, type Step, type StepGroup, isGenerous } from '../types';
import { nbrMat, toConfirm as U, type NbrMat } from './basis';
import { minArea } from './beam-flexure';
import { crackLimit, crackSteps, frequentSlabMoment, slabCrack, type NbrCrack } from './crack-width';
import { designFlexure, stripAtAxial } from './section';
import { materialSteps } from './steps';

/**
 * 19.4.1 (2014): VRd1 = τRd·k·(1.2 + 40·ρ1)·b·d with τRd = 0.25·fctd, k = |1.6 − d| ≥ 1 (half the bottom
 * bars or more reaching the support), ρ1 ≤ 0.02; kN/m.
 */
function vrd1(t: NbrMat, d: number, as: number): number {
  const rho = Math.min(0.02, as * 1e-4 / Math.max(d, 1e-3));
  return 0.25 * t.fctd * Math.max(1, Math.abs(1.6 - d)) * (1.2 + 40 * rho) * d * 1000;
}

export function slabRow(d: SlabDemand, c: SlabContext, adopted: SlabAdopted | undefined, fmt: Fmt): SlabRow {
  const t = nbrMat(c.mat);
  const short = Math.min(d.lx, d.ly), long = Math.max(d.lx, d.ly);
  const sp = slabSpan(d, c, fmt), oneWay = sp.oneWay;
  const mainIsX = sp.mainIsX;
  const isMain = (face: SlabFace) => !oneWay || face.endsWith('X') === mainIsX;
  const depthOf = (face: SlabFace, outerDia: number, innerDia: number) => d.h - c.cover - (face.endsWith('X') ? outerDia / 2000 : outerDia / 1000 + innerDia / 2000);
  const sMaxOf = (face: SlabFace) => (isMain(face) ? Math.min(2 * d.h, 0.2) : 0.33);
  const strength = (face: SlabFace, depth: number) => {
    const mu = Math.max(0, d.m[face].value);
    return { mu, as: mu > 1e-6 ? designFlexure({ b: 1, h: d.h }, t, mu, 0, depth, d.h - depth).as : 0 };
  };
  const mainOf = (face: SlabFace): SlabFace => (face.startsWith('bottom') ? (mainIsX ? 'bottomX' : 'bottomY') : (mainIsX ? 'topX' : 'topY'));
  const rhoMinArea = (depth: number) => minArea(t, 1, d.h, depth);
  const reqOf = (face: SlabFace, outerDia: number, innerDia: number, providedMain = 0): Omit<SlabFaceResult, 'phiMn' | 'ok'> => {
    const depth = depthOf(face, outerDia, innerDia);
    const { mu, as } = strength(face, depth);
    const bottom = face.startsWith('bottom');
    const needsSteel = bottom || mu > 1e-6;
    let asMin = 0;
    if (needsSteel) {
      const full = rhoMinArea(depth);
      if (!oneWay) asMin = bottom ? 0.67 * full : full;
      else if (isMain(face)) asMin = full;
      else {
        const main = mainOf(face);
        const mainReq = Math.max(strength(main, depthOf(main, outerDia, innerDia)).as, full);
        asMin = Math.max(0.2 * Math.max(mainReq, providedMain), 0.9, 0.5 * full);
      }
    }
    return { mu, d: depth, asStrength: as, asMin, asReq: Math.max(as, asMin), sMax: sMaxOf(face) };
  };

  const guessDia = c.diameters.includes(10) ? 10 : c.diameters.find((x) => x >= 8) ?? 10;
  const maxDia = d.h * 1000 / 8;
  const pool = c.diameters.filter((x) => x <= maxDia + 1e-9);
  const dias = pool.length ? pool : c.diameters;
  const proposeWith = (bars: number[], dia: (f: SlabFace) => number): SlabAdopted => {
    const reqAt = (f: SlabFace, providedMain = 0) => reqOf(f, dia(f.startsWith('bottom') ? 'bottomX' : 'topX'), dia(f.startsWith('bottom') ? 'bottomY' : 'topY'), providedMain);
    const pre = Object.fromEntries(SLAB_FACES.map((f) => [f, reqAt(f)])) as Record<SlabFace, ReturnType<typeof reqOf>>;
    const meshFor = (f: SlabFace): MeshBars => (pre[f].asReq > 0 ? proposeMesh(pre[f].asReq, pre[f].sMax, bars) : { dia: 0, spacing: 0 });
    const out = withBase({ bottomX: meshFor('bottomX'), bottomY: meshFor('bottomY'), topX: meshFor('topX'), topY: meshFor('topY') }, c.base);
    if (!oneWay) return out;
    for (const f of SLAB_FACES.filter((x) => !isMain(x))) pre[f] = reqAt(f, meshArea(out[mainOf(f)]));
    return withBase({ ...out, ...Object.fromEntries(SLAB_FACES.filter((x) => !isMain(x)).map((x) => [x, meshFor(x)])) }, c.base);
  };
  const limit = crackLimit(c.cover, 'slab'), frequent = frequentSlabMoment(d, c);
  const crackAt = (f: SlabFace, x: SlabAdopted): NbrCrack | null => {
    const mu = Math.max(0, d.m[f].value), ms = mu > 1e-6 ? frequent(f) : null, side = f.startsWith('bottom') ? 'bottom' : 'top';
    return ms === null ? null : slabCrack(x[f], d.h, depthOf(f, x[`${side}X` as SlabFace].dia || guessDia, x[`${side}Y` as SlabFace].dia || guessDia), ms, t, mu);
  };
  const holds = (f: SlabFace, x: SlabAdopted) => {
    const side = f.startsWith('bottom') ? 'bottom' : 'top', r = reqOf(f, x[`${side}X` as SlabFace].dia || guessDia, x[`${side}Y` as SlabFace].dia || guessDia, meshArea(x[mainOf(f)]));
    return { need: r.asReq, sMax: r.sMax, ok: meshArea(x[f]) >= r.asReq - 1e-6 && (crackAt(f, x)?.wk ?? 0) <= limit + 1e-6 };
  };
  const propose = (bars: number[]): SlabAdopted => {
    let proposed = proposeWith(bars, () => guessDia);
    for (let k = 0; k < 6; k++) {
      const was = proposed;
      const next = proposeWith(bars, (f) => Math.max(was[f].dia || guessDia, guessDia));
      proposed = SLAB_FACES.reduce((m, f) => ({ ...m, [f]: meshArea(next[f]) >= meshArea(was[f]) - 1e-9 ? next[f] : was[f] }), was);
      if (SLAB_FACES.every((f) => proposed[f].dia === was[f].dia && proposed[f].spacing === was[f].spacing)) break;
    }
    for (let k = 0; k < 6; k++) {
      const wide = SLAB_FACES.filter((f) => proposed[f].dia > 0 && !holds(f, proposed).ok);
      if (!wide.length) break;
      for (const f of wide) {
        const { need, sMax } = holds(f, proposed), area = Math.max(need, meshArea(proposed[f]));
        for (const more of [1, 1.1, 1.2, 1.35, 1.5, 1.75, 2, 2.5]) {
          const fit = bars.map((dia) => proposeMesh(area * more, sMax, [dia])).filter((mesh) => mesh.spacing >= 0.075 - 1e-9 && holds(f, { ...proposed, [f]: mesh }).ok);
          if (!fit.length) continue;
          proposed = withBase({ ...proposed, [f]: thickestOfLeast(fit, meshArea, (x) => x.dia) }, c.base);
          break;
        }
      }
    }
    return proposed;
  };
  const read = (a: SlabAdopted) => {
    const faces = {} as Record<SlabFace, SlabFaceResult>;
    const xd: Partial<Record<SlabFace, number>> = {};
    for (const f of SLAB_FACES) {
      const side = f.startsWith('bottom') ? 'bottom' : 'top';
      const r = reqOf(f, a[`${side}X` as SlabFace].dia || guessDia, a[`${side}Y` as SlabFace].dia || guessDia, meshArea(a[mainOf(f)]));
      const as = meshArea(a[f]);
      const st = as > 0 ? stripAtAxial({ b: 1, h: d.h, layers: [{ depth: r.d, area: as * 1e-4 }] }, t, 0) : null;
      const phiMn = Math.max(0, st?.m ?? 0);
      if (r.mu > 1e-6 && st) xd[f] = st.c / r.d;
      const ductile = (xd[f] ?? 0) <= t.xdMax + 1e-9;
      const spacingOk = a[f].dia === 0 || a[f].spacing <= r.sMax + 1e-6;
      faces[f] = { ...r, phiMn, ok: as >= r.asReq - 1e-6 && phiMn >= r.mu - 1e-6 && spacingOk && ductile };
    }
    return { faces, xd };
  };
  const proposed = proposalWithin(dias, propose, (p) => { const faces = read(p).faces; return SLAB_FACES.every((f) => faces[f].ok && (crackAt(f, p)?.wk ?? 0) <= limit + 1e-6); });
  const a = adopted ?? proposed;
  const { faces, xd } = read(a);

  const cracks = Object.fromEntries(SLAB_FACES.map((f) => [f, crackAt(f, a)])) as Record<SlabFace, NbrCrack | null>;
  const widest = SLAB_FACES.reduce<NbrCrack | null>((w, f) => (cracks[f] && (!w || cracks[f].wk > w.wk) ? cracks[f] : w), null);
  const shearCap = (dir: 'X' | 'Y') => {
    const bottom: SlabFace = `bottom${dir}`, top: SlabFace = `top${dir}`;
    const face: SlabFace = meshArea(a[top]) > 0 ? top : bottom;
    return vrd1(t, Math.min(faces[face].d, faces[bottom].d), Math.min(meshArea(a[face]), meshArea(a[bottom]) || meshArea(a[face])));
  };
  const shear = { x: { vu: d.q?.x.value ?? 0, phiVc: shearCap('X') }, y: { vu: d.q?.y.value ?? 0, phiVc: shearCap('Y') } };
  const thickest = Math.max(...SLAB_FACES.map((f) => a[f].dia));
  const verifications: CheckLine[] = [
    ...SLAB_FACES.filter((f) => faces[f].mu > 1e-6).map((f) => check(`rcSheets.v.slab.${f}`, faces[f].phiMn >= faces[f].mu - 1e-6, { clause: '17.2.2', demand: `${fmt(faces[f].mu)} kN·m/m`, capacity: `${fmt(faces[f].phiMn)} kN·m/m`, ratio: ratioOf(faces[f].mu, faces[f].phiMn) })),
    ...SLAB_FACES.filter((f) => (xd[f] ?? 0) > t.xdMax + 1e-9).map((f) => check(U('rcSheets.v.ductility'), false, { clause: '14.6.4.3', demand: `x/d = ${fmt(xd[f]!, 3)}`, capacity: `≤ ${fmt(t.xdMax, 2)}`, ratio: ratioOf(xd[f]!, t.xdMax) })),
    ...SLAB_FACES.filter((f) => faces[f].asReq > 0).map((f) => check(U(`rcSheets.v.slabMin.${f}`), meshArea(a[f]) >= faces[f].asReq - 1e-6, { clause: '19.3.3.2', demand: `${fmt(faces[f].asReq)} cm²/m`, capacity: `${fmt(meshArea(a[f]))} cm²/m`, ratio: ratioOf(faces[f].asReq, meshArea(a[f])) })),
    check(U('rcSheets.v.slabSpacing'), SLAB_FACES.every((f) => a[f].dia === 0 || a[f].spacing <= faces[f].sMax + 1e-6), { clause: '20.1', capacity: `≤ ${fmt(Math.min(...SLAB_FACES.map((f) => faces[f].sMax)) * 100, 0)} cm` }),
    ...(widest ? [check('rcSheets.ec2.v.crack', widest.wk <= limit + 1e-6, { clause: '17.3.3.2, 13.4.2', demand: `wk = ${fmt(widest.wk, 2)} mm; σs = ${fmt(widest.sigma, 0)} MPa`, capacity: `≤ ${fmt(limit, 1)} mm`, ratio: widest.wk / limit })] : []),
    check(U('rcSheets.v.slabDia'), thickest <= maxDia + 1e-9, { clause: '20.1', demand: `Ø${thickest}`, capacity: `≤ h/8 = ${fmt(maxDia, 1)} mm` }),
    ...(d.q ? [
      ...(sp.shear.x ? [check('rcSheets.v.slabShearX', shear.x.vu <= shear.x.phiVc + 1e-6, { clause: '19.4.1', demand: `${fmt(shear.x.vu)} kN/m`, capacity: `${fmt(shear.x.phiVc)} kN/m`, ratio: ratioOf(shear.x.vu, shear.x.phiVc) })] : []),
      ...(sp.shear.y ? [check('rcSheets.v.slabShearY', shear.y.vu <= shear.y.phiVc + 1e-6, { clause: '19.4.1', demand: `${fmt(shear.y.vu)} kN/m`, capacity: `${fmt(shear.y.phiVc)} kN/m`, ratio: ratioOf(shear.y.vu, shear.y.phiVc) })] : []),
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
        { label: 'rcSheets.s.panel', formula: 'ℓx × ℓy · h', value: `${fmt(d.lx)} × ${fmt(d.ly)} m · ${fmt(d.h * 100, 0)} cm` },
        sp.step ?? { label: oneWay ? 'rcSheets.s.oneWay' : 'rcSheets.s.twoWay', formula: 'ℓl/ℓs > 2', value: fmt(short > 0 ? long / short : 0) },
        ...materialSteps(t, fmt),
        { label: U('rcSheets.s.slabMin'), formula: oneWay ? 'ρs ≥ ρmín; ρs,sec ≥ max(0.2·ρs; 0.9 cm²/m; 0.5·ρmín) (19.3.3.2)' : 'ρs ≥ ρmín; ρs+ ≥ 0.67·ρmín (19.3.3.2)', value: `${fmt(rhoMinArea(d.h - c.cover - 0.005))} cm²/m` },
        { label: U('rcSheets.s.sMax'), formula: oneWay ? 's1 ≤ min(2·h; 200 mm); s2 ≤ 330 mm (20.1)' : 'sx, sy ≤ min(2·h; 200 mm) (20.1)', value: '' },
      ],
    },
    ...SLAB_FACES.map((f) => faceSteps(f, d, faces[f], a[f], fmt)),
    ...(widest ? [{ title: 'rcSheets.ec2.g.crack', steps: SLAB_FACES.flatMap((f) => (cracks[f] ? crackSteps(`rcSheets.face.${f}`, cracks[f], t, limit, fmt) : [])) }] : SLAB_FACES.some((f) => faces[f].mu > 1e-6) ? [{ title: 'rcSheets.ec2.g.crack', steps: [{ label: 'rcSheets.nbr6118.s.crackOut', value: '' }] }] : []),
    ...(d.q ? [{
      title: 'rcSheets.g.slabShear',
      steps: [
        { label: U('rcSheets.s.slabShear'), formula: 'VRd1 = 0.25·fctd·k·(1.2 + 40·ρ1)·b·d; k = |1.6 − d| ≥ 1 (19.4.1, b = 1 m)', value: '' },
        ...(sp.shear.x ? [{ label: 'rcSheets.s.slabShearX', formula: `${planSymbol('q', 'x')} ≤ VRd1`, value: `${fmt(shear.x.vu)} ≤ ${fmt(shear.x.phiVc)} kN/m`, ok: shear.x.vu <= shear.x.phiVc + 1e-6 }] : []),
        ...(sp.shear.y ? [{ label: 'rcSheets.s.slabShearY', formula: `${planSymbol('q', 'y')} ≤ VRd1`, value: `${fmt(shear.y.vu)} ≤ ${fmt(shear.y.phiVc)} kN/m`, ok: shear.y.vu <= shear.y.phiVc + 1e-6 }] : []),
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
    { label: 'rcSheets.s.muSlab', formula: 'MSd (Wood–Armer)', value: `${fmt(r.mu)} kN·m/m${src ? ` (${src.combo})` : ''}` },
    { label: 'rcSheets.s.d', formula: 'd = h − c − Ø/2', value: `${fmt(r.d * 100, 1)} cm` },
    { label: 'rcSheets.s.asStrength', formula: 'MRd(As) = MSd (17.2.2)', value: `${fmt(r.asStrength)} cm²/m` },
    { label: 'rcSheets.s.asReq', formula: 'max(As; As,mín)', value: `${fmt(r.asReq)} cm²/m` },
    { label: 'rcSheets.s.sMax', formula: 's,máx', value: `${fmt(r.sMax * 100, 0)} cm` },
    { label: 'rcSheets.s.adopted', formula: mesh.dia ? meshLabel(mesh) : '—', value: `${fmt(meshArea(mesh))} cm²/m`, ok: r.ok },
    ...(r.mu > 1e-6 ? [{ label: 'rcSheets.s.verifySlab', formula: 'MRd ≥ MSd', value: `${fmt(r.phiMn)} ≥ ${fmt(r.mu)} kN·m/m`, ok: r.phiMn >= r.mu - 1e-6 }] : []),
  ];
  return { title: `rcSheets.face.${f}`, steps };
}
