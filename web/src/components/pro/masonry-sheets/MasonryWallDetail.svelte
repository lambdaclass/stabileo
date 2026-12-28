<script lang="ts">
  import { t, i18n } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { adoptMasonry, masonryCode, masonrySettings } from '../../../lib/store/masonry-sheets.svelte';
  import type { MasonryDesign } from '../../../lib/masonry-sheets/design';
  import InfoTip from '../../InfoTip.svelte';
  import MasonryElevation from './MasonryElevation.svelte';
  import MasonryPlan from './MasonryPlan.svelte';

  let { design: d, storey = [], onpick }: { design: MasonryDesign; storey?: readonly MasonryDesign[]; onpick?: (key: string) => void } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const DIAS = $derived(masonryCode() === 'tms402' ? [12.7, 15.9, 19.1, 22.2, 25.4] : [6, 8, 10, 12, 16, 20, 25]);
  type Part = 'column' | 'beam' | 'horizontal' | 'vertical';
  interface Field { key: string; label: string; value: number; cm?: boolean; dia?: boolean; apart?: boolean }
  const inpres = $derived(!d.e070);
  const parts = $derived.by(() => {
    const out: { part: Part; label: string; fields: Field[] }[] = [];
    const c = d.column, b = d.beam, h = d.horizontal, v = d.vertical;
    if (c) out.push({ part: 'column', label: t('masonrySheet.columns'), fields: [
      { key: inpres ? 'h' : 'd', label: t('masonrySheet.depth'), value: c.d, cm: true }, { key: 'bars', label: t('sel.mas.bars'), value: c.bars }, { key: 'barDia', label: 'Ø', value: c.barDia, dia: true },
      { key: 'tieDia', label: t('rcSheets.col.ties'), value: c.tieDia, dia: true }, { key: d.column?.sNormal !== undefined && masonryCode() !== 'ec6' ? 'sCritical' : 's', label: 'c/ (cm)', value: c.s, cm: true }] });
    if (b) out.push({ part: 'beam', label: t('masonrySheet.beam'), fields: [{ key: 'bars', label: t('sel.mas.bars'), value: b.bars }, { key: 'barDia', label: 'Ø', value: b.barDia, dia: true }] });
    if (h) out.push({ part: 'horizontal', label: t('masonrySheet.horizontal'), fields: [{ key: 'bars', label: t('sel.mas.bars'), value: h.bars }, { key: 'barDia', label: 'Ø', value: h.barDia, dia: true }, { key: 's', label: 'c/ (cm)', value: h.s, cm: true }] });
    if (v) out.push({ part: 'vertical', label: t('masonrySheet.vertical'), fields: [
      ...(!d.ends ? [] : [{ key: 'endBars', label: t('masonrySheet.ends'), value: v.endBars }, { key: 'endDia', label: 'Ø', value: v.endDia, dia: true }]), { key: 'dia', label: 'Ø', value: v.dia, dia: true, apart: d.ends }, { key: 's', label: 'c/ (cm)', value: v.s, cm: true }] });
    return out;
  });
  function set(part: Part, f: Field, e: Event) {
    const el = e.currentTarget as HTMLInputElement, n = Number(el.value.replace(',', '.'));
    if (!(n > 0)) { el.value = f.cm ? String(+(f.value * 100).toFixed(1)) : String(f.value); return; }
    const whole = part === 'horizontal' || part === 'vertical' ? { ...d[part] } : { ...own(part), ...masonrySettings().walls[d.wall.key]?.[part] };
    adoptMasonry(d.wall.key, part, { ...whole, [f.key]: f.cm ? n / 100 : f.key.toLowerCase().includes('bars') ? Math.round(n) : n } as never);
  }
  const own = (part: Part): Record<string, number> => {
    if (!d.own[part]) return {};
    return Object.fromEntries((parts.find((p) => p.part === part)?.fields ?? []).filter((f) => f.key !== 'h' && f.key !== 'd').map((f) => [f.key, f.value]));
  };
</script>

<div class="det" data-testid="masonry-detail">
  <div class="draw"><MasonryElevation design={d} /></div>
  <div class="side">
    {#if storey.length > 1 && onpick}<MasonryPlan designs={storey} selected={d.wall.key} {onpick} />{/if}
    {#each parts as p (p.part)}
      <fieldset data-testid="masonry-part-{p.part}">
        <legend>{p.label}</legend>
        {#each p.fields as f (f.key)}
          <label class:apart={f.apart}><span>{f.label}</span>
            {#if f.dia}<select value={f.value} onchange={(e) => set(p.part, f, e)} data-testid="masonry-{p.part}-{f.key}">{#each DIAS.includes(f.value) ? DIAS : [...DIAS, f.value].sort((x, y) => x - y) as x (x)}<option value={x}>Ø{fmt(x, Number.isInteger(x) ? 0 : 1)}</option>{/each}</select>
            {:else}<input type="number" min="1" step={f.cm ? 0.5 : 1} value={f.cm ? +(f.value * 100).toFixed(1) : f.value} onchange={(e) => set(p.part, f, e)} data-testid="masonry-{p.part}-{f.key}" />{/if}
          </label>
        {/each}
        {#if d.own[p.part]}<button type="button" onclick={() => adoptMasonry(d.wall.key, p.part, null)} data-testid="masonry-revert-{p.part}">{t('rcSheets.useProposal')}</button>{/if}
      </fieldset>
    {/each}
    {#if d.deeper}<p class="note" data-testid="masonry-deeper">{t('masonrySheet.deeper')}</p>{/if}
    {#if d.e070}<p class="note">Vm = {fmt(d.e070.vmr, 1)} kN · Vm1/Ve1 = {fmt(d.e070.factor)} · Vu = {fmt(d.e070.vu, 1)} kN <InfoTip text={t('masonrySheet.severeHint')} /></p>{/if}
    {#if d.e070?.outExempt}<p class="note">{t('masonrySheet.outExempt')}</p>{/if}
  </div>
  <table>
    <thead><tr><th>{t('rcSheets.v.title')}</th><th>§</th><th class="n">{t('rcSheets.v.demand')}</th><th class="n">{t('rcSheets.v.capacity')}</th><th class="n">{t('rcSheets.col.ratio')}</th></tr></thead>
    <tbody>
      {#each d.rows as r (r.titleKey)}
        <tr class:fail={r.status === 'fail'} class:unknown={r.ratio === null} data-testid="masonry-check" data-key={r.titleKey}>
          <td>{r.titleKey ? t(r.titleKey) : r.title}<small>{r.formula}</small></td><td>{r.clause}</td>
          <td class="n">{r.demand === undefined ? '' : fmt(r.demand, Math.abs(r.demand) < 0.1 ? 4 : 2)}</td><td class="n">{r.capacity === undefined ? '' : `${fmt(r.capacity, Math.abs(r.capacity) < 0.1 ? 4 : 2)} ${r.unit === '—' ? '' : r.unit ?? ''}`}</td>
          <td class="n"><b>{r.ratio === null ? '—' : fmt(r.ratio)}</b></td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .det { display: grid; grid-template-columns: minmax(280px, 640px) minmax(220px, 1fr); gap: 12px 20px; padding: 12px; }
  .side { display: grid; gap: 8px; align-content: start; }
  fieldset { display: flex; flex-wrap: wrap; align-items: end; gap: 6px 10px; margin: 0; padding: 6px 10px 8px; border: 1px solid var(--st-hair); border-radius: 6px; }
  legend { font-size: 0.74rem; font-weight: 600; padding: 0 4px; }
  label { display: grid; gap: 2px; font-size: 0.74rem; color: var(--st-text-2); }
  .apart { margin-left: 4px; padding-left: 13px; border-left: 1px solid var(--st-hair-strong); }
  input, select { font: inherit; font-size: 0.78rem; width: 64px; height: 28px; box-sizing: border-box; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; padding: 0 6px; }
  fieldset button { font-size: 0.74rem; height: 28px; padding: 0 9px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); cursor: pointer; }
  .note { margin: 0; font-size: 0.76rem; color: var(--st-text-2); }
  table { grid-column: 1 / -1; border-collapse: collapse; font-size: 0.76rem; }
  th { text-align: left; font-weight: 600; color: var(--st-text-2); padding: 4px 8px; border-bottom: 1px solid var(--st-hair-strong); }
  td { padding: 4px 8px; border-bottom: 1px solid var(--st-hair); vertical-align: top; }
  .n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  small { display: block; color: var(--st-text-3); font-size: 0.74rem; }
  .fail b { color: var(--st-danger); }
  .unknown { color: var(--st-text-2); }
  @media (max-width: 820px) {
    .det { grid-template-columns: minmax(0, 1fr); padding: 8px 0; }
    fieldset { min-width: 0; }
    td, th { padding-inline: 5px; }
    small { overflow-wrap: anywhere; }
  }
</style>
