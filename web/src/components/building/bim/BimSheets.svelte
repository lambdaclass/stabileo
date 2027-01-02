<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { architecture } from '../../../lib/store/architecture';
  import { modelStore } from '../../../lib/store';
  import { currentBuilding } from '../../../lib/building/project';
  import { SCALES, saveSheets, sheetItems, sheetPicture, type SheetItem } from '../../../lib/building/sheets';
  import { SHEET_FORMATS } from '../../../lib/sheets/formats';
  import { currentSteel } from '../../../lib/building/steel/current';
  import { currentShop, keepMarks } from '../../../lib/building/steel/shop/current';
  import { bimUi } from '../../../lib/building/ui.svelte';
  import { issuedSheets } from '../../../lib/building/revisions/issued.svelte';
  import { changesBetween, comparedSheet, drawnOf, issuedSheet, liveSheets, sideOfIssue, sideOfToday } from '../../../lib/building/revisions/issue';
  import RevisionPanel from './RevisionPanel.svelte';
  import SheetNotes from './SheetNotes.svelte';
  import ChangeList from './ChangeList.svelte';

  const items = $derived.by(() => { void currentBuilding(); void architecture(); return sheetItems(tp); });
  const ui = bimUi.sheets;
  const chosen = $derived(items.filter((i) => !ui.off.includes(i.id)));
  const choice = $derived({ items: chosen.map((i) => i.id), format: ui.format, scale: ui.scale, dimensions: ui.dimensions });
  const issues = $derived(issuedSheets().issues);
  const seen = $derived(issues.find((i) => i.id === ui.seen));
  const against = $derived(ui.against !== ui.seen ? issues.find((i) => i.id === ui.against) : undefined);
  const live = $derived.by(() => { void issues; void modelStore.model; return liveSheets(choice, tp); });
  const before = $derived(against ? sideOfIssue(against.id) : null);
  const after = $derived(before ? (seen ? sideOfIssue(seen.id) : sideOfToday(live)) : null);
  const changes = $derived(before && after ? changesBetween(before, after) : []);
  const sheets = $derived(seen ? seen.sheets.map((s) => issuedSheet(seen, s, tp, !before)) : live.map((l) => l.sheet));
  const at = $derived(Math.min(ui.at || (sheets.length > 1 ? 1 : 0), Math.max(0, sheets.length - 1)));
  const compared = $derived(before && sheets[at] ? comparedSheet(before, seen ? drawnOf(seen.sheets[at]!) : live[at]!.drawn) : null);
  const shown = $derived(compared?.sheet ?? sheets[at]);
  let noting = $state<{ drawing: string; x: number; y: number } | null>(null), pointing = $state(false);
  const toggle = (id: SheetItem) => { ui.off = ui.off.includes(id) ? ui.off.filter((x) => x !== id) : [...ui.off, id]; };
  const name = () => `${(modelStore.model.name || 'project').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'project'}-${t('bim.sheetsFile')}${seen ? `-${seen.code}` : ''}`;
  const out = () => (compared && shown ? [shown] : sheets);
  function save(format: 'pdf' | 'dxf') { if (!seen && chosen.some((i) => i.id.startsWith('steel:'))) keepMarks(currentShop(currentSteel())); saveSheets(name(), out(), format); }

  function mark(e: MouseEvent & { currentTarget: HTMLElement }): void {
    if (!pointing || !shown) return;
    const r = e.currentTarget.getBoundingClientRect(), p = { x: ((e.clientX - r.left) / r.width) * shown.width, y: (1 - (e.clientY - r.top) / r.height) * shown.height };
    const v = shown.views?.find((w) => p.x >= w.box.x && p.x <= w.box.x + w.box.w && p.y >= w.box.y && p.y <= w.box.y + w.box.h);
    if (!v) return;
    noting = { drawing: v.key, x: (v.from.x + (p.x - v.at.x) * v.scale) / 1000, y: (v.from.y + (p.y - v.at.y) * v.scale) / 1000 };
    pointing = false;
  }
</script>

<div class="sheets" data-testid="bim-sheets">
  <aside>
    {#if !seen}
      <p class="lb">{t('bim.sheets.what')}</p>
      {#each items as i (i.id)}<label class="ck"><input type="checkbox" checked={!ui.off.includes(i.id)} onchange={() => toggle(i.id)} data-testid="sheet-item-{i.id.split(':')[0]}" />{i.name}</label>{/each}
      {#if !items.length}<p class="sub">{t('bim.sheets.nothing')}</p>{/if}
      <div class="two"><label>{t('bim.sheets.format')}<select bind:value={ui.format} data-testid="sheet-format">{#each SHEET_FORMATS as f (f)}<option>{f}</option>{/each}</select></label>
        <label>{t('bim.sheets.scale')}<select bind:value={ui.scale} data-testid="sheet-scale"><option value={0}>{t('bim.sheets.auto')}</option>{#each SCALES as s (s)}<option value={s}>1:{s}</option>{/each}</select></label></div>
      <label class="ck"><input type="checkbox" bind:checked={ui.dimensions} />{t('bim.sheets.dimensions')}</label>
      <p class="sub">{t('bim.sheets.blockTip')}</p>
    {/if}
    <div class="two"><button class="main" disabled={!sheets.length} onclick={() => save('pdf')} data-testid="sheets-pdf">PDF</button><button disabled={!sheets.length} onclick={() => save('dxf')} data-testid="sheets-dxf">DXF</button></div>
    {#if items.length || issues.length}<RevisionPanel {live} {choice} />{/if}
    {#if !seen && sheets.length}<SheetNotes bind:pointing bind:noting />{/if}
  </aside>
  <div class="view">
    {#if before}<ChangeList {changes} {compared} />{/if}
    {#if shown}
      <nav><button onclick={() => (ui.at = Math.max(0, at - 1))} disabled={at === 0} aria-label={t('bim.sheets.previous')}>‹</button><select value={at} onchange={(e) => (ui.at = Number(e.currentTarget.value))} aria-label={t('bim.view.sheets')} data-testid="sheet-pick">{#each sheets as s, i (s.number)}<option value={i}>{s.number} · {s.title}</option>{/each}</select><button onclick={() => (ui.at = Math.min(sheets.length - 1, at + 1))} disabled={at === sheets.length - 1} aria-label={t('bim.sheets.next')}>›</button></nav>
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="paper" class:pointing style:aspect-ratio="{shown.width} / {shown.height}" onclick={mark} data-testid="sheet-paper">{@html sheetPicture(shown)}</div>
    {:else}<p class="sub">{t('bim.sheets.none')}</p>{/if}
  </div>
</div>

<style>
  .sheets { flex: 1; display: flex; min-height: 0; } aside { width: 290px; flex: none; overflow: auto; padding: 14px; border-right: 1px solid var(--st-hair); background: var(--st-surface); display: flex; flex-direction: column; gap: 9px; }
  aside :global(.lb) { margin: 0; font-size: 0.8rem; font-weight: 600; } .sheets :global(.sub) { margin: 0; font-size: 0.75rem; line-height: 1.45; color: var(--st-text-2); } aside :global(.ck) { display: flex; align-items: center; gap: 7px; font-size: 0.79rem; } aside :global(.two) { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; } aside :global(label:not(.ck)) { display: grid; gap: 4px; font-size: 0.75rem; color: var(--st-text-2); min-width: 0; }
  aside :global(section) { display: flex; flex-direction: column; gap: 8px; padding-top: 11px; border-top: 1px solid var(--st-hair); } aside :global(.warn) { margin: 0; padding: 8px 10px; font-size: 0.77rem; line-height: 1.4; background: var(--st-warn-bg); color: var(--st-warn); border-radius: var(--st-radius); }
  .sheets :global(button), .sheets :global(select), aside :global(input:not([type='checkbox'])) { height: 32px; min-width: 0; padding: 0 10px; font: inherit; font-size: 0.78rem; color: var(--st-text); background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); } .sheets :global(button), .sheets :global(select) { cursor: pointer; } .sheets :global(button:disabled) { opacity: 0.4; cursor: default; }
  aside :global(input:not([type='checkbox'])) { box-sizing: border-box; width: 100%; } aside :global(.main) { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); font-weight: 600; }
  .view { flex: 1; min-width: 0; overflow: auto; padding: 14px; display: flex; flex-direction: column; align-items: center; gap: 10px; } nav { display: flex; gap: 6px; max-width: 100%; } nav select { min-width: 0; flex: 1; }
  .paper { width: 100%; max-width: 1500px; background: white; border: 1px solid var(--st-hair-strong); box-shadow: 0 8px 26px rgba(0, 0, 0, 0.25); } .paper :global(svg) { display: block; width: 100%; height: 100%; } .pointing { cursor: crosshair; outline: 2px solid var(--st-accent); }
  @media (max-width: 767px) { .sheets { flex-direction: column; overflow: auto; } aside { width: auto; border-right: none; border-bottom: 1px solid var(--st-hair); flex: none; overflow: visible; } .sheets :global(button), .sheets :global(select) { height: 42px; } aside :global(input:not([type='checkbox'])) { height: 44px; font-size: 16px; } .view { overflow: visible; flex: none; } .paper { min-width: 620px; } .view { align-items: start; overflow-x: auto; } }
</style>
