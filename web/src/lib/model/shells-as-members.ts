import type { ModelSnapshot } from '../store/history.svelte';
import { shellLoadForces, type ShellLoadSpec } from '../engine/shell-load-integration';
import { t } from '../i18n';
import { sectionShearAreas } from '../section/shear-areas';
import { createSectionWeight } from '../section/weight';
import type { Section } from '../store/model.svelte';

type V = [number, number, number];
type Snap = ModelSnapshot;
type SnapElement = Snap['elements'][number][1];
type SnapSection = Snap['sections'][number][1];
type SnapMaterial = Snap['materials'][number][1];

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V): V => { const n = len(a); return n > 0 ? mul(a, 1 / n) : [0, 0, 0]; };
const round = (x: number, step = 1e-4) => Math.round(x / step) * step;

/** A shell whose normal leans less than this from horizontal is a wall; the rest are slabs. */
const WALL_NORMAL_Z = 0.35;
/** How much stiffer than the wall's own column a rigid arm is. */
const ARM_STIFFNESS = 1000;

export interface ShellConversion {
  snapshot: Snap;
  slabShells: number;
  wallShells: number;
  strips: number;
  joined: number;
  wallColumns: number;
  arms: number;
  shellLoads: number;
  /** Beams along a slab edge left unjoined because their section or material cannot be weighed. */
  unweighed: number[];
}

interface Shell { key: string; kind: 'quad' | 'plate'; id: number; nodes: number[]; thickness: number; materialId: number; normal: V; area: number }

/** Newell's normal and the area of a polygon. */
function polygonFrame(pts: V[]): { normal: V; area: number } {
  let n: V = [0, 0, 0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    n = add(n, [(a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])]);
  }
  const l = len(n);
  return { normal: l > 0 ? mul(n, 1 / l) : [0, 0, 1], area: l / 2 };
}

export function saintVenant(a: number, b: number): number {
  const long = Math.max(a, b), short = Math.min(a, b);
  if (short <= 0) return 0;
  const r = long / short;
  let sum = 0;
  for (let k = 1; k <= 999; k += 2) sum += Math.tanh(k * Math.PI * r / 2) / k ** 5;
  return (1 / 3 - (64 / (Math.PI ** 5 * r)) * sum) * long * short ** 3;
}

/**
 * Torsion of a beam joined to the slab strip it replaces, as the larger of two partitions of the
 * union: the beam whole with the slab under its footprint, or a column through the footprint at
 * the weaker material, each material's excess over it counted over its own layer, with the beam's
 * sides beyond it. Slab outside the footprint keeps the grillage share w·t³/6 (the orthogonal
 * strips carry the rest of the plate's twist). `m` is the slab's shear modulus over the beam's.
 */
export function joinedTorsion(p: { jBeam: number; b: number; h: number; solid: boolean; oA: number; oB: number; wA: number; wB: number; t: number; m: number }): number {
  const { jBeam, b, h, oA, oB, t, m } = p;
  const o = oA + oB;
  const outside = (w: number) => m * Math.min(w * t ** 3 / 6, saintVenant(w, t));
  const strips = outside(p.wA - oA) + outside(p.wB - oB);
  const whole = jBeam + m * saintVenant(o, Math.max(0, t - h)) + strips;
  if (!p.solid || b <= 0 || h <= 0) return whole;
  const k = Math.min(1, jBeam / saintVenant(b, h));
  const weaker = Math.min(k, m);
  const column = weaker * saintVenant(o, Math.max(h, t)) + (k - weaker) * saintVenant(o, h) + (m - weaker) * saintVenant(o, Math.max(0, t - h));
  const sides = k * (saintVenant(b / 2 - oA, h) + saintVenant(b / 2 - oB, h));
  return Math.max(whole, column + sides + strips);
}

const edgeKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/**
 * Basic's reading of a model with shells, for a tab that shows PRO in Basic: every slab becomes a
 * grillage (each mesh edge a member as wide as the strip it gathers, as deep as the slab, with
 * the grillage torsion b·t³/6), joined into the beam that already runs along an edge as a T
 * section; every wall becomes a wide column on its axis with rigid arms to the nodes where
 * something meets it at each level. A slab load becomes linear loads on the slab's edge members,
 * keeping its force and moment; a wall load becomes nodal forces at the corners something holds,
 * the rest moved to the column with the moment of the move. The slab's weight goes into the
 * density of the members that replace it, so it follows the self-weight switch like any member's.
 */
export function shellsAsMembers(s: Snap): ShellConversion {
  const nodes = new Map(s.nodes.map(([id, n]) => [id, [n.x, n.y, n.z ?? 0] as V]));
  const materials = new Map(s.materials.map(([id, m]) => [id, m]));
  const sections = new Map(s.sections.map(([id, sec]) => [id, sec]));
  const elements = new Map(s.elements.map(([id, e]) => [id, e]));
  const nextId = { ...s.nextId };
  const newId = (k: 'node' | 'material' | 'section' | 'element' | 'load') => {
    const id = nextId[k] ?? 1;
    nextId[k] = id + 1;
    return id;
  };

  const shells: Shell[] = [];
  const take = (kind: 'quad' | 'plate', id: number, sh: { nodes: number[]; thickness: number; materialId: number }) => {
    const pts = sh.nodes.map((n) => nodes.get(n));
    if (pts.some((p) => !p)) return;
    const f = polygonFrame(pts as V[]);
    if (f.area <= 0) return;
    shells.push({ key: `${kind === 'quad' ? 'q' : 'p'}${id}`, kind, id, nodes: [...sh.nodes], thickness: sh.thickness, materialId: sh.materialId, ...f });
  };
  for (const [id, q] of s.quads ?? []) take('quad', id, q);
  for (const [id, p] of s.plates ?? []) take('plate', id, p);
  const empty: ShellConversion = { snapshot: s, slabShells: 0, wallShells: 0, strips: 0, joined: 0, wallColumns: 0, arms: 0, shellLoads: 0, unweighed: [] };
  if (shells.length === 0) return empty;

  const isWall = (sh: Shell) => Math.abs(sh.normal[2]) < WALL_NORMAL_Z;
  const slabs = shells.filter((sh) => !isWall(sh));
  const walls = shells.filter(isWall);
  const byKey = new Map(shells.map((sh) => [sh.key, sh]));

  const shellNodeSet = new Set(shells.flatMap((sh) => sh.nodes));
  const usedByMembers = new Set<number>();
  for (const e of elements.values()) { usedByMembers.add(e.nodeI); usedByMembers.add(e.nodeJ); }
  const supported = new Set(s.supports.map(([, sp]) => sp.nodeId));
  const nodalLoaded = new Set(s.loads.filter((l) => l.type === 'nodal3d' || l.type === 'nodal').map((l) => l.data.nodeId as number));
  const slabNodes = new Set(slabs.flatMap((sh) => sh.nodes));

  /** A copy of a material that weighs `rho`: a strip carries its slab's weight, a beam under a slab its own and the slab's, an arm nothing. */
  const derivedMaterial = (base: number, kind: 'strip' | 'beam' | 'arm', rho = 0) => {
    const key = `${kind}|${base}|${round(rho, 1e-6)}`;
    const hit = derivedMaterials.get(key);
    if (hit !== undefined) return hit;
    const m = materials.get(base);
    const id = newId('material');
    const name = t(kind === 'strip' ? 'shellConv.stripMaterial' : kind === 'beam' ? 'shellConv.beamMaterial' : 'shellConv.armMaterial').replace('{name}', m?.name ?? `#${base}`);
    materials.set(id, { ...(m ?? { e: 30000, nu: 0.2 }), id, name, rho } as SnapMaterial);
    derivedMaterials.set(key, id);
    return id;
  };
  const derivedMaterials = new Map<string, number>();

  const sectionCache = new Map<string, number>();
  const section = (key: string, make: (id: number) => SnapSection) => {
    const hit = sectionCache.get(key);
    if (hit !== undefined) return hit;
    const id = newId('section');
    sections.set(id, make(id));
    sectionCache.set(key, id);
    return id;
  };
  const rect = (name: string, b: number, h: number, j: number) => (id: number): SnapSection =>
    ({ id, name, a: b * h, iy: b * h ** 3 / 12, iz: h * b ** 3 / 12, j, b, h, shape: 'rect', declared: true }) as SnapSection;
  const centroidalI = (parts: Array<{ a: number; i: number; at: number }>) => {
    const area = parts.reduce((acc, p) => acc + p.a, 0);
    const c = parts.reduce((acc, p) => acc + p.a * p.at, 0) / area;
    return parts.reduce((acc, p) => acc + p.i + p.a * (p.at - c) ** 2, 0);
  };
  const sectionWeight = createSectionWeight(materials);
  const weightOf = (sec: SnapSection, materialId: number) => {
    try { return sectionWeight(sec as never, materialId); } catch { return undefined; }
  };
  const NO_RELEASE = { my: false, mz: false, t: false };
  const addMember = (nodeI: number, nodeJ: number, materialId: number, sectionId: number, localY?: V) => {
    const id = newId('element');
    const e = { id, type: 'frame', nodeI, nodeJ, materialId, sectionId, releaseI: { ...NO_RELEASE }, releaseJ: { ...NO_RELEASE } } as SnapElement & { localYx?: number; localYy?: number; localYz?: number };
    if (localY) { e.localYx = localY[0]; e.localYy = localY[1]; e.localYz = localY[2]; }
    elements.set(id, e);
    return id;
  };

  const memberLoads = new Map<string, { i: V; j: V }>();
  const pushMemberLoad = (memberId: number, caseId: number | undefined, wI: V, wJ: V) => {
    const k = `${memberId}|${caseId ?? ''}`;
    const was = memberLoads.get(k) ?? { i: [0, 0, 0] as V, j: [0, 0, 0] as V };
    memberLoads.set(k, { i: add(was.i, wI), j: add(was.j, wJ) });
  };
  const nodalAdds = new Map<string, { f: V; m: V }>();
  const pushNodal = (nodeId: number, caseId: number | undefined, f: V, m: V = [0, 0, 0]) => {
    const k = `${nodeId}|${caseId ?? ''}`;
    const was = nodalAdds.get(k) ?? { f: [0, 0, 0] as V, m: [0, 0, 0] as V };
    nodalAdds.set(k, { f: add(was.f, f), m: add(was.m, m) });
  };

  // ── Slabs: a grillage along the mesh edges ──
  const edges = new Map<string, { a: number; b: number; width: number; sides: Array<{ w: number; c: V }>; tArea: number; area: number; weight: number; materialId: number; normal: V; shells: number }>();
  for (const sh of slabs) {
    const n = sh.nodes.length;
    for (let i = 0; i < n; i++) {
      const a = sh.nodes[i], b = sh.nodes[(i + 1) % n];
      const L = len(sub(nodes.get(b)!, nodes.get(a)!));
      if (L <= 0) continue;
      const k = edgeKey(a, b);
      const e = edges.get(k) ?? { a: Math.min(a, b), b: Math.max(a, b), width: 0, sides: [], tArea: 0, area: 0, weight: 0, materialId: sh.materialId, normal: sh.normal, shells: 0 };
      e.shells++;
      e.sides.push({ w: sh.area / ((n / 2) * L), c: mul(sh.nodes.map((id) => nodes.get(id)!).reduce(add, [0, 0, 0] as V), 1 / n) });
      e.width += sh.area / ((n / 2) * L);
      e.tArea += sh.thickness * sh.area;
      e.area += sh.area;
      e.weight += (materials.get(sh.materialId)?.rho ?? 0) * sh.thickness * sh.area / n;
      edges.set(k, e);
    }
  }
  const existingByEdge = new Map<string, number>();
  for (const e of elements.values()) existingByEdge.set(edgeKey(e.nodeI, e.nodeJ), e.id);
  const memberOfEdge = new Map<string, number>();
  let strips = 0, joined = 0;
  const unweighed: number[] = [];
  for (const [k, e] of edges) {
    const thick = e.tArea / e.area;
    const pa = nodes.get(e.a)!, pb = nodes.get(e.b)!;
    const perMetre = e.weight / len(sub(pb, pa));
    const ex = unit(sub(pb, pa));
    const ey = unit(cross(e.normal, ex));
    const bw = round(e.width), tt = round(thick);
    const beam = existingByEdge.get(k);
    const beamEl = beam !== undefined ? elements.get(beam) : undefined;
    const beamSec = beamEl?.type === 'frame' ? sections.get(beamEl.sectionId) : undefined;
    if (beamEl && beamEl.type === 'frame') {
      const sec = beamSec;
      const beamWeight = sec ? weightOf(sec, beamEl.materialId) : undefined;
      if (sec && beamWeight !== undefined) {
        const eb = materials.get(beamEl.materialId)?.e ?? 1;
        const es = materials.get(e.materialId)?.e ?? eb;
        const n = es / eb;
        const h = sec.h ?? 0;
        const half = h > 0 ? sec.a / h / 2 : 0;
        const across = (side: number) => e.sides.reduce((acc, sd) => acc + ((dot(sub(sd.c, pa), ey) >= 0 ? 1 : -1) === side ? sd.w : 0), 0);
        const [wA, wB] = [round(across(1)), round(across(-1))].sort((x, y) => y - x);
        const oA = Math.min(half, wA), oB = Math.min(half, wB);
        const od = Math.min(h, tt);
        const vertical = centroidalI([
          { a: sec.a, i: sec.iy ?? sec.iz, at: h > 0 ? h / 2 : tt / 2 },
          { a: (wA + wB) * tt * n, i: ((wA + wB) * tt ** 3 / 12) * n, at: tt / 2 },
          { a: -(oA + oB) * od * n, i: -((oA + oB) * od ** 3 / 12) * n, at: od / 2 },
        ]);
        const lateral = centroidalI([
          { a: sec.a, i: sec.iz, at: 0 },
          { a: wA * tt * n, i: (tt * wA ** 3 / 12) * n, at: wA / 2 },
          { a: wB * tt * n, i: (tt * wB ** 3 / 12) * n, at: -wB / 2 },
          { a: -oA * od * n, i: -(od * oA ** 3 / 12) * n, at: oA / 2 },
          { a: -oB * od * n, i: -(od * oB ** 3 / 12) * n, at: -oB / 2 },
        ]);
        const o = oA + oB, jBeam = sec.j ?? 0;
        const gb = eb / (1 + (materials.get(beamEl.materialId)?.nu ?? 0.2));
        const m = es / (1 + (materials.get(e.materialId)?.nu ?? 0.2)) / gb;
        const j = joinedTorsion({ jBeam, b: 2 * half, h, solid: sec.shape === 'rect' && !(sec as { drawn?: unknown }).drawn, oA, oB, wA, wB, t: tt, m });
        const flange = ((wA + wB) * tt - o * od) * n;
        const area = sec.a + flange;
        const shear = sectionShearAreas(sec as unknown as Section);
        const flanged = t(wB > 0 ? 'shellConv.tBeam' : 'shellConv.lBeam').replace('{name}', sec.name);
        const sid = section(`T|${beamEl.sectionId}|${wA}|${wB}|${tt}|${n}|${m}`, (id) => {
          const stand = {
            ...sec, id, name: flanged, a: area, iy: vertical, iz: lateral, j, declared: true,
            ...(shear ? { shearAreas: { basis: 'declared', asY: shear.asY + (5 / 6) * m * o * (tt - od), asZ: shear.asZ + (5 / 6) * m * ((wA + wB) * tt - o * od) } } : {}),
          } as SnapSection & { drawn?: unknown };
          delete stand.drawn;
          return stand;
        });
        const rhoBeam = materials.get(beamEl.materialId)?.rho ?? 0;
        const rho = (beamWeight + perMetre) / area;
        const materialId = round(rho, 1e-9) !== round(rhoBeam, 1e-9) ? derivedMaterial(beamEl.materialId, 'beam', rho) : beamEl.materialId;
        elements.set(beam!, { ...beamEl, sectionId: sid, materialId });
        memberOfEdge.set(k, beam!);
        joined++;
        continue;
      }
      if (sec) unweighed.push(beam!);
    }
    const sid = section(`S|${bw}|${tt}`, rect(t('shellConv.strip').replace('{b}', bw.toFixed(2)).replace('{t}', tt.toFixed(2)), bw, tt, bw * tt ** 3 / 6));
    memberOfEdge.set(k, addMember(e.a, e.b, derivedMaterial(e.materialId, 'strip', perMetre / (bw * tt)), sid, ey));
    strips++;
  }

  /**
   * A slab shell's corner forces carried by its edges: half of each to either edge at that corner,
   * as a linear load per metre whose resultant sits where those halves act, so force and moment stay.
   */
  const spreadOnEdges = (sh: Shell, corner: V[], caseId: number | undefined) => {
    const n = sh.nodes.length;
    for (let i = 0; i < n; i++) {
      const a = sh.nodes[i], b = sh.nodes[(i + 1) % n];
      const member = memberOfEdge.get(edgeKey(a, b));
      const L = len(sub(nodes.get(b)!, nodes.get(a)!));
      if (member === undefined || L <= 0) continue;
      const fa = mul(corner[i], 0.5), fb = mul(corner[(i + 1) % n], 0.5);
      const qa = mul(sub(mul(fa, 4), mul(fb, 2)), 1 / L), qb = mul(sub(mul(fb, 4), mul(fa, 2)), 1 / L);
      const forward = elements.get(member)!.nodeI === a;
      pushMemberLoad(member, caseId, forward ? qa : qb, forward ? qb : qa);
    }
  };

  // ── Walls: a wide column on each wall's axis, with rigid arms at its levels ──
  const wallGroups: Shell[][] = [];
  {
    const parent = new Map(walls.map((w) => [w.key, w.key]));
    const find = (k: string): string => { let r = k; while (parent.get(r) !== r) r = parent.get(r)!; parent.set(k, r); return r; };
    const byEdge = new Map<string, Shell[]>();
    for (const w of walls) for (let i = 0; i < w.nodes.length; i++) {
      const k = edgeKey(w.nodes[i], w.nodes[(i + 1) % w.nodes.length]);
      byEdge.set(k, [...(byEdge.get(k) ?? []), w]);
    }
    for (const list of byEdge.values()) for (let i = 1; i < list.length; i++) {
      const a = list[0], b = list[i];
      const p0 = nodes.get(a.nodes[0])!, p1 = nodes.get(b.nodes[0])!;
      if (Math.abs(dot(a.normal, b.normal)) > 0.995 && Math.abs(dot(a.normal, sub(p1, p0))) < 1e-3) parent.set(find(b.key), find(a.key));
    }
    const groups = new Map<string, Shell[]>();
    for (const w of walls) { const r = find(w.key); groups.set(r, [...(groups.get(r) ?? []), w]); }
    wallGroups.push(...groups.values());
  }

  const wallOwners = new Map<number, Set<number>>();
  wallGroups.forEach((g, gi) => { for (const sh of g) for (const n of sh.nodes) wallOwners.set(n, (wallOwners.get(n) ?? new Set()).add(gi)); });
  const attachment = (n: number) => usedByMembers.has(n) || supported.has(n) || nodalLoaded.has(n) || slabNodes.has(n)
    || (wallOwners.get(n)?.size ?? 0) > 1;

  const nodeAt = new Map<string, number>();
  for (const [id, p] of nodes) nodeAt.set(`${round(p[0], 1e-6)}|${round(p[1], 1e-6)}|${round(p[2], 1e-6)}`, id);
  const nodeFor = (p: V) => {
    const k = `${round(p[0], 1e-6)}|${round(p[1], 1e-6)}|${round(p[2], 1e-6)}`;
    const hit = nodeAt.get(k);
    if (hit !== undefined) return hit;
    const id = newId('node');
    nodes.set(id, p);
    nodeAt.set(k, id);
    return id;
  };

  let wallColumns = 0, arms = 0;
  const wallColumnNode = new Map<string, Map<number, number>>();
  for (const g of wallGroups) {
    const n0 = g[0].normal;
    const d = unit(cross([0, 0, 1], n0));
    const gNodes = [...new Set(g.flatMap((sh) => sh.nodes))];
    let aSum = 0, sSum = 0;
    for (const sh of g) {
      const c = mul(sh.nodes.map((n) => nodes.get(n)!).reduce(add, [0, 0, 0] as V), 1 / sh.nodes.length);
      aSum += sh.area;
      sSum += sh.area * dot(c, d);
    }
    const sc = sSum / aSum;
    const p0 = nodes.get(gNodes[0])!;
    const levels = [...new Set(gNodes.map((n) => round(nodes.get(n)![2], 1e-3)))].sort((x, y) => x - y);
    if (levels.length < 2) continue;
    const at = (z: number): V => { const q = add(p0, mul(d, sc - dot(p0, d))); return [q[0], q[1], z]; };
    const colNodes = new Map(levels.map((z) => [z, nodeFor(at(z))]));
    wallColumnNode.set(g[0].key, colNodes);
    const thick = g.reduce((acc, sh) => acc + sh.thickness * sh.area, 0) / aSum;
    const mat = g[0].materialId;
    let maxIz = 0, maxA = 0;
    for (let i = 0; i + 1 < levels.length; i++) {
      const z0 = levels[i], z1 = levels[i + 1];
      const band = g.filter((sh) => {
        const zs = sh.nodes.map((n) => nodes.get(n)![2]);
        return Math.min(...zs) < z1 - 1e-6 && Math.max(...zs) > z0 + 1e-6;
      });
      const ss = (band.length ? band : g).flatMap((sh) => sh.nodes.map((n) => dot(nodes.get(n)!, d)));
      if (ss.length === 0) continue;
      const lw = round(Math.max(...ss) - Math.min(...ss));
      const tt = round(thick);
      if (lw <= 0) continue;
      const sid = section(`W|${lw}|${tt}`, rect(t('shellConv.wallColumn').replace('{l}', lw.toFixed(2)).replace('{t}', tt.toFixed(2)), lw, tt, lw * tt ** 3 / 3));
      addMember(colNodes.get(z0)!, colNodes.get(z1)!, mat, sid, d);
      wallColumns++;
      maxIz = Math.max(maxIz, tt * lw ** 3 / 12);
      maxA = Math.max(maxA, lw * tt);
    }
    if (maxIz === 0) continue;
    const armSid = section(`A|${round(maxIz, 1e-6)}|${round(maxA, 1e-6)}`, (id) => ({
      id, name: t('shellConv.arm'), a: maxA * 10, iy: maxIz * ARM_STIFFNESS, iz: maxIz * ARM_STIFFNESS, j: maxIz * ARM_STIFFNESS, shape: 'generic', declared: true,
    }) as SnapSection);
    const armMat = derivedMaterial(mat, 'arm');
    for (const n of gNodes) {
      const z = round(nodes.get(n)![2], 1e-3);
      const c = colNodes.get(z);
      if (c === undefined || c === n || !attachment(n)) continue;
      if (len(sub(nodes.get(n)!, nodes.get(c)!)) < 1e-6) continue;
      addMember(c, n, armMat, armSid);
      arms++;
    }
  }

  /** A wall shell's corner force goes to that corner when something holds it, else to the column at its level with the moment of the move. */
  const wallCornerTarget = (sh: Shell, n: number): number | undefined => {
    if (attachment(n)) return n;
    const g = wallGroups.find((gr) => gr.includes(sh));
    const cols = g ? wallColumnNode.get(g[0].key) : undefined;
    if (!cols) return undefined;
    const z = nodes.get(n)![2];
    let best: number | undefined, bd = Infinity;
    for (const [lz, id] of cols) if (Math.abs(lz - z) < bd) { bd = Math.abs(lz - z); best = id; }
    return best;
  };

  // ── Shell loads become member and nodal loads ──
  let shellLoads = 0;
  const kept: Snap['loads'] = [];
  for (const l of s.loads) {
    if (l.type === 'thermalQuad3d') continue;
    if (l.type !== 'surface3d') { kept.push({ ...l, data: { ...l.data } }); continue; }
    const data = l.data as unknown as ShellLoadSpec & { quadId: number; on?: 'plate'; caseId?: number };
    const sh = byKey.get(`${data.on === 'plate' ? 'p' : 'q'}${data.quadId}`);
    if (!sh) continue;
    const r = shellLoadForces(sh.kind, sh.nodes.map((n) => { const p = nodes.get(n)!; return { x: p[0], y: p[1], z: p[2] }; }), data);
    if (!r) continue;
    shellLoads++;
    if (isWall(sh)) {
      sh.nodes.forEach((n, i) => {
        const to = wallCornerTarget(sh, n);
        if (to === undefined) return;
        const f = r.forces[i] as V;
        pushNodal(to, data.caseId, f, cross(sub(nodes.get(n)!, nodes.get(to)!), f));
      });
    } else {
      spreadOnEdges(sh, r.forces as V[], data.caseId);
    }
  }
  for (const [k, w] of memberLoads) {
    const [m, c] = k.split('|');
    kept.push({ type: 'distributed3d', data: {
      id: newId('load'), elementId: Number(m), frame: 'global',
      qXI: w.i[0], qXJ: w.j[0], qYI: w.i[1], qYJ: w.j[1], qZI: w.i[2], qZJ: w.j[2],
      ...(c ? { caseId: Number(c) } : {}),
    } });
  }
  for (const [k, { f, m }] of nodalAdds) {
    const [n, c] = k.split('|');
    kept.push({ type: 'nodal3d', data: { id: newId('load'), nodeId: Number(n), fx: f[0], fy: f[1], fz: f[2], mx: m[0], my: m[1], mz: m[2], ...(c ? { caseId: Number(c) } : {}) } });
  }
  for (const l of kept) { delete (l.data as Record<string, unknown>).fromDef; delete (l.data as Record<string, unknown>).generatedBy; }

  const referenced = new Set<number>();
  for (const e of elements.values()) { referenced.add(e.nodeI); referenced.add(e.nodeJ); }
  const dropNode = (id: number) => shellNodeSet.has(id) && !referenced.has(id);

  const groups = s.groups
    ?.filter(([, g]) => g.kind !== 'floorLoad' && g.kind !== 'curveLoad' && g.kind !== 'loadZone')
    .map(([id, g]) => [id, { ...g, members: { ...g.members, nodes: g.members.nodes?.filter((n) => !dropNode(n)), plates: undefined, quads: undefined } }]) as Snap['groups'];

  return {
    snapshot: {
      ...s,
      nodes: [...nodes].filter(([id]) => !dropNode(id)).map(([id, p]) => [id, { id, x: p[0], y: p[1], z: p[2] }]),
      materials: [...materials],
      sections: [...sections],
      elements: [...elements],
      supports: s.supports.filter(([, sp]) => !dropNode(sp.nodeId)),
      loads: kept.filter((l) => !(l.type === 'nodal3d' && dropNode(l.data.nodeId as number))),
      plates: [],
      quads: [],
      groups,
      nextId,
    },
    slabShells: slabs.length,
    wallShells: walls.length,
    strips, joined, wallColumns, arms, shellLoads, unweighed,
  };
}
