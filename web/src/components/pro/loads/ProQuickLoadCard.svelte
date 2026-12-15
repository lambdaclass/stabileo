<script lang="ts">
  /**
   * Add a load the short way: what it goes on, which way it acts and one value, in the active case.
   * Gravity is the default direction and takes a positive value downward. Every other kind of load
   * and every other option is the detailed card's (`ProWriteLoadCard`), one press away.
   */
  import { untrack } from 'svelte';
  import { modelStore, uiStore } from '../../../lib/store';
  import { drawState } from '../../../lib/store/draw-state.svelte';
  import { t, tp } from '../../../lib/i18n';
  import { caseNameShown } from '../../../lib/axes/case-names';
  import { addLoads } from '../../../lib/store/load-ops';
  import { resolveTargets, type TargetEntity } from '../../../lib/model/loads/load-targets';
  import { buildWrittenLoads } from '../../../lib/model/loads/write-load';
  import { buildShellLoads } from '../../../lib/model/loads/shell-load-form';
  import { loadedLength } from '../../../lib/model/loads/load-stretch';
  import { quickKindFor, quickShellFields, quickWriteForm, type QuickDir, type QuickKind } from '../../../lib/model/loads/quick-load';
  import { memberRef3D } from '../../../lib/engine/solver-service';
  import { typedFrame } from '../../../lib/axes/typed-frame';
  import { along } from '../../../lib/axes/display';
  import { unitQ } from '../../../lib/store/display-units.svelte';
  import type { ShellRef } from '../../../lib/model/loads/shell-load-tools';
  import LoadTargetPicker, { type PickedSpec } from './LoadTargetPicker.svelte';
  import QuantityInput from './QuantityInput.svelte';
  import { loadCardMode } from '../../../lib/store/load-card-mode.svelte';

  const KINDS: QuickKind[] = ['uniform', 'point', 'node', 'area'];
  const DIRS: QuickDir[] = ['gravity', 'X', 'Y', 'Z'];

  const quadSelection = $derived([...uiStore.selectedShells].filter((k) => k[0] === 'q').map((k) => Number(k.slice(1))));
  const plateSelection = $derived([...uiStore.selectedShells].filter((k) => k[0] === 'p').map((k) => Number(k.slice(1))));
  const sel = () => ({ nodes: uiStore.selectedNodes, elements: uiStore.selectedElements, quads: quadSelection, plates: plateSelection });

  let kind = $state<QuickKind>(untrack(() => quickKindFor({ nodes: uiStore.selectedNodes.size, members: uiStore.selectedElements.size, shells: uiStore.selectedShells.size })));
  let chosen = false;
  $effect(() => {
    const next = quickKindFor({ nodes: uiStore.selectedNodes.size, members: uiStore.selectedElements.size, shells: uiStore.selectedShells.size });
    if (!chosen && (uiStore.selectedNodes.size || uiStore.selectedElements.size || uiStore.selectedShells.size)) untrack(() => { if (kind !== next) kind = next; });
  });

  let dir = $state<QuickDir>('gravity');
  let value = $state<number | null>(null);
  let at = $state<number | null>(null);
  let target = $state<PickedSpec>({ by: 'selection' });
  let summary = $state<{ text: string; warn: boolean }>({ text: '', warn: false });
  let error = $state<string | null>(null);
  let done = $state<string | null>(null);

  const entity = $derived<TargetEntity>(kind === 'node' ? 'nodes' : kind === 'area' ? 'quads' : 'members');
  const quantity = $derived<'distributedLoad' | 'areaLoad' | 'force'>(kind === 'uniform' ? 'distributedLoad' : kind === 'area' ? 'areaLoad' : 'force');
  const caseId = $derived(uiStore.activeLoadCaseId);

  function pick(k: QuickKind) {
    chosen = true;
    if (k !== kind) { kind = k; error = null; done = null; }
  }

  function shellTargets(): ShellRef[] {
    const of = (which: 'quads' | 'plates') => (which === 'plates' && target.by === 'ids' ? [] : resolveTargets(which, target as never, modelStore.model as never, sel()));
    const ref = (id: number, on?: 'plate'): ShellRef | null => {
      const sh = on ? modelStore.plates.get(id) : modelStore.quads.get(id);
      const pts = sh?.nodes.map((n) => modelStore.nodes.get(n));
      return sh && pts && pts.every(Boolean) ? { id, ...(on ? { on } : {}), nodes: [...sh.nodes], pts: pts as ShellRef['pts'] } : null;
    };
    return [...of('quads').map((id) => ref(id)), ...of('plates').map((id) => ref(id, 'plate'))].filter((r): r is ShellRef => !!r);
  }

  function add() {
    const up = along(2);
    const input = { kind, dir, value, at };
    const res = kind === 'area'
      ? buildShellLoads('surface', quickShellFields(input, up.name), shellTargets(), caseId, (v) => v, typedFrame.vec)
      : buildWrittenLoads(quickWriteForm(input, { axis: up.name, sign: up.sign }), {
          caseId: caseId ?? modelStore.model.loadCases[0]?.id ?? 1,
          ids: target.by === 'chain' ? [...uiStore.selectedElements] : resolveTargets(entity, target, modelStore.model as never, sel()),
          chain: target.by === 'chain',
          node: (id) => modelStore.nodes.get(id),
          element: (id) => modelStore.elements.get(id),
          axes: (id) => memberRef3D(modelStore.model as never, id)?.axes ?? null,
          length: (id) => loadedLength(modelStore.model as never, id),
          toModel: typedFrame,
        });
    if ('error' in res) { error = tp(res.error, res.params); done = null; return; }
    addLoads(res.loads);
    error = null;
    done = tp('writeLoad.added', { n: res.loads.length, case: modelStore.model.loadCases.find((lc) => lc.id === caseId)?.name ?? '' })
      + (res.skipped ? ` ${tp(res.skipped.key, { list: res.skipped.ids.join(', ') })}` : '');
  }

  let valueBox = $state<HTMLElement | null>(null);
  $effect(() => {
    const box = valueBox;
    const id = setTimeout(() => box?.querySelector<HTMLInputElement>('input')?.focus(), 0);
    return () => clearTimeout(id);
  });
</script>

{#snippet glyph(k: QuickKind)}
  <svg viewBox="0 0 32 20" width="32" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
    {#if k === 'uniform'}
      <path d="M3 16h26" stroke-width="2" />
      {#each [6, 12, 18, 24] as x (x)}<path d="M{x} 3v9m-2.2-2.6L{x} 12l2.2-2.6" />{/each}
      <path d="M3 3h26" />
    {:else if k === 'point'}
      <path d="M3 16h26" stroke-width="2" />
      <path d="M16 2v11m-2.6-3L16 13l2.6-3" />
    {:else if k === 'node'}
      <path d="M4 16h24" stroke-width="2" />
      <circle cx="16" cy="16" r="2.4" fill="currentColor" stroke="none" />
      <path d="M16 2v9m-2.6-3L16 11l2.6-3" />
    {:else}
      <path d="M2 17l6-6h22l-6 6z" />
      {#each [9, 16, 23] as x (x)}<path d="M{x} 1v8m-2-2.4L{x} 9l2-2.4" />{/each}
    {/if}
  </svg>
{/snippet}

<div class="ql" data-testid="quick-load-form">
  <div class="ql-kinds" role="radiogroup" aria-label={t('quickLoad.kind')}>
    {#each KINDS as k (k)}
      <button type="button" class="ql-kind" class:on={kind === k} role="radio" aria-checked={kind === k} onclick={() => pick(k)} data-testid="ql-kind-{k}">
        {@render glyph(k)}<span>{t(`quickLoad.kind.${k}`)}</span>
      </button>
    {/each}
  </div>

  <div class="ql-grid">
    <span class="ql-l">{t('pro.writeLoadCase')}</span>
    <select bind:value={uiStore.activeLoadCaseId} data-testid="ql-case">
      {#each modelStore.model.loadCases as c (c.id)}<option value={c.id}>{caseNameShown(c)}</option>{/each}
    </select>

    <span class="ql-l">{t('quickLoad.direction')}</span>
    <div class="ql-dirs" role="radiogroup" aria-label={t('quickLoad.direction')}>
      {#each DIRS as d (d)}
        <button type="button" class:on={dir === d} role="radio" aria-checked={dir === d} onclick={() => (dir = d)} data-testid="ql-dir-{d}">
          {d === 'gravity' ? `↓ ${t('quickLoad.gravity')}` : d}
        </button>
      {/each}
    </div>

    <span class="ql-l">{kind === 'uniform' ? 'q' : kind === 'area' ? 'q' : 'P'}</span>
    <span class="ql-value" bind:this={valueBox}>
      <QuantityInput nullable showUnit={false} cls="ql-in" bind:value {quantity} testid="ql-value" ariaLabel={t('quickLoad.value')} />
      <span class="ql-u">{unitQ(quantity)}</span>
      {#if dir === 'gravity'}<span class="ql-sign">{t('quickLoad.downPositive')}</span>{/if}
    </span>

    {#if kind === 'point'}
      <span class="ql-l">{t('quickLoad.at')}</span>
      <span class="ql-value">
        <QuantityInput nullable showUnit={false} cls="ql-in" bind:value={at} quantity="length" placeholder="L/2" testid="ql-at" ariaLabel={t('quickLoad.at')} />
        <span class="ql-u">{unitQ('length')}</span>
      </span>
    {/if}
  </div>

  {#key `${drawState.writeSeq}:${entity}`}<LoadTargetPicker {entity} allowChain={kind !== 'node' && kind !== 'area'} bind:spec={target} bind:summary />{/key}

  {#if error}<p class="ql-error" role="alert" data-testid="wl-error">{error}</p>{/if}
  {#if done}<p class="ql-done" role="status" data-testid="wl-done">{done}</p>{/if}
  <div class="ql-actions">
    <button type="button" class="ql-add" onclick={add} data-testid="ql-add">{t('quickLoad.apply')}</button>
    <span class="ql-count" class:warn={summary.warn} data-testid="load-target-count">{summary.text}</span>
    <button type="button" class="ql-more" onclick={() => (loadCardMode.detailed = true)} data-testid="ql-detailed">{t('quickLoad.moreKinds')}</button>
  </div>
</div>

<style>
  .ql { display: flex; flex-direction: column; gap: 10px; }
  .ql-kinds { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  .ql-kind {
    display: flex; flex-direction: column; align-items: center; gap: 4px;
    padding: 8px 4px 6px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius);
    background: var(--st-surface-2); color: var(--st-text-2); font: inherit; font-size: 0.68rem; line-height: 1.2;
    text-align: center; cursor: pointer;
  }
  .ql-kind:hover { color: var(--st-text); border-color: var(--st-accent); }
  .ql-kind.on { border-color: var(--st-accent); background: color-mix(in srgb, var(--st-accent) 10%, var(--st-surface-2)); color: var(--st-text); }
  .ql-kind.on svg { color: var(--st-accent); }
  .ql-grid { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 7px 10px; align-items: center; }
  .ql-l { font-size: 0.72rem; color: var(--st-text-3); text-align: right; }
  .ql-grid select { justify-self: start; max-width: 100%; padding: 3px 6px; font-size: 0.74rem; }
  .ql-dirs { display: inline-flex; justify-self: start; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; }
  .ql-dirs button {
    padding: 4px 10px; border: 0; border-right: 1px solid var(--st-hair); background: none;
    color: var(--st-text-2); font: inherit; font-size: 0.72rem; cursor: pointer;
  }
  .ql-dirs button:last-child { border-right: 0; }
  .ql-dirs button.on { background: var(--st-surface-3); color: var(--st-accent); box-shadow: inset 0 -2px 0 var(--st-accent); }
  .ql-value { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .ql-value :global(.ql-in) {
    width: 6.5rem; padding: 4px 6px; box-sizing: border-box;
    background: var(--st-surface-3); border: 1px solid var(--st-surface-3); border-radius: 3px;
    color: var(--st-text); font-family: var(--st-mono); font-size: 0.8rem;
  }
  .ql-value :global(.ql-in:focus) { outline: none; border-color: var(--st-accent); }
  .ql-u { font-size: 0.7rem; color: var(--st-text-3); }
  .ql-sign { font-size: 0.66rem; color: var(--st-text-3); }
  .ql-error { margin: 0; font-size: 0.68rem; color: var(--st-danger); }
  .ql-done { margin: 0; font-size: 0.68rem; color: var(--st-ok); }
  .ql-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .ql-add {
    flex: none; padding: 0.35rem 1rem; border: 1px solid var(--st-accent-fill); border-radius: var(--st-radius);
    background: var(--st-accent-fill); color: var(--st-text-on-accent); font: inherit; font-size: 0.74rem; cursor: pointer;
  }
  .ql-count { font-size: 0.68rem; color: var(--st-text-2); }
  .ql-count.warn { color: var(--st-warn); }
  .ql-more {
    margin-left: auto; padding: 0; border: 0; background: none; color: var(--st-interactive);
    font: inherit; font-size: 0.68rem; cursor: pointer; text-decoration: underline; text-underline-offset: 2px;
  }
  @media (pointer: coarse) {
    .ql-kind { padding: 10px 4px 8px; }
    .ql-dirs button { padding: 7px 12px; }
    .ql-value :global(.ql-in) { padding: 6px 8px; font-size: 0.9rem; }
  }
</style>
