/**
 * Signed normal stress in members, station by station: the largest tension and the largest
 * compression anywhere on the cross-section.
 *
 * σ = N/A plus unsymmetrical bending, over the section's canonical geometry: the engine's
 * bending analysis (`analyzeSectionBending`, the full inertia tensor, so an angle or a channel is
 * not read as if its geometric axes were principal) gives the stress on the section's boundary,
 * where the extremes of a linear field lie. The field is linear in N, My and Mz, so each section
 * is solved three times, once per unit resultant, and every station is a combination of those:
 * one table over thousands of members does not call the engine once per station.
 *
 * A section made of several catalogue profiles is read over the outline of the assembly, about the
 * assembly's centroid.
 *
 * A section known by its properties alone (no geometry) is read over its bounding rectangle,
 * N/A ± My·(h/2)/Iy ± Mz·(b/2)/Iz, when it states b and h, and is not read otherwise. The rectangle
 * is centred on the centroid only when the section is symmetric: across the open side of a channel or
 * a tee the whole dimension is taken, and an angle or a zee, whose axes are not principal, is not
 * read. A section with a geometry the engine cannot read (or with the engine not loaded) is not
 * read either: it never falls back to that rectangle.
 *
 * MPa, tension positive.
 */
import { analyzeSectionBending, isWasmReady, type CanonicalGeometry } from './wasm-solver';
import { extractForcesAtStation, onSection, stationTs, type StationSpec } from './station-forces';
import { analyzeDrawn, compositeStress } from '../section/drawn-properties';
import { catalogueOutline } from '../section/canonical';
import { composedGeometry } from '../section/composed-geometry';
import type { DrawnSection } from '../section/drawn';
import type { ElementForces3D } from './types-3d';

/** `basis` is 'none', with no σ (NaN), at a station whose section has no outline to read it on. */
export interface StationStress { elementId: number; x: number; sigmaMax: number; sigmaMin: number; basis: 'geometry' | 'bounds' | 'none' }

/** How a section turns (N, My, Mz) in its own axes (`onSection`) into the extremes of σ. */
export type SectionStressModel = ((n: number, my: number, mz: number) => { max: number; min: number }) & { basis: 'geometry' | 'bounds' };

/** One section's model, or for a member of variable section the model at each station. */
export type MemberStressModel = SectionStressModel | ((t: number) => SectionStressModel | null);

const alongMember = (m: MemberStressModel): m is (t: number) => SectionStressModel | null => !('basis' in m);

export interface SectionLike {
  a: number; iy?: number; iz: number; b?: number; h?: number;
  canonical?: { kind?: string; geometry?: CanonicalGeometry; composite?: boolean };
  drawn?: DrawnSection;
  shape?: string;
  composition?: { profileName: string; arrangement: string; gapMm: number };
}

/** An outline that is not the stored section's: its area or an inertia is off by more than 5 %. */
const notItsOwn = (sec: SectionLike, p: { a: number; iy: number; iz: number }) =>
  [[sec.a, p.a], [sec.iy, p.iy], [sec.iz, p.iz]].some(([stored, own]) => !(Math.abs((stored ?? NaN) / own! - 1) < 0.05));

/** The stress model of a section, or null when its geometry and its dimensions are both unknown. */
export function sectionStressModel(sec: SectionLike): SectionStressModel | null {
  // Several materials: the transformed section, n times its stress in each part.
  if (sec.drawn && sec.canonical?.kind === 'geometry-backed' && sec.canonical.composite) {
    const c = compositeStress(analyzeDrawn(sec.drawn, catalogueOutline, { torsion: false }));
    if (c) {
      const f = ((n: number, my: number, mz: number) => {
        const r = c(n, my, mz);
        return { max: r.max / 1000, min: r.min / 1000 }; // kPa → MPa
      }) as SectionStressModel;
      f.basis = 'geometry';
      return f;
    }
  }
  const own = sec.canonical?.kind === 'geometry-backed' ? sec.canonical.geometry : undefined;
  const g = own ?? (sec.composition ? composedGeometry(sec.composition) : undefined);
  if (g) {
    try {
      if (!own && notItsOwn(sec, analyzeSectionBending({ geometry: g }).properties)) return null;
      const unit = (n: number, my: number, mz: number) => analyzeSectionBending({ geometry: g, n, my, mz, forcesAreLocal: false }).boundary.map((p) => p.sigma);
      const sn = unit(1, 0, 0), sy = unit(0, 1, 0), sz = unit(0, 0, 1);
      if (sn.length > 0 && sn.length === sy.length && sn.length === sz.length) {
        const f = ((n: number, my: number, mz: number) => {
          let max = -Infinity, min = Infinity;
          for (let i = 0; i < sn.length; i++) {
            const s = n * sn[i]! + my * sy[i]! + mz * sz[i]!;
            if (s > max) max = s;
            if (s < min) min = s;
          }
          return { max: max / 1000, min: min / 1000 }; // kPa → MPa
        }) as SectionStressModel;
        f.basis = 'geometry';
        return f;
      }
    } catch (err) {
      // A section with a geometry is read by the engine or not at all. It used to fall through to
      // the bounding rectangle below, which for an angle or a channel is not even a bound (its
      // geometric axes are not principal). Not read, it is counted among the members the table
      // says it could not read.
      console.warn('[member stresses] the engine could not read a section:', (err as Error)?.message ?? err);
      return null;
    }
    return null;
  }
  if (g === null || sec.shape === 'L' || sec.shape === 'invL' || sec.shape === 'Z') return null;
  // No strong-axis inertia is no strong-axis stress: the weak one in its place would read a bound
  // several times too high, which is the substitution the verification refuses too.
  const iy = sec.iy;
  if (!(sec.a > 0 && sec.b && sec.h && iy != null && iy > 0 && sec.iz > 0)) return null;
  const wy = iy / (sec.shape === 'T' ? sec.h : sec.h / 2), wz = sec.iz / (sec.shape === 'U' || sec.shape === 'C' ? sec.b : sec.b / 2);
  const f = ((n: number, my: number, mz: number) => {
    const axial = n / sec.a, bend = Math.abs(my) / wy + Math.abs(mz) / wz;
    return { max: (axial + bend) / 1000, min: (axial - bend) / 1000 };
  }) as SectionStressModel;
  f.basis = 'bounds';
  return f;
}

const kept = new WeakMap<object, { from: readonly unknown[]; model: SectionStressModel | null }>();

/**
 * `sectionStressModel` for the colour maps, which read it on every repaint: kept for a section object
 * while its fields stay the same. A depth or a width the section does not state is taken as `radii`
 * radii of gyration.
 */
export function mapStressModel(sec: SectionLike, radii: number): SectionStressModel | null {
  const from = [sec.a, sec.iy, sec.iz, sec.b, sec.h, sec.shape, sec.canonical, sec.drawn, sec.composition, radii, isWasmReady()];
  const before = kept.get(sec);
  if (before && from.every((v, i) => Object.is(v, before.from[i]))) return before.model;
  const iy = sec.iy ?? sec.iz;
  const model = sectionStressModel({ ...sec, iy, h: sec.h || radii * Math.sqrt(iy / sec.a), b: sec.b || radii * Math.sqrt(sec.iz / sec.a) });
  kept.set(sec, { from, model });
  return model;
}

/** The stations of one member, `n` equally spaced (ends included) or the critical ones, with σmax and σmin at each. */
export function memberStationStresses(ef: ElementForces3D, model: MemberStressModel, n: StationSpec = 5): StationStress[] {
  const out: StationStress[] = [];
  for (const t of stationTs(ef, n)) {
    const m = alongMember(model) ? model(t) : model;
    if (!m) { out.push({ elementId: ef.elementId, x: t * ef.length, sigmaMax: NaN, sigmaMin: NaN, basis: 'none' }); continue; }
    const s = onSection(extractForcesAtStation(ef, t));
    const r = m(s.n, s.my, s.mz);
    out.push({ elementId: ef.elementId, x: t * ef.length, sigmaMax: r.max, sigmaMin: r.min, basis: m.basis });
  }
  return out;
}
