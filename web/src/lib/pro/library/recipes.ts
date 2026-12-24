import { domeMesh, VESSEL_DEFAULTS, vesselFragment, vesselGeometry, type Vessel, type VesselKind, type VesselNames, type VesselParams } from '../../model/edit/vessels';
import { translation, type Affine } from '../../model/edit/affine';
import type { Fragment } from '../../model/edit/fragment';
import type { Load, LoadCase, Material } from '../../store/model.svelte';
import { shedRecipe, type ShedRecipe } from './sheds';
import { INDUSTRY_RECIPES } from './recipes-industry';
import { ROOF_RECIPES } from './recipes-roofs';
import { CANOPY_RECIPES } from './canopies';
import { TREE_RECIPES } from './trees';
import { SIGN_RECIPES } from './signs';
import { BENCHMARK_RECIPES } from './benchmarks';
import { towerCrane } from './crane';

export interface RecipeOptions { contents: boolean; names: VesselNames & { dead: string; roofLive?: string; windX?: string; windXSuction?: string; windY?: string; live?: string; pallets?: string; stored?: string; pipes?: string; friction?: string; crane?: string; wind?: string; compare?: string }; preview?: boolean }
/** `combineEach`: each of the fragment's cases is solved as a combination of its own, at 1.0. `secondOrder`: every combination with P-Delta. */
export interface RecipePiece { fragment: Fragment; at: Affine[]; combineEach?: boolean; secondOrder?: boolean }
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

function shed(r: ShedRecipe) {
  return (o: RecipeOptions): RecipeModel | null => shedRecipe(r, {
    dead: o.names.dead, roofLive: o.names.roofLive ?? 'Lr', windX: o.names.windX ?? 'W x', windXSuction: o.names.windXSuction ?? 'W x', windY: o.names.windY ?? 'W y',
  });
}

const SHED_WIND = { speed: 45, exposure: 'C' as const };
const ANGLES = { chord: 'L 76x76x6.4', post: 'L 50x50x5', diagonal: 'L 64x64x6.4', purlin: 'Pentaka C 180x70x25x1.6', bracing: 'L 50x50x5' };

export const RECIPES: Record<string, (o: RecipeOptions) => RecipeModel | null> = {
  'pro-shed-portal': shed({
    params: { spanM: 30, bayM: 6, frames: 7, clearHeightM: 7, columnKind: 'solid', variableColumns: true, truss: { kind: 'rolledPortal', riseM: 1.5, variableSection: true } },
    profiles: { column: 'IPE 450', rafter: 'IPE 450', purlin: 'Pentaka C 200x80x30x2', bracing: 'L 64x64x6.4' }, wind: SHED_WIND, cladding: 0.1,
  }),
  'pro-shed-pratt-lattice': shed({
    params: { spanM: 20, bayM: 6, frames: 6, clearHeightM: 6, columnKind: 'lattice', column: { widthM: 0.6, divisions: 8, lacing: 'zigzag', fixedBase: true }, truss: { kind: 'pratt', riseM: 2, panelsPerHalf: 6 } },
    profiles: ANGLES, wind: SHED_WIND, cladding: 0.1,
  }),
  'pro-shed-lean-to': shed({
    params: { spanM: 10, bayM: 5, frames: 6, clearHeightM: 5, columnKind: 'solid', truss: { kind: 'pratt', riseM: 1, panelsPerHalf: 8, halfTruss: true } },
    profiles: { column: 'IPE 240', ...ANGLES }, wind: SHED_WIND, cladding: 0.1,
  }),
  'pro-shed-cold-formed': shed({
    params: { spanM: 12, bayM: 5, frames: 5, clearHeightM: 4.5, columnKind: 'solid', truss: { kind: 'trapezoidal', riseM: 1.2, panelsPerHalf: 5 } },
    profiles: { column: 'Pentaka C 200x80x30x2', chord: 'Pentaka C 80x50x15x2', post: 'Pentaka C 60x40x15x2', diagonal: 'Pentaka C 60x40x15x2', purlin: 'Pentaka C 180x70x25x1.6', bracing: 'L 50x50x5' },
    wind: SHED_WIND, cladding: 0.08,
  }),

  'pro-shed-arch': shed({
    params: { spanM: 40, bayM: 6, frames: 7, clearHeightM: 6, columnKind: 'solid', truss: { kind: 'arch', archCurve: 'parallelChord', riseM: 8, endDepthM: 1.2, panelsPerHalf: 10 } },
    profiles: { column: 'IPE 450', chord: 'L 102x102x9.5', post: 'L 64x64x6.4', diagonal: 'L 64x64x6.4', purlin: 'Pentaka C 200x80x30x2', bracing: 'L 64x64x6.4' }, wind: SHED_WIND, cladding: 0.1,
  }),
  'pro-court-roof': shed({
    params: { spanM: 24, bayM: 6, frames: 7, clearHeightM: 7, columnKind: 'solid', truss: { kind: 'arch', archCurve: 'parallelChord', riseM: 4, endDepthM: 0.8, panelsPerHalf: 8 } },
    profiles: { column: 'IPE 360', chord: 'L 89x89x7.9', post: 'L 50x50x5', diagonal: 'L 64x64x6.4', purlin: 'Pentaka C 180x70x25x1.6', bracing: 'L 50x50x5' }, wind: null, cladding: 0.1, open: true,
  }),

  'pro-tank-rc': vessel('groundTank'),
  'pro-digester': vessel('groundTank', { radius: 10, height: 8, wall: 0.3, roof: 'dome', roofRise: 3, roofThickness: 0.12, fill: 7.5, around: 40, along: 12 }),
  'pro-tank-steel': vessel('groundTank', { material: 'steel', radius: 8, height: 10, wall: 0.012, roof: 'cone', roofRise: 1.4, roofThickness: 0.006, base: 'pinned', fill: 9.5, gamma: 9, around: 40, along: 12 }),
  'pro-elevated-tank': vessel('elevatedTank'),
  'pro-intze-tower': vessel('elevatedTank', { shaftRadius: 3, shaftHeight: 22, radius: 7, coneHeight: 3, height: 5, bottomRise: 1.5, fill: 7.5, around: 32 }),
  'pro-gas-sphere': vessel('sphereTank'),
  'pro-elevated-steel-tank': vessel('sphereTank', { radius: 5, legHeight: 20, legs: 8, legProfile: 'CHS 406.4x12.7', thickness: 0.012, fill: 8.5, gamma: 10, around: 32, along: 16 }),
  'pro-steel-silo': vessel('silo'),
  'pro-barrel-shell': vessel('barrelShell', { radius: 10, length: 30, angle: 90, thickness: 0.1, around: 14, along: 24 }),
  'pro-rc-dome': rcDome,
  'pro-hypar-umbrellas': umbrellas,
  'pro-scordelis-lo': scordelisLo,
  'pro-rc-silo': vessel('silo', { material: 'concrete', radius: 4, height: 18, wall: 0.2, hopperHeight: 4, outletRadius: 0.5, hopperThickness: 0.25, roofRise: 0.8, roofThickness: 0.12, legHeight: 6, support: 'skirt', gamma: 15, frictionAngle: 30, wallFriction: 0.45, around: 24, along: 12 }),
  'pro-silo-battery': (o) => { const one = vessel('silo')(o); return one && [{ fragment: one[0]!.fragment, at: [[0, 0], [8, 0], [0, 8], [8, 8]].map(([x, y]) => translation([x!, y!, 0])) }]; },
  ...INDUSTRY_RECIPES,
  ...ROOF_RECIPES,
  ...CANOPY_RECIPES,
  ...TREE_RECIPES,
  ...SIGN_RECIPES,
  ...BENCHMARK_RECIPES,
  'pro-tower-crane': towerCrane,
};

export const RECIPE_IDS = Object.keys(RECIPES);
