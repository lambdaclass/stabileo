import { modelStore, uiStore } from '../store';
import type { LoadCaseType, Material, Release } from '../store/model.svelte';
import { loadFixture, replayLoad, replaySupport, type FixtureLoader } from '../templates/load-fixture';
import { jsonLoad, jsonMaterial, jsonSection, memberLengths, supportRow, toJSONModel } from './to-json-model';
import { exchangeFromModel, sectionToExchange } from './from-model';
import { diffModels, sameMaterial, sameSection, type Change, type ModelDiff } from './diff';
import { emptyLink, findLink, linkGroup, LINK_KIND, type InteropLink } from './link';
import { kindOfMaterial } from './material-kind';
import type { ExchangeModel, XMaterial, XMember } from './exchange';
import { areaDefinition, membersUnder, type AreaLoad, type AreaSource } from './area-loads';
import { syncDefinedLoads } from '../store/defined-loads';

export interface LinkTarget { program: string; document: string }

type Api = FixtureLoader & { addPlate(nodes: number[], m: number, t: number): number; addQuad(nodes: number[], m: number, t: number): number };

const identity = { get: (id: number) => id } as unknown as ReadonlyMap<number, number>;
const identityMaps = { nodes: identity, elements: identity, plates: identity, quads: identity };

function now(): string { return new Date().toISOString(); }

/**
 * Replace the model on screen with one a program sent, as one undo step, and remember where every
 * entity came from (`link.ts`), so the next read from the same document is a list of changes.
 */
export function installLinked(model: ExchangeModel, target: LinkTarget): { nodes: number; elements: number; unplacedAreas: number } {
  const { json } = toJSONModel(model);
  const base = modelStore.fixtureApi() as unknown as Api;
  const made = { nodes: [] as number[], elements: [] as number[], plates: [] as number[], quads: [] as number[] };
  const api = Object.assign(Object.create(base) as Api, {
    addNode: (x: number, y: number, z?: number) => { const id = base.addNode(x, y, z); made.nodes.push(id); return id; },
    addElement: (i: number, j: number, t?: 'frame' | 'truss') => { const id = base.addElement(i, j, t); made.elements.push(id); return id; },
    addPlate: (n: number[], m: number, t: number) => { const id = base.addPlate(n, m, t); made.plates.push(id); return id; },
    addQuad: (n: number[], m: number, t: number) => { const id = base.addQuad(n, m, t); made.quads.push(id); return id; },
  });
  modelStore.batch(() => {
    modelStore.clear();
    modelStore.bulkMutate(() => { loadFixture(json, api as never); });
    for (const id of [...modelStore.sections.keys()]) modelStore.removeSection(id);
    for (const id of [...modelStore.materials.keys()]) modelStore.removeMaterial(id);
    const link = emptyLink(target.program, target.document, now());
    model.nodes.forEach((n, k) => { if (made.nodes[k] !== undefined) link.nodes[n.id] = made.nodes[k]; });
    model.members.forEach((m, k) => { if (made.elements[k] !== undefined) link.members[m.id] = made.elements[k]; });
    const tri = model.shells.filter((s) => s.nodes.length === 3), quad = model.shells.filter((s) => s.nodes.length !== 3);
    tri.forEach((s, k) => { if (made.plates[k] !== undefined) link.shells[s.id] = -made.plates[k]; });
    quad.forEach((s, k) => { if (made.quads[k] !== undefined) link.shells[s.id] = made.quads[k]; });
    model.loadCases.forEach((c, k) => { const lc = modelStore.model.loadCases[k]; if (lc) link.cases[c.id] = lc.id; });
    const stated = model.combinations.filter((c) => c.factors.some((f) => model.loadCases.some((lc) => lc.id === f.case)));
    stated.forEach((c, k) => { const lc = modelStore.model.combinations[k]; if (lc) link.combinations[c.id] = lc.id; });
    writeLink(link, null);
    placeAreaLoads(model.loads.filter((l): l is AreaLoad => l.kind === 'area'), (c) => link.cases[c], target);
  });
  modelStore.refreshCanonicalSections();
  uiStore.useNative3DPresentation();
  modelStore.bumpModelVersion();
  return { nodes: modelStore.nodes.size, elements: modelStore.elements.size, unplacedAreas: unplacedAreaLoads(target) };
}

/**
 * Area loads as floor load definitions on the members under each outline, marked with where they
 * came from so the next read sees them as area loads. Returns how many found no member to carry them.
 */
function placeAreaLoads(loads: readonly AreaLoad[], caseOf: (ext: string) => number | undefined, target: LinkTarget): number {
  let lost = 0;
  for (const l of loads) {
    const caseId = caseOf(l.case);
    if (caseId === undefined) { lost++; continue; }
    const members = membersUnder(l.outline, modelStore.model.nodes, modelStore.elements.values());
    if (!members.length) lost++;
    modelStore.addGroup(`${target.program} area load`, 'floorLoad', { elements: members }, { data: areaDefinition(l, caseId, target) as unknown as Record<string, unknown> });
  }
  if (loads.length) syncDefinedLoads();
  return lost;
}

/** Each area load from the document carried again by the members now under its outline: geometry the update moved or added included. */
function refreshAreaMembers(target: LinkTarget): void {
  let any = false;
  for (const g of [...modelStore.model.groups.values()]) {
    const d = g.data as { interop?: AreaSource } | undefined;
    if (g.kind !== 'floorLoad' || d?.interop?.program !== target.program || d.interop.document !== target.document) continue;
    any = true;
    const members = membersUnder(d.interop.outline, modelStore.model.nodes, modelStore.elements.values());
    const now = [...(g.members.elements ?? [])].sort((a, b) => a - b);
    if (members.length === now.length && members.every((id, k) => id === now[k])) continue;
    modelStore.setGroupMembers(g.id, { elements: members });
  }
  if (any) syncDefinedLoads();
}

/** Area loads from a document that no member carries now: kept, and shown by the floor load's own report, so none is lost unseen. */
export function unplacedAreaLoads(target: LinkTarget): number {
  let n = 0;
  for (const g of modelStore.model.groups.values()) {
    const d = g.data as { interop?: AreaSource } | undefined;
    if (g.kind === 'floorLoad' && d?.interop?.program === target.program && d.interop.document === target.document && !(g.members.elements ?? []).length) n++;
  }
  return n;
}

function writeLink(link: InteropLink, groupId: number | null): void {
  const g = linkGroup(link);
  if (groupId !== null && modelStore.model.groups.has(groupId)) {
    modelStore.setGroupMembers(groupId, g.members);
    modelStore.setGroupData(groupId, g.data);
    modelStore.renameGroup(groupId, g.name);
  } else {
    modelStore.addGroup(g.name, LINK_KIND, g.members, { origin: 'derived', data: g.data });
  }
}

/** The model on screen against what a program sent, paired through the document's link. */
export function diffWithModel(incoming: ExchangeModel, target: LinkTarget): { diff: ModelDiff; link: InteropLink | null } {
  const found = findLink(modelStore.model, target.program, target.document);
  const current = exchangeFromModel(modelStore.model, { includeSelfWeight: false }).model;
  return { diff: diffModels(current, incoming, found?.link ?? null), link: found?.link ?? null };
}

export interface ApplyOutcome {
  applied: number;
  /** Area loads the model keeps that no member carries (`unplacedAreaLoads`). */
  unplacedAreas: number;
  /** Changes left out because something they need was not accepted or is not there. */
  skipped: Change[];
}

/**
 * The accepted changes applied to the model on screen as one undo step, and the link brought up
 * to date. A member or shell taken brings the new nodes it stands on; a load on something new
 * that was not taken is left out, and so is a node a member that stays still uses.
 */
export function applyChanges(incoming: ExchangeModel, diff: ModelDiff, accepted: ReadonlySet<string>, target: LinkTarget): ApplyOutcome {
  const api = modelStore.fixtureApi() as unknown as Api;
  if (diff.replaceMesh) return { applied: 0, skipped: diff.changes.filter(c => accepted.has(c.key)), unplacedAreas: unplacedAreaLoads(target) };
  const rhino = incoming.source?.format === 'rhino';
  const take = new Set(accepted);
  const byKey = new Map(diff.changes.map((c) => [c.key, c]));
  const inNode = new Map(incoming.nodes.map((n) => [n.id, n]));
  const inMember = new Map(incoming.members.map((m) => [m.id, m]));
  const inShell = new Map(incoming.shells.map((s) => [s.id, s]));
  const inSection = new Map(incoming.sections.map((s) => [s.id, s]));
  const inMaterial = new Map(incoming.materials.map((s) => [s.id, s]));
  const inCase = new Map(incoming.loadCases.map((s) => [s.id, s]));
  for (const c of diff.changes) {
    if (!take.has(c.key) || c.op !== 'add') continue;
    const needs = c.kind === 'member' ? [inMember.get(c.ext)!.i, inMember.get(c.ext)!.j] : c.kind === 'shell' ? inShell.get(c.ext)!.nodes : [];
    for (const n of needs) if (byKey.get(`node:${n}`)?.op === 'add') take.add(`node:${n}`);
  }
  const chosen = diff.changes.filter((c) => take.has(c.key));
  const of = (kind: Change['kind'], op?: Change['op']) => chosen.filter((c) => c.kind === kind && (!op || c.op === op));
  const skipped: Change[] = [];
  let applied = 0;

  const nodes = new Map(diff.matched.nodes), members = new Map(diff.matched.members), shells = new Map(diff.matched.shells);
  const cases = new Map(diff.matched.cases), combos = new Map(diff.matched.combinations);
  const sectionIds = new Map<string, number>(), materialIds = new Map<string, number>();

  const sectionFor = (ext: string): number => {
    const want = inSection.get(ext)!;
    if (!sectionIds.has(ext)) {
      const hit = [...modelStore.sections.values()].find((s) => sameSection(sectionToExchange(s), want) && s.name.replace(/\s+/g, '').toUpperCase() === want.name.replace(/\s+/g, '').toUpperCase());
      const { id: _id, ...row } = jsonSection(want, 0);
      sectionIds.set(ext, hit ? hit.id : modelStore.addSection(row as never));
    }
    return sectionIds.get(ext)!;
  };
  const materialFor = (ext: string): number => {
    const want = inMaterial.get(ext)!;
    if (!materialIds.has(ext)) {
      const hit = [...modelStore.materials.values()].find((m) => m.name === want.name && sameMaterial(materialAsExchange(m), want));
      const { id: _id, ...row } = jsonMaterial(want, 0);
      materialIds.set(ext, hit ? hit.id : modelStore.addMaterial(row as never));
    }
    return materialIds.get(ext)!;
  };
  const memberPatch = (m: XMember) => ({
    type: m.kind,
    rollAngle: m.roll ?? 0, localYx: undefined, localYy: undefined, localYz: undefined,
    releaseI: release(m.releaseI), releaseJ: release(m.releaseJ),
    behaviour: m.behaviour === 'tension' ? 'tensionOnly' as const : m.behaviour === 'compression' ? 'compressionOnly' as const : undefined,
    offset: m.offset ? {
      frame: m.offset.frame,
      ...(m.offset.i ? { i: { x: m.offset.i[0], y: m.offset.i[1], z: m.offset.i[2] } } : {}),
      ...(m.offset.j ? { j: { x: m.offset.j[0], y: m.offset.j[1], z: m.offset.j[2] } } : {}),
    } : undefined,
  });

  modelStore.batch(() => {
    for (const c of of('node')) {
      const n = inNode.get(c.ext);
      if (c.op === 'add' && n) { nodes.set(c.ext, modelStore.addNode(n.x, n.y, n.z)); applied++; }
      if (c.op === 'change' && n) { modelStore.updateNode(c.stb!, n.x, n.y, n.z); applied++; }
    }
    for (const c of of('member', 'remove')) { modelStore.removeElement(c.stb!); members.delete(c.ext); applied++; }
    for (const c of of('shell', 'remove')) { removeShell(c.stb!); shells.delete(c.ext); applied++; }
    for (const c of [...of('member', 'add'), ...of('member', 'change')]) {
      const m = inMember.get(c.ext)!;
      const i = nodes.get(m.i), j = nodes.get(m.j);
      if (i === undefined || j === undefined) { skipped.push(c); continue; }
      const id = c.op === 'add' ? modelStore.addElement(i, j, m.kind) : c.stb!;
      if (c.op === 'add' || c.fields?.includes('section')) modelStore.updateElementSection(id, sectionFor(m.section));
      if (c.op === 'add' || c.fields?.includes('material')) modelStore.updateElementMaterial(id, materialFor(m.material));
      modelStore.updateElement(id, { ...memberPatch(m), nodeI: i, nodeJ: j } as never);
      members.set(c.ext, id);
      applied++;
    }
    const shellChanges = of('shell', 'change');
    if (rhino && shellChanges.length) {
      // Keep shell ids, local loads and offsets when only the properties changed.
      const edits = shellChanges.map(c => {
        const s = inShell.get(c.ext)!;
        return { id: c.stb!, data: { thickness: s.thickness, materialId: materialFor(s.material) } };
      });
      modelStore.bulkShells(() => {
        for (const { id, data } of edits) {
          if (id < 0) modelStore.updatePlate(-id, data);
          else modelStore.updateQuad(id, data);
        }
      });
      applied += edits.length;
    }
    for (const c of [...of('shell', 'add'), ...(rhino ? [] : shellChanges)]) {
      const s = inShell.get(c.ext)!;
      const ns = s.nodes.map((n) => nodes.get(n));
      if (ns.some((n) => n === undefined)) { skipped.push(c); continue; }
      if (c.op === 'change') removeShell(c.stb!);
      const mat = materialFor(s.material);
      shells.set(c.ext, ns.length === 3 ? -api.addPlate(ns as number[], mat, s.thickness) : api.addQuad(ns as number[], mat, s.thickness));
      applied++;
    }
    for (const c of of('node', 'remove')) {
      const used = [...modelStore.elements.values()].some((e) => e.nodeI === c.stb || e.nodeJ === c.stb)
        || [...modelStore.model.plates.values(), ...modelStore.model.quads.values()].some((p) => p.nodes.includes(c.stb!));
      if (used) { skipped.push(c); continue; }
      modelStore.removeNode(c.stb!);
      nodes.delete(c.ext);
      applied++;
    }
    for (const c of of('support')) {
      const node = nodes.get(c.ext);
      if (node === undefined) { skipped.push(c); continue; }
      for (const s of [...modelStore.supports.values()]) if (s.nodeId === node) modelStore.removeSupport(s.id);
      const want = incoming.supports.find((s) => s.node === c.ext);
      if (want) replaySupport(supportRow(0, node, want), api, node, () => undefined);
      applied++;
    }
    for (const c of [...of('case', 'add'), ...of('case', 'change')]) {
      const lc = inCase.get(c.ext)!;
      const type = (lc.type === 'other' ? '' : lc.type) as LoadCaseType;
      const id = c.op === 'add' ? modelStore.addLoadCase(lc.name, type) : c.stb!;
      if (c.op === 'change' && c.fields?.includes('name')) modelStore.updateLoadCase(id, lc.name);
      if (c.op === 'change' && c.fields?.includes('type')) modelStore.updateLoadCaseType(id, type);
      if (c.op === 'add' || c.fields?.includes('selfWeight')) setSelfWeight(id, lc.selfWeight, members);
      cases.set(c.ext, id);
      applied++;
    }
    const shellIds = new Map([...shells].map(([ext, id]) => [ext, Math.abs(id)]));
    const incomingLengths = memberLengths(incoming);
    const triangles = new Set([...shells].filter(([, id]) => id < 0).map(([ext]) => ext));
    const replaceLoads = (ext: string, caseId: number): number => {
      const ownNodes = new Set(nodes.values()), ownMembers = new Set(members.values()), ownShells = new Set(shells.values());
      const stale = modelStore.loads.filter((l) => {
        const d = l.data as unknown as Record<string, unknown>;
        if ((d.caseId ?? 1) !== caseId || typeof d.fromDef === 'number') return false;
        if (typeof d.nodeId === 'number') return ownNodes.has(d.nodeId);
        if (typeof d.elementId === 'number') return ownMembers.has(d.elementId);
        if (typeof d.quadId === 'number') return !rhino && ownShells.has(d.on === 'plate' ? -d.quadId : d.quadId);
        return false;
      }).map((l) => (l.data as { id: number }).id);
      modelStore.removeLoads(stale);
      for (const g of [...modelStore.model.groups.values()]) {
        const d = g.data as { caseId?: number; interop?: { program?: string; document?: string } } | undefined;
        if (g.kind === 'floorLoad' && d?.caseId === caseId && d.interop?.program === target.program && d.interop.document === target.document) modelStore.removeGroup(g.id);
      }
      let lost = placeAreaLoads(incoming.loads.filter((l): l is AreaLoad => l.case === ext && l.kind === 'area'), () => caseId, target);
      for (const l of incoming.loads) {
        if (l.case !== ext || l.kind === 'area') continue;
        const row = jsonLoad(l, caseId, { nodes, members, shells: shellIds, triangles, lengths: incomingLengths });
        if (row) replayLoad(row, api, identityMaps); else lost++;
      }
      return lost;
    };
    for (const c of of('loads')) {
      const caseId = cases.get(c.ext);
      if (caseId === undefined) { skipped.push(c); continue; }
      const lost = replaceLoads(c.ext, caseId);
      if (lost) skipped.push({ ...c, fields: [...(c.fields ?? []), `lost:${lost}`] });
      applied++;
    }
    for (const c of [...of('combination', 'add'), ...of('combination', 'change')]) {
      const k = incoming.combinations.find((x) => x.id === c.ext)!;
      const factors = k.factors.filter((f) => cases.has(f.case)).map((f) => ({ caseId: cases.get(f.case)!, factor: f.factor }));
      if (!factors.length) { skipped.push(c); continue; }
      if (c.op === 'add') combos.set(c.ext, modelStore.addCombination(k.name, factors));
      else modelStore.updateCombination(c.stb!, { name: k.name, factors });
      applied++;
    }
    for (const c of of('combination', 'remove')) { modelStore.removeCombination(c.stb!); combos.delete(c.ext); applied++; }
    for (const c of of('case', 'remove')) {
      if (rhino && modelStore.loads.some(l => l.type === 'surface3d' && (l.data.caseId ?? 1) === c.stb)) {
        skipped.push(c);
        continue;
      }
      modelStore.removeLoadCase(c.stb!);
      cases.delete(c.ext);
      applied++;
    }

    refreshAreaMembers(target);
    const loadsChanged = new Set(diff.changes.filter((c) => c.kind === 'loads').map((c) => c.ext));
    const settled = new Set(incoming.loadCases.map((c) => c.id).filter((id) => !loadsChanged.has(id) && cases.has(id)));
    if (settled.size) {
      const sofar = emptyLink(target.program, target.document, now());
      for (const [k, v] of nodes) sofar.nodes[k] = v;
      for (const [k, v] of members) sofar.members[k] = v;
      for (const [k, v] of shells) sofar.shells[k] = v;
      for (const [k, v] of cases) sofar.cases[k] = v;
      for (const [k, v] of combos) sofar.combinations[k] = v;
      const again = diffModels(exchangeFromModel(modelStore.model, { includeSelfWeight: false }).model, incoming, sofar);
      for (const c of again.changes) if (c.kind === 'loads' && settled.has(c.ext)) replaceLoads(c.ext, cases.get(c.ext)!);
    }
    const found = findLink(modelStore.model, target.program, target.document);
    const link = emptyLink(target.program, target.document, now());
    const keep = <T extends number>(into: Record<string, number>, from: Map<string, T>) => { for (const [k, v] of from) into[k] = v; };
    if (found) for (const f of ['nodes', 'members', 'shells', 'cases', 'combinations'] as const) Object.assign(link[f], found.link[f]);
    keep(link.nodes, nodes); keep(link.members, members); keep(link.shells, shells); keep(link.cases, cases); keep(link.combinations, combos);
    for (const c of chosen) if (c.op === 'remove' && !skipped.includes(c)) {
      const f = ({ node: 'nodes', member: 'members', shell: 'shells', case: 'cases', combination: 'combinations' } as const)[c.kind as 'node'];
      if (f) delete link[f][c.ext];
    }
    writeLink(link, found?.groupId ?? null);
  });
  modelStore.refreshCanonicalSections();
  modelStore.bumpModelVersion();
  return { applied, skipped, unplacedAreas: unplacedAreaLoads(target) };
}

function release(r?: { t?: boolean; my?: boolean; mz?: boolean }): Release {
  return { my: !!r?.my, mz: !!r?.mz, t: !!r?.t };
}

function removeShell(stb: number): void {
  if (stb < 0) modelStore.removePlate(-stb); else modelStore.removeQuad(stb);
}

function materialAsExchange(m: Material): XMaterial {
  const { name, e, nu, rho, gradeId, fy, fu, fc } = m;
  return { id: '', name, kind: kindOfMaterial(m), e, nu, rho, gradeId, fy, fu, fc };
}

function setSelfWeight(caseId: number, sw: ExchangeModel['loadCases'][number]['selfWeight'], members: ReadonlyMap<string, number>): void {
  const rules = (modelStore.model.analysis?.selfWeight ?? []).filter((r) => r.caseId !== caseId);
  if (sw) rules.push({
    caseId, direction: sw.axis, factor: sw.factor,
    ...(sw.members ? { elements: sw.members.map((m) => members.get(m)).filter((m): m is number => m !== undefined) } : {}),
  });
  modelStore.setAnalysis({ selfWeight: rules.length ? rules : undefined });
}

