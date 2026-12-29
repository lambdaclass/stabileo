<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { te } from '../../../lib/i18n/engine-text';
  import { num } from '../../../lib/steel-sheets/format';
  import { modelStore } from '../../../lib/store';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import { coldFormedSizing } from '../../../lib/store/cold-formed-sizing.svelte';
  import { checkFamily, coldFormedGeometryOf } from '../../../lib/engine/codes/argentina/cirsoc303';
  import { COLD_FORMED_CODES, coldFormedCodeOf } from '../../../lib/engine/codes/cold-formed-codes';
  import { COLD_FORMED_SIZING_FAMILIES, profileOfAlternative, type SizingAlternative, type SizingRank } from '../../../lib/engine/codes/argentina/cirsoc303-sizing';
  import type { ProfileFamily } from '../../../lib/data/steel-profiles';

  let { groupKey, ids }: { groupKey: string; ids: readonly number[] } = $props();

  const cold = $derived(ids.length > 0 && ids.every((id) => coldFormedGeometryOf(modelStore.sections.get(modelStore.elements.get(id)?.sectionId ?? -1))));
  const code = $derived(coldFormedCodeOf(steelSheets.code));
  const text = $derived.by(() => {
    const info = code && COLD_FORMED_CODES[code];
    return (key: string) => (info?.clauses ? tp(`s100.ui.sizing.${key}`, { code: info.name }) : t(`c303.ui.sizing.${key}`));
  });
  const criteria = $derived(coldFormedSizing.criteria);
  const result = $derived(coldFormedSizing.resultFor(groupKey));
  const failure = $derived(coldFormedSizing.errorFor(groupKey));
  let all = $state(false);
  const RANKS: SizingRank[] = ['weight', 'cost', 'depth', 'ratio'];
  const SHOWN = 10;
  const rows = $derived(result ? (all ? result.alternatives : result.alternatives.slice(0, SHOWN)) : []);

  const checkTitle = (id: string) => (id ? t(`check.c303.${checkFamily(id)}`) : '—');
  const ratioText = (a: SizingAlternative) => (a.ratio === undefined ? '—' : a.ratio === null ? '∞' : `${a.ratioIsLowerBound ? '≥ ' : ''}${num(a.ratio, 2)}`);

  function toggleFamily(f: ProfileFamily, on: boolean) {
    const now = new Set(criteria.families);
    if (on) now.add(f); else now.delete(f);
    coldFormedSizing.setCriteria({ families: COLD_FORMED_SIZING_FAMILIES.filter((x) => now.has(x)) });
  }
  const setNumber = (key: 'target' | 'minDepthMm' | 'maxDepthMm' | 'maxFlangeMm' | 'minThicknessMm', v: string) => {
    const n = Number(v);
    const value = v === '' || !Number.isFinite(n) || n <= 0 ? undefined : key === 'target' ? Math.min(n, 1) : n;
    coldFormedSizing.setCriteria({ [key]: value });
  };
  const setPrice = (f: ProfileFamily, v: string) => {
    const n = Number(v);
    coldFormedSizing.setCriteria({ pricePerKg: { ...criteria.pricePerKg, [f]: v === '' || !(n > 0) ? undefined : n } });
  };
  let applyError = $state<string | null>(null);
  const running = $derived(coldFormedSizing.runningFor(groupKey));
  const run = () => { all = false; applyError = null; void coldFormedSizing.run(groupKey, ids); };
  async function apply(a: SizingAlternative) {
    const p = profileOfAlternative(a);
    if (!p) return;
    applyError = null;
    try { await steelSheets.assignProfile(ids, p); } catch (e) { applyError = e instanceof Error ? e.message : String(e); }
  }
</script>

{#if cold && code}
  <details class="cfs" data-testid="cold-formed-sizing">
    <summary>{text('title')}{#if result}<span class="dim"> · {result.chosen ?? t('c303.ui.sizing.noneChosen')}</span>{/if}</summary>
    <p class="note">{text('note')}</p>
    <fieldset>
      <legend>{t('c303.ui.sizing.families')}</legend>
      {#each COLD_FORMED_SIZING_FAMILIES as f (f)}
        <label class="chk"><input type="checkbox" checked={criteria.families.includes(f)} onchange={(e) => toggleFamily(f, e.currentTarget.checked)} data-testid={`cfs-family-${f}`} /> {t(`c303.ui.sizing.family.${f}`)}</label>
      {/each}
    </fieldset>
    <label>{t('c303.ui.sizing.rankBy')}
      <select value={criteria.rankBy ?? 'weight'} onchange={(e) => coldFormedSizing.setCriteria({ rankBy: e.currentTarget.value as SizingRank })} data-testid="cfs-rank">
        {#each RANKS as r (r)}<option value={r}>{t(`c303.ui.sizing.rank.${r}`)}</option>{/each}
      </select>
    </label>
    {#if criteria.rankBy === 'cost'}
      {#each criteria.families as f (f)}
        <label>{tp('c303.ui.sizing.price', { family: t(`c303.ui.sizing.family.${f}`) })} <input type="number" min="0" step="0.1" value={criteria.pricePerKg?.[f] ?? ''} onchange={(e) => setPrice(f, e.currentTarget.value)} data-testid={`cfs-price-${f}`} /></label>
      {/each}
    {/if}
    <label>{t('c303.ui.sizing.target')} <input type="number" min="0.1" max="1" step="0.05" value={criteria.target ?? ''} placeholder="1" onchange={(e) => setNumber('target', e.currentTarget.value)} data-testid="cfs-target" /></label>
    <label>{t('c303.ui.sizing.minDepth')} <span><input type="number" min="0" step="10" value={criteria.minDepthMm ?? ''} placeholder="—" onchange={(e) => setNumber('minDepthMm', e.currentTarget.value)} /> mm</span></label>
    <label>{t('c303.ui.sizing.maxDepth')} <span><input type="number" min="0" step="10" value={criteria.maxDepthMm ?? ''} placeholder="—" onchange={(e) => setNumber('maxDepthMm', e.currentTarget.value)} data-testid="cfs-max-depth" /> mm</span></label>
    <label>{t('c303.ui.sizing.maxFlange')} <span><input type="number" min="0" step="10" value={criteria.maxFlangeMm ?? ''} placeholder="—" onchange={(e) => setNumber('maxFlangeMm', e.currentTarget.value)} /> mm</span></label>
    <label>{t('c303.ui.sizing.minThickness')} <span><input type="number" min="0" step="0.1" value={criteria.minThicknessMm ?? ''} placeholder="—" onchange={(e) => setNumber('minThicknessMm', e.currentTarget.value)} /> mm</span></label>
    <label class="chk"><input type="checkbox" checked={criteria.deflection ?? false} onchange={(e) => coldFormedSizing.setCriteria({ deflection: e.currentTarget.checked })} data-testid="cfs-deflection" /> {t('c303.ui.sizing.deflection')}</label>
    <button type="button" class="spd-btn" onclick={run} disabled={running || steelSheets.busy || steelSheets.outOfDate || criteria.families.length === 0} data-testid="cfs-run">{running ? t('steelSheet.busy') : t('c303.ui.sizing.run')}</button>

    {#if failure}
      <p class="note warn" data-testid="cfs-error">{t(failure.message)}{#if failure.detail}<span class="dim"> · {failure.detail}</span>{/if}</p>
    {/if}
    {#if applyError}
      <p class="note warn" data-testid="cfs-apply-error">{t('engine.failed')} <span class="dim">{applyError}</span></p>
    {/if}
    {#if result?.refused}
      <p class="note warn" data-testid="cfs-refused">{te(result.refused)}</p>
    {:else if result}
      {#if !result.chosen && result.heldBy.length}
        <div class="note warn" data-testid="cfs-held">{t('c303.ui.sizing.heldBy')}<ul>{#each result.heldBy as m, i (i)}<li>{te(m)}</li>{/each}</ul></div>
      {:else if !result.chosen}
        <p class="note warn" data-testid="cfs-none">{t('c303.ui.sizing.noneChosen')}</p>
      {/if}
      <div class="cfs-scroll"><table class="cfs-t" data-testid="cfs-table">
        <thead><tr>
          <th>{t('c303.ui.sizing.col.profile')}</th><th>kg/m</th><th>η</th><th>{t('c303.ui.sizing.col.governs')}</th><th>{t('steelSheet.check.deflection')}</th><th>{t('c303.ui.sizing.col.status')}</th><th></th>
        </tr></thead>
        <tbody>
          {#each rows as a, i (a.family + a.name)}
            <tr class={a.status} class:chosen={i === 0 && a.status === 'passes'} data-testid="cfs-row">
              <td>{a.name}</td>
              <td>{a.mass === undefined ? '—' : num(a.mass, 2)}</td>
              <td>{ratioText(a)}</td>
              <td>{checkTitle(a.governingCheck)}</td>
              <td>{a.deflectionRatio === undefined ? '—' : num(a.deflectionRatio, 2)}</td>
              <td><span class="st">{t(`c303.ui.sizing.status.${a.status}`)}</span>{#if a.reasons.length}<span class="why">{a.reasons.map((m) => te(m)).join(' · ')}</span>{/if}</td>
              <td>{#if a.status === 'passes'}<button type="button" class="spd-btn" onclick={() => apply(a)} disabled={steelSheets.busy} data-testid="cfs-apply">{t('c303.ui.sizing.apply')}</button>{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table></div>
      {#if result.alternatives.length > SHOWN}
        <button type="button" class="link" onclick={() => (all = !all)} data-testid="cfs-all">{all ? t('c303.ui.sizing.fewer') : tp('c303.ui.sizing.all', { n: result.alternatives.length })}</button>
      {/if}
    {/if}
  </details>
{/if}

<style>
  .cfs { margin: 0.5rem 0; font-size: 0.8rem; min-width: 0; }
  .cfs-scroll { min-width: 0; max-width: 100%; overflow-x: auto; }
  .cfs > summary { cursor: pointer; font-weight: 600; }
  .cfs[open] { display: grid; gap: 0.35rem; }
  .cfs label { display: flex; gap: 0.4rem; align-items: center; justify-content: space-between; }
  .cfs label.chk { justify-content: flex-start; }
  .cfs > label, .cfs > fieldset, .cfs > .note { max-width: 380px; }
  .spd-btn { font: inherit; font-size: 0.72rem; border: 1px solid var(--st-hair-strong); background: var(--st-surface); color: var(--st-text); border-radius: 4px; padding: 3px 9px; cursor: pointer; justify-self: start; }
  .spd-btn:disabled { opacity: 0.5; cursor: default; }
  .spd-btn:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .cfs-t .spd-btn { padding: 1px 6px; font-size: 0.68rem; }
  .cfs fieldset { border: 0; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 0.25rem 0.8rem; }
  .cfs legend { font-size: 0.75rem; color: var(--st-text-3); }
  .cfs input[type='number'] { max-width: 6rem; }
  .note { margin: 0; font-size: 0.75rem; color: var(--st-text-3); }
  .note.warn { color: var(--st-amber-text); }
  .note ul { margin: 0.2rem 0 0; padding-left: 1rem; }
  .dim { color: var(--st-text-3); font-weight: 400; }
  .cfs-t { width: auto; border-collapse: collapse; font-size: 0.72rem; }
  .cfs-t th, .cfs-t td { padding: 2px 4px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--st-border); }
  .cfs-t td:last-child .spd-btn { white-space: nowrap; }
  .cfs-t tr.chosen td { font-weight: 600; }
  .cfs-t tr.passes .st { color: var(--st-green-text); }
  .cfs-t tr.incomplete .st { color: var(--st-amber-text); }
  .cfs-t tr.fails .st { color: var(--st-red-text); }
  .cfs-t tr.filtered .st, .cfs-t tr.refused .st { color: var(--st-text-3); }
  .why { display: block; color: var(--st-text-3); }
  .link { background: none; border: 0; padding: 0; color: var(--st-text-3); text-decoration: underline; cursor: pointer; font-size: 0.72rem; justify-self: start; }
</style>
