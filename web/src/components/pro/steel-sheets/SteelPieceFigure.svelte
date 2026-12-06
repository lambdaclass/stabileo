<script lang="ts">
  /**
   * A piece drawn: its profile with the table's dimensions, and the piece along its length with the
   * model's joints on it, the length between axes and the cut length.
   */
  import { num } from '../../../lib/steel-sheets/format';
  import { t } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store';
  import { sectionOutline, OUTLINE_VIEWBOX } from '../../../lib/section/outline';
  import type { SheetPiece } from '../../../lib/steel-sheets/sheet';
  import ProfileDimensioned from '../section/ProfileDimensioned.svelte';
  import { FLANGES } from '../../../lib/engine/steel/flange-bracing';
  import { pieceRuns, readFlange } from '../../../lib/steel-sheets/bracing';

  let { piece }: { piece: SheetPiece } = $props();
  const section = $derived(modelStore.sections.get(piece.sectionId));
  const outline = $derived(section && !piece.profile ? sectionOutline(section) : null);

  const W = 360, H = 86, X0 = 24, X1 = W - 24, Y = 40;
  /** Where along the piece each joint of the model falls, 0 to 1. */
  const joints = $derived.by(() => {
    const a = modelStore.nodes.get(piece.startNode);
    if (!a || !(piece.length > 0)) return [] as number[];
    const at = new Set<number>();
    for (const id of piece.elementIds) {
      const e = modelStore.elements.get(id);
      for (const n of e ? [e.nodeI, e.nodeJ] : []) {
        const p = modelStore.nodes.get(n);
        if (p) at.add(Math.hypot(p.x - a.x, p.y - a.y, (p.z ?? 0) - (a.z ?? 0)) / piece.length);
      }
    }
    return [...at].sort((x, y) => x - y);
  });
  /** Where each flange is held, as stated: along the piece, 0 to 1, or the whole of it. */
  const holds = $derived.by(() => {
    const run = pieceRuns(modelStore.model as never, piece.elementIds)[0];
    if (!run || !(run.total > 0)) return [];
    return FLANGES.map((f) => {
      const s = readFlange(run, (id) => modelStore.elements.get(id)?.bracing, f);
      return { f, y: f === 'top' ? Y - 5 : Y + 5, dir: f === 'top' ? -1 : 1, continuous: s.kind === 'continuous', at: s.kind === 'points' ? [0, ...s.at.map((x) => x / run.total), 1] : [] };
    });
  });
  const setback = $derived(piece.length > 0 ? (piece.length - piece.cutLength) / 2 / piece.length : 0);
  const px = (u: number) => X0 + u * (X1 - X0);
</script>

<div class="spf">
  <div class="spf-sec" data-testid="steel-piece-section">
    {#if piece.profile}
      <ProfileDimensioned name={piece.profile.name} />
    {:else if outline?.d}
      <svg viewBox={OUTLINE_VIEWBOX} width="160" height="160" role="img" aria-label={piece.sectionName}><path d={outline.d} class="spf-out" /></svg>
    {:else}
      <p class="spf-none">{piece.sectionName}</p>
    {/if}
  </div>
  <svg class="spf-elev" viewBox="0 0 {W} {H}" role="img" aria-label={t('steelSheet.piece.elevation')} data-testid="steel-piece-elevation">
    <line x1={px(0)} y1={Y} x2={px(1)} y2={Y} class="axis" />
    <rect x={px(setback)} y={Y - 5} width={px(1 - setback) - px(setback)} height="10" class="bar" />
    {#each joints as u (u)}<circle cx={px(u)} cy={Y} r="3" class="joint" />{/each}
    {#each holds as h (h.f)}
      {#if h.continuous}<line x1={px(0)} y1={h.y + h.dir * 2} x2={px(1)} y2={h.y + h.dir * 2} class="hold" data-testid="steel-piece-hold-{h.f}-continuous" />{/if}
      {#each h.at as u, k (k)}<path d="M{px(u)} {h.y} l-3 {h.dir * 6} h6 z" class="hold" data-testid="steel-piece-hold-{h.f}" />{/each}
    {/each}
    <line x1={px(0)} y1={Y + 20} x2={px(1)} y2={Y + 20} class="dim" />
    <text x={(px(0) + px(1)) / 2} y={Y + 33} class="lbl">{t('steelSheet.piece.length')} {num(piece.length, 3)} m</text>
    <text x={(px(0) + px(1)) / 2} y={Y - 14} class="lbl">{t('steelSheet.piece.cut')} {num(piece.cutLength, 3)} m</text>
  </svg>
</div>

<style>
  .spf { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
  .spf-sec { flex: none; }
  .spf-out { fill: var(--st-surface-3); stroke: var(--st-text-2); stroke-width: 1; }
  .spf-none { font-size: 0.74rem; color: var(--st-text-3); }
  .spf-elev { flex: 1 1 260px; max-width: 420px; height: auto; }
  .axis { stroke: var(--st-text-3); stroke-dasharray: 4 3; }
  .bar { fill: var(--st-surface-3); stroke: var(--st-text-2); }
  .joint { fill: var(--st-interactive); }
  .hold { fill: var(--st-amber-text); stroke: var(--st-amber-text); stroke-width: 2; }
  .dim { stroke: var(--st-text-3); }
  .lbl { font-size: 10px; fill: var(--st-text-2); text-anchor: middle; }
</style>
