import { DOFS, type ExchangeModel, type XLoad, type XMaterial, type XMember, type XRelease, type XSection, type XSupport } from './exchange';
import type { InteropLink } from './link';
import { memberLengths } from './to-json-model';

export type ChangeKind = 'node' | 'member' | 'shell' | 'support' | 'case' | 'loads' | 'combination';
export type ChangeOp = 'add' | 'remove' | 'change';

/**
 * One difference between the model on screen and the one a program sent. `ext` is the source's
 * id (for a support, its node's; for loads, their case's); `stb` the Stabileo id it matched.
 */
export interface Change {
  key: string;
  kind: ChangeKind;
  op: ChangeOp;
  ext: string;
  stb?: number;
  fields?: string[];
}

export interface ModelDiff {
  /** Generated cells cannot be updated independently after a change in connectivity. */
  replaceMesh?: boolean;
  changes: Change[];
  /** Source id → Stabileo id, for everything matched by the link or found in place. */
  matched: Record<'nodes' | 'members' | 'shells' | 'cases' | 'combinations', Map<string, number>>;
}

/** Positions closer than this (m) are the same point. */
export const POSITION_TOLERANCE = 1e-4;

const relClose = (a: number, b: number, tol = 5e-3) => Math.abs(a - b) <= tol * Math.max(Math.abs(a), Math.abs(b), 1e-30);
const norm = (s: string) => s.replace(/\s+/g, '').toUpperCase();

export function sameSection(a: XSection, b: XSection): boolean {
  if (a.catalogue && b.catalogue) return norm(a.catalogue) === norm(b.catalogue);
  if ((a.catalogue || b.catalogue) && norm(a.catalogue ?? a.name) === norm(b.catalogue ?? b.name)) return true;
  return relClose(a.a, b.a) && relClose(a.iy, b.iy) && relClose(a.iz, b.iz);
}

export function sameMaterial(a: XMaterial, b: XMaterial): boolean {
  // A source that specifies a catalogue grade can change strength without changing stiffness.
  if (b.gradeId && (a.gradeId !== b.gradeId || a.fy !== b.fy || a.fu !== b.fu || a.fc !== b.fc)) return false;
  return relClose(a.e, b.e) && relClose(a.rho, b.rho, 1e-2) && Math.abs(a.nu - b.nu) < 1e-3;
}

const releaseKey = (r?: XRelease) => `${r?.t ? 't' : ''}${r?.my ? 'y' : ''}${r?.mz ? 'z' : ''}`;
const angleDiff = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
const vecKey = (v?: readonly number[]) => (v ? v.map((c) => c.toFixed(4)).join(',') : '');

function supportKey(s?: XSupport): string {
  if (!s) return '';
  return DOFS.map((d) => (s.springs?.[d] ? `k${s.springs[d]!.toPrecision(6)}` : s.fixed[d] ? '1' : '0')).join('');
}

const r6 = (v: number) => (Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(6)) + 0);
const v6 = (v: readonly number[]) => v.map(r6);

/** A load written with Stabileo's ids, so loads from either side compare as text. */
function loadKey(l: XLoad, node: (id: string) => string, member: (id: string) => string, shell: (id: string) => string, length: (id: string) => number): string {
  switch (l.kind) {
    case 'nodal': return JSON.stringify(['n', node(l.node), v6(l.f), v6(l.m)]);
    case 'memberLine': {
      const L = length(l.member);
      const a = Math.min(L, Math.max(0, l.a ?? 0)), b = Math.min(L, Math.max(0, l.b ?? L));
      const span = a <= 1e-6 && b >= L - 1e-6 ? 'whole' : [r6(a), r6(b)];
      return JSON.stringify(['l', member(l.member), l.frame, v6(l.q1), v6(l.q2), span]);
    }
    case 'memberPoint': return JSON.stringify(['p', member(l.member), l.frame, v6(l.p), v6(l.m ?? [0, 0, 0]), r6(l.a)]);
    case 'memberTemperature': return JSON.stringify(['t', member(l.member), r6(l.dt), r6(l.dtz ?? 0), r6(l.dty ?? 0)]);
    case 'shellPressure': return JSON.stringify(['s', shell(l.shell), l.frame, r6(l.q), v6(l.dir ?? [0, 0, 0])]);
    case 'area': return JSON.stringify(['a', l.outline.map(v6), v6(l.f), l.distribution ?? 'twoWay']);
  }
}

const loadTarget = (l: XLoad) => (l.kind === 'nodal' ? `n:${l.node}` : l.kind === 'shellPressure' ? `s:${l.shell}` : l.kind === 'area' ? 'area' : `m:${l.member}`);

function grid(points: Iterable<{ id: string; x: number; y: number; z: number }>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const k = 1 / (POSITION_TOLERANCE * 10);
  for (const p of points) {
    const key = `${Math.round(p.x * k)},${Math.round(p.y * k)},${Math.round(p.z * k)}`;
    out.set(key, [...(out.get(key) ?? []), p.id]);
  }
  return out;
}

/**
 * What changed between `current` (the model on screen, Stabileo's ids as text, from
 * `exchangeFromModel`) and `incoming` (what the program sent, its ids), entity by entity.
 *
 * Entities pair by the link first, then by place: a node within `POSITION_TOLERANCE`, a member
 * between the same two nodes, a shell on the same nodes, a case or combination by name. Only
 * what the link names can be removed: what was drawn in Stabileo is never touched.
 */
export function diffModels(current: ExchangeModel, incoming: ExchangeModel, link: InteropLink | null): ModelDiff {
  const changes: Change[] = [];
  const matched: ModelDiff['matched'] = { nodes: new Map(), members: new Map(), shells: new Map(), cases: new Map(), combinations: new Map() };
  const curNodes = new Map(current.nodes.map((n) => [n.id, n]));
  const curMembers = new Map(current.members.map((m) => [m.id, m]));
  const curShells = new Map(current.shells.map((s) => [s.id, s]));
  const shellStb = (id: string) => (id.startsWith('P') ? -Number(id.slice(1)) : Number(id.slice(1)));
  const shellCur = (stb: number) => `${stb < 0 ? 'P' : 'Q'}${Math.abs(stb)}`;
  const curCases = new Map(current.loadCases.map((c) => [c.id, c]));
  const curCombos = new Map(current.combinations.map((c) => [c.id, c]));

  const claim = <T>(family: keyof ModelDiff['matched'], taken: Set<number>, ext: string, stb: number | undefined, exists: (id: number) => T | undefined) => {
    if (stb === undefined || taken.has(stb) || !exists(stb)) return false;
    matched[family].set(ext, stb);
    taken.add(stb);
    return true;
  };

  const takenNodes = new Set<number>();
  for (const n of incoming.nodes) claim('nodes', takenNodes, n.id, link?.nodes[n.id], (id) => curNodes.get(String(id)));
  const free = grid(current.nodes.filter((n) => !takenNodes.has(Number(n.id))));
  const kk = 1 / (POSITION_TOLERANCE * 10);
  for (const n of incoming.nodes) {
    if (matched.nodes.has(n.id)) continue;
    const ix = Math.round(n.x * kk), iy = Math.round(n.y * kk), iz = Math.round(n.z * kk);
    let found: number | undefined;
    for (let dx = -1; dx <= 1 && found === undefined; dx++) for (let dy = -1; dy <= 1 && found === undefined; dy++) for (let dz = -1; dz <= 1 && found === undefined; dz++) {
      for (const id of free.get(`${ix + dx},${iy + dy},${iz + dz}`) ?? []) {
        const c = curNodes.get(id)!;
        if (!takenNodes.has(Number(id)) && Math.hypot(c.x - n.x, c.y - n.y, c.z - n.z) <= POSITION_TOLERANCE) { found = Number(id); break; }
      }
    }
    claim('nodes', takenNodes, n.id, found, (id) => curNodes.get(String(id)));
  }
  for (const n of incoming.nodes) {
    const stb = matched.nodes.get(n.id);
    if (stb === undefined) { changes.push({ key: `node:${n.id}`, kind: 'node', op: 'add', ext: n.id }); continue; }
    const c = curNodes.get(String(stb))!;
    if (Math.hypot(c.x - n.x, c.y - n.y, c.z - n.z) > POSITION_TOLERANCE) changes.push({ key: `node:${n.id}`, kind: 'node', op: 'change', ext: n.id, stb, fields: ['position'] });
  }

  const nodeAsStb = (ext: string) => matched.nodes.get(ext);
  const takenMembers = new Set<number>();
  for (const m of incoming.members) claim('members', takenMembers, m.id, link?.members[m.id], (id) => curMembers.get(String(id)));
  const byEnds = new Map<string, string[]>();
  for (const c of current.members) {
    if (takenMembers.has(Number(c.id))) continue;
    const key = [c.i, c.j].sort().join('|');
    byEnds.set(key, [...(byEnds.get(key) ?? []), c.id]);
  }
  for (const m of incoming.members) {
    if (matched.members.has(m.id)) continue;
    const i = nodeAsStb(m.i), j = nodeAsStb(m.j);
    if (i === undefined || j === undefined) continue;
    const pick = (byEnds.get([String(i), String(j)].sort().join('|')) ?? []).find((id) => !takenMembers.has(Number(id)));
    claim('members', takenMembers, m.id, pick === undefined ? undefined : Number(pick), (id) => curMembers.get(String(id)));
  }
  const curSection = new Map(current.sections.map((s) => [s.id, s]));
  const inSection = new Map(incoming.sections.map((s) => [s.id, s]));
  const curMaterial = new Map(current.materials.map((s) => [s.id, s]));
  const inMaterial = new Map(incoming.materials.map((s) => [s.id, s]));
  for (const m of incoming.members) {
    const stb = matched.members.get(m.id);
    if (stb === undefined) { changes.push({ key: `member:${m.id}`, kind: 'member', op: 'add', ext: m.id }); continue; }
    const fields = memberFields(curMembers.get(String(stb))!, m, nodeAsStb, curSection, inSection, curMaterial, inMaterial);
    if (fields.length) changes.push({ key: `member:${m.id}`, kind: 'member', op: 'change', ext: m.id, stb, fields });
  }

  const takenShells = new Set<number>();
  for (const s of incoming.shells) claim('shells', takenShells, s.id, link?.shells[s.id], (id) => curShells.get(shellCur(id)));
  const byShellNodes = new Map<string, string>();
  for (const c of current.shells) if (!takenShells.has(shellStb(c.id))) byShellNodes.set([...c.nodes].sort().join('|'), c.id);
  for (const s of incoming.shells) {
    if (matched.shells.has(s.id)) continue;
    const ns = s.nodes.map(nodeAsStb);
    if (ns.some((n) => n === undefined)) continue;
    const hit = byShellNodes.get(ns.map(String).sort().join('|'));
    claim('shells', takenShells, s.id, hit === undefined ? undefined : shellStb(hit), (id) => curShells.get(shellCur(id)));
  }
  for (const s of incoming.shells) {
    const stb = matched.shells.get(s.id);
    if (stb === undefined) { changes.push({ key: `shell:${s.id}`, kind: 'shell', op: 'add', ext: s.id }); continue; }
    const c = curShells.get(shellCur(stb))!;
    const fields: string[] = [];
    if (s.nodes.map((n) => String(nodeAsStb(n))).join('|') !== c.nodes.join('|')) fields.push('nodes');
    if (!relClose(c.thickness, s.thickness, 1e-4)) fields.push('thickness');
    const cm = curMaterial.get(c.material), im = inMaterial.get(s.material);
    if (cm && im && !sameMaterial(cm, im)) fields.push('material');
    if (fields.length) changes.push({ key: `shell:${s.id}`, kind: 'shell', op: 'change', ext: s.id, stb, fields });
  }

  const curSupport = new Map(current.supports.map((s) => [Number(s.node), s]));
  for (const n of incoming.source?.supports === 'absent' ? [] : incoming.nodes) {
    const stb = matched.nodes.get(n.id);
    const want = incoming.supports.find((s) => s.node === n.id);
    const have = stb === undefined ? undefined : curSupport.get(stb);
    if (supportKey(want) === supportKey(have)) continue;
    changes.push({ key: `support:${n.id}`, kind: 'support', op: !have ? 'add' : !want ? 'remove' : 'change', ext: n.id, ...(stb !== undefined ? { stb } : {}) });
  }

  const takenCases = new Set<number>();
  for (const c of incoming.loadCases) claim('cases', takenCases, c.id, link?.cases[c.id], (id) => curCases.get(String(id)));
  for (const c of incoming.loadCases) {
    if (matched.cases.has(c.id)) continue;
    const hit = current.loadCases.find((k) => !takenCases.has(Number(k.id)) && norm(k.name) === norm(c.name));
    claim('cases', takenCases, c.id, hit ? Number(hit.id) : undefined, (id) => curCases.get(String(id)));
  }
  const memberAsStb = (ext: string) => { const id = matched.members.get(ext); return id === undefined ? `+${ext}` : String(id); };
  const nodeKey = (ext: string) => { const id = matched.nodes.get(ext); return id === undefined ? `+${ext}` : String(id); };
  const shellKey = (ext: string) => { const id = matched.shells.get(ext); return id === undefined ? `+${ext}` : shellCur(id); };
  const inLength = memberLengths(incoming), curLength = memberLengths(current);
  // Rhino supplies nodal loads only. Surface pressures on its generated cells belong to Stabileo.
  const rhino = incoming.source?.format === 'rhino';
  const linkedTargets = new Set<string>(['area',
    ...[...matched.nodes.values()].map((id) => `n:${id}`),
    ...[...matched.members.values()].map((id) => `m:${id}`),
    ...(rhino ? [] : [...matched.shells.values()].map((id) => `s:${shellCur(id)}`)),
  ]);
  for (const c of incoming.loadCases) {
    const stb = matched.cases.get(c.id);
    if (stb === undefined) {
      changes.push({ key: `case:${c.id}`, kind: 'case', op: 'add', ext: c.id });
      if (incoming.loads.some((l) => l.case === c.id)) changes.push({ key: `loads:${c.id}`, kind: 'loads', op: 'add', ext: c.id });
      continue;
    }
    const cur = curCases.get(String(stb))!;
    const fields: string[] = [];
    if (cur.name !== c.name) fields.push('name');
    if (cur.type !== c.type) fields.push('type');
    if (JSON.stringify(cur.selfWeight ? [cur.selfWeight.axis, r6(cur.selfWeight.factor)] : null) !== JSON.stringify(c.selfWeight ? [c.selfWeight.axis, r6(c.selfWeight.factor)] : null)) fields.push('selfWeight');
    if (fields.length) changes.push({ key: `case:${c.id}`, kind: 'case', op: 'change', ext: c.id, stb, fields });
    const want = incoming.loads.filter((l) => l.case === c.id).map((l) => loadKey(l, nodeKey, memberAsStb, shellKey, (m) => inLength.get(m) ?? 0)).sort();
    const have = current.loads.filter((l) => l.case === String(stb) && linkedTargets.has(loadTarget(l)))
      .map((l) => loadKey(l, (x) => x, (x) => x, (x) => x, (m) => curLength.get(m) ?? 0)).sort();
    if (want.join('\n') !== have.join('\n')) changes.push({ key: `loads:${c.id}`, kind: 'loads', op: have.length ? 'change' : 'add', ext: c.id, stb, fields: [`${have.length}→${want.length}`] });
  }

  const takenCombos = new Set<number>();
  for (const c of incoming.combinations) claim('combinations', takenCombos, c.id, link?.combinations[c.id], (id) => curCombos.get(String(id)));
  for (const c of incoming.combinations) {
    if (matched.combinations.has(c.id)) continue;
    const hit = current.combinations.find((k) => !takenCombos.has(Number(k.id)) && norm(k.name) === norm(c.name));
    claim('combinations', takenCombos, c.id, hit ? Number(hit.id) : undefined, (id) => curCombos.get(String(id)));
  }
  const caseAsStb = (ext: string) => { const id = matched.cases.get(ext); return id === undefined ? `+${ext}` : String(id); };
  for (const c of incoming.combinations) {
    const stb = matched.combinations.get(c.id);
    if (stb === undefined) { changes.push({ key: `combination:${c.id}`, kind: 'combination', op: 'add', ext: c.id }); continue; }
    const cur = curCombos.get(String(stb))!;
    const factors = (fs: ReadonlyArray<{ case: string; factor: number }>, map: (id: string) => string) => fs.map((f) => `${map(f.case)}:${r6(f.factor)}`).sort().join(',');
    const fields: string[] = [];
    if (cur.name !== c.name) fields.push('name');
    if (factors(cur.factors, (x) => x) !== factors(c.factors, caseAsStb)) fields.push('factors');
    if (fields.length) changes.push({ key: `combination:${c.id}`, kind: 'combination', op: 'change', ext: c.id, stb, fields });
  }

  if (link) {
    const gone = (family: 'nodes' | 'members' | 'shells' | 'cases' | 'combinations', kind: ChangeKind, present: Set<string>) => {
      for (const [ext, stb] of Object.entries(link[family])) {
        if (present.has(ext) || [...matched[family].values()].includes(stb)) continue;
        const exists = family === 'nodes' ? curNodes.has(String(stb)) : family === 'members' ? curMembers.has(String(stb))
          : family === 'shells' ? curShells.has(shellCur(stb)) : family === 'cases' ? curCases.has(String(stb)) : curCombos.has(String(stb));
        if (exists) changes.push({ key: `${kind}:${ext}`, kind, op: 'remove', ext, stb });
      }
    };
    gone('members', 'member', new Set(incoming.members.map((m) => m.id)));
    gone('shells', 'shell', new Set(incoming.shells.map((m) => m.id)));
    gone('combinations', 'combination', new Set(incoming.combinations.map((m) => m.id)));
    gone('cases', 'case', new Set(incoming.loadCases.map((m) => m.id)));
    const removedMembers = new Set(changes.filter((c) => c.kind === 'member' && c.op === 'remove').map((c) => String(c.stb)));
    const removedShells = new Set(changes.filter((c) => c.kind === 'shell' && c.op === 'remove').map((c) => shellCur(c.stb!)));
    const stillUsed = new Set<string>();
    for (const m of current.members) if (!removedMembers.has(m.id)) { stillUsed.add(m.i); stillUsed.add(m.j); }
    for (const s of current.shells) if (!removedShells.has(s.id)) for (const n of s.nodes) stillUsed.add(n);
    const present = new Set(incoming.nodes.map((n) => n.id));
    for (const [ext, stb] of Object.entries(link.nodes)) {
      if (present.has(ext) || [...matched.nodes.values()].includes(stb) || !curNodes.has(String(stb)) || stillUsed.has(String(stb))) continue;
      changes.push({ key: `node:${ext}`, kind: 'node', op: 'remove', ext, stb });
    }
  }
  if (rhino && link && changes.some(c => c.kind === 'shell' && (c.op !== 'change' || c.fields?.includes('nodes')))) {
    return { changes, matched, replaceMesh: true };
  }
  return { changes, matched };
}

function memberFields(
  cur: XMember, inc: XMember, nodeAsStb: (ext: string) => number | undefined,
  curSection: ReadonlyMap<string, XSection>, inSection: ReadonlyMap<string, XSection>,
  curMaterial: ReadonlyMap<string, XMaterial>, inMaterial: ReadonlyMap<string, XMaterial>,
): string[] {
  const fields: string[] = [];
  const i = nodeAsStb(inc.i), j = nodeAsStb(inc.j);
  const sameWay = String(i) === cur.i && String(j) === cur.j;
  if (!sameWay) fields.push('nodes');
  const cs = curSection.get(cur.section), is = inSection.get(inc.section);
  if (!cs || !is || !sameSection(cs, is)) fields.push('section');
  const cm = curMaterial.get(cur.material), im = inMaterial.get(inc.material);
  if (!cm || !im || !sameMaterial(cm, im)) fields.push('material');
  if (cur.kind !== inc.kind) fields.push('kind');
  if (sameWay && angleDiff(cur.roll ?? 0, inc.roll ?? 0) > 0.01) fields.push('roll');
  if (sameWay && (releaseKey(cur.releaseI) !== releaseKey(inc.releaseI) || releaseKey(cur.releaseJ) !== releaseKey(inc.releaseJ))) fields.push('releases');
  if ((cur.behaviour ?? '') !== (inc.behaviour ?? '')) fields.push('behaviour');
  const off = (m: XMember) => (m.offset ? `${m.offset.frame}|${vecKey(m.offset.i)}|${vecKey(m.offset.j)}` : '');
  if (sameWay && off(cur) !== off(inc)) fields.push('offset');
  return fields;
}
