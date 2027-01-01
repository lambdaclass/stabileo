<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { architecture } from '../../../lib/store/architecture';
  import { modelStore } from '../../../lib/store';
  import { currentBuilding } from '../../../lib/building/project';
  import { SCALES, buildingSheets, saveSheets, sheetItems, sheetPicture, type SheetItem } from '../../../lib/building/sheets';
  import { SHEET_FORMATS } from '../../../lib/sheets/formats';
  import { bimUi } from '../../../lib/building/ui.svelte';

  const items = $derived.by(() => { void currentBuilding(); void architecture(); return sheetItems(tp); });
  const ui = bimUi.sheets;
  const chosen = $derived(items.filter((i) => !ui.off.includes(i.id)));
  const sheets = $derived(chosen.length ? buildingSheets({ items: chosen.map((i) => i.id), format: ui.format, scale: ui.scale, dimensions: ui.dimensions }, tp) : []);
  const at = $derived(Math.min(ui.at || (sheets.length > 1 ? 1 : 0), Math.max(0, sheets.length - 1)));
  const shown = $derived(sheets[at]);
  const toggle = (id: SheetItem) => { ui.off = ui.off.includes(id) ? ui.off.filter((x) => x !== id) : [...ui.off, id]; };
  const name = () => `${(modelStore.model.name || 'project').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'project'}-${t('bim.sheetsFile')}`;
</script>

<div class="sheets" data-testid="bim-sheets">
  <aside>
    <p class="lb">{t('bim.sheets.what')}</p>
    {#each items as i (i.id)}<label class="ck"><input type="checkbox" checked={!ui.off.includes(i.id)} onchange={() => toggle(i.id)} data-testid="sheet-item-{i.id.split(':')[0]}" />{i.name}</label>{/each}
    {#if !items.length}<p class="sub">{t('bim.sheets.nothing')}</p>{/if}
    <div class="two"><label>{t('bim.sheets.format')}<select bind:value={ui.format} data-testid="sheet-format">{#each SHEET_FORMATS as f (f)}<option>{f}</option>{/each}</select></label>
      <label>{t('bim.sheets.scale')}<select bind:value={ui.scale} data-testid="sheet-scale"><option value={0}>{t('bim.sheets.auto')}</option>{#each SCALES as s (s)}<option value={s}>1:{s}</option>{/each}</select></label></div>
    <label class="ck"><input type="checkbox" bind:checked={ui.dimensions} />{t('bim.sheets.dimensions')}</label>
    <p class="sub">{t('bim.sheets.blockTip')}</p>
    <div class="two"><button class="main" disabled={!sheets.length} onclick={() => saveSheets(name(), sheets, 'pdf')} data-testid="sheets-pdf">PDF</button><button disabled={!sheets.length} onclick={() => saveSheets(name(), sheets, 'dxf')} data-testid="sheets-dxf">DXF</button></div>
  </aside>
  <div class="view">
    {#if shown}
      <nav><button onclick={() => (ui.at = Math.max(0, at - 1))} disabled={at === 0} aria-label={t('bim.sheets.previous')}>‹</button><select value={at} onchange={(e) => (ui.at = Number(e.currentTarget.value))} aria-label={t('bim.view.sheets')} data-testid="sheet-pick">{#each sheets as s, i (s.number)}<option value={i}>{s.number} · {s.title}</option>{/each}</select><button onclick={() => (ui.at = Math.min(sheets.length - 1, at + 1))} disabled={at === sheets.length - 1} aria-label={t('bim.sheets.next')}>›</button></nav>
      <div class="paper" style:aspect-ratio="{shown.width} / {shown.height}" data-testid="sheet-paper">{@html sheetPicture(shown)}</div>
    {:else}<p class="sub">{t('bim.sheets.none')}</p>{/if}
  </div>
</div>

<style>
  .sheets { flex: 1; display: flex; min-height: 0; } aside { width: 260px; flex: none; overflow: auto; padding: 14px; border-right: 1px solid var(--st-hair); background: var(--st-surface); display: flex; flex-direction: column; gap: 9px; }
  .lb { margin: 0; font-size: 0.8rem; font-weight: 600; } .sub { margin: 0; font-size: 0.75rem; line-height: 1.45; color: var(--st-text-2); } .ck { display: flex; align-items: center; gap: 7px; font-size: 0.79rem; } .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; } .two label { display: grid; gap: 4px; font-size: 0.75rem; color: var(--st-text-2); }
  button, select { height: 32px; min-width: 32px; padding: 0 10px; font: inherit; font-size: 0.78rem; color: var(--st-text); background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; } button:disabled { opacity: 0.4; cursor: default; } .main { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); font-weight: 600; }
  .view { flex: 1; min-width: 0; overflow: auto; padding: 14px; display: flex; flex-direction: column; align-items: center; gap: 10px; } nav { display: flex; gap: 6px; max-width: 100%; } nav select { min-width: 0; flex: 1; }
  .paper { width: 100%; max-width: 1500px; background: white; border: 1px solid var(--st-hair-strong); box-shadow: 0 8px 26px rgba(0, 0, 0, 0.25); } .paper :global(svg) { display: block; width: 100%; height: 100%; }
  @media (max-width: 767px) { .sheets { flex-direction: column; overflow: auto; } aside { width: auto; border-right: none; border-bottom: 1px solid var(--st-hair); } button, select { height: 42px; } .view { overflow: visible; flex: none; } .paper { min-width: 620px; } .view { align-items: start; overflow-x: auto; } }
</style>
