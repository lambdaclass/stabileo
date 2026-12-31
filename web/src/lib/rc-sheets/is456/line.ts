import { faceLayout, groupsArea } from '../bars';
import { beamLine as layoutLine, type CutoffInput, type LineAdopted, type LineCode, type LineLayout } from '../beam-line';
import type { BeamContext, BeamRow } from '../beam-row';
import type { Fmt } from '../format';
import { cutoffStations, type CutoffLegality } from '../cutoff';
import { IS456_BENDS, is456Mat, lapOf, ldOf, rhoMinBeam } from './basis';
import { beamStrip } from './beam-flexure';
import { shearState, vrOf } from './beam-shear';
import { stripCapacity } from './section';
import { beamRow as is456BeamRow } from './beam';

/** 26.2.3.2: a bar stopped in a tension zone where the shear there is at most ⅔ of what the section takes, or where bars of 36 mm or less continue with twice the area flexure needs and the shear is at most ¾; the extra-stirrup alternative (b) is not taken, so the bar runs on. */
function cutoff(input: CutoffInput): { legality: CutoffLegality; extraStirrups: null } {
  if (!input.inTensionZone) return { legality: 'notInTension', extraStirrups: null };
  const ext = Math.max(input.d, 12 * input.diameterMm / 1000);
  const adjacent = cutoffStations(input.stations, input.placedAt ?? (input.towardEnd ? input.theoretical + ext : input.theoretical - ext));
  const vu = adjacent.length ? Math.max(...adjacent.map(s => Math.abs(s.v))) : Infinity;
  if (vu <= (2 / 3) * input.vn + 1e-9) return { legality: 'lowShear', extraStirrups: null };
  if (input.continuingDoubleArea && input.diameterMm <= 36 && vu <= 0.75 * input.vn + 1e-9) return { legality: 'doubleArea', extraStirrups: null };
  return { legality: 'illegal', extraStirrups: null };
}

/** The line lays bars out against the envelope, whose axial force at a station may be another combination's: it takes no benefit from compression, so each combination's own check holds. */
export const IS456_LINE: LineCode = {
  readsPlaced: true,
  development: (c, dia) => ldOf(is456Mat(c.mat), dia),
  hooked: (c, dia) => ldOf(is456Mat(c.mat), dia),
  hookedPartly: (_c, dia) => (12 * dia) / 1000,
  alongBar: true,
  spanRow: is456BeamRow,
  lap: (c, dia, top) => lapOf(is456Mat(c.mat), dia, true, { top, cover: c.cover }),
  minBottom: (c, b, d) => rhoMinBeam(is456Mat(c.mat)) * b * d * 1e4,
  moments: (c, qs) => { const t = is456Mat(c.mat); return qs.map((q) => stripCapacity(beamStrip(q.demand, c, q.tension, q.compression, q.sd, q.sagging).strip, t, Math.min(0, q.nc ?? 0))); },
  shear: (c, q, st) => {
    const t = is456Mat(c.mat);
    const d = q.demand.h - faceLayout(q.tension, q.demand.b, c.cover, q.sd).centroidFromFace;
    const pt = 100 * groupsArea(q.tension) * 1e-4 / (q.demand.b * Math.max(d, 1e-3));
    const vr = vrOf(t, shearState(t, q.demand.b, q.demand.h, d, 0, q.nc ?? 0, pt), st);
    return { design: vr, nominal: vr };
  },
  cutoff,
  stirrupMax: (_c, _b, d) => Math.min(0.75 * d, 0.3),
  mandrel: (dia) => IS456_BENDS.mandrel(dia, 'longitudinal'),
  hookExtension: (dia) => IS456_BENDS.extension(dia, 90, 'longitudinal'),
  text: {
    cutoff: {
      notInTension: 'IS 456: M = 0',
      lowShear: 'IS 456 26.2.3.2(a): V ≤ ⅔·Vu,r',
      doubleArea: 'IS 456 26.2.3.2(c): As,cont ≥ 2·As,req; V ≤ ¾·Vu,r',
      extraStirrups: '—',
      illegal: '—',
    },
    clause: { envelope: '38.1, 26.5.1.1', bottomRun: '26.2.3.3', fit: '26.3.2', hooks: '26.2.2.1', splices: '26.2.5.1', shear: '40.4' },
    formula: {
      capacity: 'Mu,r(x) ≥ Mu(x) ∀x',
      cut: 'x(Mu,r,cont = Mu) + max(d; 12·Ø) ≥ c + Ld; Ld = Ø·0.87·fy/(4·τbd)',
      third: 'As⁻/3 → x(M = 0) + max(d; 12·Ø; ℓn/16)',
    },
  },
};

export const beamLine = (rows: BeamRow[], c: BeamContext, a: LineAdopted | undefined, fmt: Fmt): LineLayout => layoutLine(rows, c, a, fmt, IS456_LINE);
