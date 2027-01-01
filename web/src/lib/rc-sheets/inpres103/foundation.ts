import { elasticR, elasticText, type Settings103 } from '../../codes/inpres103/basis';
import { LEAST_FACTOR_103, foundationFactor } from '../../codes/inpres103/foundation';
import type { ColumnRow } from '../column-row';
import type { FootingAction, FootingDemand } from '../footing-types';
import type { Fmt } from '../format';
import type { StepGroup } from '../types';
import type { WallRow } from '../wall-row';
import type { JointContext103 } from './joint';

/** Under this share of the moment at its head, a storey's foot is no hinge: what reaches the foundation follows the beams. */
const HELD = 0.02;
/** An axis bent under this share of the other says nothing of which hinges. */
const SPEAKS = 0.5;

/** What stands on a base can bring it: φo by case, and the axial force its beams' hinges press and pull it with, kN. */
export interface Base103 { of: (quake: string) => number; axial?: { compression: number; tension: number } }

/** A column's foot as designed: the axis that hinges first under each case. */
export function columnBase103(r: ColumnRow, frame: JointContext103): Base103 | null {
  const act = frame.actions.get(r.key), quake = r.demand.inpres;
  if (!act || !quake) return null;
  const moc = frame.moc(r), names = quake.cases ?? [];
  const factor = (i: number): number => {
    const bent = (a: 'x' | 'y') => Math.max(Math.abs(quake[a].bottom[i] ?? 0), Math.abs(quake[a].top[i] ?? 0)), strongest = Math.max(bent('x'), bent('y'));
    const each = (['x', 'y'] as const).flatMap((a) => {
      const o = act[a], foot = Math.abs(quake[a].bottom[i] ?? 0), head = Math.abs(quake[a].top[i] ?? 0);
      if (!o || !(bent(a) > SPEAKS * strongest)) return [];
      return [foot > HELD * head ? Math.max(moc[a] / foot, LEAST_FACTOR_103 * o.raise) : o.top.phi];
    });
    return each.length ? Math.min(...each) : LEAST_FACTOR_103;
  };
  return { of: (name) => { const i = names.indexOf(name); return i < 0 ? 1 : factor(i); }, axial: { compression: act.poe.compression, tension: act.poe.tension } };
}

/** The walls of a base as designed, the one with most to spare speaking for all; as an elastic response where none was read. */
export function wallBase103(walls: readonly WallRow[], s: Settings103): Base103 {
  const read = walls.flatMap((w) => { const phi = w.seismic?.capacity?.phi; return phi !== undefined && Number.isFinite(phi) ? [phi] : []; });
  const phi = read.length ? Math.max(LEAST_FACTOR_103, ...read) : elasticR(s) ?? LEAST_FACTOR_103;
  return { of: () => phi };
}

const PARTS = ['Mx', 'My', 'Vx', 'Vy'] as const;

/** One combination with its earthquake brought to the strength of what stands on the base. */
function raised(k: FootingAction, b: Base103, s: Settings103): { action: FootingAction; phi: number; capped: boolean } {
  const { quake = [], ...own } = k, out: FootingAction = { ...own };
  let phi = 1, capped = false, whole = 0, asOne = 0;
  for (const q of quake) {
    const f = foundationFactor(s, b.of(q.combo));
    for (const p of PARTS) out[p] += (f.value - 1) * q[p];
    whole += q.N; asOne += f.value * q.N;
    if (f.value > phi) { phi = f.value; capped = f.capped; }
  }
  const limit = b.axial && (whole >= 0 ? b.axial.compression : b.axial.tension), most = elasticR(s);
  const axial = limit === undefined ? asOne : Math.sign(whole) * Math.max(Math.abs(whole), most === undefined ? limit : Math.min(limit, most * Math.abs(whole)));
  out.N += axial - whole;
  return { action: out, phi, capped };
}

/**
 * The bases of a superstructure that hinges (6.3): each combination's earthquake at the strength of
 * the column or the walls on it as designed. What stands outside the lateral system keeps its own.
 */
export function capacityFeet103(feet: readonly FootingDemand[], s: Settings103, baseOf: (d: FootingDemand) => Base103 | null): FootingDemand[] {
  const one = (d: FootingDemand): FootingDemand => {
    const b = baseOf(d) ?? { of: () => 1 }, made = d.combos.map((k) => raised(k, b, s)), top = made.reduce((w, x) => (x.phi > w.phi ? x : w), { phi: 1, capped: false });
    return { ...d, combos: made.map((x) => x.action), inpres: { settings: s, phi: top.phi, capped: top.capped }, ...(d.carried ? { carried: one(d.carried) } : {}) };
  };
  return feet.map(one);
}

/** What the sheet of a foundation says of the forces it is designed for. */
export function foundationSteps103(d: FootingDemand, fmt: Fmt): StepGroup[] {
  const read = [d, ...(d.carried ? [d.carried] : []), ...(d.group?.members ?? [])].flatMap((m) => (m.inpres && m.inpres.phi > 1 ? [m.inpres] : []));
  if (!read.length) return [];
  const capped = read.some((x) => x.capped), [least, most] = [Math.min, Math.max].map((of) => fmt(of(...read.map((x) => x.phi))));
  return [{ title: 'rcSheets.g.seismic103', steps: [{ label: 'rcSheets.inpres.s.footFactor', formula: `φo = Mo/ME${capped ? ` ≤ ${elasticText(read[0]!.settings)}` : ''} (6.3)`, value: least === most ? least! : `${least} … ${most}` }] }];
}
