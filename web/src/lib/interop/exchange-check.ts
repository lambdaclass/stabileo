import { DOFS, type ExchangeModel, type Vec3 } from './exchange';

export interface Problem { code: string; at: string }

/** A number a structure can have: finite and within 1e9 in SI, so nothing downstream overflows. */
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9;
const vec = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every(finite);
const LENGTH_TOLERANCE = 1e-6;
const DIMENSIONS = ['b', 'h', 'tw', 'tf', 't'] as const;
const CASE_TYPES = new Set<unknown>(['D', 'L', 'Lr', 'S', 'W', 'E', 'T', 'R', 'other']);
const RELEASE_KEYS = ['t', 'my', 'mz'];

/** Whether a section's shape has the dimensions its geometry needs, and they fit together. */
export function shapeHolds(s: ExchangeModel['sections'][number]): boolean {
  const p = (v: number | undefined): v is number => finite(v) && v > 0 && v <= 100;
  const { b, h, tw, tf, t } = s;
  switch (s.shape) {
    case undefined: case 'generic': return true;
    case 'I': case 'H': case 'U': return p(b) && p(h) && p(tw) && p(tf) && tw < b && 2 * tf < h;
    case 'T': return p(b) && p(h) && p(tw) && p(tf) && tw < b && tf < h;
    case 'L': return p(b) && p(h) && p(t) && t < Math.min(b, h);
    case 'RHS': return p(b) && p(h) && p(t) && 2 * t < Math.min(b, h);
    case 'CHS': { const d = h ?? b; return p(d) && p(t) && 2 * t < d; }
    case 'rect': return p(b) && p(h);
    case 'circle': return p(h ?? b);
    default: return false;
  }
}
const goodRelease = (r: unknown) => r === undefined || (!!r && typeof r === 'object' && !Array.isArray(r)
  && Object.entries(r).every(([k, v]) => RELEASE_KEYS.includes(k) && typeof v === 'boolean'));
const cleanRelease = (r: unknown): { t?: boolean; my?: boolean; mz?: boolean } | undefined => {
  if (!r || typeof r !== 'object') return undefined;
  const o = r as Record<string, unknown>;
  const out = { ...(o.t === true ? { t: true } : {}), ...(o.my === true ? { my: true } : {}), ...(o.mz === true ? { mz: true } : {}) };
  return Object.keys(out).length ? out : undefined;
};

/**
 * Everything the installer and the diff assume of an exchange model, checked: unique ids, every
 * reference resolved, every number finite and in range, no member of zero length, every load on
 * something that exists and within its member. A reader's output that fails is refused before it
 * reaches the model, whatever the file had in it.
 */
export function checkExchange(x: ExchangeModel): Problem[] {
  const out: Problem[] = [];
  const bad = (code: string, at: string) => { if (out.length < 200) out.push({ code, at }); };
  const unique = <T extends { id: string }>(list: readonly T[], family: string) => {
    const seen = new Set<string>();
    for (const e of list) {
      if (typeof e.id !== 'string' || !e.id) bad(`${family}.id`, String(e.id));
      else if (seen.has(e.id)) bad(`${family}.duplicate`, e.id);
      seen.add(e.id);
    }
    return seen;
  };
  const nodes = new Map(x.nodes.map((n) => [n.id, n]));
  unique(x.nodes, 'node');
  for (const n of x.nodes) if (![n.x, n.y, n.z].every(finite) || (n.name !== undefined && typeof n.name !== 'string')) bad('node.coordinates', n.id);
  if (typeof x.name !== 'string') bad('model.name', '');
  for (const c of x.loadCases) if (typeof c.name !== 'string') bad('case.name', c.id);
  for (const c of x.loadCases) if (!CASE_TYPES.has(c.type)) bad('case.type', c.id);
  for (const c of x.combinations) if (typeof c.name !== 'string') bad('combination.name', c.id);
  const materials = unique(x.materials, 'material');
  for (const m of x.materials) {
    if (!finite(m.e) || m.e <= 0) bad('material.e', m.id);
    if (!finite(m.rho) || m.rho < 0) bad('material.rho', m.id);
    if (!finite(m.nu) || m.nu <= -1 || m.nu >= 0.5) bad('material.nu', m.id);
    if (m.alpha !== undefined && !(finite(m.alpha) && Math.abs(m.alpha) < 1e-3)) bad('material.alpha', m.id);
    for (const k of ['fy', 'fu', 'fc'] as const) if (m[k] !== undefined && !(finite(m[k]) && m[k]! > 0)) bad(`material.${k}`, m.id);
    if (typeof m.name !== 'string') bad('material.name', m.id);
  }
  const sections = unique(x.sections, 'section');
  for (const s of x.sections) {
    for (const k of ['a', 'iy', 'iz'] as const) if (!finite(s[k]) || s[k] <= 0) bad(`section.${k}`, s.id);
    if (s.j !== undefined && (!finite(s.j) || s.j < 0)) bad('section.j', s.id);
    for (const k of DIMENSIONS) if (s[k] !== undefined && !(finite(s[k]) && s[k]! > 0)) bad(`section.${k}`, s.id);
    if (typeof s.name !== 'string') bad('section.name', s.id);
    if (s.catalogue !== undefined && typeof s.catalogue !== 'string') bad('section.catalogue', s.id);
    if ((s.asy !== undefined || s.asz !== undefined) && !(finite(s.asy) && s.asy > 0 && finite(s.asz) && s.asz > 0)) bad('section.shearArea', s.id);
    if (!shapeHolds(s)) bad('section.shape', s.id);
    if (s.composition && !(typeof s.composition.profile === 'string' && typeof s.composition.arrangement === 'string' && finite(s.composition.gap) && s.composition.gap >= 0)) bad('section.composition', s.id);
  }
  const lengths = new Map<string, number>();
  unique(x.members, 'member');
  for (const m of x.members) {
    const a = nodes.get(m.i), b = nodes.get(m.j);
    if (!a || !b) { bad('member.node', m.id); continue; }
    const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (!(len > LENGTH_TOLERANCE)) bad('member.length', m.id);
    lengths.set(m.id, len);
    if (!sections.has(m.section)) bad('member.section', m.id);
    if (!materials.has(m.material)) bad('member.material', m.id);
    if (m.kind !== 'frame' && m.kind !== 'truss') bad('member.kind', m.id);
    if (m.roll !== undefined && !finite(m.roll)) bad('member.roll', m.id);
    if (m.offset && ((m.offset.frame !== 'global' && m.offset.frame !== 'local') || (m.offset.i && !vec(m.offset.i)) || (m.offset.j && !vec(m.offset.j)))) bad('member.offset', m.id);
    if (!goodRelease(m.releaseI) || !goodRelease(m.releaseJ)) bad('member.release', m.id);
    if (m.behaviour !== undefined && m.behaviour !== 'tension' && m.behaviour !== 'compression') bad('member.behaviour', m.id);
    if (m.name !== undefined && typeof m.name !== 'string') bad('member.name', m.id);
  }
  const shells = unique(x.shells, 'shell');
  for (const s of x.shells) {
    if (s.nodes.length < 3 || s.nodes.length > 4 || new Set(s.nodes).size !== s.nodes.length || s.nodes.some((n) => !nodes.has(n))) bad('shell.nodes', s.id);
    if (!finite(s.thickness) || s.thickness <= 0) bad('shell.thickness', s.id);
    if (!materials.has(s.material)) bad('shell.material', s.id);
  }
  const supported = new Set<string>();
  for (const s of x.supports) {
    if (!nodes.has(s.node)) bad('support.node', s.node);
    if (supported.has(s.node)) bad('support.duplicate', s.node);
    supported.add(s.node);
    if (DOFS.some((d) => typeof s.fixed?.[d] !== 'boolean')) bad('support.fixed', s.node);
    for (const v of Object.values(s.springs ?? {})) if (!finite(v) || v < 0) bad('support.spring', s.node);
  }
  const cases = unique(x.loadCases, 'case');
  const members = new Set(x.members.map((m) => m.id));
  for (const c of x.loadCases) {
    if (c.selfWeight && (!finite(c.selfWeight.factor) || !['X', 'Y', 'Z'].includes(c.selfWeight.axis))) bad('case.selfWeight', c.id);
    if (c.selfWeight?.members?.some((m) => !members.has(m))) bad('case.selfWeightMember', c.id);
  }
  x.loads.forEach((l, k) => {
    const at = `${l.case}#${k}`;
    if (!cases.has(l.case)) bad('load.case', at);
    switch (l.kind) {
      case 'nodal':
        if (!nodes.has(l.node)) bad('load.target', at);
        if (!vec(l.f) || !vec(l.m)) bad('load.value', at);
        break;
      case 'memberLine': {
        const len = lengths.get(l.member);
        if (len === undefined) { bad('load.target', at); break; }
        if (!['local', 'global', 'projected'].includes(l.frame)) bad('load.frame', at);
        if (!vec(l.q1) || !vec(l.q2)) bad('load.value', at);
        const a = l.a ?? 0, b = l.b ?? len;
        if (!finite(a) || !finite(b) || a < -1e-9 || b > len + 1e-6 || a > b + 1e-9) bad('load.span', at);
        break;
      }
      case 'memberPoint': {
        const len = lengths.get(l.member);
        if (len === undefined) { bad('load.target', at); break; }
        if (l.frame !== 'local' && l.frame !== 'global') bad('load.frame', at);
        if (!vec(l.p) || (l.m && !vec(l.m))) bad('load.value', at);
        if (!finite(l.a) || l.a < -1e-9 || l.a > len + 1e-6) bad('load.span', at);
        break;
      }
      case 'memberTemperature':
        if (!lengths.has(l.member)) bad('load.target', at);
        if (![l.dt, l.dtz ?? 0, l.dty ?? 0].every(finite)) bad('load.value', at);
        break;
      case 'area':
        if (!Array.isArray(l.outline) || l.outline.length < 3 || !l.outline.every(vec)) bad('load.outline', at);
        if (!vec(l.f)) bad('load.value', at);
        if (l.distribution !== undefined && l.distribution !== 'twoWay' && l.distribution !== 'oneWay') bad('load.distribution', at);
        break;
      case 'shellPressure':
        if (!shells.has(l.shell)) bad('load.target', at);
        if (!['local', 'global', 'projected'].includes(l.frame)) bad('load.frame', at);
        if (!finite(l.q) || (l.dir && !vec(l.dir))) bad('load.value', at);
        break;
      default:
        bad('load.kind', at);
    }
  });
  unique(x.combinations, 'combination');
  for (const c of x.combinations) for (const f of c.factors) if (!cases.has(f.case) || !finite(f.factor)) bad('combination.factor', c.id);
  if (x.diaphragms !== undefined) {
    if (!Array.isArray(x.diaphragms)) bad('diaphragm.list', '');
    else {
      unique(x.diaphragms, 'diaphragm');
      const held = new Set<string>();
      for (const d of x.diaphragms) {
        if (!Array.isArray(d.nodes) || d.nodes.length < 2 || new Set(d.nodes).size !== d.nodes.length || d.nodes.some((n) => !nodes.has(n))) { bad('diaphragm.nodes', String(d.id)); continue; }
        if (d.nodes.some((n) => held.has(n))) bad('diaphragm.shared', d.id);
        for (const n of d.nodes) held.add(n);
      }
    }
  }
  if (x.mass !== undefined) {
    if (!x.mass || typeof x.mass.elements !== 'boolean' || !Array.isArray(x.mass.cases)) bad('mass.source', '');
    else for (const c of x.mass.cases) if (!c || !cases.has(c.case) || !finite(c.factor) || c.factor < 0) bad('mass.case', String(c?.case));
  }
  if (x.levels !== undefined) {
    if (!Array.isArray(x.levels)) bad('level.list', '');
    else x.levels.forEach((l, k) => {
      if (!l || typeof l.name !== 'string' || !finite(l.z)) bad('level.value', String(k));
      else if (k > 0 && finite(x.levels![k - 1]?.z) && !(l.z > x.levels![k - 1]!.z)) bad('level.order', l.name);
    });
  }
  return out;
}

/**
 * The model with what cannot be installed taken out or put right, and how many things were: ids
 * made present and unique, items whose references or numbers are broken dropped (with what hangs
 * on them), supports on one node merged, load spans clamped to their member. Its output always
 * passes `checkExchange`, so no reader's file, however damaged, can break the import.
 */
export function repairExchange(input: ExchangeModel): { model: ExchangeModel; repairs: number } {
  let repairs = 0;
  const fix = () => { repairs++; };
  const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : (v === undefined ? [] : (fix(), [])));
  const x: ExchangeModel = { ...input };
  const ids = <T extends { id: string }>(items: T[], prefix: string): T[] => {
    const seen = new Set<string>();
    const out: T[] = [];
    items.forEach((e, k) => {
      if (!e || typeof e !== 'object') { fix(); return; }
      let id = typeof e.id === 'string' && e.id ? e.id : `${prefix}${k + 1}`;
      if (id !== e.id) fix();
      if (seen.has(id)) { fix(); return; }
      seen.add(id);
      out.push(id === e.id ? e : { ...e, id });
    });
    return out;
  };
  x.name = typeof input.name === 'string' ? input.name : (fix(), 'model');
  x.nodes = ids(list<ExchangeModel['nodes'][number]>(input.nodes), '#n').filter((n) => ([n.x, n.y, n.z].every(finite) ? true : (fix(), false)))
    .map((n) => (n.name !== undefined && typeof n.name !== 'string' ? (fix(), { id: n.id, x: n.x, y: n.y, z: n.z }) : n));
  const nodes = new Map(x.nodes.map((n) => [n.id, n]));
  x.materials = ids(list<ExchangeModel['materials'][number]>(input.materials), '#mat').flatMap((m) => {
    if (!finite(m.e) || m.e <= 0) { fix(); return []; }
    const nu = finite(m.nu) && m.nu > -1 && m.nu < 0.5 ? m.nu : (fix(), 0.3);
    const rho = finite(m.rho) && m.rho >= 0 ? m.rho : (fix(), 0);
    const out = { ...m, nu, rho, name: typeof m.name === 'string' ? m.name : (fix(), m.id) };
    if (out.alpha !== undefined && !(finite(out.alpha) && Math.abs(out.alpha) < 1e-3)) { fix(); delete out.alpha; }
    for (const k of ['fy', 'fu', 'fc'] as const) if (out[k] !== undefined && !(finite(out[k]) && out[k]! > 0)) { fix(); delete out[k]; }
    return [out];
  });
  x.sections = ids(list<ExchangeModel['sections'][number]>(input.sections), '#sec').flatMap((s) => {
    if (!(['a', 'iy', 'iz'] as const).every((k) => finite(s[k]) && s[k] > 0)) { fix(); return []; }
    const out = { ...s, name: typeof s.name === 'string' ? s.name : (fix(), s.id) };
    if (out.catalogue !== undefined && typeof out.catalogue !== 'string') { fix(); delete out.catalogue; }
    if (out.j !== undefined && (!finite(out.j) || out.j < 0)) { fix(); delete out.j; }
    if ((out.asy !== undefined || out.asz !== undefined) && !(finite(out.asy) && out.asy > 0 && finite(out.asz) && out.asz > 0)) { fix(); delete out.asy; delete out.asz; }
    for (const k of DIMENSIONS) if (out[k] !== undefined && !(finite(out[k]) && out[k]! > 0)) { fix(); delete out[k]; }
    if (!shapeHolds(out)) { fix(); out.shape = 'generic'; for (const k of DIMENSIONS) delete out[k]; }
    if (out.composition && !(typeof out.composition.profile === 'string' && typeof out.composition.arrangement === 'string' && finite(out.composition.gap) && out.composition.gap >= 0)) { fix(); delete out.composition; }
    return [out];
  });
  const materials = new Set(x.materials.map((m) => m.id)), sections = new Set(x.sections.map((s) => s.id));
  const lengths = new Map<string, number>();
  x.members = ids(list<ExchangeModel['members'][number]>(input.members), '#m').flatMap((m) => {
    const a = nodes.get(m.i), b = nodes.get(m.j);
    const len = a && b ? Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) : 0;
    if (!a || !b || !(len > LENGTH_TOLERANCE) || !sections.has(m.section) || !materials.has(m.material)) { fix(); return []; }
    const out = { ...m, kind: m.kind === 'truss' ? 'truss' as const : 'frame' as const };
    if (out.kind !== m.kind) fix();
    if (out.roll !== undefined && !finite(out.roll)) { fix(); delete out.roll; }
    if (out.offset && ((out.offset.frame !== 'global' && out.offset.frame !== 'local') || (out.offset.i && !vec(out.offset.i)) || (out.offset.j && !vec(out.offset.j)))) { fix(); delete out.offset; }
    for (const end of ['releaseI', 'releaseJ'] as const) if (!goodRelease(out[end])) { fix(); const r = cleanRelease(out[end]); if (r) out[end] = r; else delete out[end]; }
    if (out.behaviour !== undefined && out.behaviour !== 'tension' && out.behaviour !== 'compression') { fix(); delete out.behaviour; }
    if (out.name !== undefined && typeof out.name !== 'string') { fix(); delete out.name; }
    lengths.set(m.id, len);
    return [out];
  });
  x.shells = ids(list<ExchangeModel['shells'][number]>(input.shells), '#s').filter((s) => {
    const ok = Array.isArray(s.nodes) && s.nodes.length >= 3 && s.nodes.length <= 4 && new Set(s.nodes).size === s.nodes.length && s.nodes.every((n) => nodes.has(n))
      && finite(s.thickness) && s.thickness > 0 && materials.has(s.material);
    if (!ok) fix();
    return ok;
  });
  const shells = new Set(x.shells.map((s) => s.id));
  const supports = new Map<string, ExchangeModel['supports'][number]>();
  for (const s of list<ExchangeModel['supports'][number]>(input.supports)) {
    if (!s || !nodes.has(s.node)) { fix(); continue; }
    const fixed = Object.fromEntries(DOFS.map((d) => [d, s.fixed?.[d] === true])) as ExchangeModel['supports'][number]['fixed'];
    if (DOFS.some((d) => typeof s.fixed?.[d] !== 'boolean')) fix();
    const springs = Object.fromEntries(Object.entries(s.springs ?? {}).filter(([d, v]) => (DOFS as readonly string[]).includes(d) && finite(v) && v >= 0 ? true : (fix(), false)));
    const prev = supports.get(s.node);
    if (prev) {
      fix();
      for (const d of DOFS) prev.fixed[d] = prev.fixed[d] || fixed[d];
      prev.springs = { ...(prev.springs ?? {}), ...springs };
      if (!Object.keys(prev.springs).length) delete prev.springs;
    } else supports.set(s.node, { node: s.node, fixed, ...(Object.keys(springs).length ? { springs } : {}) });
  }
  x.supports = [...supports.values()];
  const memberIds = new Set(x.members.map((m) => m.id));
  x.loadCases = ids(list<ExchangeModel['loadCases'][number]>(input.loadCases), '#lc').map((raw) => {
    const named = typeof raw.name === 'string' ? raw : (fix(), { ...raw, name: raw.id });
    const c = CASE_TYPES.has(named.type) ? named : (fix(), { ...named, type: 'other' as const });
    if (!c.selfWeight) return c;
    if (!finite(c.selfWeight.factor) || !['X', 'Y', 'Z'].includes(c.selfWeight.axis)) { fix(); const { selfWeight: _s, ...rest } = c; return rest; }
    if (c.selfWeight.members?.some((m) => !memberIds.has(m))) { fix(); return { ...c, selfWeight: { ...c.selfWeight, members: c.selfWeight.members.filter((m) => memberIds.has(m)) } }; }
    return c;
  });
  const cases = new Set(x.loadCases.map((c) => c.id));
  x.loads = list<ExchangeModel['loads'][number]>(input.loads).flatMap((l): ExchangeModel['loads'] => {
    if (!l || !cases.has(l.case)) { fix(); return []; }
    switch (l.kind) {
      case 'nodal':
        return nodes.has(l.node) && vec(l.f) && vec(l.m) ? [l] : (fix(), []);
      case 'memberLine': {
        const len = lengths.get(l.member);
        if (len === undefined || !vec(l.q1) || !vec(l.q2) || !['local', 'global', 'projected'].includes(l.frame)) { fix(); return []; }
        if (l.a === undefined && l.b === undefined) return [l];
        let a = finite(l.a) ? l.a : 0, b = finite(l.b) ? l.b : len;
        const clamp = (v: number) => Math.min(len, Math.max(0, v));
        let q1 = l.q1, q2 = l.q2;
        if (a > b) { [a, b] = [b, a]; [q1, q2] = [q2, q1]; }
        const ca = clamp(a), cb = clamp(b);
        if (ca !== l.a || cb !== l.b) fix();
        return cb - ca > 1e-9 ? [{ ...l, q1, q2, a: ca, b: cb }] : (fix(), []);
      }
      case 'memberPoint': {
        const len = lengths.get(l.member);
        if (len === undefined || !vec(l.p) || (l.m !== undefined && !vec(l.m)) || !finite(l.a) || (l.frame !== 'local' && l.frame !== 'global')) { fix(); return []; }
        const a = Math.min(len, Math.max(0, l.a));
        if (a !== l.a) fix();
        return [{ ...l, a }];
      }
      case 'memberTemperature':
        return lengths.has(l.member) && [l.dt, l.dtz ?? 0, l.dty ?? 0].every(finite) ? [l] : (fix(), []);
      case 'area':
        return Array.isArray(l.outline) && l.outline.length >= 3 && l.outline.every(vec) && vec(l.f)
          ? [{ kind: 'area', case: l.case, outline: l.outline, f: l.f, ...(l.distribution === 'oneWay' ? { distribution: 'oneWay' as const } : {}) }] : (fix(), []);
      case 'shellPressure':
        return shells.has(l.shell) && finite(l.q) && (!l.dir || vec(l.dir)) && ['local', 'global', 'projected'].includes(l.frame) ? [l] : (fix(), []);
      default:
        fix();
        return [];
    }
  });
  x.combinations = ids(list<ExchangeModel['combinations'][number]>(input.combinations), '#c').flatMap((c) => {
    const factors = list<{ case: string; factor: number }>(c.factors).filter((f) => (f && cases.has(f.case) && finite(f.factor) ? true : (fix(), false)));
    return factors.length ? [{ ...c, name: typeof c.name === 'string' ? c.name : (fix(), c.id), factors }] : (fix(), []);
  });
  if (input.diaphragms !== undefined) {
    const held = new Set<string>();
    x.diaphragms = ids(list<NonNullable<ExchangeModel['diaphragms']>[number]>(input.diaphragms), '#d').flatMap((d) => {
      const given = Array.isArray(d.nodes) ? d.nodes : (fix(), []);
      const kept = [...new Set(given)].filter((n) => typeof n === 'string' && nodes.has(n) && !held.has(n));
      if (kept.length !== given.length) fix();
      if (kept.length < 2) { fix(); return []; }
      for (const n of kept) held.add(n);
      return [{ id: d.id, nodes: kept }];
    });
    if (!x.diaphragms.length) delete x.diaphragms;
  }
  if (input.mass !== undefined) {
    const m = input.mass as Partial<NonNullable<ExchangeModel['mass']>> | null;
    if (!m || typeof m !== 'object') { fix(); delete x.mass; }
    else {
      if (typeof m.elements !== 'boolean') fix();
      const seen = new Set<string>();
      const kept = list<{ case: string; factor: number }>(m.cases).filter((c) => (c && cases.has(c.case) && !seen.has(c.case) && finite(c.factor) && c.factor >= 0 ? (seen.add(c.case), true) : (fix(), false)));
      x.mass = { elements: m.elements !== false, cases: kept.map((c) => ({ case: c.case, factor: c.factor })) };
    }
  }
  if (input.levels !== undefined) {
    const given = list<NonNullable<ExchangeModel['levels']>[number]>(input.levels);
    const good = given.filter((l) => (l && typeof l.name === 'string' && finite(l.z) ? true : (fix(), false))).sort((a, b) => a.z - b.z);
    const kept = good.filter((l, k) => (k === 0 || l.z > good[k - 1]!.z ? true : (fix(), false))).map((l) => ({ name: l.name, z: l.z }));
    if (kept.length === good.length && kept.some((l, k) => l.name !== given[k]?.name || l.z !== given[k]?.z)) fix();
    x.levels = kept;
    if (!kept.length) delete x.levels;
  }
  return { model: x, repairs };
}
