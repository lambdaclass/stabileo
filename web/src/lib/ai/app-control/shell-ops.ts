import { t } from '../../i18n';
import { compose, cross, norm, rotation, translation, unit, type Affine, type Vec3 } from '../../model/edit/affine';
import { fillHoles } from '../../model/edit/construct';
import { applyMesh } from '../../model/edit/mesh-apply';
import type { Loop2 } from '../../model/edit/mesher';
import { SURFACE_DEFAULTS, surfaceFragment, surfaceMesh, type SurfaceParams } from '../../model/edit/surfaces';
import { insertFragment } from '../../model/edit/transformed-copy';
import { isVesselKind, SHELL_KINDS, type ShellKind, VESSEL_DEFAULTS, VESSEL_OPTIONS, vesselFragment, vesselGeometry, type VesselParams } from '../../model/edit/vessels';
import { defaultShellMaterial } from '../../pro/design-home';
import { modelStore } from '../../store';
import { platesForPlacedShells } from '../../store/plates-from-shells';
import { anyOf, bool, type Kind, list, num, object, oneOf, text } from '../capabilities/changes/kinds';
import { AiActionError } from '../capabilities/limits';
import { axis, nothing, refusedBy, scope, vector } from './edit-kinds';
import type { AppCommand, CommandEnd } from './types';
import { MEMBERS_OF } from './where';

type Settings = Readonly<Record<string, unknown>>;

function materialNamed(name: unknown): number {
  if (name === undefined) return defaultShellMaterial(modelStore.materials);
  const found = [...modelStore.materials.values()].find((m) => m.name === name || String(m.id) === name);
  if (!found) throw new AiActionError(`material: no "${name as string}" in the model; it has ${[...modelStore.materials.values()].map((m) => m.name).join(', ')}. Add it first with edit_model`);
  return found.id;
}

function fill({ where, thickness, material, size = 0 }: Settings): CommandEnd {
  const ids = scope(where);
  if (!ids.length) return nothing();
  const r = fillHoles(ids, materialNamed(material), thickness as number, (size as number) > 0 ? { density: { mode: 'targetSize', size: size as number } } : {});
  if ('refused' in r) return { ok: false, error: t(`edit.refused.${r.refused}`) };
  platesForPlacedShells(r.quads, r.plates);
  return { ok: true, data: { panels: r.faces.length, shells: r.quads.length + r.plates.length, alreadyCovered: r.skippedExisting, leftOpen: r.openings } };
}

const CIRCLE = object({ centre: vector('m'), radius: num('m', { above: 0 }) }, ['centre', 'radius']);
const OUTLINE = anyOf(list(vector('m'), { min: 3, max: 200 }), CIRCLE);
const loop = (o: unknown): Loop2 => (Array.isArray(o) ? { kind: 'polygon', points: o as Vec3[] } : { kind: 'circle', center: (o as { centre: Vec3 }).centre, radius: (o as { radius: number }).radius });

function meshArea({ outline, holes = [], normal, size, thickness, material, triangles }: Settings): CommandEnd {
  const input = { outer: loop(outline), holes: (holes as unknown[]).map(loop), size: size as number, element: triangles ? 'tri' as const : 'quad' as const, ...(normal ? { normal: normal as Vec3 } : {}) };
  const r = applyMesh(input, { materialId: materialNamed(material), thickness: thickness as number, splitBeams: true });
  if (!r) throw new AiActionError('the outline must enclose an area in one plane, with its holes inside it and apart from each other, and a mesh this fine must fit in 20 000 shells');
  if (r.occupied) return { ok: false, error: t('mesher.occupied') };
  platesForPlacedShells(r.quads, r.plates);
  return { ok: true, data: { shells: r.quads.length + r.plates.length, newNodes: r.newNodes, membersCut: r.splitCount } };
}

const paramsOf = (shape: ShellKind): Record<string, number | string> => (isVesselKind(shape) ? VESSEL_DEFAULTS[shape] : SURFACE_DEFAULTS[shape]);
const SHELL_DOC = SHELL_KINDS.map((k) => `${k} ${JSON.stringify(paramsOf(k)).replaceAll('"', '')}`).join('; ');
const SHELL_PARAMS: Kind<Record<string, number | string>> = {
  doc: `the dimensions to change, m and degrees, of these by default: ${SHELL_DOC}; and of the ones with words, ${Object.entries(VESSEL_OPTIONS).map(([k, v]) => `${k} is ${v.join(', ')}`).join('; ')}`,
  read: (v, at) => object(Object.fromEntries(SHELL_KINDS.flatMap((k) => Object.keys(paramsOf(k))).map((k) => [k, VESSEL_OPTIONS[k] ? oneOf(...VESSEL_OPTIONS[k]!) : num()]))).read(v, at) as Record<string, number | string>,
};

/** A turn that takes +Z to `d`. */
function upTo(d: Vec3): Affine {
  const z: Vec3 = [0, 0, 1], u = unit(d), about = cross(z, u), deg = (Math.atan2(norm(about), u[2]) * 180) / Math.PI;
  return norm(about) > 1e-12 ? rotation([0, 0, 0], about, deg) : deg > 90 ? rotation([0, 0, 0], [1, 0, 0], 180) : translation([0, 0, 0]);
}

function addShell({ shape, at = [0, 0, 0], axis: along = [0, 0, 1], dimensions = {}, thickness, material }: Settings): CommandEnd {
  const kind = shape as ShellKind, own = paramsOf(kind), wrong = Object.keys(dimensions as object).filter((k) => !Object.hasOwn(own, k));
  if (wrong.length) throw new AiActionError(`dimensions: a ${kind} has no ${wrong.join(', ')}; it takes ${Object.keys(own).join(', ')}`);
  const params = { ...own, ...(dimensions as object) };
  let fragment = null;
  if (isVesselKind(kind)) {
    if (thickness !== undefined || material !== undefined) throw new AiActionError(`a ${kind} takes its thicknesses and its material in dimensions`);
    const v = vesselGeometry(kind, params as VesselParams);
    fragment = v && vesselFragment(v, { contents: t('surface.contentsCase'), columnSection: t('surface.columnSection') });
  } else {
    if (thickness === undefined) throw new AiActionError('thickness is needed, in m');
    const mesh = surfaceMesh(kind, params as SurfaceParams);
    fragment = mesh && surfaceFragment(mesh, materialNamed(material), thickness as number);
  }
  if (!fragment) return { ok: false, error: t('surface.invalid') };
  const r = insertFragment(fragment, [compose(translation(at as Vec3), upTo(along as Vec3))], { withSupports: true, withLoads: true });
  if (r.refused) return refusedBy(r.refused);
  platesForPlacedShells(r.quads, r.plates);
  return { ok: true, data: { shells: r.quads.length + r.plates.length, members: r.elements.length, nodes: r.nodes.length, supports: fragment.supports.length } };
}

/** The operations of the Shells panels: each one step to undo. */
export const shellCommands = (): AppCommand[] => [
  { id: 'fill_panels', label: t('edit.fillTitle'), onModel: true, run: fill, says: 'a slab or wall in every closed panel the members bound', takes: { where: MEMBERS_OF, thickness: num('m', { above: 0, max: 5 }), material: text('one of the model by name; left out, its concrete'), size: num('of the mesh, m; 0 or left out: one shell per panel', { min: 0 }) }, needs: ['thickness'] },
  { id: 'add_shell', label: t('surface.kind'), onModel: true, run: addShell, says: 'a tank, silo, roof shell or curved surface, with its supports and contents, its base centre at a point and its axis up unless said', takes: { shape: oneOf(...SHELL_KINDS), at: vector('m'), axis: axis('its own upward axis'), dimensions: SHELL_PARAMS, thickness: num('m, of the curved surfaces', { above: 0 }), material: text('of the curved surfaces, one of the model by name') }, needs: ['shape'] },
  { id: 'mesh_area', label: t('pro.generateMesh'), onModel: true, run: meshArea, says: 'a slab, wall or plate of any outline, with its openings, meshed so that it shares its nodes with the beams, columns and walls it meets', takes: { outline: OUTLINE, holes: list(OUTLINE, { max: 60 }), normal: axis('perpendicular to a circular outline, up if left out'), size: num('of the mesh, m', { above: 0 }), thickness: num('m', { above: 0, max: 5 }), material: text('one of the model by name; left out, its concrete'), triangles: bool('triangles instead of quadrilaterals') }, needs: ['outline', 'size', 'thickness'] },
];
