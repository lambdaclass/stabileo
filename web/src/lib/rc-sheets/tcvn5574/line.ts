import { faceLayout, groupsArea } from '../bars';
import { beamLine as layoutLine, type CutoffInput, type LineAdopted, type LineCode, type LineLayout } from '../beam-line';
import type { BeamContext, BeamRow } from '../beam-row';
import { withCriterion } from '../criteria';
import { cutoffStations, type CutoffLegality } from '../cutoff';
import type { Fmt } from '../format';
import { beamStrip } from '../nbr6118/beam-flexure';
import { stripCapacity } from '../nbr6118/section';
import { lanOf, lapOf, TCVN_BENDS, tcvnMat } from './basis';
import { beamRow } from './beam';
import { leastSteel } from './beam-flexure';
import { shearState, vrOf } from './shear';
import { momentLeft } from './torsion';

/** The code runs a bar past the envelope and sets no shear condition there; the sheets keep ACI 318-19 §9.7.3.5's as a criterion, so a bar runs on where the shear is high. */
function cutoff(input: CutoffInput): { legality: CutoffLegality; extraStirrups: null } {
  if (!input.inTensionZone) return { legality: 'notInTension', extraStirrups: null };
  const ext = Math.max(input.d, 20 * input.diameterMm / 1000);
  const adjacent = cutoffStations(input.stations, input.placedAt ?? (input.towardEnd ? input.theoretical + ext : input.theoretical - ext));
  const vd = adjacent.length ? Math.max(...adjacent.map((s) => Math.abs(s.v))) : Infinity;
  if (vd <= (2 / 3) * input.vn + 1e-9) return { legality: 'lowShear', extraStirrups: null };
  if (input.continuingDoubleArea && vd <= 0.75 * input.vn + 1e-9) return { legality: 'doubleArea', extraStirrups: null };
  return { legality: 'illegal', extraStirrups: null };
}

/** The line lays bars out against the envelope, whose axial force at a station may be another combination's: it takes no benefit from compression, so each combination's own check holds. */
export const TCVN5574_LINE: LineCode = {
  development: (c, dia) => lanOf(tcvnMat(c.mat), dia),
  hooked: (c, dia) => lanOf(tcvnMat(c.mat), dia),
  alongBar: true,
  spanRow: beamRow,
  lap: (c, dia) => lapOf(tcvnMat(c.mat), dia, true, 0.5),
  minBottom: (c, b, d) => leastSteel(tcvnMat(c.mat), b, d + c.cover + c.stirrupDia / 1000 + 0.008, d).ratio,
  moments: (c, qs) => {
    const t = tcvnMat(c.mat);
    return qs.map((q) => stripCapacity(beamStrip(q.demand, c, q.tension, q.compression, q.sd, q.sagging).strip, t, Math.min(0, q.nc ?? 0))
      * (q.torque ? momentLeft(t, q.demand.b, q.demand.h, groupsArea(q.tension), q.torque.td, q.torque.stirrups) : 1));
  },
  shear: (c, q, st) => {
    const t = tcvnMat(c.mat);
    const d = q.demand.h - faceLayout(q.tension, q.demand.b, c.cover, q.sd).centroidFromFace;
    const vr = vrOf(t, q.demand.b, shearState(t, q.demand.b, q.demand.h, d, 0, Math.min(0, q.nc ?? 0)), st);
    return { design: vr, nominal: vr };
  },
  cutoff,
  cutExtension: (_c, dia, _top, _h, d) => d + 20 * dia / 1000,
  stirrupMax: (_c: BeamContext, _b: number, d: number) => Math.min(0.5 * d, 0.3),
  mandrel: (dia) => TCVN_BENDS.mandrel(dia, 'longitudinal'),
  hookExtension: (dia) => TCVN_BENDS.extension(dia, 90, 'longitudinal'),
  text: {
    cutoff: { notInTension: 'TCVN 5574: M = 0', lowShear: withCriterion('ACI 318-19 §9.7.3.5(a)'), doubleArea: withCriterion('ACI 318-19 §9.7.3.5(c)'), extraStirrups: '—', illegal: '—' },
    clause: { envelope: '8.1.2, 10.3.5', minimum: '10.3.3', bottomRun: '10.3.3', fit: '10.3.2', hooks: '10.3.5', splices: '10.3.6', shear: '8.1.3' },
    formula: {
      capacity: 'Mult(x) ≥ M(x) ∀x',
      cut: 'x(Mult,cont = M) + h0 + 20·Ø ≥ c + Lan; Lan = Rs·As/(Rbond·us) ≥ 15·Ø',
      third: 'As⁻/3 → x(M = 0) + max(h0; 12·Ø; ℓn/16)',
    },
  },
};

export const beamLine = (rows: BeamRow[], c: BeamContext, a: LineAdopted | undefined, fmt: Fmt): LineLayout => layoutLine(rows, c, a, fmt, TCVN5574_LINE);
