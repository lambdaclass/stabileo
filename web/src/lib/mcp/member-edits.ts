/** Properties an engineer sets on part of a model beyond geometry: section shapes, materials, orientation, stiffness factors, springs, temperature, divisions and load cases. */
import { modelStore } from '../store/model.svelte';
import { circleSection, pipeSection, rectangleSection, tubeSection } from '../interop/sections';
import { dropPlateLoads } from './plates';
import { ToolRefusal } from './refusal';
import { sig } from './tool';

type Obj = Record<string, any>;
export const DOFS = ['tx', 'ty', 'tz', 'rx', 'ry', 'rz'] as const;
export const SPRINGS = ['kx', 'ky', 'kz', 'krx', 'kry', 'krz'] as const;
export const SECTION_SHAPES = ['rectangle', 'circle', 'pipe', 'tube'] as const;

export const SHAPE_FIELDS = {
  shape: { type: 'string', enum: [...SECTION_SHAPES], description: 'A section by its dimensions instead of a catalogue name: rectangle (b, h), circle (d), pipe (d, t), tube (b, h, t)' },
  b: { type: 'number', description: 'Width, m (across, local y)' },
  h: { type: 'number', description: 'Depth, m (local z: vertical in a beam)' },
  d: { type: 'number', description: 'Diameter, m' },
  t: { type: 'number', description: 'Wall thickness, m' },
} as const;

/** The properties of a section given by its dimensions. */
export function shapedSection(s: Obj, what: string): Obj {
  const need = (k: string) => {
    if (!(typeof s[k] === 'number' && s[k] > 0)) throw new ToolRefusal(`${what}: a ${s.shape} section needs ${k} above zero, in m.`);
    if (s[k] > 20) throw new ToolRefusal(`${what}: ${k} is ${s[k]} m. Dimensions are in metres: write 0.3 or "300 mm".`);
    return s[k] as number;
  };
  const wall = (limit: number) => { const t = need('t'); if (t >= limit) throw new ToolRefusal(`${what}: the wall is thicker than the section allows.`); return t; };
  const made = s.shape === 'rectangle' ? rectangleSection('', need('b'), need('h'), s.name)
    : s.shape === 'circle' ? circleSection('', need('d'), s.name)
      : s.shape === 'pipe' ? pipeSection('', need('d'), wall((s.d as number) / 2), s.name)
        : s.shape === 'tube' ? tubeSection('', need('h'), need('b'), wall(Math.min(s.b as number, s.h as number) / 2), s.name)
          : null;
  if (!made) throw new ToolRefusal(`${what}: shape is one of ${SECTION_SHAPES.join(', ')}.`);
  const { id: _id, shape, ...rest } = made as unknown as Obj;
  return shape === 'circle' ? { ...rest, b: undefined, h: undefined, shape: 'generic', declared: true } : { ...rest, shape };
}

/** A support's restraints and springs together: a direction is held, on a spring, or free, never two of them. */
export function springsOf(s: Obj, what: string): { springs?: Obj; dofRestraints?: Obj } {
  const given = SPRINGS.filter((k) => s[k] !== undefined);
  if (!given.length) return {};
  if (s.type !== 'custom3d') throw new ToolRefusal(`${what}: springs go on a custom3d support, whose dofRestraints say which directions are held.`);
  const springs: Obj = {};
  for (const k of given) {
    if (!(typeof s[k] === 'number' && Number.isFinite(s[k]) && s[k] > 0)) throw new ToolRefusal(`${what}: ${k} must be above zero (${k.startsWith('kr') ? 'kN·m/rad' : 'kN/m'}).`);
    const dof = DOFS[SPRINGS.indexOf(k)]!;
    if (s.dofRestraints?.[dof]) throw new ToolRefusal(`${what}: ${dof} is both held and on the spring ${k}.`, `Set dofRestraints.${dof} to false to use the spring.`);
    springs[k] = s[k];
  }
  return { springs };
}

export interface EditTools {
  members: (sel: Obj, what: string) => number[];
  caseOf: (v: unknown) => number;
}

const factor = (v: unknown, k: string): number => {
  if (!(typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 100)) throw new ToolRefusal(`set_stiffness: ${k} is a factor above zero (1 is the section as it is).`);
  return v;
};

export function addMaterialsAndSections(a: Obj, done: string[]): void {
  for (const m of a.add_materials ?? []) {
    const nu = m.nu ?? 0.3, rho = m.rho ?? 0;
    if (!(m.e > 0)) throw new ToolRefusal('add_materials: e must be above zero, in MPa.');
    if (m.e < 100) throw new ToolRefusal(`add_materials: e is ${m.e} MPa. Steel is about 200000 MPa and concrete about 25000: write "200 GPa" if it was in GPa.`);
    if (nu < 0 || nu >= 0.5) throw new ToolRefusal('add_materials: nu must be from 0 to below 0.5.');
    if (rho < 0) throw new ToolRefusal('add_materials: rho cannot be negative.');
    if (m.alpha !== undefined && !(Math.abs(m.alpha) < 1e-3)) throw new ToolRefusal('add_materials: alpha is per °C, e.g. 1.2e-5.');
    const id = modelStore.addMaterial({ name: String(m.name), e: m.e, nu, rho, ...(m.fy !== undefined ? { fy: m.fy } : {}), ...(m.alpha !== undefined ? { alpha: m.alpha } : {}) } as never);
    done.push(`material ${id} "${m.name}" added`);
  }
  for (const s of a.add_sections ?? []) {
    const props = s.shape !== undefined ? shapedSection(s, 'add_sections') : (() => {
      for (const k of ['a', 'iy', 'iz', 'j']) if (!(s[k] > 0)) throw new ToolRefusal(`add_sections: give a shape with its dimensions, or a (m²), iy, iz and j (m⁴), all above zero; ${k} is missing.`);
      if (!s.name) throw new ToolRefusal('add_sections: a section given by its properties needs a name.');
      return { name: s.name, a: s.a, iy: s.iy, iz: s.iz, j: s.j, shape: 'generic', declared: true };
    })();
    const id = modelStore.addSection(props as never);
    done.push(`section ${id} "${props.name}" added: A ${sig(props.a * 1e4)} cm², Iy ${sig(props.iy * 1e8)} cm⁴, Iz ${sig(props.iz * 1e8)} cm⁴`);
  }
}

export function setMemberProperties(a: Obj, done: string[], x: EditTools): void {
  for (const s of a.set_materials ?? []) {
    const key = String(s.material).trim().toLowerCase();
    const found = [...modelStore.materials.values()].filter((m) => String(m.id) === key || m.name.trim().toLowerCase() === key);
    if (found.length !== 1) throw new ToolRefusal(`set_materials: ${found.length ? 'several materials are' : 'no material is'} called "${s.material}".`, `The materials are ${[...modelStore.materials.values()].map((m) => `${m.id} "${m.name}"`).join(', ')}.`);
    const list = x.members(s, 'set_materials');
    for (const id of list) modelStore.updateElement(id, { materialId: found[0]!.id });
    done.push(`${list.length} member(s) now of ${found[0]!.name}`);
  }
  for (const o of a.set_orientation ?? []) {
    const list = x.members(o, 'set_orientation');
    for (const id of list) modelStore.updateElement(id, { rollAngle: o.roll_deg === 0 ? undefined : o.roll_deg } as never);
    done.push(`${list.length} member(s) turned to ${o.roll_deg}° about their axis`);
  }
  for (const s of a.set_stiffness ?? []) {
    const list = x.members(s, 'set_stiffness');
    const given = (['a', 'iy', 'iz', 'j'] as const).filter((k) => s[k] !== undefined);
    if (!given.length) throw new ToolRefusal('set_stiffness: give a factor for a, iy, iz or j.');
    const f = Object.fromEntries(given.map((k) => [k, factor(s[k], k)]));
    const none = Object.values(f).every((v) => v === 1);
    for (const id of list) modelStore.updateElement(id, { stiffness: none ? undefined : f } as never);
    done.push(`${list.length} member(s) with stiffness factors ${given.map((k) => `${k} ${f[k]}`).join(', ')}`);
  }
}

/** Members cut into pieces, their loads shared among them: where a node is needed on a member. */
export function divideMembers(a: Obj, done: string[], x: Pick<EditTools, 'members'>): void {
  for (const d of a.divide_members ?? []) {
    if ((d.parts === undefined) === (d.at_m === undefined)) throw new ToolRefusal('divide_members: give parts (equal ones) or at_m (positions from node I), one of the two.');
    for (const member of x.members(d, 'divide_members')) {
      const L = modelStore.getElementLength(member);
      const ts: number[] = d.parts !== undefined ? Array.from({ length: d.parts - 1 }, (_, k) => (k + 1) / d.parts) : [...new Set(d.at_m as number[])].sort((p, q) => p - q).map((v) => v / L);
      if (!ts.length || ts.length > 50 || ts.some((t) => !(t > 1e-6 && t < 1 - 1e-6))) throw new ToolRefusal(`divide_members: member ${member} is ${sig(L)} m long: give 2 to 51 parts, or positions inside it.`);
      const r = modelStore.splitMember(member, ts, { keepOriginalId: true, reuseNodeTol: 1e-4 });
      if (!r) throw new ToolRefusal(`divide_members: member ${member} cannot be divided there.`);
      done.push(`member ${member} divided into members ${r.segmentIds.join(', ')} at nodes ${r.nodeIds.join(', ')}`);
    }
  }
}

export function addThermalLoads(a: Obj, x: EditTools): number {
  let n = 0;
  for (const l of a.add_thermal_loads ?? []) {
    const dt = l.dt_c ?? 0, g = l.dt_gradient_c ?? 0;
    if (l.dt_c === undefined && l.dt_gradient_c === undefined) throw new ToolRefusal('add_thermal_loads: give dt_c (uniform change, °C) or dt_gradient_c (bottom face less top face, °C).');
    const list = x.members(l, 'add_thermal_loads');
    for (const id of list) modelStore.addThermalLoad(id, dt, g, x.caseOf(l.case));
    n += list.length;
  }
  return n;
}

export function editCases(a: Obj, done: string[], x: Pick<EditTools, 'caseOf'>): void {
  for (const c of a.clear_loads ?? []) {
    const id = x.caseOf(c);
    const onPlates = dropPlateLoads(id);
    const ids = modelStore.loads.filter((l) => ((l.data as { caseId?: number }).caseId ?? 1) === id).map((l) => l.data.id);
    if (ids.length) modelStore.removeLoads(ids);
    done.push(`${ids.length + onPlates} load(s) removed from case ${id}`);
  }
  for (const c of a.remove_load_cases ?? []) {
    const id = x.caseOf(c);
    const used = modelStore.combinations.filter((k) => k.factors.some((f) => f.caseId === id)).map((k) => k.name);
    if (used.length) throw new ToolRefusal(`remove_load_cases: case ${id} is in the combinations ${used.slice(0, 8).join(', ')}.`, 'Give the combinations without it first, with set_combinations.');
    if (modelStore.model.loadCases.length === 1) throw new ToolRefusal('remove_load_cases: a model keeps at least one load case.');
    modelStore.removeLoadCase(id);
    done.push(`load case ${id} removed with its loads`);
  }
}
