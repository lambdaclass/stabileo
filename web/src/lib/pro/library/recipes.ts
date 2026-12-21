import { domeMesh, VESSEL_DEFAULTS, vesselFragment, vesselGeometry, type Vessel, type VesselKind, type VesselNames, type VesselParams } from '../../model/edit/vessels';
import { translation, type Affine } from '../../model/edit/affine';
import type { Fragment } from '../../model/edit/fragment';
import type { Load, LoadCase, Material } from '../../store/model.svelte';

export interface RecipeOptions { contents: boolean; names: VesselNames & { dead: string }; preview?: boolean }
/** `combineEach`: each of the fragment's cases is solved as a combination of its own, at 1.0. */
export interface RecipePiece { fragment: Fragment; at: Affine[]; combineEach?: boolean }
export type RecipeModel = RecipePiece[];

const HERE = [translation([0, 0, 0])];
const COARSE: Record<string, number> = { around: 16, along: 6, divisions: 3 };

function vessel(kind: VesselKind, over: VesselParams = {}) {
  return (o: RecipeOptions): RecipeModel | null => {
    const coarse = o.preview ? Object.fromEntries(Object.keys(COARSE).filter((k) => k in VESSEL_DEFAULTS[kind]).map((k) => [k, COARSE[k]!])) : {};
    const v = vesselGeometry(kind, { ...VESSEL_DEFAULTS[kind], ...over, ...coarse, contents: o.contents ? 'on' : 'off' });
    return v && [{ fragment: vesselFragment(v, o.names), at: HERE }];
  };
}

function rcDome(o: RecipeOptions): RecipeModel | null {
  const mesh = domeMesh(15, 4, o.preview ? 16 : 40, o.preview ? 4 : 12);
  if (!mesh) return null;
  const base = mesh.points.filter((p) => Math.abs(p[2]) < 1e-9);
  const v: Vessel = {
    parts: [{ mesh, thickness: 0.1, wetted: false }], members: [], memberSupports: [], contents: null, legProfile: null, column: null,
    supports: base.map((at) => ({ at, type: 'pinned3d' as const })), material: 'concrete',
  };
  return [{ fragment: vesselFragment(v, o.names), at: HERE }];
}

function umbrellas(o: RecipeOptions): RecipeModel | null {
  const one = vessel('umbrella', { side: 10, rise: 1.2, columnHeight: 4.5, thickness: 0.05, divisions: 6 })(o);
  if (!one) return null;
  const step = 10.6;
  return [{ fragment: one[0]!.fragment, at: [[0, 0], [step, 0], [0, step], [step, step]].map(([x, y]) => translation([x!, y!, 0])) }];
}

// MacNeal and Harder (1985) in SI: R 25 ft, L 50 ft, ±40°, t 0.25 ft, E 4.32e8 psf, ν 0, 90 psf; 0.3024 ft at mid free edge.
export const SCORDELIS_LO = { radius: 7.62, length: 15.24, angle: 80, thickness: 0.0762, e: 20684.3, load: 4.3092, deflection: 0.3024 * 0.3048 };

function scordelisLo(o: RecipeOptions): RecipeModel | null {
  const s = SCORDELIS_LO;
  const v = vesselGeometry('barrelShell', { radius: s.radius, length: s.length, angle: s.angle, thickness: s.thickness, around: o.preview ? 6 : 16, along: o.preview ? 6 : 16 });
  if (!v) return null;
  const f = vesselFragment(v, o.names);
  const material: Material = { ...f.materials[0]!, name: 'Scordelis-Lo', e: s.e, nu: 0, rho: 0 };
  const loads: Load[] = f.quads.map((q, k) => ({ type: 'surface3d', data: { id: k + 1, quadId: q.id, q: s.load, caseId: 1 } }) as Load);
  const loadCases: LoadCase[] = [{ id: 1, type: 'D', name: o.names.dead } as LoadCase];
  return [{ fragment: { ...f, materials: [material], loads, loadCases }, at: HERE, combineEach: true }];
}

export const RECIPES: Record<string, (o: RecipeOptions) => RecipeModel | null> = {
  'pro-tank-rc': vessel('groundTank'),
  'pro-digester': vessel('groundTank', { radius: 10, height: 8, wall: 0.3, roof: 'dome', roofRise: 3, roofThickness: 0.12, fill: 7.5, around: 40, along: 12 }),
  'pro-tank-steel': vessel('groundTank', { material: 'steel', radius: 8, height: 10, wall: 0.012, roof: 'cone', roofRise: 1.4, roofThickness: 0.006, base: 'pinned', fill: 9.5, gamma: 9, around: 40, along: 12 }),
  'pro-elevated-tank': vessel('elevatedTank'),
  'pro-intze-tower': vessel('elevatedTank', { shaftRadius: 3, shaftHeight: 22, radius: 7, coneHeight: 3, height: 5, bottomRise: 1.5, fill: 7.5, around: 32 }),
  'pro-gas-sphere': vessel('sphereTank'),
  'pro-steel-silo': vessel('silo'),
  'pro-barrel-shell': vessel('barrelShell', { radius: 10, length: 30, angle: 90, thickness: 0.1, around: 14, along: 24 }),
  'pro-rc-dome': rcDome,
  'pro-hypar-umbrellas': umbrellas,
  'pro-scordelis-lo': scordelisLo,
};

export const RECIPE_IDS = Object.keys(RECIPES);
