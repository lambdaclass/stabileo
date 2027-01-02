<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import { uiStore } from '../../../../lib/store';
  import { architecture } from '../../../../lib/store/architecture';
  import { drawLot, markRooms, permitData, reviewBuilding, roomUnder, VERDICTS } from '../../../../lib/building/permit/review';
  import { frameOf } from '../../../../lib/building/permit/shapes';
  import { COMMON, PERMANENT } from '../../../../lib/building/permit/types';
  import type { Verdict } from '../../../../lib/building/permit/rules';
  import { currentBuilding } from '../../../../lib/building/project';
  import { snap, snapTargets } from '../../../../lib/building/snap';
  import { stairsOnPlan } from '../../../../lib/building/stairs';
  import { bimUi } from '../../../../lib/building/ui.svelte';
  import { CUT_HEIGHT, pathOf, planDrawing } from '../../../../lib/building/views';
  import type { P2 } from '../../../../lib/building/wall-bodies';
  import { today } from '../../../../lib/building/works/records';
  import BuildingPlan from '../../BuildingPlan.svelte';
  import PermitLot from './PermitLot.svelte';
  import PermitReview from './PermitReview.svelte';
  import PermitRooms from './PermitRooms.svelte';

  const ui = bimUi.permit, TABS = ['lot', 'rooms', 'review'] as const;
  const a = $derived(architecture()), b = $derived(currentBuilding()), lot = $derived(permitData().lot), frame = $derived(lot ? frameOf(lot.outline, lot.front) : null);
  const review = $derived(reviewBuilding(today()));
  const drawing = $derived(planDrawing(b, bimUi.levelId, { types: a.openingTypes ?? [], ...stairsOnPlan(bimUi.levelId, CUT_HEIGHT), beams: false }));
  const targets = $derived(ui.corners ? snapTargets(b, bimUi.levelId, []) : null);
  const extent = $derived(lot ? { x0: Math.min(...lot.outline.map((p) => p.x)), y0: Math.min(...lot.outline.map((p) => p.y)), x1: Math.max(...lot.outline.map((p) => p.x)), y1: Math.max(...lot.outline.map((p) => p.y)) } : null);
  let at = $state<P2 | null>(null);

  const TINT: Record<Verdict, string> = { ok: '--st-ok', fail: '--st-danger', missing: '--st-warn', person: '--st-info' };
  const worst = $derived.by(() => { const m = new Map<string, Verdict>(); for (const v of [...VERDICTS].reverse()) for (const f of review.findings) if (f.verdict === v && f.subject.kind !== 'storey' && f.subject.kind !== 'basement') for (const u of f.subject.uids) m.set(u, v); return m; });
  const room = (uid: string) => a.rooms.find((r) => r.id === uid);
  const paint = (uid: string): string | undefined => {
    const r = room(uid);
    if (!r || ui.tab === 'lot') return undefined;
    if (ui.tab === 'review' && !worst.has(uid)) return undefined;
    const tone = ui.tab === 'review' ? TINT[worst.get(uid)!] : !r.purpose ? '--st-warn' : COMMON.has(r.purpose) ? '--st-text-3' : r.dwelling || permitData().oneDwelling ? '--st-info' : '--st-warn';
    return `color-mix(in srgb, var(${tone}) 22%, transparent)`;
  };

  function corner(p: P2, reach: number): P2 { return targets ? snap(p, targets, reach, ui.corners?.at(-1) ?? null, { ortho: false, step: 0.05 }).p : p; }
  let reach = 0.3;
  function release(p: P2, uid: string | null, moved: boolean) {
    if (moved) return;
    if (ui.corners) {
      const q = corner(p, reach), first = ui.corners[0];
      if (ui.corners.length > 2 && first && Math.hypot(q.x - first.x, q.y - first.y) < reach * 1.5) { if (drawLot(ui.corners)) ui.corners = null; else uiStore.toast(t('bim.refused.shape'), 'error'); } else ui.corners = [...ui.corners, q];
      return;
    }
    const under = ui.tab === 'lot' ? null : roomUnder(b, bimUi.levelId, p), r = under ? room(under) : undefined;
    if (ui.tab === 'rooms' && r && ui.purpose) { markRooms([r.id], { purpose: ui.purpose, dwelling: COMMON.has(ui.purpose) || !ui.dwelling.trim() ? undefined : ui.dwelling.trim(), roomClass: PERMANENT.has(ui.purpose) ? r.roomClass ?? '1' : undefined }); return; }
    const on = uid && ['door', 'window', 'stair'].includes(b.byUid.get(uid)?.kind ?? '') ? uid : under ?? uid;
    bimUi.selected = new Set(on ? [on] : []);
  }
</script>

<div class="permit" data-testid="bim-permit">
  <section>
    <div class="seg" role="tablist" aria-label={t('bim.view.permit')}>{#each TABS as k (k)}<button role="tab" aria-selected={ui.tab === k} class:on={ui.tab === k} onclick={() => { ui.tab = k; ui.corners = null; bimUi.selected = new Set(); }} data-testid="permit-tab-{k}">{t(`bim.permit.tab.${k}`)}</button>{/each}</div>
    <div class="side">
      {#if ui.tab === 'lot'}<PermitLot code={review.code} asks={review.asks} />
      {:else if ui.tab === 'rooms'}<PermitRooms />
      {:else}<PermitReview {review} />{/if}
    </div>
  </section>
  <div class="plan-side">
    <div class="levels"><select bind:value={bimUi.levelId} aria-label={t('bim.level')} data-testid="permit-level">{#each b.levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select>
      {#if ui.corners}<span class="hint" role="status">{t('bim.permit.drawHint')}</span><button onclick={() => (ui.corners = null)}>{t('bim.permit.cancel')}</button>{/if}</div>
    <div class="stage">
      <BuildingPlan {drawing} selected={bimUi.selected} {paint} {extent} margin={1} frame={`permit|${bimUi.levelId}|${JSON.stringify(lot?.outline ?? '')}`} label={t('bim.view.plan')} cursor={ui.corners ? 'crosshair' : 'pointer'} panOnDrag={!ui.corners}
        onpress={(_p, _u, _e, r) => (reach = r)} onhover={(p, _u, _e, r) => { at = p && ui.corners ? corner(p, r) : null; }} onrelease={(p, uid, _e, moved) => release(p, uid, moved)}>
        {#snippet over(px: number)}
          {#if lot && frame && !ui.corners}
            <path class="lot" d={pathOf(lot.outline.map((p) => [p.x, p.y]), true)} />
            <path class="front" d={pathOf([[frame.o.x, frame.o.y], [frame.o.x + frame.u.x * frame.width, frame.o.y + frame.u.y * frame.width]])} />
            <text class="street" x={frame.o.x + (frame.u.x * frame.width) / 2 - frame.n.x * 16 * px} y={-(frame.o.y + (frame.u.y * frame.width) / 2 - frame.n.y * 16 * px)} font-size={12 * px}>{t('bim.permit.streetSide')}</text>
          {/if}
          {#if ui.corners}
            <path class="lot" d={pathOf([...ui.corners, ...(at ? [at] : [])].map((p) => [p.x, p.y]))} />
            {#each ui.corners as p, i (i)}<circle class="dot" cx={p.x} cy={-p.y} r={5 * px} />{/each}
          {/if}
        {/snippet}
      </BuildingPlan>
    </div>
  </div>
</div>

<style>
  .permit { flex: 1; min-width: 0; min-height: 0; display: flex; }
  section { width: 380px; flex: none; display: flex; flex-direction: column; min-height: 0; border-right: 1px solid var(--st-hair); background: var(--st-surface); }
  .seg { display: flex; margin: 10px 14px 0; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; flex: none; }
  .seg button { flex: 1; border: none; border-radius: 0; color: var(--st-text-2); } .seg button + button { border-left: 1px solid var(--st-hair); }
  .seg .on { background: var(--st-selected-bg); color: var(--st-accent); font-weight: 600; }
  button, select { height: 30px; padding: 0 11px; font: inherit; font-size: 0.78rem; color: var(--st-text); background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; }
  button:focus-visible, select:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  .side { flex: 1; min-height: 0; overflow-y: auto; padding: 12px 14px 20px; }
  .plan-side { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
  .levels { display: flex; align-items: center; gap: 10px; padding: 7px 12px; border-bottom: 1px solid var(--st-hair); background: var(--st-surface); font-size: 0.78rem; }
  .hint { color: var(--st-text-2); flex: 1; }
  .stage { flex: 1; min-height: 0; display: flex; position: relative; }
  .lot { fill: none; stroke: var(--st-text-2); stroke-width: 1.4; stroke-dasharray: 10 4; pointer-events: none; vector-effect: non-scaling-stroke; }
  .front { fill: none; stroke: var(--st-accent); stroke-width: 3; pointer-events: none; vector-effect: non-scaling-stroke; }
  .street { text-anchor: middle; dominant-baseline: central; fill: var(--st-accent); font-weight: 600; pointer-events: none; font-family: var(--st-sans); }
  .dot { fill: var(--st-accent); pointer-events: none; }
  @media (max-width: 767px) {
    .permit { flex-direction: column-reverse; } section { width: auto; flex: 1 1 58%; border-right: none; border-top: 1px solid var(--st-hair-strong); } .plan-side { flex: 1 1 42%; }
    button, select { height: 42px; font-size: 0.84rem; }
  }
</style>
