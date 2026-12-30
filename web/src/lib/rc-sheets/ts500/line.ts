import { faceLayout, minClearSpacing } from '../bars';
import { beamLine as layoutLine, type BarLayer, type CutoffInput, type LineAdopted, type LineCode, type LineLayout } from '../beam-line';
import type { BeamContext, BeamRow } from '../beam-row';
import type { Fmt } from '../format';
import { cutoffStations, type CutoffLegality } from '../cutoff';
import { withCriterion } from '../criteria';
import { hook180Tail, lapOf, lbkOf, lbOf, rhoMinBeam, tightBond, TS500_BENDS, ts500Mat, type Bond } from './basis';
import { beamStrip } from './beam-flexure';
import { shearState, vrOf } from './beam-shear';
import { stripCapacity } from './section';
import { beamRow as ts500BeamRow } from './beam';
import { endZoneOf, withBeamBars } from './beam-detail';

/** 7.3: a bar runs past the point it is no longer needed at by the effective depth and 20Ø. */
const cutExtension = (dia: number, d: number): number => Math.max(d, (20 * dia) / 1000);

/** A bar stopped in a tension zone, by ACI 318-19 §9.7.3.5, TS 500 asking nothing of the shear there: Vd ≤ ⅔·Vr, or the continuing bars with twice the area needed and Vd ≤ ¾·Vr; the extra-stirrup alternative is not taken, so the bar runs on. */
function cutoff(input: CutoffInput): { legality: CutoffLegality; extraStirrups: null } {
  if (!input.inTensionZone) return { legality: 'notInTension', extraStirrups: null };
  const ext = cutExtension(input.diameterMm, input.d);
  const adjacent = cutoffStations(input.stations, input.placedAt ?? (input.towardEnd ? input.theoretical + ext : input.theoretical - ext));
  const vd = adjacent.length ? Math.max(...adjacent.map(s => Math.abs(s.v))) : Infinity;
  if (vd <= (2 / 3) * input.vn + 1e-9) return { legality: 'lowShear', extraStirrups: null };
  if (input.continuingDoubleArea && vd <= 0.75 * input.vn + 1e-9) return { legality: 'doubleArea', extraStirrups: null };
  return { legality: 'illegal', extraStirrups: null };
}

const bondOf = (c: BeamContext, dia: number, top: boolean, layer?: BarLayer): Bond => {
  const cover = c.cover + c.stirrupDia / 1000, phi = dia / 1000;
  const inside = layer ? layer.width - 2 * cover : Infinity, clear = minClearSpacing(dia);
  const row = Math.min(layer?.count ?? 1, Math.max(2, Math.floor((inside + clear) / (phi + clear) + 1e-9)));
  const pitch = layer?.pitch ?? (row > 1 ? (inside - phi) / (row - 1) : Infinity);
  return { top, tight: tightBond(dia, pitch - phi, cover) };
};

export const TS500_LINE: LineCode = {
  poorAt: (h, y) => y > h / 2 + 1e-9 && h - y < 0.3 - 1e-9,
  development: (c, dia, top, _h, layer) => lbOf(ts500Mat(c.mat), dia, bondOf(c, dia, top, layer)),
  hooked: (c, dia, top = false) => lbkOf(ts500Mat(c.mat), dia, { top }),
  hookedPartly: (c, dia) => 0.75 * Math.max(lbOf(ts500Mat(c.mat), dia) / 2, (20 * dia) / 1000),
  alongFallback: { clause: withCriterion('9.1.2a') },
  spanRow: ts500BeamRow,
  lap: (c, dia, top, _h, _class, layer) => lapOf(ts500Mat(c.mat), dia, bondOf(c, dia, top, layer)),
  lapHoops: (h, length) => Math.min(h / 4, 0.2, length / 5),
  cutExtension: (_c, dia, _top, _h, d) => cutExtension(dia, d),
  endZone: endZoneOf,
  minBottom: (c, b, d) => rhoMinBeam(ts500Mat(c.mat)) * b * d * 1e4,
  moments: (c, qs) => { const t = ts500Mat(c.mat); return qs.map((q) => stripCapacity(beamStrip(q.demand, c, q.tension, q.compression, q.sd, q.sagging).strip, t, q.nc ?? 0)); },
  shear: (c, q, st) => {
    const t = ts500Mat(c.mat);
    const d = q.demand.h - faceLayout(q.tension, q.demand.b, c.cover, q.sd).centroidFromFace;
    const vr = vrOf(t, shearState(t, q.demand.b, q.demand.h, d, 0, q.nc ?? 0), st);
    return { design: vr, nominal: vr };
  },
  cutoff,
  stirrupMax: (_c, _b, d) => Math.min(d / 2, 0.6),
  mandrel: (dia) => TS500_BENDS.mandrel(dia, 'longitudinal'),
  hookExtension: (dia) => TS500_BENDS.extension(dia, 90, 'longitudinal'),
  hook180Extension: hook180Tail,
  text: {
    cutoff: {
      notInTension: '7.3: M = 0',
      lowShear: withCriterion('ACI 318-19 §9.7.3.5: Vd ≤ ⅔·Vr'),
      doubleArea: withCriterion('ACI 318-19 §9.7.3.5: As,cont ≥ 2·As,req; Vd ≤ ¾·Vr'),
      extraStirrups: '—',
      illegal: '—',
    },
    clause: { envelope: '7.1, 7.3', bottomRun: '7.3', fit: '7.3, 9.5.2', hooks: '9.1.2b, 9.3.1', splices: '9.2.5', shear: '8.1', hook180: '9.3.1' },
    formula: {
      capacity: 'Mr(x) ≥ Md(x) ∀x',
      cut: '7.3, 9.1.2a: x(Mr,cont = Md) + max(d; 20·Ø) ≥ c + lb; lb = max(0.12·(fyd/fctd)·Ø; 20·Ø), ×1.4 (I), ×1.2 (< 1.5·Ø)',
      third: withCriterion('ACI 318-19 §9.7.3.8.4: As⁻/3 → x(M = 0) + max(d; 20·Ø; ln/16)'),
    },
  },
};

export const beamLine = (rows: BeamRow[], c: BeamContext, a: LineAdopted | undefined, fmt: Fmt): LineLayout => layoutLine(rows, withBeamBars(c), a, fmt, TS500_LINE);
