<script lang="ts">
  import { heldStatus } from '../../../lib/store/combination-gaps.svelte';
  import { t, tp } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store';
  import { designData } from '../../../lib/store/design-data';
  import type { LineAdopted, LineLayout } from '../../../lib/rc-sheets/beam-line';
  import { cutHandles, faceUse, groupOfTarget, hasOwnCuts, isTargeted, stretchOf, withBars, withoutCuts, withStirrups, CUT_STEP, type CutHandle, type LineTarget } from '../../../lib/rc-sheets/line-edit';
  import { countInput, editorDiameters, spacingInput } from '../../../lib/rc-sheets/view-helpers';
  import type { Fmt } from '../../../lib/rc-sheets/format';

  let { line, target, fmt, live, onchange, onmove, onclose }: {
    line: LineLayout; target: LineTarget; fmt: Fmt; live: boolean;
    onchange: (next: LineAdopted) => void; onmove: (handle: CutHandle, x: number) => void; onclose: () => void;
  } = $props();
  const dd = $derived.by(() => { void modelStore.designData; return designData(); });
  const group = $derived(groupOfTarget(line.adopted, target));
  const stirrup = $derived(target.kind === 'stirrups' ? line.adopted.stirrups?.[target.span] ?? null : null);
  const face = $derived(target.kind === 'support' || (target.kind === 'continuous' && target.face === 'top') ? 'top' as const : 'bottom' as const);
  const ends = $derived(target.kind === 'support' || target.kind === 'span' ? cutHandles(line).filter((h) => h.kind === target.kind && target.at.includes(h.at)) : []);
  const marks = $derived(line.bars.filter((b) => isTargeted(b, target)).map((b) => b.mark));
  const stretch = $derived(stretchOf(line, target));
  const use = $derived.by(() => {
    if (target.kind !== 'stirrups') return faceUse(line, face, ...stretch);
    let worst: { ratio: number; x: number } | null = null;
    for (const s of line.shear) if (s.checked && s.x >= stretch[0] && s.x <= stretch[1]) { const ratio = s.phiVn > 1e-9 ? s.v / s.phiVn : Infinity; if (!worst || ratio > worst.ratio) worst = { ratio, x: s.x }; }
    return worst;
  });
  const short = $derived((line.ownCuts ?? []).filter((c) => marks.includes(c.mark) && c.placed < c.needed - 1e-6));
  const title = $derived(target.kind === 'stirrups' ? `${t('rcSheets.col.stirrups')} · ${line.spans[target.span]?.name ?? ''}` : `${t(`rcSheets.line.kind.${target.kind}`)} ${marks.join(', ')}`);
  const setCount = (e: Event) => { const el = e.currentTarget as HTMLInputElement, v = countInput(el.value, Number(el.min), 12); el.value = String(v); onchange(withBars(line.adopted, target, { count: v })); };
  function setEnd(e: Event, h: CutHandle) { const el = e.currentTarget as HTMLInputElement, v = el.valueAsNumber; el.value = h.x.toFixed(2); if (Number.isFinite(v)) onmove(h, v); }
  function setSpacing(e: Event) { const el = e.currentTarget as HTMLInputElement, v = spacingInput(el.value, 5, 40); el.value = String(Math.round(v * 1000) / 10); if (target.kind === 'stirrups') onchange(withStirrups(line.adopted, target.span, { spacing: v })); }
</script>

<div class="card" class:live role="group" aria-label={title} data-testid="rc-bar-card">
  <header><strong>{title}</strong><button type="button" class="x" onclick={onclose} aria-label={t('rcSheets.close')} data-testid="rc-bar-card-close">✕</button></header>
  <div class="fields">
    {#if group}
      <label>{t('rcSheets.ed.count')}<input type="number" min={target.kind === 'continuous' ? 2 : 0} max="12" value={group.count} onchange={setCount} data-testid="rc-card-count" /></label>
      <label>{t('rcSheets.ed.dia')}<select value={group.dia} onchange={(e) => onchange(withBars(line.adopted, target, { dia: Number(e.currentTarget.value) }))} data-testid="rc-card-dia">{#each editorDiameters(dd, 'beam', [group.dia]) as d (d)}<option value={d}>Ø{d}</option>{/each}</select></label>
      {#each ends as h (h.id)}
        <label>{t(h.side === 0 ? 'rcSheets.line.from' : 'rcSheets.line.to')}<input type="number" step={CUT_STEP} value={h.x.toFixed(2)} onchange={(e) => setEnd(e, h)} data-testid="rc-card-end" data-id={h.id} /></label>
      {/each}
    {:else if stirrup && target.kind === 'stirrups'}
      <label>{t('rcSheets.ed.dia')}<select value={stirrup.dia} onchange={(e) => onchange(withStirrups(line.adopted, target.span, { dia: Number(e.currentTarget.value) }))} data-testid="rc-card-dia">{#each editorDiameters(dd, 'tie', [stirrup.dia]) as d (d)}<option value={d}>Ø{d}</option>{/each}</select></label>
      <label>{t('rcSheets.ed.spacing')} (cm)<input type="number" min="5" max="40" step="2.5" value={Math.round(stirrup.spacing * 1000) / 10} onchange={setSpacing} data-testid="rc-card-spacing" /></label>
    {/if}
    {#if hasOwnCuts(line.adopted, target)}<button type="button" class="auto" onclick={() => onchange(withoutCuts(line.adopted, target))} data-testid="rc-card-auto">{t('rcSheets.edit.autoEnds')}</button>{/if}
  </div>
  <p class="read" data-testid="rc-card-reading" aria-live="polite">
    {#if use}<span class:bad={use.ratio > 1 + 1e-6}>{target.kind === 'stirrups' ? 'Vu/φVn' : 'Mu/φMn'} = <b>{Number.isFinite(use.ratio) ? fmt(use.ratio) : '∞'}</b> (x = {fmt(use.x)} m)</span>{/if}
    {#each short as c (`${c.mark}:${c.x}`)}<span class="bad">{tp('rcSheets.edit.tooShort', { mark: c.mark, n: fmt(c.needed - c.placed) })}</span>{/each}
    <span class="status st-{heldStatus(line.status)}">{t(`rcSheets.status.${heldStatus(line.status)}`)}</span>
  </p>
</div>

<style>
  .card { display: grid; gap: 6px; width: max-content; max-width: 100%; box-sizing: border-box; padding: 8px 10px; background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: 8px; font-size: 0.74rem; color: var(--st-text); }
  .card.live .fields { opacity: 0.6; }
  header { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .x { background: none; border: none; color: var(--st-text-2); cursor: pointer; font-size: 0.8rem; min-width: 24px; min-height: 24px; }
  .fields { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: flex-end; }
  label { display: grid; gap: 2px; font-size: 0.68rem; color: var(--st-text-2); }
  input, select { font-size: 0.76rem; width: 5.2em; box-sizing: border-box; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair); border-radius: 4px; padding: 3px 4px; }
  .auto { font-size: 0.72rem; border: 1px solid var(--st-hair); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 4px 8px; cursor: pointer; }
  .read { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 0; font-size: 0.72rem; color: var(--st-text-2); font-variant-numeric: tabular-nums; }
  .read b { color: var(--st-text); }
  .bad, .bad b, .st-fail { color: var(--st-danger); }
  .st-ok { color: var(--st-ok); }
  .st-held { color: var(--st-warn); }
</style>
