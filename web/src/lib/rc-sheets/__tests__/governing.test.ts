import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { checkName, isStrength, readChecks, readLine, readRow, shortName } from '../governing';
import { check, type CheckLine } from '../types';
import en from '../../i18n/locales/en';

const v = (name: string, ratio?: number, ok = (ratio ?? 0) <= 1): CheckLine => check(`rcSheets.v.${name}`, ok, ratio === undefined ? {} : { ratio });

/** Checks that carry a ratio in the source and compare no force with a resistance: minima, lengths, spacings, scope and service. */
const NOT_STRENGTH = `al alDia alSpacing asMax barDia capBandSpacing capPileUplift capSecondary capStmAngle capTie capTieOnPiles capTop colBarMin colCornerLargest colCrank colLap colLapFit
  colMaxPitch colMinBar colMinSide colNoLayout colOffset colPatternDowels colSize colSpacing colSpliceC colSpliceT columnInPier columnTieLimit concurrentBeamStations crack
  crackNoService crossties deflLong deflNoTable deflection deflectionDepth deflectionNoService deflectionRoofService ductility everyCombo fitBottom fitTop flange
  flangeWidth footAnchor footBand footBetweenLines footCapital footCarried footCarriedLine footCodeOut footColumnInside footColumnLift footColumnMoment footColumnShape footStrapShape footColumnTie
  footContact footDowelAnchor footDowelArea footDowelCover footGroup footGroupAnchor footMin footMinD footNeedsSoil footNoColumn footNoCompression footNoService footNoSoil
  footOut footOverlap footPier footPresumedSoil footPunchDetail footPunchSection footRigid footRigidUnknown footSpacing footSpacingTop footStrapNoPartner footStripPlaced
  footTieArm footTieLoad footTieNoPartner footTieOffset footTieStretch footTopAnchor footWinklerContact footWinklerSettle forcesMissing heldDia heldSpacing legs
  lintelMesh lineBottomRun lineEndAnchor lineFit lineHangers lineHookFit lineHooks lineInflectionLd lineIntegrity lineMinimum lineOwnCut lineSeismicBent lineSeismicBent21 lineSplices
  lineStations linkMin longList mainCover minBottom minTop noForceCombos obliqueRoll pileBarAnchor pileInput pileLayers pileLine pileLineClear pilePresumed pileSpacing
  pileStrata pileUplift punchEdgeMoment punchingAskew punchingEdge punchingIntegrity punchingLinks punchingNoDimensions punchingOpeningSide punchingNoForces punchingNotEstablished punchingRho punchingShape
  punchingUnsupported rhoBal rhoMax rhoMin ribClear ribDepth ribDepthSpan ribHeads ribMin ribSpacing ribStrips ribTopping ribToppingMesh ribWidth ribs secondOrderLimit seisBeamDims
  seisBeamHalf seisBeamHoops seisBeamQuarter seisBeamRho seisColAsh seisColDim seisColHx seisColRho seisColSo seisJointDepth sideBars skin skinNotDrawn slabDia
  slabDistribution slabMin slabSpacing slabSum slender90 slenderLimit slenderMax spanLineUnchecked stairDistribution stairMin stairSpacing stairThickness stairThicknesses
  stairTop stirrupLegs stirrupSpacing swayStable tieDia tieList tieSpacing torsionCompat torsionMin torsionMinOnly torsionNeglect transverseMin unsupported wallBase
  wallBoundaryAsh wallCurtains wallEdgeTies wallJoint wallJointRefused wallLinks wallMesh wallRhoL wallRhoT wallRhoVMax wallSeisCurtains wallSeisRho wallSpacing
  wallSpecialBoundary wallThickness wallTieFloor wallTieFloorBars wideLegs xd`.split(/\s+/);

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === '__tests__' ? [] : sources(p);
    return p.endsWith('.ts') ? [p] : [];
  });
}

/** Every check name written in the sheets' source, the variable part of a label left out. */
function namesInSource(): Set<string> {
  const out = new Set<string>();
  for (const f of sources(join(__dirname, '..'))) {
    for (const m of readFileSync(f, 'utf8').matchAll(/['"`](rcSheets\.(?:(?:ec2|ts500|is456|nbr6118)\.)?[vu]\.[^'"`]+)['"`]/g)) out.add(checkName(m[1]!).split('.')[0]!.split('${')[0]!);
  }
  return out;
}

describe('which checks are a strength', () => {
  it('every check in the source is said to be a strength or not, once', () => {
    const known = new Set(['', ...NOT_STRENGTH]);
    const unsaid = [...namesInSource()].filter((n) => !isStrength(`rcSheets.v.${n}`) && !isStrength(`rcSheets.v.${n}X`) && !known.has(n));
    expect(unsaid.sort().join(' ')).toBe('');
    expect(NOT_STRENGTH.filter((n) => isStrength(`rcSheets.v.${n}`))).toEqual([]);
  });

  it('a check reads the same under every code, and its parts by their family', () => {
    for (const l of ['rcSheets.v.shear', 'rcSheets.ts500.u.shear', 'rcSheets.nbr6118.u.shear', 'rcSheets.ec2.v.shear']) expect(isStrength(l), l).toBe(true);
    for (const l of ['rcSheets.v.flexPos.span', 'rcSheets.v.slab.topX']) expect(shortName(l)).toBe('rcSheets.gov.flexure');
    for (const l of ['rcSheets.v.slabMin.topX', 'rcSheets.v.rhoMin', 'rcSheets.v.lineEndAnchor', 'rcSheets.v.transverseMin', 'rcSheets.v.al']) { expect(isStrength(l), l).toBe(false); expect(shortName(l)).toBe(l); }
  });

  it('every short name is written', () => {
    const dict = en as Record<string, string>;
    for (const n of namesInSource()) { const k = shortName(`rcSheets.v.${n}`); if (isStrength(`rcSheets.v.${n}`)) expect(dict[k], k).toBeTruthy(); }
  });
});

describe('what a row reads', () => {
  it('the strength ratio is not the minimum steel or the hook that is always near its limit', () => {
    const r = readRow({ verifications: [v('biaxial', 0.22), v('shearX', 0.05), v('rhoMin', 0.99)] });
    expect(r.ratio).toBe(0.22);
    expect(r.governs!.check.label).toBe('rcSheets.v.biaxial');
    expect(r.detailing!.check.label).toBe('rcSheets.v.rhoMin');
  });

  it('a failing check governs over a higher strength that holds, and a failing strength over failing detailing', () => {
    const hook = v('lineEndAnchor', 1.2);
    expect(readRow({ verifications: [v('lineEnvelope', 0.9), hook] }).governs!.check).toBe(hook);
    expect(readRow({ verifications: [v('lineEnvelope', 0.9), hook] }).ratio).toBe(0.9);
    const shear = v('lineShear', 1.05);
    expect(readRow({ verifications: [hook, shear] }).governs!.check).toBe(shear);
  });

  it('every combination on a beam counts only where it fails: it repeats the minimum stirrups', () => {
    expect(readRow({ verifications: [v('shear', 0.39), v('everyCombo', 0.75)] }).ratio).toBe(0.39);
    const all = v('everyCombo', 1.3);
    const r = readRow({ verifications: [v('shear', 0.39), all] });
    expect(r.ratio).toBe(1.3);
    expect(r.governs!.check).toBe(all);
  });

  it('a check that failed without a number still governs, and a resistance of zero reads infinite', () => {
    const scope = v('forcesMissing', undefined, false);
    expect(readRow({ verifications: [scope] })).toEqual({ ratio: null, governs: { check: scope }, detailing: null });
    expect(readRow({ verifications: [v('shear', Infinity)] }).ratio).toBe(Infinity);
    expect(readRow({ verifications: [] })).toEqual({ ratio: null, governs: null, detailing: null });
  });

  it('a line reads its spans too and names the one that governs, but not where it has only one', () => {
    const line = { verifications: [v('lineEnvelope', 0.4), v('lineEndAnchor', 0.85)] };
    const a = { name: 'V1-1', verifications: [v('stirrupsVT', 0.3)] }, b = { name: 'V1-2', verifications: [v('stirrupsVT', 0.7)] };
    expect(readLine(line, [a, b])).toMatchObject({ ratio: 0.7, governs: { member: 'V1-2' } });
    expect(readLine(line, [b]).governs!.member).toBeUndefined();
    expect(readLine(line, [a]).ratio).toBe(0.4);
  });

  it('the ratio is over 1 exactly when a strength check fails by its number', () => {
    for (const x of [0, 0.5, 1, 1.0001, 3]) for (const y of [0.2, 0.999, 1.5]) {
      const r = readChecks([{ lines: [v('biaxial', x), v('shearY', y)] }]);
      expect(r.ratio).toBe(Math.max(x, y));
      expect(r.governs!.check.ok).toBe(Math.max(x, y) <= 1);
      expect(r.governs!.check.ratio).toBe(r.ratio);
    }
  });
});
