<script lang="ts">
  /**
   * One group of the sheet: its members by ratio, the checks of the one picked with their working,
   * the stability assumptions the checks read (unbraced lengths, K, bracing) and the profile, which
   * can be changed here.
   */
  import { t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import type { SheetGroup } from '../../../lib/steel-sheets/sheet';
  import SteelMemberSheet from '../desk/steel/SteelMemberSheet.svelte';
  import ProSteelLbEditor from '../ProSteelLbEditor.svelte';
  import TensionConnectionEditor from '../steel/TensionConnectionEditor.svelte';
  import AngleCompressionEditor from '../steel/AngleCompressionEditor.svelte';
  import SteelProfilePicker from './SteelProfilePicker.svelte';
  import SteelRatioBar from './SteelRatioBar.svelte';

  let { group, validated, outOfDate }: { group: SheetGroup; validated: boolean; outOfDate: boolean } = $props();
  let picked = $state<number | null>(null);
  let tab = $state<'checks' | 'assumptions' | 'profile'>('checks');
  const member = $derived(group.members.find((m) => m.elementId === picked) ?? group.governing ?? group.members[0]);
  const ids = $derived(new Set(group.elementIds));
  const sorted = $derived([...group.members].sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1)));
  const reasonText = (k: string) => (k.startsWith('steelSheet.unevaluated::') ? tp('steelSheet.unevaluated', { what: k.slice('steelSheet.unevaluated::'.length) }) : t(k));
</script>

<section class="sgd" data-testid="steel-group-detail">
  <header class="sgd-h">
    <strong>{group.name ?? t(`steelSheet.role.${group.role}`)} · {group.sectionName}</strong>
    <button class="sgd-sel" onclick={() => uiStore.selectElements(group.elementIds)} data-testid="steel-group-select">{t('steelSheet.selectInModel')}</button>
  </header>
  <div class="sgd-tabs" role="tablist">
    {#each ['checks', 'assumptions', 'profile'] as const as k (k)}
      <button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => { tab = k; if (k === 'assumptions') uiStore.selectElements(group.elementIds); }} data-testid="steel-group-tab-{k}">{t(`steelSheet.tab.${k}`)}</button>
    {/each}
  </div>

  {#if tab === 'checks'}
    <div class="sgd-body">
      <ul class="sgd-members">
        {#each sorted as m (m.elementId)}
          <li><button class:on={member?.elementId === m.elementId} onclick={() => (picked = m.elementId)} data-testid="steel-group-member-{m.elementId}">
            <span>#{m.elementId}</span><SteelRatioBar ratio={m.ratio} {validated} />
          </button></li>
        {/each}
      </ul>
      {#if member}
        <div class="sgd-sheet">
          {#if member.reasonKeys.length}<ul class="sgd-reasons">{#each member.reasonKeys as k (k)}<li>{reasonText(k)}</li>{/each}</ul>{/if}
          <SteelMemberSheet rows={member.rows} elementId={member.elementId} />
        </div>
      {/if}
    </div>
  {:else if tab === 'assumptions'}
    <p class="sgd-note">{t('steelSheet.assumptionsNote')}</p>
    <ProSteelLbEditor steelIds={ids} bare />
    <TensionConnectionEditor ids={group.elementIds} />
    <AngleCompressionEditor ids={group.elementIds} />
  {:else}
    {#if group.profile && !outOfDate}
      <SteelProfilePicker {group} {validated} />
    {:else if outOfDate}
      <p class="sgd-note">{t('steelSheet.picker.outOfDate')}</p>
    {:else}
      <p class="sgd-note">{t('steelSheet.picker.notCatalogue')}</p>
    {/if}
  {/if}
</section>

<style>
  .sgd { border-top: 1px solid var(--st-hair-strong); padding: 10px 0 0; display: flex; flex-direction: column; gap: 8px; }
  .sgd-h { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 0.8rem; }
  .sgd-sel { font: inherit; font-size: 0.7rem; padding: 3px 8px; background: var(--st-surface); color: var(--st-text-2); border: 1px solid var(--st-hair-strong); border-radius: 4px; cursor: pointer; }
  .sgd-tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--st-hair); }
  .sgd-tabs button { font: inherit; font-size: 0.74rem; padding: 5px 10px; background: none; border: 0; border-bottom: 2px solid transparent; color: var(--st-text-2); cursor: pointer; }
  .sgd-tabs button.on { color: var(--st-text); border-bottom-color: var(--st-interactive); }
  .sgd-tabs button:focus-visible, .sgd-sel:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .sgd-body { display: grid; grid-template-columns: minmax(110px, 160px) 1fr; gap: 10px; }
  .sgd-members { list-style: none; margin: 0; padding: 0; max-height: 320px; overflow-y: auto; }
  .sgd-members button { display: flex; justify-content: space-between; align-items: center; gap: 6px; width: 100%; padding: 4px 6px; background: none; border: 0; font: inherit; font-size: 0.72rem; color: var(--st-text); cursor: pointer; border-radius: 3px; }
  .sgd-members button.on { background: var(--st-selected-bg); }
  .sgd-reasons { margin: 0 0 6px; padding-left: 16px; font-size: 0.72rem; color: var(--st-amber-text); }
  .sgd-note { font-size: 0.74rem; color: var(--st-text-3); margin: 0; }
  @media (max-width: 640px) { .sgd-body { grid-template-columns: 1fr; } }
</style>
