/**
 * Figures of a 3D model, drawn as vectors: the same figures the 2D view makes, for a structure in
 * space.
 *
 * A capture of the 3D view was a screenshot: a dark picture with the model small in it, labels
 * a few pixels high once the picture fits a page, a deformed shape at true scale (invisible) and
 * diagrams without their values. Here the model is projected (orthographic, from where the
 * reader's camera looks) and drawn on a 2D context like the 2D figures, so it goes through the
 * same paper ink, the same framing and the same SVG and PNG output:
 *
 * - structure: members, nodes, supports, the loads with their values, optional numbering;
 * - reactions: the structure, its loads, and the reaction at every support with its components;
 * - despiece: `drawFreeBody`, as on screen;
 * - M, V, N: each member's diagram in its own plane (the side the 3D view draws it on), the
 *   largest value of each member written; both bending planes when both carry load;
 * - axialColor, colorMap: the members coloured by their axial force, or by the quantity of the
 *   colour map along them, each with its value and a key (`figure-member-map.ts`);
 * - deformed: the deflected members, at the reader's scale, or at true scale scaled so the largest
 *   movement reads at about a twentieth of the structure, with the largest displacements written;
 * - shellMap (PRO): the shells painted by one of their results, each element its own value, with
 *   the scale beside them.
 *
 * Shells are drawn in every figure, as faces under the members, the nearest last; the deformed
 * figure moves their corners with the nodes. A figure can be drawn from a fixed view (plan, the
 * two elevations, isometric) and from results other than the ones on screen (`FigureOptions`).
 */
import { forceSymbol } from '../i18n/force-symbols';
import { modelStore, resultsStore, uiStore } from '../store';
import { diagramSides } from '../store/diagram-sides.svelte';
import { computeLocalAxes3D } from '../engine/local-axes-3d';
import { projectNodeToScene, shouldProjectModelToXZ } from '../geometry/coordinate-system';
import { hasUnsignedForces, computeDiagram3D, computeGlobalMax3D, envelopeDiagrams3D, getDiagramLocalDirection, type Diagram3DKind, type ElementDiagram3D } from '../engine/diagrams-3d';
import { computeDiagramDisplayDirection } from '../three/diagram-render-3d';
import { memberCurves, refinedPeak } from './member-curves';
import { displayedLoads3D, despieceNote3D, despieceDrawsActions, despieceNoteText } from '../store/displayed-loads-3d';
import { drawFreeBody, type P3 } from '../canvas/free-body';
import { createLabelCollector } from '../canvas/label-layout';
import { t as tr } from '../i18n';
import { drawHiddenLabelsNote } from './hidden-labels-note';
import { drawShellMap, type DrawShells } from './figure-shell-map';
import { axialFigureColour, drawAxialKey, drawMapKey, drawMapWithheld, mapFigureColour } from './figure-member-map';
import { axialPaintLabel, envelopeAxialRanges, signedAxialRange } from '../viewport/axial-paint';
import { isStressKind, memberMapKind, memberMapText } from '../viewport/member-map';
import { sampleMemberMap } from '../viewport3d/member-map-samples';
import { addMemberTags } from '../canvas/member-tags';
import { freeBodyActions3D } from '../viewport3d/free-body-3d';
import { fixedQuantity, displacementText, loadQuantity } from '../utils/unit-format';
import type { ExportFrame, Figure2DRenderer, FigureView, FrameView } from './view-figure';
import type { AnalysisResults3D, ElementForces3D, FullEnvelope3D } from '../engine/types-3d';

type V = [number, number, number];

/** The direction a fixed view looks along. */
const FIXED_VIEW: Record<Exclude<FigureView, 'screen'>, V> = {
  top: [0, 0, -1], front: [0, 1, 0], side: [-1, 0, 0], iso: [-1, 1, -1],
};

/** The view the figure is drawn from: the reader's camera direction or a fixed one, Z up, orthographic. */
function viewBasis(view: FigureView = 'screen'): { right: V; up: V; dir: V } {
  const p = uiStore.cameraPosition3D, t = uiStore.cameraTarget3D;
  let d: V = view === 'screen' ? [t.x - p.x, t.y - p.y, t.z - p.z] : [...FIXED_VIEW[view]];
  const l = Math.hypot(...d) || 1;
  d = [d[0] / l, d[1] / l, d[2] / l];
  // right = d × Z; if looking straight down, along X.
  let r: V = [d[1], -d[0], 0];
  const rl = Math.hypot(...r);
  r = rl > 1e-6 ? [r[0] / rl, r[1] / rl, 0] : [1, 0, 0];
  const u: V = [r[1] * d[2] - r[2] * d[1], r[2] * d[0] - r[0] * d[2], r[0] * d[1] - r[1] * d[0]];
  return { right: r, up: u, dir: d };
}

function project2D(): boolean {
  return shouldProjectModelToXZ({
    analysisMode: uiStore.analysisMode, viewportPresentation3D: uiStore.viewportPresentation3D,
    nodes: modelStore.nodes.values(), supports: modelStore.supports.values(), loads: modelStore.loads,
    plateCount: modelStore.plates.size, quadCount: modelStore.quads.size,
  });
}

const fmtF = (v: number, q: 'force' | 'moment' | 'distributedLoad') => fixedQuantity(v, q, 1, uiStore.unitSystem);

/** The loads of the cases asked for, or of the cases shown on screen: every case at once is no picture of anything. */
function modelFigureLoads(cases: readonly number[] | undefined): typeof modelStore.loads {
  const want = cases ?? uiStore.visibleLoadCases3D;
  if (!want) return modelStore.loads;
  const set = new Set(want);
  return modelStore.loads.filter((l) => set.has(l.data.caseId ?? 1));
}

const COLORS: Record<string, { fill: string; stroke: string }> = {
  momentZ: { fill: 'rgba(229, 72, 42, 0.22)', stroke: '#e5482a' },
  momentY: { fill: 'rgba(150, 92, 200, 0.22)', stroke: '#965cc8' },
  shearY: { fill: 'rgba(74, 143, 212, 0.22)', stroke: '#4a8fd4' },
  shearZ: { fill: 'rgba(40, 160, 150, 0.22)', stroke: '#28a096' },
  axial: { fill: 'rgba(217, 164, 65, 0.22)', stroke: '#d9a441' },
};
/** Past this many members a diagram writes only its largest values: one label per member hides the structure. */
const MANY_MEMBERS = 30;
const MOST_LABELS = 12;
const SYM: Record<Diagram3DKind, string> = { momentY: 'My', momentZ: 'Mz', shearY: 'Vy', shearZ: 'Vz', axial: 'N', torsion: 'T' };

/**
 * The envelope a result is the largest values of, a named one or the store's, on screen or not;
 * undefined for a load state. Figures and the DXF draw its station curves (`figureDiagrams`).
 */
export function envelopeOf(r: AnalysisResults3D): FullEnvelope3D | undefined {
  return [resultsStore.fullEnvelope3D, resultsStore.envelope3D].find((e) => e?.maxAbsResults3D === r) ?? undefined;
}

function diagramMax(r: AnalysisResults3D, kind: Diagram3DKind): number {
  return envelopeOf(r)?.[kind].globalMax ?? computeGlobalMax3D(r.elementForces, kind);
}

/** Envelope end forces are not a load state: draw both station envelopes directly. */
function figureDiagrams(r: AnalysisResults3D, ef: ElementForces3D, kind: Diagram3DKind): ElementDiagram3D[] {
  const env = envelopeOf(r);
  return env ? envelopeDiagrams3D(env[kind], ef.elementId) : [computeDiagram3D(ef, kind)];
}

/** The diagram components a content draws: both planes when both carry something. */
export function components3D(content: 'moment' | 'shear' | 'axial', results?: AnalysisResults3D | null): Diagram3DKind[] {
  const r3d = results ?? resultsStore.results3D;
  if (content === 'axial') return ['axial'];
  const pair: Diagram3DKind[] = content === 'moment' ? ['momentZ', 'momentY'] : ['shearY', 'shearZ'];
  if (!r3d) return pair.slice(0, 1);
  const max = pair.map((k) => diagramMax(r3d, k));
  const top = Math.max(...max);
  return pair.filter((_, i) => max[i]! > 0.1 * top && max[i]! > 1e-9);
}

/**
 * The deformed shape's scale in a figure, by the 2D figures' rule: the reader's scale when they
 * set one; at true scale (1), so the largest movement reads at about a twentieth of the
 * structure, which is the diagonal of its box (one pass over the nodes: comparing every pair
 * took seconds on a large model, twice per figure).
 */
export function deformedFigureScale(
  pts: Iterable<{ x: number; y: number; z?: number }>,
  displacements: Iterable<{ ux: number; uy: number; uz: number }>,
  user: number,
  memberDisplacement = 0,
): number {
  if (user !== 1) return user;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of pts) {
    const z = p.z ?? 0;
    if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x;
    if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const span = Number.isFinite(x0) ? Math.hypot(x1 - x0, y1 - y0, z1 - z0) : 0;
  let dmax = memberDisplacement;
  for (const d of displacements) dmax = Math.max(dmax, Math.hypot(d.ux, d.uy, d.uz));
  return dmax > 1e-12 && span > 0 ? (0.05 * span) / dmax : user;
}

export function createFigure3DRenderer(): Figure2DRenderer {
  const flat = () => project2D();
  const scenePos = (id: number): P3 | undefined => {
    const n = modelStore.nodes.get(id);
    return n ? projectNodeToScene(n, flat()) : undefined;
  };

  /** The shells as corner lists, keyed as the contour field keys them (`p12`, `q7`). */
  const shellFaces = () => {
    const out: Array<{ key: string; id: number; nodes: number[] }> = [];
    for (const p of modelStore.plates.values()) out.push({ key: `p${p.id}`, id: p.id, nodes: [...p.nodes] });
    for (const q of modelStore.quads.values()) out.push({ key: `q${q.id}`, id: q.id, nodes: [...q.nodes] });
    return out;
  };

  return {
    nodes(frame?: ExportFrame) {
      const { right, up } = viewBasis(frame?.options.view);
      const out: Array<{ x: number; y: number }> = [];
      for (const n of modelStore.nodes.values()) {
        const p = projectNodeToScene(n, flat());
        const v: V = [p.x, p.y, p.z ?? 0];
        out.push({ x: v[0] * right[0] + v[1] * right[1] + v[2] * right[2], y: v[0] * up[0] + v[1] * up[1] + v[2] * up[2] });
      }
      return out;
    },

    render(ctx: CanvasRenderingContext2D, _w: number, h: number, frame: ExportFrame, view: FrameView) {
      const { right, up, dir } = viewBasis(frame.options.view);
      const toScreen = (p: P3) => {
        const v: V = [p.x, p.y, p.z ?? 0];
        const u = v[0] * right[0] + v[1] * right[1] + v[2] * right[2];
        const w = v[0] * up[0] + v[1] * up[1] + v[2] * up[2];
        return { x: u * view.zoom + view.panX, y: -w * view.zoom + view.panY };
      };
      const towardViewer = (d: P3) => -(d.x * dir[0] + d.y * dir[1] + (d.z ?? 0) * dir[2]);
      const r3d = frame.options.results ?? resultsStore.results3D;
      const content = frame.content;
      const opts = frame.options;
      const leftHand = uiStore.axisConvention3D === 'leftHand';
      const labels = createLabelCollector();
      const memberSegs: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
      const flushLabels = () => drawHiddenLabelsNote(ctx, h, labels.flush(ctx, memberSegs, { drop: true }));

      const fbData = freeBodyActions3D({
        elements: modelStore.elements, nodes: modelStore.nodes, forces: r3d?.elementForces ?? [], reactions: r3d?.reactions ?? [],
        sections: modelStore.sections, project2D: flat(), leftHand, basis: uiStore.despieceBasis,
        resultant: uiStore.despieceCombineVectors, showReactions: content === 'reactions' || content === 'despiece',
        // The loads of the result drawn, which the figure may have chosen, not of the one on screen.
        loads: content === 'model' ? modelFigureLoads(opts.loadCases) : displayedLoads3D(r3d), loadText: (v, q) => loadQuantity(v, q, 1, uiStore.unitSystem), negligible: 0.02,
      });
      // An envelope's or a magnitude's free body is no state of equilibrium: pieces and a note.
      const fbNote = content === 'despiece' ? despieceNote3D(r3d) : null;
      const fbActs = despieceDrawsActions(fbNote);
      for (const m of fbData.members) {
        const a = toScreen(m.i), b = toScreen(m.j);
        memberSegs.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
      }

      /** The supports, small and plain: a square for a fixed one, a triangle otherwise. */
      const drawSupports = () => {
        for (const s of modelStore.supports.values()) {
          const p = scenePos(s.nodeId); if (!p) continue;
          const c = toScreen(p);
          ctx.fillStyle = '#8fa3b3';
          ctx.beginPath();
          if (String(s.type).startsWith('fixed')) ctx.rect(c.x - 7, c.y + 2, 14, 9);
          else { ctx.moveTo(c.x, c.y + 2); ctx.lineTo(c.x - 8, c.y + 13); ctx.lineTo(c.x + 8, c.y + 13); ctx.closePath(); }
          ctx.fill();
        }
      };
      /*
       * Node numbers, and beside each member its number and its length (the dimension), laid out
       * with the other labels and off the members (`canvas/member-tags.ts`).
       */
      const drawMemberTags = () => {
        if (opts.numbering) {
          for (const n of modelStore.nodes.values()) {
            const c = toScreen(projectNodeToScene(n, flat()));
            labels.add({ text: String(n.id), colour: '#8fa3b3', font: '10px sans-serif', box: { x: c.x + 5, y: c.y - 5, width: 0, height: 0, dirX: 0.7, dirY: -0.7, priority: 1, anchorX: 'left', sweep: 'any' } });
          }
        }
        if (!opts.numbering && !opts.lengths) return;
        for (const m of fbData.members) {
          addMemberTags(labels, toScreen(m.i), toScreen(m.j), m.id,
            opts.numbering ? { text: `E${m.id}`, colour: '#7fb0e2' } : null,
            opts.lengths ? { text: fixedQuantity(modelStore.getElementLength(m.id), 'length', 2, uiStore.unitSystem), colour: '#88cc88' } : null);
        }
      };
      /**
       * The shells, farthest first, so a nearer face covers what it hides. `fill` gives each face
       * its colour (a contour's band); without it they are a light tint under the members.
       * `move` gives a corner's position (the deformed figure moves them with the nodes).
       */
      const drawShells: DrawShells = (fill, move, paint) => {
        if (frame.options.shells === false && !fill && !paint) return;
        const faces = shellFaces().map((f) => {
          const pts = f.nodes.map((id) => move?.(id) ?? scenePos(id)).filter((p): p is P3 => !!p);
          const depth = pts.reduce((a, p) => a + towardViewer(p), 0) / Math.max(1, pts.length);
          return { ...f, pts, depth };
        }).filter((f) => f.pts.length >= 3).sort((a, b) => a.depth - b.depth);
        ctx.save();
        ctx.lineJoin = 'round';
        for (const f of faces) {
          ctx.beginPath();
          f.pts.forEach((p, k) => { const c = toScreen(p); if (k) ctx.lineTo(c.x, c.y); else ctx.moveTo(c.x, c.y); });
          ctx.closePath();
          const painted = !!paint && paint(f.key, f.pts.map(toScreen));
          const colour = painted ? null : fill?.(f.key);
          if (!painted) {
            ctx.fillStyle = colour ?? 'rgba(143, 163, 179, 0.16)';
            ctx.fill();
          }
          ctx.beginPath();
          f.pts.forEach((p, k) => { const c = toScreen(p); if (k) ctx.lineTo(c.x, c.y); else ctx.moveTo(c.x, c.y); });
          ctx.closePath();
          ctx.strokeStyle = colour || painted ? 'rgba(60, 70, 80, 0.45)' : 'rgba(143, 163, 179, 0.7)';
          ctx.lineWidth = colour || painted ? 0.5 : 0.8;
          ctx.stroke();
        }
        ctx.restore();
      };
      const drawMembers = (color = '#c7d3dd', width = 2.5, dash: number[] = []) => {
        ctx.save();
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.setLineDash(dash);
        for (const s of memberSegs) { ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke(); }
        ctx.restore();
      };

      if (content === 'shellMap') {
        drawShellMap(ctx, frame.options.shellComponent ?? 'vonMises', frame.options.style, r3d, shellFaces, drawShells, toScreen, scenePos, opts.values, labels);
        drawMembers('#8fa3b3', 1.4);
        drawSupports();
        flushLabels();
        return;
      }

      if (content === 'model' || content === 'reactions' || content === 'despiece') {
        // The free body draws its own pieces; the structure figures are its uncut form.
        if (content !== 'despiece') drawShells();
        drawSupports();
        drawFreeBody({
          ctx, toScreen, towardViewer,
          members: fbData.members, nodes: fbData.nodes,
          ends: content === 'despiece' && fbActs ? fbData.ends : [],
          supports: content === 'model' || !fbActs ? [] : fbData.supports,
          loads: (content === 'despiece' || opts.loads) ? fbData.loads : [],
          mode: opts.dcl ?? 'members',
          sep: content === 'despiece' ? 1 : 0,
          planar: false,
          note: despieceNoteText(fbNote),
          fmt: (v, q) => fmtF(v, q),
          labels,
        });
        drawMemberTags();
        flushLabels();
        return;
      }

      if (content !== 'deformed') drawShells();
      drawSupports();

      if (content === 'deformed' && r3d) {
        drawMembers('#8fa3b3', 1.2, [5, 4]);
        const pts = [...modelStore.nodes.values()].map((n) => projectNodeToScene(n, flat()));
        const disp = new Map(r3d.displacements.map((d) => [d.nodeId, d]));
        // Compute the actual member curves once at unit scale. Their interior movement counts
        // even when all node translations are zero (a simple span or a fixed-fixed beam).
        const curves = opts.curves ?? memberCurves(r3d, flat(), opts.modeShape);
        let memberDisplacement = 0;
        let inner: { p: P3; q: P3; d: number } | null = null;
        for (const pair of curves) {
          const moved = pair.p0.map((p, k) => { const q = pair.p1[k]!; return Math.hypot(q.x - p.x, q.y - p.y, (q.z ?? 0) - (p.z ?? 0)); });
          for (const d of moved) memberDisplacement = Math.max(memberDisplacement, d);
          if (pair.p0.length < 3) continue;
          const first = pair.p0[0]!;
          const peak = refinedPeak(pair.p0.map((p) => Math.hypot(p.x - first.x, p.y - first.y, (p.z ?? 0) - (first.z ?? 0))), moved);
          if (peak.index > 0 && peak.index < pair.p0.length - 1 && (!inner || peak.value > inner.d)) inner = { p: pair.p0[peak.index]!, q: pair.p1[peak.index]!, d: peak.value };
        }
        memberDisplacement = Math.max(memberDisplacement, inner?.d ?? 0);
        const scale = deformedFigureScale(pts, r3d.displacements, resultsStore.deformedScale, memberDisplacement);
        drawShells(undefined, (id) => {
          const n = modelStore.nodes.get(id), d = disp.get(id);
          if (!n) return undefined;
          const p = projectNodeToScene(n, flat());
          return d ? { x: p.x + d.ux * scale, y: p.y + d.uy * scale, z: (p.z ?? 0) + d.uz * scale } : p;
        });
        ctx.save();
        ctx.strokeStyle = '#e5482a'; ctx.lineWidth = 2.2;
        for (const { p0, p1 } of curves) {
          if (p0.length < 2) continue;
          ctx.beginPath();
          p0.forEach((p, k) => {
            const q = p1[k]!;
            const s = toScreen({ x: p.x + scale * (q.x - p.x), y: p.y + scale * (q.y - p.y), z: (p.z ?? 0) + scale * ((q.z ?? 0) - (p.z ?? 0)) });
            if (k) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y);
          });
          ctx.stroke();
        }
        ctx.restore();
        if (opts.values) {
          const size = (d: { ux: number; uy: number; uz: number }) => Math.hypot(d.ux, d.uy, d.uz);
          const top = [...r3d.displacements].sort((a, b) => size(b) - size(a)).slice(0, 4)
            .filter((d) => size(d) > 0.01 * memberDisplacement);
          const nodalTop = top.length ? size(top[0]!) : 0;
          if (inner && inner.d > 1.001 * nodalTop) {
            const s = toScreen({ x: inner.p.x + (inner.q.x - inner.p.x) * scale, y: inner.p.y + (inner.q.y - inner.p.y) * scale, z: (inner.p.z ?? 0) + ((inner.q.z ?? 0) - (inner.p.z ?? 0)) * scale });
            labels.add({ text: displacementText(inner.d, 2, uiStore.unitSystem), colour: '#7fd4cc', font: 'bold 10.5px sans-serif', box: { x: s.x + 6, y: s.y + 8, width: 0, height: 0, dirX: 0, dirY: 1, priority: inner.d, anchorX: 'left', sweep: 'any' } });
          }
          for (const d of top) {
            const n = modelStore.nodes.get(d.nodeId); if (!n) continue;
            const p = projectNodeToScene(n, flat());
            const s = toScreen({ x: p.x + d.ux * scale, y: p.y + d.uy * scale, z: (p.z ?? 0) + d.uz * scale });
            labels.add({ text: displacementText(Math.hypot(d.ux, d.uy, d.uz), 2, uiStore.unitSystem), colour: '#7fd4cc', font: 'bold 10.5px sans-serif', box: { x: s.x + 6, y: s.y - 6, width: 0, height: 0, dirX: 0, dirY: -1, priority: Math.hypot(d.ux, d.uy, d.uz), anchorX: 'left', sweep: 'any' } });
          }
        }
        drawMemberTags();
        flushLabels();
        return;
      }

      if ((content === 'axialColor' || content === 'colorMap') && r3d) {
        const env = envelopeOf(r3d);
        const segOf = new Map(fbData.members.map((m, i) => [m.id, memberSegs[i]!] as const));
        const ends = memberSegs.flatMap((s) => [{ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }]);
        const stroke = (s: typeof memberSegs[number], colour: string, from = 0, to = 1) => {
          ctx.beginPath();
          ctx.moveTo(s.x1 + (s.x2 - s.x1) * from, s.y1 + (s.y2 - s.y1) * from);
          ctx.lineTo(s.x1 + (s.x2 - s.x1) * to, s.y1 + (s.y2 - s.y1) * to);
          ctx.strokeStyle = colour; ctx.stroke();
        };
        const write = (s: typeof memberSegs[number], text: string, priority: number) => {
          const dx = s.x2 - s.x1, dy = s.y2 - s.y1, l = Math.hypot(dx, dy) || 1;
          const n = dx >= 0 ? { x: dy / l, y: -dx / l } : { x: -dy / l, y: dx / l };
          labels.add({ text, colour: '#f4f7fa', font: 'bold 10.5px sans-serif', box: { x: (s.x1 + s.x2) / 2 + n.x * 10, y: (s.y1 + s.y2) / 2 + n.y * 10 + 4, width: 0, height: 0, dirX: n.x, dirY: n.y, priority, anchorX: 'center', sweep: 'any' } });
        };
        const forces = new Map(r3d.elementForces.map((f) => [f.elementId, f]));
        drawMembers('#8fa3b3', 1.4);
        ctx.save();
        ctx.lineWidth = 4;
        if (content === 'axialColor') {
          const envelope = env ? envelopeAxialRanges(env.axial) : null;
          let mixed = false;
          for (const [id, seg] of segOf) {
            const ef = forces.get(id);
            const range = !ef || r3d.magnitude || hasUnsignedForces(ef) ? null
              : envelope ? envelope.get(id) : signedAxialRange(() => computeDiagram3D(ef, 'axial'));
            if (!range) { write(seg, tr('whatif.paint.axialUnavailable'), 0); continue; }
            mixed ||= range.mixed;
            stroke(seg, axialFigureColour(range, opts.style));
            if (opts.values && range.peak > 0) write(seg, axialPaintLabel(range, uiStore.unitSystem), range.peak);
          }
          drawAxialKey(ctx, ends, opts.style, mixed);
        } else {
          const kind = memberMapKind(resultsStore.colorMapKind, true);
          if (env && isStressKind(kind)) drawMapWithheld(ctx, ends);
          else {
            const { samples, peaks, max } = sampleMemberMap(segOf.keys(), forces, kind, env);
            const shown = isStressKind(kind) && kind !== 'stressRatio' ? 1e-3 : 1;
            let over = false;
            for (const [id, values] of samples) {
              const seg = segOf.get(id)!, peak = peaks.get(id)!, n = values.length - 1;
              over ||= peak > max;
              if (max > 1e-10) for (let k = 0; k < n; k++) stroke(seg, mapFigureColour(Math.max(values[k]!, values[k + 1]!) / max, opts.style), k / n, (k + 1) / n);
              if (opts.values && peak > 1e-9) write(seg, memberMapText(kind, peak * shown), peak);
            }
            drawMapKey(ctx, ends, kind, max * shown, over, opts.style);
          }
        }
        ctx.restore();
        drawMemberTags();
        flushLabels();
        return;
      }

      if ((content === 'moment' || content === 'shear' || content === 'axial') && r3d) {
        drawMembers();
        const kinds = components3D(content, r3d);
        const placed = new Set<string>();
        const written = (kind: Diagram3DKind, dg: ElementDiagram3D, pI: P3, pJ: P3) => {
          const at = dg.points.find((p) => p.value === dg.maxAbsValue) ?? dg.points[0]!;
          const where = toScreen({ x: pI.x + (pJ.x - pI.x) * at.t, y: pI.y + (pJ.y - pI.y) * at.t, z: (pI.z ?? 0) + ((pJ.z ?? 0) - (pI.z ?? 0)) * at.t });
          const cell = [where.x, where.y].map((px) => Math.round(px / 4)).join();
          const key = `${kind}:${dg.maxAbsValue.toPrecision(4)}@${cell}`;
          if (placed.has(key)) return true;
          placed.add(key);
          return false;
        };
        // Every member's diagram on one scale per component, standing about 45 px off the member.
        for (const kind of kinds) {
          const gmax = diagramMax(r3d, kind);
          if (!(gmax > 1e-9)) continue;
          const ofMember = new Map(r3d.elementForces.map((f) => [f.elementId, figureDiagrams(r3d, f, kind)]));
          const peaks = [...ofMember.values()].map((ds) => Math.max(...ds.map((d) => Math.abs(d.maxAbsValue)))).sort((a, b) => b - a);
          const labelled = peaks.length > MANY_MEMBERS ? peaks[MOST_LABELS - 1] ?? 0 : 0;
          const pxPerUnit = 45 / gmax;
          const col = COLORS[kind] ?? COLORS.axial!;
          const perpDir = getDiagramLocalDirection(kind);
          const isMoment = kind === 'momentY' || kind === 'momentZ';
          for (const e of modelStore.elements.values()) {
            const diagrams = ofMember.get(e.id);
            const pI = scenePos(e.nodeI), pJ = scenePos(e.nodeJ);
            if (!diagrams || !pI || !pJ) continue;
            const localY = (e.localYx !== undefined && e.localYy !== undefined && e.localYz !== undefined) ? { x: e.localYx, y: e.localYy, z: e.localYz } : undefined;
            const roll = (e.rollAngle ?? 0) + (modelStore.sections.get(e.sectionId)?.rotation ?? 0);
            let axes;
            try { axes = computeLocalAxes3D({ id: 0, x: pI.x, y: pI.y, z: pI.z ?? 0 }, { id: 0, x: pJ.x, y: pJ.y, z: pJ.z ?? 0 }, localY, roll || undefined, leftHand); } catch { continue; }
            const { perpVec, sign } = computeDiagramDisplayDirection(axes, perpDir, diagramSides.towardLocal, diagramSides.isInverted(kind));
            // The offset in world units that stands `pxPerUnit` px per kN on the page.
            const sI = toScreen(pI), probe = toScreen({ x: pI.x + perpVec.x, y: pI.y + perpVec.y, z: (pI.z ?? 0) + perpVec.z });
            const pxPerMetre = Math.hypot(probe.x - sI.x, probe.y - sI.y);
            if (pxPerMetre < 1e-6) continue;
            const k = pxPerUnit / pxPerMetre;
            const base = (t: number): P3 => ({ x: pI.x + (pJ.x - pI.x) * t, y: pI.y + (pJ.y - pI.y) * t, z: (pI.z ?? 0) + ((pJ.z ?? 0) - (pI.z ?? 0)) * t });
            const tip = (t: number, v: number): P3 => { const b = base(t); const o = sign * v * k; return { x: b.x + perpVec.x * o, y: b.y + perpVec.y * o, z: (b.z ?? 0) + perpVec.z * o }; };
            for (const dg of diagrams) {
              ctx.beginPath();
              const b0 = toScreen(base(0)); ctx.moveTo(b0.x, b0.y);
              for (const p of dg.points) { const s = toScreen(tip(p.t, p.value)); ctx.lineTo(s.x, s.y); }
              const b1 = toScreen(base(1)); ctx.lineTo(b1.x, b1.y); ctx.closePath();
              ctx.fillStyle = col.fill; ctx.fill();
              ctx.beginPath();
              dg.points.forEach((p, i) => { const s = toScreen(tip(p.t, p.value)); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); });
              ctx.strokeStyle = col.stroke; ctx.lineWidth = 1.4; ctx.stroke();
              if ((opts.values || dg.extrema === 'bounded') && Math.abs(dg.maxAbsValue) > 0.02 * gmax && (dg.extrema === 'bounded' || Math.abs(dg.maxAbsValue) >= labelled) && !written(kind, dg, pI, pJ)) {
                const at = dg.points.find((p) => p.value === dg.maxAbsValue) ?? dg.points[0]!;
                const s = toScreen(tip(at.t, at.value)), sb = toScreen(base(at.t));
                const dx = s.x - sb.x, dy = s.y - sb.y, l = Math.hypot(dx, dy) || 1;
                const bounded = dg.extrema === 'bounded';
                const shown = isMoment && !r3d.magnitude && !bounded ? -dg.maxAbsValue : dg.maxAbsValue;
                const value = fmtF(shown, isMoment ? 'moment' : 'force');
                const label = bounded ? `${tr('figures.diagramMagnitudeBound')} ${value}` : value;
                labels.add({ text: `${forceSymbol(SYM[kind])} ${label}`, colour: col.stroke, font: 'bold 10.5px sans-serif', box: { x: s.x + (dx / l) * 8, y: s.y + (dy / l) * 8 + 4, width: 0, height: 0, dirX: dx / l, dirY: dy / l, priority: Math.abs(dg.maxAbsValue), anchorX: 'center', sweep: 'any' } });
              }
            }
          }
        }
        drawMemberTags();
        flushLabels();
      }
    },
  };
}
