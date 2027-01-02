<script lang="ts">
  import { untrack } from 'svelte';
  import { t, tp } from '../../../lib/i18n';
  import { modelStore, uiStore } from '../../../lib/store';
  import { architecture } from '../../../lib/store/architecture';
  import { laidPoint, segmentShown } from '../../../lib/model/underlay';
  import { typedPoint, TYPED_KEY } from '../../../lib/model/building/drafting-input';
  import { constructionProps } from '../../../lib/engine/architecture/architecture';
  import { fromQ } from '../../../lib/store/display-units.svelte';
  import { figure, sayLength } from '../../../lib/building/format';
  import { planTyped } from '../../../lib/axes/plan-names';
  import { currentBuilding, levelAbove } from '../../../lib/building/project';
  import { roomObstacles } from '../../../lib/building/building';
  import { findRooms, roomAt, type FoundRoom } from '../../../lib/building/rooms';
  import { CUT_HEIGHT, areaPath, pathOf, planDrawing } from '../../../lib/building/views';
  import { directionOf, openingBox, type P2, type WallLine } from '../../../lib/building/wall-bodies';
  import { bimUi, centreLine, slopesFor } from '../../../lib/building/ui.svelte';
  import { snap as snapTo, snapTargets, type Snapped } from '../../../lib/building/snap';
  import { keptDimensions, outerDimensions, type Dimension } from '../../../lib/building/dimensions';
  import { osnapUnderlays, type OsnapMode } from '../../../lib/model/osnap';
  import { layoutCirculation } from '../../../lib/model/building/circulation';
  import { addDimension, addFloor, addOpening, addRoof, addRoomAt, addSection, addSeparator, addWall, moveCorner, moveWalls, updateOpening, wallWasAdded } from '../../../lib/building/edit-architecture';
  import { addBeam, addBearingOpening, addColumn, addSlab, moveStructure } from '../../../lib/building/edit-structure';
  import { movePicture } from '../../../lib/building/pictures';
  import { addStair, stairSpec, stairsOnPlan } from '../../../lib/building/stairs';
  import { commitNetwork, currentNetwork, network, zoneOf } from '../../../lib/building/network/current';
  import { pen } from '../../../lib/building/network/pen.svelte';
  import { moveRuns } from '../../../lib/building/network/route';
  import { COLOUR } from '../../../lib/building/network/look';
  import BuildingPlan from '../BuildingPlan.svelte';
  import NetworkPlan from './network/NetworkPlan.svelte';

  const b = $derived(currentBuilding());
  const level = $derived(b.levels.find((l) => l.id === bimUi.levelId));
  const a = $derived(architecture());
  const pieces = $derived(b.elements.flatMap((e) => (e.piece ? [e.piece] : [])));
  const stairs = $derived.by(() => { void b; return stairsOnPlan(bimUi.levelId, CUT_HEIGHT); });
  const drawing = $derived(planDrawing(b, bimUi.levelId, { types: a.openingTypes ?? [], ...stairs, beams: bimUi.beams }));
  const axes = $derived(modelStore.grid?.axes ?? []);
  const targets = $derived.by(() => {
    const t0 = snapTargets(b, bimUi.levelId, axes);
    if (bimUi.tool !== 'run') return t0;
    const { z0, z1 } = zoneOf(b.levels, bimUi.levelId), mine = currentNetwork().placed.runs.filter((r) => r.system.id === bimUi.run.systemId), near = (z: number) => z > z0 && z < z1;
    return { ...t0, points: [...mine.flatMap((r) => [r.a, r.b]).filter((p) => near(p[2])).map((p) => ({ x: p[0], y: p[1], kind: 'end' as const })), ...t0.points], lines: [...mine.filter((r) => near(r.a[2]) || near(r.b[2])).map((r) => ({ a: { x: r.a[0], y: r.a[1] }, b: { x: r.b[0], y: r.b[1] } })).filter((l) => Math.hypot(l.a.x - l.b.x, l.a.y - l.b.y) > 1e-3), ...t0.lines] };
  });
  const background = $derived.by(() => {
    if (!bimUi.underlays || !level) return '';
    let d = '';
    for (const u of modelStore.underlays) {
      if (!u.visible || u.id.startsWith('arch-') || (u.levelId ? u.levelId !== level.id : Math.abs(u.z - level.z) > 0.05)) continue;
      for (let k = 0; k < u.segments.length / 4; k++) { if (!segmentShown(u, k)) continue; d += pathOf([laidPoint(u, u.segments[k * 4]!, u.segments[k * 4 + 1]!), laidPoint(u, u.segments[k * 4 + 2]!, u.segments[k * 4 + 3]!)]); }
    }
    return d;
  });
  const pictures = $derived(bimUi.underlays ? (a.pictures ?? []).filter((p) => p.levelId === bimUi.levelId && !p.hidden).map((p) => ({ id: p.id, image: p.image, x: p.x, y: p.y, width: p.width * p.scale, height: p.height * p.scale })) : []);
  const extent = $derived(axes.length ? { x0: Math.min(0, ...axes.filter((x) => x.axis === 'x').map((x) => x.at)), x1: Math.max(1, ...axes.filter((x) => x.axis === 'x').map((x) => x.at)), y0: Math.min(0, ...axes.filter((x) => x.axis === 'y').map((x) => x.at)), y1: Math.max(1, ...axes.filter((x) => x.axis === 'y').map((x) => x.at)) } : null);

  const DRAWN = new Set<OsnapMode>(['endpoint', 'intersection']);
  function snap(p: P2, set: typeof targets, reach: number, from: P2 | null, o: Parameters<typeof snapTo>[4]): Snapped {
    const s = snapTo(p, set, reach, from, o);
    if (o.off || !background || !level || ['end', 'column', 'axis'].includes(s.kind)) return s;
    const u = osnapUnderlays(modelStore.underlays.filter((x) => !x.id.startsWith('arch-')), p.x, p.y, reach, level.z, DRAWN, from);
    return u ? { p: { x: u.x, y: u.y }, kind: 'end' } : s;
  }
  const dimensions = $derived<Dimension[]>([...(bimUi.dimensions ? outerDimensions(b, bimUi.levelId) : []), ...keptDimensions(a.dimensions ?? [], b, bimUi.levelId)]);

  let path = $state<P2[]>([]);
  let second = $state<P2 | null>(null);
  let last = $state<P2 | null>(null);
  let first = $state<P2 | null>(null);
  let at = $state<Snapped | null>(null);
  let hovered = $state<string | null>(null);
  let typed = $state('');
  let drag = $state<{ kind: 'corner' | 'move' | 'opening'; from: P2; to: P2; uid?: string } | null>(null);
  let measured = $state<{ a: P2; b: P2 } | null>(null);
  let space = $state.raw<FoundRoom | null>(null);

  const tool = $derived(bimUi.tool);
  const TWO = ['wall', 'beam', 'slab', 'roof', 'separator', 'section', 'measure', 'stair', 'dimension', 'run'] as const;
  const two = $derived((TWO as readonly string[]).includes(tool));
  $effect(() => { if (tool !== 'run') pen.stop(); });
  $effect(() => { void currentNetwork(); void pen.from; if (tool === 'run') { pen.check(); last = pen.plan(); } });
  $effect(() => { void tool; void bimUi.levelId; last = tool === 'run' ? untrack(() => pen.plan()) : null; first = null; typed = ''; drag = null; space = null; path = []; second = null; if (tool !== 'measure') measured = null; });

  const wallType = $derived(a.constructions.find((c) => c.id === bimUi.wall.type));
  const wallThickness = $derived(wallType ? constructionProps(wallType).thickness : 0.15);
  const step = $derived(uiStore.unitSystem === 'SI' ? 0.05 : 0.0254);

  const say = (key: string) => uiStore.toast(t(`bim.refused.${key}`), 'error');

  interface Spot { uid: string; line: WallLine; s: number }
  function spotOn(p: P2, reach: number): Spot | null {
    let best: Spot | null = null, d = Infinity;
    for (const e of b.elements) {
      if (e.kind !== 'wall' || !e.line || e.levelId !== bimUi.levelId) continue;
      const { u, n, length } = directionOf(e.line), s = (p.x - e.line.a.x) * u.x + (p.y - e.line.a.y) * u.y, off = Math.abs((p.x - e.line.a.x) * n.x + (p.y - e.line.a.y) * n.y);
      if (s >= 0 && s <= length && off < e.line.thickness / 2 + reach && off < d) { d = off; best = { uid: e.uid, line: e.line, s }; }
    }
    return best;
  }
  const openingType = $derived((a.openingTypes ?? []).find((x) => x.id === (tool === 'door' ? bimUi.door : bimUi.window)));
  let spot = $state.raw<Spot | null>(null);
  const slid = (s: number, length: number, width: number): number => { const near = Math.round(s / step) * step, half = width / 2; return Math.abs(s - length / 2) < 0.12 ? length / 2 : Math.max(half, Math.min(length - half, near)); };

  function hover(p: P2 | null, uid: string | null, e: PointerEvent, reach: number) {
    hovered = uid;
    if (!p || !level) { at = null; spot = null; return; }
    if (drag) { drag = { ...drag, to: snap(p, targets, reach, drag.kind === 'move' ? drag.from : null, { ortho: bimUi.ortho || (drag.kind === 'move' && e.shiftKey), step, off: e.altKey }).p }; return; }
    if (tool === 'door' || tool === 'window') { spot = spotOn(p, reach); at = null; return; }
    if (tool === 'room' || tool === 'floor') { space = roomAt(spaces, p) ?? null; at = { p, kind: 'free' }; return; }
    if (bimUi.lay) { at = { p, kind: 'free' }; return; }
    at = tool === 'select' ? null : snap(p, targets, reach, last, { ortho: bimUi.ortho || e.shiftKey, step, off: e.altKey });
  }
  const spaces = $derived(tool === 'room' || tool === 'floor' ? findRooms(roomObstacles(a, b.levels, pieces, bimUi.levelId)) : []);

  const corners = $derived.by((): P2[] => {
    if (tool !== 'select' || bimUi.selected.size !== 1) return [];
    const e = b.byUid.get([...bimUi.selected][0]!);
    return e?.wall ? [e.wall.a, e.wall.b] : [];
  });

  function press(p: P2, uid: string | null, e: PointerEvent, reach: number) {
    if (e.button !== 0 || !level) return;
    if (e.pointerType === 'touch') hover(p, uid, e, reach);
    if (tool !== 'select' || bimUi.lay) return;
    const corner = corners.find((c) => Math.hypot(c.x - p.x, c.y - p.y) < reach * 1.3);
    if (corner) { drag = { kind: 'corner', from: corner, to: corner }; return; }
    if (uid && bimUi.selected.has(uid)) {
      const el = b.byUid.get(uid);
      if (el?.opening && el.host && a.walls.some((w) => w.id === el.host)) drag = { kind: 'opening', from: p, to: p, uid };
      else if (currentNetwork().runs.has(uid) || (el && ['wall', 'column', 'beam'].includes(el.kind))) drag = { kind: 'move', from: snap(p, targets, reach, null, { ortho: false, step }).p, to: p };
    }
  }

  function release(p: P2, uid: string | null, e: PointerEvent, moved: boolean) {
    if (e.button !== 0 || !level) return;
    if (bimUi.lay) {
      if (moved) return;
      const l = bimUi.lay;
      if (!l.a || l.b) bimUi.lay = { ...l, a: p, b: null };
      else if (l.what === 'move') { movePicture(l.id, l.a, snap(p, targets, 12 / 60, null, { ortho: false, step, off: e.altKey }).p); bimUi.lay = null; }
      else bimUi.lay = { ...l, b: p };
      return;
    }
    if (drag) { const d = drag; drag = null; if (moved) finishDrag(d); else if (d.kind !== 'corner') pick(uid, e); return; }
    if (tool === 'select') { if (!moved) pick(uid, e); return; }
    place(p, e);
  }
  function pick(uid: string | null, e: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }) {
    if (!uid) { if (!e.shiftKey) bimUi.pick([]); } else if (e.shiftKey || e.metaKey || e.ctrlKey) bimUi.toggle(uid); else bimUi.pick([uid]);
  }

  function finishDrag(d: NonNullable<typeof drag>) {
    const v = { x: d.to.x - d.from.x, y: d.to.y - d.from.y };
    if (Math.hypot(v.x, v.y) < 1e-6) return;
    if (d.kind === 'corner') { const r = moveCorner(bimUi.levelId, d.from, d.to); if (r) say(r); return; }
    if (d.kind === 'opening') {
      const el = b.byUid.get(d.uid!), { u } = directionOf(el!.line!), s = (d.to.x - el!.line!.a.x) * u.x + (d.to.y - el!.line!.a.y) * u.y, width = el!.opening!.s1 - el!.opening!.s0;
      const r = updateOpening(d.uid!, { at: slid(s, directionOf(el!.line!).length, width) });
      if (r) say(r);
      return;
    }
    const chosen = [...bimUi.selected].map((id) => b.byUid.get(id)).filter((x): x is NonNullable<typeof x> => !!x);
    const walls = chosen.filter((x) => x.wall).map((x) => x.uid), structure = chosen.filter((x) => x.piece);
    if (walls.length) { const r = moveWalls(walls, v); if (r) say(r); }
    if (structure.length) moveStructure(structure, v);
    const runs = new Set([...bimUi.selected].filter((id) => currentNetwork().runs.has(id)));
    if (runs.size) commitNetwork(moveRuns(network(), runs, [v.x, v.y, 0]));
  }

  function place(p: P2, e: PointerEvent) {
    const touch = e.pointerType === 'touch';
    if (tool === 'door' || tool === 'window') {
      if (!spot || !openingType) { say('onWall'); return; }
      const s = slid(spot.s, directionOf(spot.line).length, openingType.width), bearing = !a.walls.some((w) => w.id === spot!.uid);
      const r = bearing ? addBearingOpening(spot.uid, openingType.id, s) : addOpening(spot.uid, openingType.id, s);
      if (typeof r === 'string') { if (!b.byUid.has(r) && ['outside', 'overlap', 'tooHigh', 'noType'].includes(r)) say(r); } else if ('problem' in r) say(r.problem);
      return;
    }
    if (tool === 'room') { const r = addRoomAt(bimUi.levelId, p, t('bim.roomName')); if (r === 'open' || r === 'taken') say(r === 'open' ? 'openSpace' : 'taken'); if (touch) space = null; return; }
    if (tool === 'floor') {
      const c = a.constructions.find((x) => x.id === bimUi.floor.type), found = roomAt(spaces, p), up = levelAbove(bimUi.levelId, b.levels);
      if (!found || !c) { say(found ? 'noType' : 'openSpace'); return; }
      const thick = constructionProps(c).thickness, ceiling = bimUi.floor.role === 'ceiling';
      addFloor({ levelId: bimUi.levelId, outline: found.outline, ...(found.holes.length ? { holes: found.holes } : {}), role: bimUi.floor.role, constructionId: c.id, offset: ceiling ? Math.max(2.2, (up ? up.z - level!.z : 2.9) - 0.4) : thick });
      if (touch) space = null;
      return;
    }
    const q = (at?.p ?? p);
    if (tool === 'column') { const r = addColumn(q, bimUi.levelId, bimUi.column.b, bimUi.column.h); if ('problem' in r) say(r.problem); return; }
    if (two) point(q);
  }

  const along = (p: { a: P2; b: P2 }, q: P2) => { const { n } = directionOf(p); return (q.x - p.a.x) * n.x + (q.y - p.a.y) * n.y; };
  function point(q: P2) {
    if (tool === 'run') { if (!pen.system()) { say('noSystem'); return; } pen.tap(q); last = pen.plan(); return; }
    if (tool === 'stair') { if (last && Math.hypot(q.x - last.x, q.y - last.y) < 1e-6) { finish(); return; } path = [...path, q]; last = q; return; }
    if (tool === 'dimension' && second) { addDimension(bimUi.levelId, last!, second, along({ a: last!, b: second }, q)); stop(); return; }
    if (!last) { last = q; first = q; measured = null; return; }
    const from = last;
    if (Math.hypot(q.x - from.x, q.y - from.y) < 1e-6) { stop(); return; }
    if (tool === 'wall') {
      const top = bimUi.wall.full ? levelAbove(bimUi.levelId, b.levels) : undefined, line = centreLine(from, q, wallThickness, bimUi.wall.side);
      const r = addWall({ ...line, levelId: bimUi.levelId, constructionId: bimUi.wall.type, ...(top ? { topLevelId: top.id } : { height: bimUi.wall.height }), exterior: bimUi.wall.exterior });
      if (!wallWasAdded(r)) { say(r); return; }
      if (first && Math.hypot(q.x - first.x, q.y - first.y) < 1e-3) stop(); else last = q;
    } else if (tool === 'beam') {
      const r = addBeam(from, q, bimUi.levelId, bimUi.beam.b, bimUi.beam.h);
      if ('problem' in r) say(r.problem);
      last = q;
    } else if (tool === 'dimension') second = q;
    else if (tool === 'separator') { addSeparator(bimUi.levelId, from, q); stop(); }
    else if (tool === 'measure') { measured = { a: from, b: q }; stop(); }
    else if (tool === 'section') { const id = addSection(from, q, bimUi.sectionDepth); stop(); if (id) { bimUi.sectionId = id; bimUi.view = 'section'; bimUi.use('select'); } }
    else {
      const grow = tool === 'roof' ? bimUi.roof.overhang : 0, x0 = Math.min(from.x, q.x) - grow, x1 = Math.max(from.x, q.x) + grow, y0 = Math.min(from.y, q.y) - grow, y1 = Math.max(from.y, q.y) + grow;
      const outline = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
      stop();
      if (tool === 'slab') { const r = addSlab(outline, bimUi.levelId, bimUi.slab.t); if ('problem' in r) say(r.problem); return; }
      const r = addRoof({ levelId: bimUi.levelId, outline, slopes: slopesFor(bimUi.roof.shape, outline, bimUi.roof.slope), offset: bimUi.roof.shape === 'flat' ? 0 : -grow * Math.tan((bimUi.roof.slope * Math.PI) / 180), constructionId: bimUi.roof.type });
      if (['shape', 'notConvex', 'slope'].includes(r)) say('shape');
    }
  }
  const stop = () => { if (tool === 'run') pen.stop(); last = null; first = null; typed = ''; path = []; second = null; };
  /** Ends what is drawn corner by corner: the stair, or the walls. */
  export function finish(): void {
    if (tool !== 'stair' || path.length < 2) { stop(); return; }
    const r = addStair($state.snapshot(path) as P2[], bimUi.levelId, bimUi.stair);
    if ('problem' in r) { say(r.problem === 'level' ? 'stairTop' : r.problem); if (r.problem !== 'shape') stop(); return; }
    stop();
    if (r.covered) uiStore.toast(t('bim.refused.stairHole'), 'info');
    for (const i of r.issues) if ('flight' in i && 'value' in i) uiStore.toast(tp(`building.stairs.issue.${i.kind}`, { n: i.flight + 1, v: i.kind === 'slopeSteep' ? `${Math.round(i.value * 100)} %` : sayLength(i.value) }), 'info');
  }

  export function key(e: KeyboardEvent): boolean {
    if (e.key === 'Escape' && bimUi.lay) { bimUi.lay = null; return true; }
    if (e.key === 'Escape') { if (drag) drag = null; else if (last) stop(); else if (tool !== 'select') bimUi.use('select'); else if (bimUi.selected.size) bimUi.pick([]); else return false; return true; }
    if (two && e.key === 'Enter') { if (typed) commitTyped(); else finish(); return true; }
    if (two && e.key === 'Backspace' && typed) { typed = typed.slice(0, -1); return true; }
    if (two && !e.metaKey && !e.ctrlKey && TYPED_KEY.test(e.key)) { typed += e.key; return true; }
        return false;
  }
  function commitTyped() {
    const q = typedPoint(typed, last, at?.p ?? null, (v) => fromQ(v, 'length'), planTyped);
    typed = '';
    if (q) point(q); else say('typed');
  }

  const ghost = $derived.by(() => {
    if (!two || !last || !at) return null;
    const q = at.p, L = Math.hypot(q.x - last.x, q.y - last.y);
    if (tool === 'dimension' && second) return { dimension: { a: last, b: second, offset: along({ a: last, b: second }, q) }, text: sayLength(Math.hypot(second.x - last.x, second.y - last.y)) };
    if (tool === 'stair') {
      const spec = L > 1e-6 ? stairSpec([...path, q], bimUi.levelId, bimUi.stair.width) : null, lay = spec && layoutCirculation(spec), f = lay?.flights.find((x) => x.riser);
      return { stair: lay ? lay.flights.map((x) => quad({ a: x.a, b: x.b }, bimUi.stair.width)).join('') + lay.landings.map((x) => areaPath([{ outer: x.corners.map((c) => [c.x, c.y] as [number, number]), holes: [] }])).join('') : '', text: f ? tp('bim.stairSteps', { n: lay!.risers, r: sayLength(f.riser!), t: sayLength(f.tread ?? 0) }) : sayLength(L) };
    }
    if (tool === 'slab' || tool === 'roof') return { box: [last, q] as const, text: [q.x - last.x, q.y - last.y].map((v) => sayLength(Math.abs(v))).join(' × ') };
    const t2 = tool === 'wall' ? wallThickness : tool === 'beam' ? bimUi.beam.b : 0, line = tool === 'wall' ? centreLine(last, q, t2, bimUi.wall.side) : { a: last, b: q };
    return { line, thick: t2, text: sayLength(L), angle: (Math.atan2(q.y - last.y, q.x - last.x) * 180) / Math.PI };
  });
  const drawnDimensions = $derived<Dimension[]>(ghost && 'dimension' in ghost && ghost.dimension ? [...dimensions, ghost.dimension] : dimensions);
  const quad = (l: { a: P2; b: P2 }, w: number) => { const { n } = directionOf(l), h = w / 2; return `M${l.a.x + n.x * h} ${-(l.a.y + n.y * h)}L${l.b.x + n.x * h} ${-(l.b.y + n.y * h)}L${l.b.x - n.x * h} ${-(l.b.y - n.y * h)}L${l.a.x - n.x * h} ${-(l.a.y - n.y * h)}Z`; };
  const openingGhost = $derived.by(() => {
    if (!spot || !openingType) return null;
    const s = slid(spot.s, directionOf(spot.line).length, openingType.width), bx = openingBox(spot.line, { id: '', typeId: openingType.id, at: s }, a.openingTypes ?? [])!, { u, length } = directionOf(spot.line);
    const p = (k: number): P2 => ({ x: spot!.line.a.x + u.x * k, y: spot!.line.a.y + u.y * k });
    return { line: { a: p(bx.s0), b: p(bx.s1) }, thick: spot.line.thickness, left: bx.s0, right: length - bx.s1, pa: p(bx.s0 / 2), pb: p((bx.s1 + length) / 2), n: { x: -u.y, y: u.x } };
  });
  const moving = $derived.by(() => {
    if (!drag) return '';
    const d = { x: drag.to.x - drag.from.x, y: drag.to.y - drag.from.y };
    if (drag.kind === 'corner') return a.walls.filter((w) => w.levelId === bimUi.levelId).flatMap((w) => { const on = (p: P2) => Math.hypot(p.x - drag!.from.x, p.y - drag!.from.y) < 0.005; const t2 = b.byUid.get(w.id)?.line?.thickness ?? 0.15; return on(w.a) ? [quad({ a: drag!.to, b: w.b }, t2)] : on(w.b) ? [quad({ a: w.a, b: drag!.to }, t2)] : []; }).join('');
    return [...bimUi.selected].flatMap((id) => { const e = b.byUid.get(id); return e?.line && e.kind === 'wall' ? [quad({ a: { x: e.line.a.x + d.x, y: e.line.a.y + d.y }, b: { x: e.line.b.x + d.x, y: e.line.b.y + d.y } }, e.line.thickness)] : e?.piece?.axis ? [quad({ a: { x: e.piece.axis.a.x + d.x, y: e.piece.axis.a.y + d.y }, b: { x: e.piece.axis.b.x + d.x, y: e.piece.axis.b.y + d.y } }, 0.2)] : e?.box ? [`M${e.box[0] + d.x} ${-(e.box[1] + d.y)}H${e.box[3] + d.x}V${-(e.box[4] + d.y)}H${e.box[0] + d.x}Z`] : []; }).join('');
  });
  const wallLengths = $derived.by(() => { if (tool !== 'select' || bimUi.selected.size !== 1) return null; const e = b.byUid.get([...bimUi.selected][0]!); return e?.line && e.kind === 'wall' ? e.line : null; });
</script>

<BuildingPlan {drawing} selected={bimUi.selected} frame={`${bimUi.levelId}${pictures.map((p) => `|${p.id}:${p.width}`).join('')}`} {axes} {background} {pictures} {extent} margin={bimUi.dimensions ? 2 : 0} label={t('bim.view.plan')}
  cursor={bimUi.lay ? 'crosshair' : tool === 'select' ? (hovered ? 'pointer' : 'default') : 'crosshair'} panOnDrag={tool === 'select' && !drag && !corners.length}
  onpress={press} onhover={hover} onrelease={release} ondouble={() => { if (two) finish(); }}>
  {#snippet over(px: number)}
    <NetworkPlan {px} marks={tool === 'run' || bimUi.side === 'network'} move={drag?.kind === 'move' ? { x: drag.to.x - drag.from.x, y: drag.to.y - drag.from.y } : null} />
    {#if tool === 'run' && last}<circle class="snap" cx={last.x} cy={-last.y} r={5 * px} style:stroke={pen.system() ? COLOUR[pen.system()!.service] : undefined} />{/if}
    {#each a.separators?.filter((s) => s.levelId === bimUi.levelId) ?? [] as s (s.id)}
      <path class="sep" class:on={bimUi.selected.has(s.id)} d="M{s.a.x} {-s.a.y}L{s.b.x} {-s.b.y}" data-uid={s.id} />
    {/each}
    {#each a.sections ?? [] as s (s.id)}
      {@const { u, n } = directionOf(s)}
      <path class="sect through" class:on={bimUi.selected.has(s.id)} d="M{s.a.x} {-s.a.y}L{s.b.x} {-s.b.y}" data-uid={s.id} />
      <path class="sect" class:on={bimUi.selected.has(s.id)} d="M{s.a.x} {-s.a.y}l{u.x * 18 * px} {-u.y * 18 * px}M{s.b.x} {-s.b.y}l{-u.x * 18 * px} {u.y * 18 * px}M{s.a.x} {-s.a.y}l{n.x * 14 * px} {-n.y * 14 * px}M{s.b.x} {-s.b.y}l{n.x * 14 * px} {-n.y * 14 * px}" data-uid={s.id} />
      {#each [s.a, s.b] as q, i (i)}<text class="sect-t" x={q.x + (i ? 1 : -1) * u.x * 12 * px} y={-(q.y + (i ? 1 : -1) * u.y * 12 * px)} font-size={13 * px}>{s.name}</text>{/each}
    {/each}
    {#each drawnDimensions as x, i (i)}
      {@const { u, n } = directionOf(x)}
      {@const pa = { x: x.a.x + n.x * x.offset, y: x.a.y + n.y * x.offset }}
      {@const pb = { x: x.b.x + n.x * x.offset, y: x.b.y + n.y * x.offset }}
      {@const flip = u.x < -1e-6 || (Math.abs(u.x) <= 1e-6 && u.y < 0) ? 180 : 0}
      {@const long = Math.hypot(x.b.x - x.a.x, x.b.y - x.a.y)}{@const said = x.uid ? sayLength(long) : figure(long, 'length', 2)}
      <g class="dimension" class:loose={x.loose} class:on={!!x.uid && bimUi.selected.has(x.uid)} data-uid={x.uid}>
        <path class="hit" d="M{pa.x} {-pa.y}L{pb.x} {-pb.y}" />
        <path d="M{x.a.x + n.x * Math.sign(x.offset) * 5 * px} {-(x.a.y + n.y * Math.sign(x.offset) * 5 * px)}L{pa.x + n.x * Math.sign(x.offset) * 5 * px} {-(pa.y + n.y * Math.sign(x.offset) * 5 * px)}M{x.b.x + n.x * Math.sign(x.offset) * 5 * px} {-(x.b.y + n.y * Math.sign(x.offset) * 5 * px)}L{pb.x + n.x * Math.sign(x.offset) * 5 * px} {-(pb.y + n.y * Math.sign(x.offset) * 5 * px)}M{pa.x} {-pa.y}L{pb.x} {-pb.y}M{pa.x - (u.x + n.x) * 4 * px} {-(pa.y - (u.y + n.y) * 4 * px)}l{(u.x + n.x) * 8 * px} {-(u.y + n.y) * 8 * px}M{pb.x - (u.x + n.x) * 4 * px} {-(pb.y - (u.y + n.y) * 4 * px)}l{(u.x + n.x) * 8 * px} {-(u.y + n.y) * 8 * px}" />
        {#if said.length * 6.6 * px < long || x.uid}<text transform="translate({(pa.x + pb.x) / 2} {-(pa.y + pb.y) / 2}) rotate({(-Math.atan2(u.y, u.x) * 180) / Math.PI + flip})" y={-8 * px} font-size={11 * px}>{said}</text>{/if}
      </g>
    {/each}
    {#if bimUi.lay?.a}{@const l = bimUi.lay}{@const q = l.b ?? at?.p ?? l.a!}<path class="ghost-l" d="M{l.a!.x} {-l.a!.y}L{q.x} {-q.y}" />{#each l.b ? [l.a!, l.b] : [l.a!] as m, i (i)}<circle class="corner" cx={m.x} cy={-m.y} r={5 * px} />{/each}{/if}
    {#if space}<path class="space" d={areaPath([space.polygon])} />{/if}
    {#if wallLengths && !drag}
      {@const { n } = directionOf(wallLengths)}
      {@const k = wallLengths.thickness / 2 + 16 * px}
      <text class="dim" x={(wallLengths.a.x + wallLengths.b.x) / 2 + n.x * k} y={-((wallLengths.a.y + wallLengths.b.y) / 2 + n.y * k)} font-size={12 * px}>{sayLength(directionOf(wallLengths).length)}</text>
    {/if}
    {#each corners as c, i (i)}<circle class="corner" cx={c.x} cy={-c.y} r={6 * px} />{/each}
    {#if moving}<path class="ghost" d={moving} />{/if}
    {#if ghost && 'stair' in ghost && ghost.stair}<path class="ghost" d={ghost.stair} />{/if}
    {#if path.length > 1}<path class="ghost-l" d={path.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${-p.y}`).join('')} />{/if}
    {#if ghost?.box}<rect class="ghost" x={Math.min(ghost.box[0].x, ghost.box[1].x)} y={-Math.max(ghost.box[0].y, ghost.box[1].y)} width={Math.abs(ghost.box[1].x - ghost.box[0].x)} height={Math.abs(ghost.box[1].y - ghost.box[0].y)} />{/if}
    {#if ghost?.line}{#if ghost.thick}<path class="ghost" d={quad(ghost.line, ghost.thick)} />{/if}<path class="ghost-l" d="M{last!.x} {-last!.y}L{at!.p.x} {-at!.p.y}" />{/if}
    {#if ghost && at}<text class="dim big" x={at.p.x + 14 * px} y={-at.p.y - 16 * px} font-size={13 * px} data-testid="plan-length">{typed || ghost.text}{ghost.angle !== undefined && !typed ? `  ${Math.round(ghost.angle * 10) / 10}°` : ''}</text>{/if}
    {#if openingGhost}
      <path class="ghost" d={quad(openingGhost.line, openingGhost.thick + 4 * px)} />
      {@const off = openingGhost.thick / 2 + 15 * px}
      {#each [[openingGhost.pa, openingGhost.left], [openingGhost.pb, openingGhost.right]] as [q, v], i (i)}<text class="dim" x={(q as P2).x + openingGhost.n.x * off} y={-((q as P2).y + openingGhost.n.y * off)} font-size={11 * px}>{sayLength(v as number)}</text>{/each}{/if}
    {#if tool === 'column' && at}<rect class="ghost" x={at.p.x - bimUi.column.b / 2} y={-at.p.y - bimUi.column.h / 2} width={bimUi.column.b} height={bimUi.column.h} />{/if}
    {#if measured}<path class="ghost-l" d="M{measured.a.x} {-measured.a.y}L{measured.b.x} {-measured.b.y}" /><text class="dim big" x={(measured.a.x + measured.b.x) / 2} y={-(measured.a.y + measured.b.y) / 2 - 12 * px} font-size={13 * px} data-testid="plan-measured">{sayLength(Math.hypot(measured.b.x - measured.a.x, measured.b.y - measured.a.y))}</text>{/if}
    {#if at && tool !== 'select' && tool !== 'room' && tool !== 'floor'}
      {#if at.kind === 'end' || at.kind === 'axis' || at.kind === 'column'}<rect class="snap" x={at.p.x - 5 * px} y={-at.p.y - 5 * px} width={10 * px} height={10 * px} />
      {:else if at.kind === 'mid'}<path class="snap" d="M{at.p.x - 6 * px} {-at.p.y + 4 * px}h{12 * px}l{-6 * px} {-10 * px}z" />
      {:else if at.kind === 'on'}<path class="snap" d="M{at.p.x - 5 * px} {-at.p.y - 5 * px}l{10 * px} {10 * px}m0 {-10 * px}l{-10 * px} {10 * px}" />
      {:else}<circle class="snap" cx={at.p.x} cy={-at.p.y} r={3 * px} />{/if}
    {/if}
  {/snippet}
</BuildingPlan>

<style>
  path, rect, circle { vector-effect: non-scaling-stroke; }
  .ghost { fill: color-mix(in srgb, var(--st-accent) 28%, transparent); stroke: var(--st-accent); stroke-width: 1.2; pointer-events: none; }
  .ghost-l { stroke: var(--st-accent); stroke-width: 1.2; stroke-dasharray: 5 3; fill: none; pointer-events: none; }
  .space { fill: color-mix(in srgb, var(--st-ok) 22%, transparent); stroke: var(--st-ok); stroke-width: 1.5; fill-rule: evenodd; pointer-events: none; }
  .snap { fill: none; stroke: var(--st-ok); stroke-width: 1.8; pointer-events: none; }
  .corner { fill: var(--st-bg); stroke: var(--st-selected); stroke-width: 2; cursor: move; pointer-events: none; }
  .dimension path { stroke: var(--st-text-2); stroke-width: 1; fill: none; } .dimension .hit { stroke: transparent; stroke-width: 12; } .dimension text { fill: var(--st-text); text-anchor: middle; font-family: var(--st-sans); paint-order: stroke; stroke: var(--st-bg); stroke-width: 3px; vector-effect: non-scaling-stroke; } .dimension.on path:not(.hit) { stroke: var(--st-selected); stroke-width: 2; } .dimension.loose path:not(.hit) { stroke: var(--st-warn); stroke-dasharray: 4 3; } .dimension.loose text { fill: var(--st-warn); }
  .sep { stroke: var(--st-info); stroke-width: 1.4; stroke-dasharray: 8 5; fill: none; }
  .sect { stroke: var(--st-accent); stroke-width: 1.6; stroke-dasharray: 16 4 3 4; fill: none; }
  .sect.through:not(.on) { opacity: 0.3; }
  .sep.on, .sect.on { stroke-width: 3.5; }
  .dim, .sect-t { fill: var(--st-text); text-anchor: middle; dominant-baseline: central; font-family: var(--st-mono); paint-order: stroke; stroke: var(--st-bg); stroke-width: 3px; vector-effect: non-scaling-stroke; pointer-events: none; }
  .sect-t { fill: var(--st-accent); font-weight: 700; }
  .big { text-anchor: start; font-weight: 600; }
</style>
