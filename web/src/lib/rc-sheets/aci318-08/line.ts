import { ACI_BENDS, faceLayout } from '../bars';
import { beamLine as layoutLine, coveredHook, type LineAdopted, type LineCode, type LineLayout } from '../beam-line';
import type { BeamContext, BeamRow } from '../beam-row';
import { evaluateCutoff } from '../cutoff';
import type { Fmt } from '../format';
import { aci08Mat, castOver300, ldOf, ldhOf, minBeamSteel, tensionLapOf, type Aci08Set } from './basis';
import { beamStrip, minArea } from './beam-flexure';
import { allowedBars, beamRowFor } from './beam';
import { phiVnOf, shearState } from './beam-shear';
import { stripCapacity } from './section';
import { beamChapter21, endRoom, faceStrengths, jointDiameters } from '../e060-seismic/beam';
import { DEFAULT_E060_SYSTEM, FRAME_RULES, frameOf, lapHoopSpacing } from '../e060-seismic/rules';

const systemOf = (c: BeamContext) => c.seismic?.e060 ?? DEFAULT_E060_SYSTEM, ruleOf = (c: BeamContext) => FRAME_RULES[frameOf(systemOf(c))];

/** The line lays bars out against the envelope, whose axial force at a station may be another combination's: it takes no benefit from compression, so each combination's own check holds. */
export function lineCodeOf(set: Aci08Set): LineCode {
  const { ref } = set, mat = (c: BeamContext) => aci08Mat(c.mat, set);
  const ld = (c: BeamContext, dia: number, top: boolean, h: number) => ldOf(mat(c), dia, top && castOver300(h, c.cover + c.stirrupDia / 1000, dia), c.cover * 1000 + c.stirrupDia >= dia);
  return {
    memberSurplus: true,
    ...(set.id === 'e060' ? { seismic: {
      faces: (d, c, sd, start, span, end) => faceStrengths(d, c, set, { start, span, end }, sd, ruleOf(c).faceShare),
      hoops: (d, c, a, at, fmt) => beamChapter21(set, systemOf(c), d, c, a, at, fmt),
      first: (c) => ruleOf(c).beam.firstHoop,
      share: (c) => ({ value: ruleOf(c).faceShare, label: frameOf(systemOf(c)) === 'special' ? 'rcSheets.v.seisBeamHalf' : 'rcSheets.e060.v.beamThird', clause: ruleOf(c).beam.faces }),
      lapHoops: (c, d) => lapHoopSpacing(frameOf(systemOf(c)), d),
    } } : {}),
    development: ld,
    hooked: (c, dia) => ldhOf(mat(c), dia),
    flatHooked: (c, hook) => ldhOf(mat(c), hook.dia, coveredHook(hook)),
    lap: (c, dia, top, h, spliceClass) => tensionLapOf(ld(c, dia, top, h), spliceClass),
    minBottom: (c, b, d, face) => (set.minSteel.cracking && face ? minArea(mat(c), face.demand, d, face.sagging ? 'pos' : 'neg') : minBeamSteel(mat(c), b, d)),
    moments: (c, qs) => { const t = mat(c); return qs.map((q) => stripCapacity(beamStrip(q.demand, c, q.tension, q.compression, q.sd, q.sagging).strip, t, Math.min(0, q.nc ?? 0))); },
    shear: (c, q, st) => {
      const t = mat(c), { b, h } = q.demand, d = h - faceLayout(q.tension, b, c.cover, q.sd).centroidFromFace;
      const design = phiVnOf(t, shearState(t, b, d, 0, Math.min(0, q.nc ?? 0), b * h), st);
      return { design, nominal: design / set.phiShear };
    },
    cutoff: (input) => {
      const r = evaluateCutoff({ ...input, fy: Math.min(input.fy, 420), edition: '2025' });
      return (r.legality === 'extraStirrups' && !set.cutWithStirrups) || (r.legality === 'doubleArea' && set.ntc) ? { legality: 'illegal' } : r;
    },
    spanRow: beamRowFor(set),
    mandrel: (dia) => ACI_BENDS.mandrel(dia, 'longitudinal'),
    straightAtSupport: { factor: 1.3, into: 0.15 },
    hook180Extension: (dia) => Math.max(4 * dia / 1000, 0.065),
    stirrupMax: (_c, _b, d) => Math.min(d / 2, 0.6),
    text: {
      cutoff: {
        notInTension: `${ref('12.10.5')}: M = 0`, lowShear: `${ref('12.10.5.1')}: Vu ≤ ⅔·φVn`, doubleArea: `${ref('12.10.5.3')}: As,cont ≥ 2·As,req; Vu ≤ ¾·φVn`,
        extraStirrups: set.cutWithStirrups ? `${ref('12.10.5.2')}: s ≤ d/8; Av/s ≥ 0.41·bw/fyt` : '—', illegal: '—',
      },
      clause: {
        envelope: ref('12.10, 10.2'), minimum: ref('10.5.1, 10.5.3'), bottomRun: ref('12.11.1'), fit: ref('7.6.1'), hooks: ref('12.5'), splices: ref('12.15'),
        shear: ref('11.1, 11.4.5'), seismicBent: '21.4.4, 21.5.3', integrity: ref('7.13.2.2'), inflection: ref('12.11.3'), straightEnd: ref('12.11.3'), hook180: ref('7.1.1'),
      },
      formula: {
        capacity: 'φMn(x) ≥ Mu(x) ∀x',
        cut: `${ref('12.10.3, 12.10.4')}: x(φMn,cont = Mu) + max(d; 12·db) ≥ c + ℓd`,
        third: `${ref('12.12.3')}: As⁻/3 → x(M = 0) + max(d; 12·db; ℓn/16)`,
      },
    },
  };
}

export const lineFor = (set: Aci08Set) => {
  const code = lineCodeOf(set), chapter21: LineCode = { ...code, memberSurplus: undefined };
  return (given: BeamRow[], c: BeamContext, a: LineAdopted | undefined, fmt: Fmt): LineLayout => {
    if (set.id !== 'e060' || !c.seismic?.e060) return layoutLine(given, allowedBars(c, set), a, fmt, code);
    const demands = given.map((r) => r.demand), diameters = jointDiameters(c.diameters, c.seismic.e060, demands);
    const lay = (list: readonly number[], from: BeamRow[]) => {
      const hoop = Math.max(...from.map((r) => r.proposed.stirrups.dia));
      const rows = from.map((r) => (r.proposed.stirrups.dia < hoop ? { ...r, proposed: { ...r.proposed, stirrups: { ...r.proposed.stirrups, dia: hoop } } } : r));
      return layoutLine(rows, { ...c, diameters: list }, a, fmt, chapter21);
    };
    const room = endRoom(demands, c.cover, Math.max(...given.map((r) => r.proposed.stirrups.dia))), anchored = a ? [] : diameters.filter((x) => code.hooked(c, x) <= room + 1e-9);
    if (!anchored.length || anchored.length === diameters.length) return lay(diameters, given);
    const holds = (l: LineLayout) => l.verifications.every((v) => v.ok);
    const first = lay(anchored, given.map((r) => ({ ...r, proposed: beamRowFor(set)(r.demand, { ...c, diameters: anchored }, undefined, fmt).proposed })));
    if (holds(first)) return first;
    const all = lay(diameters, given);
    return holds(all) ? all : first;
  };
};
