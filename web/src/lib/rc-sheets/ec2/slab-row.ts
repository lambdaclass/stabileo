import { planSymbol } from '../../axes/plan-names';
import { meshArea, meshLabel, proposeMesh } from '../bars';
import type { Fmt } from '../format';
import { SLAB_FACES, slabSpan, withBase, type SlabContext, type SlabDemand, type SlabFace, type SlabFaceResult, type SlabRow } from '../slab-row';
import { check, ratioOf, type CheckLine, type ComboTable, type MeshBars, type SlabAdopted, type Step, type StepGroup, isGenerous } from '../types';
import { flexuralSteel, matOf, minSteel, momentCapacity, shearCapacity, xuLimit, type Ec2Set, type Mat } from './basis';
import { ruleTexts, slabSpacing } from './rules';
import { creepOf } from './shrinkage-deflection';
import { sustainedFaceMoment, sustainedServiceMoment } from './beam-checks';
import { CRACK_LIMIT, crackWidth, crackWidthSteps, thickestOfLeast, type CrackWidth } from './crack-width';
import type { DeflectionSettings, Serviceable } from '../deflection';

const MAX_ITERATIONS = 10;

interface FaceEval extends SlabFaceResult { xd: number; ductile: boolean; principal: boolean; crack: { sigma: number; read: CrackWidth | null; c: number; ok: boolean; noService: boolean } | null }

function stripCapacity(as: number, h: number, d: number, m: Mat): { mrd: number; xd: number } {
  if (!(as > 0)) return { mrd: 0, xd: 0 };
  const r = momentCapacity(0, { b: 1, h }, [{ y: d, area: as * 1e-4 }], m);
  return r ? { mrd: r.mrd, xd: r.x / d } : { mrd: 0, xd: 0 };
}

export function makeSlabRow(set: Ec2Set) {
  return function slabRow(d: SlabDemand, c: SlabContext, adopted: SlabAdopted | undefined, fmt: Fmt): SlabRow {
    const p = set.p, m = matOf(c.mat.fc, c.mat.fy, p);
    const short = Math.min(d.lx, d.ly), long = Math.max(d.lx, d.ly);
    const sp = slabSpan(d, c, fmt), oneWay = sp.oneWay;
    const mainIsX = sp.mainIsX;
    const principalOf = (f: SlabFace) => !oneWay || f.endsWith('X') === mainIsX;
    const crackChecked = d.h > 0.2 + 1e-9;
    const xl = xuLimit(m.fck, p);
    const own = d as SlabDemand & Serviceable;
    const given = (c as SlabContext & { deflection?: DeflectionSettings }).deflection;
    const sv = sustainedServiceMoment(own, given), creep = creepOf(given, m.fck, 'slab', { b: 1, h: d.h });
    const stripOnly = !!own.service && [own.service, ...(own.service.alternatives ?? [])].every((x) => x.strip?.reference === 'root' && !x.invalidFields);
    const serviceAt = (f: SlabFace) => sustainedFaceMoment(own, given, f) ?? (stripOnly && own.service!.strip!.face === f ? sv.ms : null);

    const faceOf = (f: SlabFace, a: SlabAdopted, guess: number): FaceEval => {
      const side = f.startsWith('bottom') ? 'bottom' : 'top';
      const outerDia = a[`${side}X` as SlabFace].dia || (a === zero || f.endsWith('X') ? guess : 0), innerDia = a[`${side}Y` as SlabFace].dia || guess;
      const depth = d.h - c.cover - (f.endsWith('X') ? outerDia / 2000 : outerDia / 1000 + innerDia / 2000);
      const mu = Math.max(0, d.m[f].value);
      const asStrength = mu > 1e-6 ? flexuralSteel(mu, 0, { b: 1, h: d.h }, depth, c.cover, m, p).as * 1e4 : 0;
      const principal = principalOf(f);
      const needsSteel = f.startsWith('bottom') || mu > 1e-6;
      const asMin = needsSteel && principal ? minSteel(m, p, 1, depth, d.h) * 1e4 : 0;
      const other = SLAB_FACES.find((g) => g !== f && g.startsWith(side))!;
      const secondaryMin = !principal && needsSteel ? 0.2 * meshArea(a[other]) : 0;
      const asReq = Math.max(asStrength, asMin, secondaryMin);
      const sMax = slabSpacing(d.h, principal, mu > 1e-6, set);
      const mesh = a[f], as = meshArea(mesh);
      const cap = stripCapacity(as, d.h, depth, m);
      const ductile = !(mu > 1e-6) || cap.xd <= xl + 1e-9;
      const spacingOk = mesh.dia === 0 || mesh.spacing <= sMax + 1e-6;
      const ms = serviceAt(f);
      const crack = crackChecked && mu > 1e-6 && as > 0 ? (() => {
        const cov = c.cover * 1000 + (f.endsWith('X') ? 0 : outerDia);
        if (ms === null) return { sigma: 0, read: null, c: cov, ok: false, noService: true };
        const read = crackWidth({ b: 1, h: d.h, d: depth, as: as * 1e-4, dia: mesh.dia, c: cov, s: mesh.spacing * 1000, ms, creep }, m);
        return { sigma: read.sigma, read, c: cov, ok: read.wk <= CRACK_LIMIT + 1e-6, noService: false };
      })() : null;
      const ok = as >= asReq - 1e-6 && cap.mrd >= mu - 1e-6 && spacingOk && ductile && (!crack || crack.ok || crack.noService) && as <= p.beamMaxRatio * d.h * 1e4 + 1e-6;
      return { mu, d: depth, asStrength, asMin: Math.max(asMin, secondaryMin), asReq, sMax, phiMn: cap.mrd, ok, xd: cap.xd, ductile, principal, crack };
    };

    const guess = c.diameters.includes(10) ? 10 : c.diameters.find((x) => x >= 8) ?? 10;
    const empty: MeshBars = { dia: 0, spacing: 0 };
    const zero: SlabAdopted = { bottomX: empty, bottomY: empty, topX: empty, topY: empty };
    const pre = Object.fromEntries(SLAB_FACES.map((f) => [f, faceOf(f, zero, guess)])) as Record<SlabFace, FaceEval>;
    let proposed: SlabAdopted = Object.fromEntries(SLAB_FACES.map((f) => [f, pre[f].asReq > 0 ? proposeMesh(pre[f].asReq, pre[f].sMax, c.diameters) : empty])) as unknown as SlabAdopted;
    const evalAll = (a: SlabAdopted) => Object.fromEntries(SLAB_FACES.map((f) => [f, faceOf(f, a, guess)])) as Record<SlabFace, FaceEval>;
    const crackedMesh = (f: SlabFace, a: SlabAdopted, area: number, sMax: number): MeshBars | null => {
      for (const more of [1, 1.1, 1.2, 1.35, 1.5, 1.75, 2, 2.5]) {
        const fit = c.diameters.map((dia) => proposeMesh(area * more, sMax, [dia]))
          .filter((mesh) => mesh.spacing >= 0.1 - 1e-9 && faceOf(f, { ...a, [f]: mesh }, guess).ok);
        if (fit.length) return thickestOfLeast(fit, meshArea, (x) => x.dia);
      }
      return null;
    };
    let ev = evalAll(proposed), iterations = 0;
    while (SLAB_FACES.some((f) => !ev[f].ok) && iterations < MAX_ITERATIONS) {
      iterations++;
      const next = { ...proposed };
      for (const f of SLAB_FACES) {
        if (ev[f].ok) continue;
        const target = Math.max(ev[f].asReq, meshArea(proposed[f]) * (ev[f].phiMn > 0 && ev[f].mu > ev[f].phiMn ? ev[f].mu / ev[f].phiMn : 1) + 0.01);
        const wide = !!ev[f].crack && !ev[f].crack.ok && !ev[f].crack.noService;
        next[f] = (wide && crackedMesh(f, proposed, target, ev[f].sMax)) || proposeMesh(target, Math.max(0.05, ev[f].sMax), c.diameters);
      }
      proposed = next;
      ev = evalAll(proposed);
    }
    if (c.base) { proposed = withBase(proposed, c.base); ev = evalAll(proposed); }
    const a = adopted ?? proposed;
    const faces = adopted ? evalAll(a) : ev;

    const shearOf = (dir: 'X' | 'Y') => {
      const sides: SlabFace[] = [`bottom${dir}`, ...(meshArea(a[`top${dir}`]) > 0 ? [`top${dir}` as SlabFace] : [])];
      return Math.min(...sides.map((g) => shearCapacity(1, faces[g].d, meshArea(a[g]) * 1e-4, 0, m, p, 0).vrdc));
    };
    const shear = { x: { vu: d.q?.x.value ?? 0, phiVc: shearOf('X') }, y: { vu: d.q?.y.value ?? 0, phiVc: shearOf('Y') } };
    const asMax = p.beamMaxRatio * d.h * 1e4;
    const cracks = SLAB_FACES.flatMap((f) => faces[f].crack ?? []);
    const widest = Math.max(0, ...SLAB_FACES.map((f) => faces[f].crack?.read?.wk ?? 0));
    const verifications: CheckLine[] = [
      ...SLAB_FACES.filter((f) => faces[f].mu > 1e-6).map((f) => check(`rcSheets.v.slab.${f}`, faces[f].phiMn >= faces[f].mu - 1e-6, { clause: '6.1, 3.1.7(3)', demand: `${fmt(faces[f].mu)} kN·m/m`, capacity: `${fmt(faces[f].phiMn)} kN·m/m`, ratio: ratioOf(faces[f].mu, faces[f].phiMn) })),
      ...SLAB_FACES.filter((f) => faces[f].mu > 1e-6 && !faces[f].ductile).map((f) => check('rcSheets.ec2.v.xd', false, { clause: '5.5(4)', demand: `x/d = ${fmt(faces[f].xd, 3)}`, capacity: `≤ ${fmt(xl, 2)}` })),
      ...SLAB_FACES.filter((f) => faces[f].asReq > 0).map((f) => check(`rcSheets.v.slabMin.${f}`, meshArea(a[f]) >= faces[f].asReq - 1e-6, { clause: faces[f].principal ? '9.3.1.1(1)' : '9.3.1.1(1), 9.3.1.1(2)', demand: `${fmt(faces[f].asReq)} cm²/m`, capacity: `${fmt(meshArea(a[f]))} cm²/m`, ratio: ratioOf(faces[f].asReq, meshArea(a[f])) })),
      check('rcSheets.ec2.v.asMax', SLAB_FACES.every((f) => meshArea(a[f]) <= asMax + 1e-6), { clause: '9.3.1.1(1), 9.2.1.1(3)', demand: `${fmt(Math.max(...SLAB_FACES.map((f) => meshArea(a[f]))))} cm²/m`, capacity: `≤ ${fmt(asMax)} cm²/m` }),
      check('rcSheets.v.slabSpacing', SLAB_FACES.every((f) => a[f].dia === 0 || a[f].spacing <= faces[f].sMax + 1e-6), { clause: '9.3.1.1(3)', capacity: `≤ ${fmt(Math.min(...SLAB_FACES.map((f) => faces[f].sMax)) * 100, 0)} cm` }),
      ...(crackChecked && (cracks.length === 0 || cracks.some((k) => !k.noService)) ? [check('rcSheets.ec2.v.crack', !(widest > CRACK_LIMIT + 1e-6), { clause: '7.3.4, 7.3.1(5)', ...(widest > 0 && { demand: `wk = ${fmt(widest, 2)} mm`, capacity: `≤ ${fmt(CRACK_LIMIT, 1)} mm`, ratio: ratioOf(widest, CRACK_LIMIT) }) })] : []),
      ...(cracks.some((k) => k.noService) ? [check('rcSheets.ec2.v.crackNoService', false, { clause: '7.3.4' })] : []),
      ...(d.q ? [
        ...(sp.shear.x ? [check('rcSheets.v.slabShearX', shear.x.vu <= shear.x.phiVc + 1e-6, { clause: '6.2.2(1)', demand: `${fmt(shear.x.vu)} kN/m`, capacity: `${fmt(shear.x.phiVc)} kN/m`, ratio: ratioOf(shear.x.vu, shear.x.phiVc) })] : []),
        ...(sp.shear.y ? [check('rcSheets.v.slabShearY', shear.y.vu <= shear.y.phiVc + 1e-6, { clause: '6.2.2(1)', demand: `${fmt(shear.y.vu)} kN/m`, capacity: `${fmt(shear.y.phiVc)} kN/m`, ratio: ratioOf(shear.y.vu, shear.y.phiVc) })] : []),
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
          sp.step ?? { label: oneWay ? 'rcSheets.s.oneWay' : 'rcSheets.s.twoWay', formula: 'Lmax/Lmin > 2', value: fmt(short > 0 ? long / short : 0) },
          { label: 'rcSheets.s.materials', formula: 'fck · fyk → fcd · fyd', value: `${fmt(m.fck, 0)} · ${fmt(m.fyk, 0)} → ${fmt(m.fcd)} · ${fmt(m.fyd)} MPa` },
          { label: 'rcSheets.ec2.s.slabMin', formula: `${ruleTexts(set).slabMin} (9.3.1.1(1), 9.2.1.1(1)); As,2 ≥ 0.2·As,1 (9.3.1.1(2))`, value: '' },
          { label: 'rcSheets.ec2.s.slabSpacing', formula: `${ruleTexts(set).slabSpacing} (9.3.1.1(3))`, value: '' },
          crackChecked ? { label: 'rcSheets.ec2.s.crackSlab', formula: 'σs = Ms/(As·(d − x/3)), αe = Es·(1 + φ)/Ecm; wk = sr,max·(εsm − εcm) ≤ 0.3 mm (7.3.4)', value: '' } : { label: 'rcSheets.ec2.s.crackThin', formula: 'h ≤ 200 mm; 9.3 (7.3.3(1))', value: '' },
        ],
      },
      ...SLAB_FACES.map((f) => faceSteps(f, d, faces[f], a[f], xl, fmt)),
      ...(d.q ? [{
        title: 'rcSheets.g.slabShear',
        steps: [
          ...(sp.shear.x ? [{ label: 'rcSheets.s.slabShearX', formula: 'vEd ≤ VRd,c, bw = 1 m (6.2.2(1))', value: `${fmt(shear.x.vu)} ≤ ${fmt(shear.x.phiVc)} kN/m`, ok: shear.x.vu <= shear.x.phiVc + 1e-6 }] : []),
          ...(sp.shear.y ? [{ label: 'rcSheets.s.slabShearY', formula: 'vEd ≤ VRd,c, bw = 1 m (6.2.2(1))', value: `${fmt(shear.y.vu)} ≤ ${fmt(shear.y.phiVc)} kN/m`, ok: shear.y.vu <= shear.y.phiVc + 1e-6 }] : []),
          { label: 'rcSheets.s.punchingOut', value: '' },
        ],
      }] : []),
      { title: 'rcSheets.g.proposal', steps: [adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'As → MRd ≥ MEd; s ≤ s,max; wk ≤ 0.3 mm', value: String(iterations) }] },
    ];

    return {
      family: 'slab', key: d.key, name: d.name, level: d.level, h: d.h, lx: d.lx, ly: d.ly, oneWay, demand: d, faces, shear, verifications, combos,
      proposed, adopted: a, isAdopted: !!adopted, status: allOk ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
    };
  };
}

function faceSteps(f: SlabFace, d: SlabDemand, r: FaceEval, mesh: MeshBars, xl: number, fmt: Fmt): StepGroup {
  const src = d.m[f].source;
  const steps: Step[] = [
    { label: 'rcSheets.s.muSlab', formula: 'MEd (Wood–Armer)', value: `${fmt(r.mu)} kN·m/m${src ? ` (${src.combo})` : ''}` },
    { label: 'rcSheets.s.d', formula: 'd = h − c − Ø/2', value: `${fmt(r.d * 100, 1)} cm` },
    { label: 'rcSheets.s.asStrength', formula: 'η·fcd·λx·(d − λx/2) = MEd; As = η·fcd·λx/fyd', value: `${fmt(r.asStrength)} cm²/m` },
    { label: 'rcSheets.s.asReq', formula: r.principal ? 'max(As; As,min)' : 'max(As; As,min; 0.2·As,principal)', value: `${fmt(r.asReq)} cm²/m` },
    { label: r.principal ? 'rcSheets.ec2.s.sMaxMain' : 'rcSheets.ec2.s.sMaxSecondary', formula: r.principal ? 's1 (9.3.1.1(3))' : 's2 (9.3.1.1(3))', value: `${fmt(r.sMax * 100, 0)} cm` },
    { label: 'rcSheets.s.adopted', formula: mesh.dia ? meshLabel(mesh) : '—', value: `${fmt(meshArea(mesh))} cm²/m`, ok: r.ok },
    ...(r.mu > 1e-6 ? [{ label: 'rcSheets.s.verifySlab', formula: `MRd ≥ MEd; x/d = ${fmt(r.xd, 3)} ≤ ${fmt(xl, 2)}`, value: `${fmt(r.phiMn)} ≥ ${fmt(r.mu)} kN·m/m`, ok: r.phiMn >= r.mu - 1e-6 && r.ductile }] : []),
    ...(r.crack?.noService ? [{ label: 'rcSheets.ec2.s.crackNoService', value: '—', ok: false }] : r.crack?.read ? [{ label: 'rcSheets.ec2.s.crackStress', formula: 'σs = Ms/(As·(d − x/3))', value: `${fmt(r.crack.read.sigma, 0)} MPa` }, ...crackWidthSteps(r.crack.read, { c: r.crack.c, dia: mesh.dia, s: mesh.spacing * 1000 }, fmt)] : []),
  ];
  return { title: `rcSheets.face.${f}`, steps };
}
