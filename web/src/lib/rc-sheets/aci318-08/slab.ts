import { planSymbol } from '../../axes/plan-names';
import { meshArea, meshLabel, proposeMesh } from '../bars';
import type { Fmt } from '../format';
import { SLAB_FACES, slabSpan, withBase, type SlabContext, type SlabDemand, type SlabFace, type SlabFaceResult, type SlabRow } from '../slab-row';
import { check, isGenerous, ratioOf, type CheckLine, type ComboTable, type MeshBars, type SlabAdopted, type Step, type StepGroup } from '../types';
import { aci08Mat, crackSpacing, materialLimit, reducedOf, zSpacing, type Aci08Mat, type Aci08Set } from './basis';
import { vcOf } from './beam-shear';
import { designFlexure, stripAtAxial } from './section';
import { materialSteps } from './steps';

type Need = Omit<SlabFaceResult, 'phiMn' | 'ok'>;

const stripOf = (h: number, d: number, as: number) => ({ b: 1, h, layers: [{ depth: d, area: as * 1e-4 }] });

export const slabRowForSet = (set: Aci08Set) => (d: SlabDemand, c: SlabContext, adopted: SlabAdopted | undefined, fmt: Fmt): SlabRow => {
  const t = aci08Mat(c.mat, set), { ref } = set;
  const short = Math.min(d.lx, d.ly), long = Math.max(d.lx, d.ly);
  const sp = slabSpan(d, c, fmt), oneWay = sp.oneWay, cantilever = c.span?.kind === 'cantilever';
  const isMain = (f: SlabFace) => !oneWay || f.endsWith('X') === sp.mainIsX;
  const asMin = set.shrinkage(t.fy) * d.h * 1e4;
  const byZ = set.crack === 'z', widest = set.meshMax;
  const sMaxOf = (f: SlabFace, clear: number, dia: number) => (!oneWay ? Math.min(2 * d.h, widest) : isMain(f) ? Math.min(3 * d.h, widest, byZ ? zSpacing(t.fy, clear + dia / 2000) : crackSpacing(t.fy, clear)) : Math.min(set.distribution * d.h, widest));
  const mm = `${fmt(widest * 1000, 0)} mm`;
  const reqOf = (f: SlabFace, outerDia: number, innerDia: number): Need => {
    const outer = f.endsWith('X'), laid = d.h - c.cover - (outer ? outerDia / 2000 : outerDia / 1000 + innerDia / 2000), depth = f.startsWith('top') ? reducedOf(t, laid) : laid, mu = Math.max(0, d.m[f].value);
    const as = mu > 1e-6 ? designFlexure({ b: 1, h: d.h }, t, mu, 0, depth, d.h - depth).as : 0;
    const least = mu > 1e-6 || f.startsWith(cantilever ? 'top' : 'bottom') ? asMin : 0;
    return { mu, d: depth, asStrength: as, asMin: least, asReq: Math.max(as, least), sMax: sMaxOf(f, c.cover + (outer ? 0 : outerDia / 1000), outer ? outerDia : innerDia) };
  };
  const guess = c.diameters.includes(10) ? 10 : c.diameters.find((x) => x >= 8) ?? 10;
  const needsWith = (a: SlabAdopted | null) => Object.fromEntries(SLAB_FACES.map((f) => {
    const side = f.startsWith('bottom') ? 'bottom' : 'top';
    return [f, reqOf(f, a?.[`${side}X` as SlabFace].dia || guess, a?.[`${side}Y` as SlabFace].dia || guess)];
  })) as Record<SlabFace, Need>;
  const strength = (r: Need, mesh: MeshBars) => (meshArea(mesh) > 0 ? stripAtAxial(stripOf(d.h, r.d, meshArea(mesh)), t, 0) : null);
  const meshes = (a: SlabAdopted | null) => {
    const need = needsWith(a);
    return withBase(Object.fromEntries(SLAB_FACES.map((f) => [f, need[f].asReq > 0 ? proposeMesh(need[f].asReq, need[f].sMax, c.diameters) : { dia: 0, spacing: 0 }])) as unknown as SlabAdopted, c.base);
  };
  let proposed = meshes(null);
  for (let k = 0; k < 6; k++) {
    const was = proposed, next = meshes(was);
    proposed = SLAB_FACES.reduce((m, f) => ({ ...m, [f]: meshArea(next[f]) >= meshArea(was[f]) - 1e-9 ? next[f] : was[f] }), was);
    if (SLAB_FACES.every((f) => proposed[f].dia === was[f].dia && proposed[f].spacing === was[f].spacing)) break;
  }
  const a = adopted ?? proposed, need = needsWith(a);
  const faces = {} as Record<SlabFace, SlabFaceResult>, strain = {} as Record<SlabFace, number>;
  for (const f of SLAB_FACES) {
    const r = need[f], st = strength(r, a[f]), phiMn = Math.max(0, st?.phiMn ?? 0);
    strain[f] = st?.epsT ?? 0;
    faces[f] = { ...r, phiMn, ok: meshArea(a[f]) >= r.asReq - 1e-6 && phiMn >= r.mu - 1e-6 && (a[f].dia === 0 || a[f].spacing <= r.sMax + 1e-6) && (r.mu <= 1e-6 || strain[f] >= t.epsMin - 1e-9) };
  }
  const depthOf = (dir: 'X' | 'Y') => Math.min(faces[`bottom${dir}`].d, ...(meshArea(a[`top${dir}`]) > 0 ? [faces[`top${dir}`].d] : []));
  const rhoOf = (dir: 'X' | 'Y') => Math.min(...([`bottom${dir}`, `top${dir}`] as SlabFace[]).map((f) => meshArea(a[f])).filter((x) => x > 0)) * 1e-4 / depthOf(dir);
  const phiVcOf = (dir: 'X' | 'Y') => { const rho = rhoOf(dir), depth = depthOf(dir); return set.phiShear * vcOf(t, 1, depth, 0, depth, Number.isFinite(rho) ? rho : 0); };
  const shear = { x: { vu: d.q?.x.value ?? 0, phiVc: phiVcOf('X') }, y: { vu: d.q?.y.value ?? 0, phiVc: phiVcOf('Y') } };
  const loaded = SLAB_FACES.filter((f) => faces[f].mu > 1e-6), reinforced = SLAB_FACES.filter((f) => faces[f].asReq > 0);
  const stiffest = loaded.reduce<SlabFace | undefined>((w, f) => (!w || strain[f] < strain[w] ? f : w), undefined);
  const shearLine = (dir: 'x' | 'y') => check(dir === 'x' ? 'rcSheets.v.slabShearX' : 'rcSheets.v.slabShearY', shear[dir].vu <= shear[dir].phiVc + 1e-6, { clause: ref('11.2.1.1, 11.11.1.1'), demand: `${fmt(shear[dir].vu)} kN/m`, capacity: `${fmt(shear[dir].phiVc)} kN/m`, ratio: ratioOf(shear[dir].vu, shear[dir].phiVc) });
  const verifications: CheckLine[] = [
    ...materialLimit(t, fmt),
    ...loaded.map((f) => check(`rcSheets.v.slab.${f}`, faces[f].phiMn >= faces[f].mu - 1e-6, { clause: ref('10.2, 9.3.2'), demand: `${fmt(faces[f].mu)} kN·m/m`, capacity: `${fmt(faces[f].phiMn)} kN·m/m`, ratio: ratioOf(faces[f].mu, faces[f].phiMn) })),
    ...(stiffest ? [check('rcSheets.v.ductility', strain[stiffest] >= t.epsMin - 1e-9, { clause: ref('10.3.5'), demand: `εt = ${fmt(strain[stiffest] * 1000)} ‰`, capacity: `≥ ${fmt(t.epsMin * 1000, set.ntc ? 1 : 0)} ‰` })] : []),
    ...reinforced.map((f) => check(`rcSheets.v.slabMin.${f}`, meshArea(a[f]) >= faces[f].asReq - 1e-6, { clause: ref('10.5.4, 7.12.2.1'), demand: `${fmt(faces[f].asReq)} cm²/m`, capacity: `${fmt(meshArea(a[f]))} cm²/m`, ratio: ratioOf(faces[f].asReq, meshArea(a[f])) })),
    check('rcSheets.v.slabSpacing', SLAB_FACES.every((f) => a[f].dia === 0 || a[f].spacing <= faces[f].sMax + 1e-6), { clause: ref(oneWay ? '7.6.5, 7.12.2.2, 10.6.4' : '13.3.2'), capacity: `≤ ${fmt(Math.min(...(reinforced.length ? reinforced : SLAB_FACES).map((f) => faces[f].sMax)) * 100, 0)} cm` }),
    ...(d.q && sp.shear.x ? [shearLine('x')] : []),
    ...(d.q && sp.shear.y ? [shearLine('y')] : []),
  ];
  const allOk = SLAB_FACES.every((f) => faces[f].ok) && verifications.every((v) => v.ok), generous = isGenerous(verifications);
  const cap = (f: SlabFace) => faces[f].phiMn;
  const combos: ComboTable = {
    headers: ['rcSheets.face.bottomX', 'rcSheets.face.bottomY', 'rcSheets.face.topX', 'rcSheets.face.topY', planSymbol('q', 'x'), planSymbol('q', 'y')],
    rows: (d.combos ?? []).map((k) => {
      const ratio = Math.max(ratioOf(k.bottomX, cap('bottomX')), ratioOf(k.bottomY, cap('bottomY')), ratioOf(k.topX, cap('topX')), ratioOf(k.topY, cap('topY')),
        d.q && sp.shear.x ? ratioOf(k.qx, shear.x.phiVc) : 0, d.q && sp.shear.y ? ratioOf(k.qy, shear.y.phiVc) : 0);
      return { combo: k.combo, values: [k.bottomX, k.bottomY, k.topX, k.topY, k.qx, k.qy].map((x) => fmt(x, 1)), ratio, ok: ratio <= 1 + 1e-6 };
    }),
  };
  const shearStep = (dir: 'x' | 'y'): Step => ({ label: dir === 'x' ? 'rcSheets.s.slabShearX' : 'rcSheets.s.slabShearY', formula: `q${dir} ≤ φVc`, value: `${fmt(shear[dir].vu)} ≤ ${fmt(shear[dir].phiVc)} kN/m`, ok: shear[dir].vu <= shear[dir].phiVc + 1e-6 });
  const steps: StepGroup[] = [
    {
      title: 'rcSheets.g.data',
      steps: [
        { label: 'rcSheets.s.panel', formula: 'ℓx × ℓy · h', value: `${fmt(d.lx)} × ${fmt(d.ly)} m · ${fmt(d.h * 100, 0)} cm` },
        sp.step ?? { label: oneWay ? 'rcSheets.s.oneWay' : 'rcSheets.s.twoWay', formula: 'ℓl/ℓs > 2', value: fmt(short > 0 ? long / short : 0) },
        ...materialSteps(t, fmt),
        { label: 'rcSheets.s.slabMin', formula: `ρ·b·h, ρ = ${fmt(set.shrinkage(t.fy) * 100, 2)} % (${ref('7.12.2.1')})`, value: `${fmt(asMin)} cm²/m` },
        { label: 'rcSheets.s.sMax', formula: oneWay ? `min(3·h; ${mm}; ${byZ ? 'Z ≤ 26 kN/mm' : '380·(280/fs) − 2.5·cc'}) (${ref('7.6.5, 10.6.4')}); min(${set.distribution}·h; ${mm}) (${ref('7.12.2.2')})` : `min(2·h; ${mm}) (${ref('13.3.2')})`, value: '' },
      ],
    },
    ...SLAB_FACES.map((f) => faceSteps(f, d, t, faces[f], a[f], fmt)),
    ...(d.q ? [{
      title: 'rcSheets.g.slabShear',
      steps: [{ label: 'rcSheets.s.vc', formula: `${set.ntc ? "φ·0.66·λs·∛ρ·√f'c·b·d ≥ φ·0.08·√f'c·b·d" : "φ·0.17·√f'c·b·d"} (${ref('11.2.1.1')}, b = 1 m)`, value: '' }, ...(sp.shear.x ? [shearStep('x')] : []), ...(sp.shear.y ? [shearStep('y')] : []), { label: 'rcSheets.s.punchingOut', value: '' }],
    }] : []),
  ];
  return {
    family: 'slab', key: d.key, name: d.name, level: d.level, h: d.h, lx: d.lx, ly: d.ly, oneWay, demand: d, faces, shear, verifications, combos,
    proposed, adopted: a, isAdopted: !!adopted, status: allOk ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
  };
};

function faceSteps(f: SlabFace, d: SlabDemand, t: Aci08Mat, r: SlabFaceResult, mesh: MeshBars, fmt: Fmt): StepGroup {
  const src = d.m[f].source;
  return {
    title: `rcSheets.face.${f}`,
    steps: [
      { label: 'rcSheets.s.muSlab', formula: 'Mu (Wood–Armer)', value: `${fmt(r.mu)} kN·m/m${src ? ` (${src.combo})` : ''}` },
      { label: 'rcSheets.s.d', formula: 'd = h − cc − db/2', value: `${fmt(r.d * 100, 1)} cm` },
      { label: 'rcSheets.s.asStrength', formula: `φMn(As) = Mu (${t.set.ref('10.2')})`, value: `${fmt(r.asStrength)} cm²/m` },
      { label: 'rcSheets.s.asReq', formula: 'max(As; As,min)', value: `${fmt(r.asReq)} cm²/m` },
      { label: 'rcSheets.s.sMax', formula: 's,max', value: `${fmt(r.sMax * 100, 0)} cm` },
      { label: 'rcSheets.s.adopted', formula: mesh.dia ? meshLabel(mesh) : '—', value: `${fmt(meshArea(mesh))} cm²/m`, ok: r.ok },
      ...(r.mu > 1e-6 ? [{ label: 'rcSheets.s.verifySlab', formula: 'φMn ≥ Mu', value: `${fmt(r.phiMn)} ≥ ${fmt(r.mu)} kN·m/m`, ok: r.phiMn >= r.mu - 1e-6 }] : []),
    ],
  };
}
