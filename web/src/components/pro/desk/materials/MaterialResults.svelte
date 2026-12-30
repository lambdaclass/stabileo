<!-- The members of the other materials with their result; `sheet` opens the picked one's rows in place. -->
<script lang="ts">
  import { heldWords } from '../../../../lib/store/combination-gaps.svelte';
  import { untrack } from 'svelte';
  import { t, tp } from '../../../../lib/i18n';
  import { modelStore, resultsStore } from '../../../../lib/store';
  import { regulationsStore } from '../../../../lib/store/regulations.svelte';
  import { materialCheckState, materialNoteKey, runMaterialChecks, OTHER_FAMILIES, type OtherMaterialFamily } from '../../../../lib/store/material-check.svelte';
  import SteelMemberSheet from '../steel/SteelMemberSheet.svelte';

  let { families = OTHER_FAMILIES, note = $bindable(''), onpick, sheet = false }: { families?: readonly OtherMaterialFamily[]; note?: string; onpick?: (memberId: number) => void; sheet?: boolean } = $props();
  const results = $derived([...materialCheckState.results.values()].filter((r) => families.includes(r.family)).sort((a, b) => a.elementId - b.elementId));
  let picked = $state<number | null>(null);
  const open = $derived(sheet ? results.find((r) => r.elementId === picked) : undefined);

  function run() {
    const r = runMaterialChecks();
    note = 'checked' in r ? tp('mat.checked', { n: [...materialCheckState.results.values()].filter((x) => families.includes(x.family)).length }) : t('mat.noResults');
  }
  $effect(() => {
    if (!sheet || !resultsStore.results3D) return;
    void modelStore.designData; void modelStore.elements; void modelStore.materials; void regulationsStore.roles;
    untrack(() => runMaterialChecks());
  });
  const said = $derived(heldWords(t));
  const statusKey = (s: string) => (s === 'ok' ? 'mat.state.ok' : s === 'nearLimit' ? 'mat.state.near' : s === 'fail' ? 'mat.state.fail' : 'mat.state.none');
  function pick(id: number) { picked = picked === id ? null : id; onpick?.(id); }
</script>

  <section class="me-sec">
    <div class="me-head"><h5>{t('mat.results')}</h5><button onclick={run} data-testid="mat-run">{t('mat.run')}</button></div>
    {#if note}<p class="muted" data-testid="mat-note">{note}</p>{/if}
    {#if results.length === 0}
      <p class="muted">{t('mat.none')}</p>
    {:else}
      <table class="me-t" data-testid="mat-results">
        <thead><tr><th>{t('mat.member')}</th><th>{t('mat.family')}</th><th>{t('mat.code')}</th><th class="num">η</th><th>{t('mat.state')}</th></tr></thead>
        <tbody>
          {#each results as r (r.elementId)}
            <tr class:on={open === r} class:bad={r.status === 'fail'} onclick={() => pick(r.elementId)} data-testid="mat-row-{r.elementId}">
              <td>{modelStore.elements.get(r.elementId)?.name || r.elementId}</td><td>{t(`mat.fam.${r.family}`)}</td><td class="code">{r.code}</td>
              <td class="num">{r.utilization !== null && Number.isFinite(r.utilization) ? r.utilization.toFixed(2) : '—'}</td><td>{said(statusKey(r.status))}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
    <p class="muted">{tp('mat.families', { list: families.map((f) => t(`mat.fam.${f}`)).join(', ') })}</p>
    {#if open}<SteelMemberSheet rows={open.rows} elementId={open.elementId} note={t(materialNoteKey(open))} />{/if}
  </section>

<style>
    .muted { margin: 0; color: var(--st-text-2); font-size: 0.74rem; line-height: 1.35; }
  .muted { display: inline; }
  .me-sec { font-size: 0.72rem; border: 1px solid var(--st-hair); border-radius: 4px; padding: 0.4rem 0.5rem; display: flex; flex-direction: column; gap: 0.35rem; }
  .me-sec summary { cursor: pointer; font-weight: 600; }
  .me-head { display: flex; align-items: center; justify-content: space-between; }
  .me-head h5 { margin: 0; font-size: 0.75rem; }
  .me-t { width: 100%; border-collapse: collapse; }
  .me-t th, .me-t td { text-align: left; padding: 2px 4px; border-top: 1px solid var(--st-hair); font-weight: 400; }
  .me-t .num { text-align: right; font-variant-numeric: tabular-nums; }
  .me-t .code { text-transform: uppercase; }
  .me-t tr.on td { background: var(--st-surface-3); }
  .me-t tr.bad td { color: var(--st-danger); }
  .me-t tbody tr { cursor: pointer; }
  input, select { font-size: 0.72rem; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 3px; padding: 0.1rem 0.3rem; }
  button { font-size: 0.7rem; padding: 0.15rem 0.45rem; background: var(--st-surface-3); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; cursor: pointer; }
  button:disabled { opacity: 0.55; cursor: not-allowed; }
</style>
