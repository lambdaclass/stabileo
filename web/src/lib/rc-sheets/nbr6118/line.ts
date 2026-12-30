import { faceLayout } from '../bars';
import { beamLine as layoutLine, type CutoffInput, type LineAdopted, type LineCode, type LineLayout } from '../beam-line';
import type { BeamContext, BeamRow } from '../beam-row';
import type { Fmt } from '../format';
import { cutoffStations, type CutoffLegality } from '../cutoff';
import { withCriterion } from '../criteria';
import { NBR_BENDS, goodBond, lapOf, lbOf, nbrMat } from './basis';
import { beamStrip, minArea } from './beam-flexure';
import { shearState, vrOf } from './beam-shear';
import { stripCapacity } from './section';
import { beamRow as nbrBeamRow } from './beam';

/** NBR 6118 stops a bar ℓb,nec past the shifted envelope (18.3.2.3.1) and sets no shear condition there; the sheets keep ACI 318-19 §9.7.3.5's as a criterion, so a bar runs on where the shear is high. */
function cutoff(input: CutoffInput): { legality: CutoffLegality; extraStirrups: null } {
  if (!input.inTensionZone) return { legality: 'notInTension', extraStirrups: null };
  const ext = Math.max(input.d, 10 * input.diameterMm / 1000);
  const adjacent = cutoffStations(input.stations, input.placedAt ?? (input.towardEnd ? input.theoretical + ext : input.theoretical - ext));
  const vd = adjacent.length ? Math.max(...adjacent.map(s => Math.abs(s.v))) : Infinity;
  if (vd <= (2 / 3) * input.vn + 1e-9) return { legality: 'lowShear', extraStirrups: null };
  if (input.continuingDoubleArea && vd <= 0.75 * input.vn + 1e-9) return { legality: 'doubleArea', extraStirrups: null };
  return { legality: 'illegal', extraStirrups: null };
}

/** A top bar in a member: good bond where 9.3.1 puts it, otherwise poor (η2 = 0.7). */
const good = (c: BeamContext, dia: number, top: boolean, h: number) => !top || goodBond(h, c.cover + c.stirrupDia / 1000 + dia / 2000);

/** The line lays bars out against the envelope, whose axial force at a station may be another combination's: it takes no benefit from compression, so each combination's own check holds. */
export const NBR6118_LINE: LineCode = {
  poorAt: (h, y) => !goodBond(h, h - y),
  development: (c, dia, top, h) => lbOf(nbrMat(c.mat), dia, good(c, dia, top, h)),
  hooked: (c, dia, top = false, h = 0) => Math.max(0.7 * lbOf(nbrMat(c.mat), dia, good(c, dia, top, h)), 10 * dia / 1000, 0.1),
  hookedPartly: (c, dia) => Math.max(0.3 * lbOf(nbrMat(c.mat), dia, true), 10 * dia / 1000, 0.1),
  alongBar: true,
  spanRow: nbrBeamRow,
  lap: (c, dia, top, h) => lapOf(nbrMat(c.mat), dia, true, good(c, dia, top, h), 0.5),
  minBottom: (c, b, d) => minArea(nbrMat(c.mat), b, d + c.cover + c.stirrupDia / 1000 + 0.008, d),
  moments: (c, qs) => { const t = nbrMat(c.mat); return qs.map((q) => stripCapacity(beamStrip(q.demand, c, q.tension, q.compression, q.sd, q.sagging).strip, t, Math.min(0, q.nc ?? 0))); },
  shear: (c, q, st) => {
    const t = nbrMat(c.mat);
    const d = q.demand.h - faceLayout(q.tension, q.demand.b, c.cover, q.sd).centroidFromFace;
    const vr = vrOf(t, shearState(t, q.demand.b, d, 0, q.nc ?? 0), st);
    return { design: vr, nominal: vr };
  },
  cutoff,
  cutExtension: (_c, dia, _top, _h, d) => d + 10 * dia / 1000,
  stirrupMax: (_c, _b, d) => Math.min(0.6 * d, 0.3),
  mandrel: (dia) => NBR_BENDS.mandrel(dia, 'longitudinal'),
  hookExtension: (dia) => NBR_BENDS.extension(dia, 90, 'longitudinal'),
  text: {
    cutoff: {
      notInTension: 'NBR 6118: M = 0',
      lowShear: withCriterion('ACI 318-19 §9.7.3.5(a)'),
      doubleArea: withCriterion('ACI 318-19 §9.7.3.5(c)'),
      extraStirrups: '—',
      illegal: '—',
    },
    clause: { envelope: '17.2.2, 18.3.2.3', minimum: '17.2.2, 17.3.5.2.1', bottomRun: '18.3.2.4', fit: '18.3.2.2', hooks: '9.4.2.3', splices: '9.5.2', shear: '17.4.2.2' },
    formula: {
      capacity: 'MRd(x) ≥ MSd(x + aℓ) ∀x',
      cut: 'aℓ = d; x(MRd,cont = MSd) + aℓ + 10·Ø ≥ c + ℓb; ℓb = (Ø/4)·(fyd/fbd) ≥ 25·Ø',
      third: 'As⁻/3 → x(M = 0) + max(d; 12·Ø; ℓn/16)',
    },
  },
};

export const beamLine = (rows: BeamRow[], c: BeamContext, a: LineAdopted | undefined, fmt: Fmt): LineLayout => layoutLine(rows, c, a, fmt, NBR6118_LINE);
