<script lang="ts">
  import { ALL_SHOWN } from '../../../lib/building/space/seen';
  import type { SpaceMode } from '../../../lib/building/space/tools.svelte';
  import { bimUi } from '../../../lib/building/ui.svelte';
  import { t } from '../../../lib/i18n';

  export type SpaceAct = 'alone' | 'grow' | 'hide' | 'all';
  interface Props { onact: (act: SpaceAct) => void }
  let { onact }: Props = $props();
  const tools = bimUi.space, some = $derived(bimUi.selected.size > 0 || !!bimUi.steel.picked), steel = $derived(tools.showing);
  const MODES: Array<{ id: SpaceMode; key: string; d: string }> = [
    { id: 'select', key: 'V', d: 'M6 3l12 9-5.5 1.2L9.8 19z' }, { id: 'cut', key: 'X', d: 'M4 8l8-4 8 4v8l-8 4-8-4zM2 12h20M12 4v5' },
    { id: 'measure', key: 'M', d: 'M3 15L15 3l6 6L9 21zM7 11l2 2M10 8l3 3M13 5l2 2' }, { id: 'walk', key: 'G', d: 'M13 4.5a1.5 1.5 0 1 0 0-.1M9 21l2.5-6L9 12l1-5 3 1 2 3 3 1M14 21l-1.5-5M7 12l1-4 2-1' },
  ];
  const ACTS: Array<{ id: SpaceAct; key: string; d: string; can: () => boolean }> = [
    { id: 'alone', key: 'I', d: 'M8 8h8v8H8zM4 4v3M4 4h3M20 4v3M20 4h-3M4 20v-3M4 20h3M20 20v-3M20 20h-3', can: () => some }, { id: 'grow', key: 'O', d: 'M9 9h6v6H9zM12 2v4M12 18v4M2 12h4M18 12h4', can: () => !!steel.only },
    { id: 'hide', key: 'H', d: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM4 4l16 16', can: () => some }, { id: 'all', key: 'T', d: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5', can: () => steel !== ALL_SHOWN },
  ];
  /** Takes the letter of a tool; whether there was one. */
  export function key(k: string): boolean {
    const mode = MODES.find((m) => m.key === k), act = ACTS.find((a) => a.key === k);
    if (mode) { if (tools.mode !== mode.id) tools.use(mode.id); } else if (act) { if (act.can()) onact(act.id); } else return false;
    return true;
  }
</script>

{#snippet icon(d: string)}<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path {d} /></svg>{/snippet}
<nav aria-label={t('bim.tools')}>
  {#each MODES as m (m.id)}<button class:on={tools.mode === m.id} onclick={() => tools.use(m.id)} aria-pressed={tools.mode === m.id} title="{t(`bim.space.tool.${m.id}`)} ({m.key})" data-testid="space-{m.id}">{@render icon(m.d)}<span>{t(`bim.space.tool.${m.id}`)}</span></button>{/each}
  <i></i>
  {#each ACTS as a (a.id)}<button disabled={!a.can()} onclick={() => onact(a.id)} title="{t(`bim.space.act.${a.id}`)} ({a.key})" data-testid="space-{a.id}">{@render icon(a.d)}<span>{t(`bim.space.act.${a.id}`)}</span></button>{/each}
</nav>

<style>
  nav { width: 74px; box-sizing: border-box; flex: none; overflow-y: auto; border-right: 1px solid var(--st-hair); background: var(--st-surface); padding: 6px; display: flex; flex-direction: column; gap: 2px; }
  button { padding: 6px 2px 5px; display: flex; flex-direction: column; align-items: center; gap: 2px; border: 1px solid transparent; border-radius: var(--st-radius); background: none; color: var(--st-text-2); font: inherit; cursor: pointer; }
  button span { font-size: 0.63rem; max-width: 62px; line-height: 1.2; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  button:hover:not(:disabled) { background: var(--st-surface-3); } button:disabled { opacity: 0.4; cursor: default; } button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: -2px; }
  .on { background: var(--st-selected-bg); color: var(--st-accent); } i { height: 1px; background: var(--st-hair); margin: 4px 6px; flex: none; }
  @media (max-width: 767px) { nav { width: auto; flex-direction: row; overflow-x: auto; border-right: none; border-top: 1px solid var(--st-hair); padding: 5px 6px calc(5px + env(safe-area-inset-bottom, 0px)); } button { min-width: 60px; flex: none; } i { width: 1px; height: auto; margin: 6px 4px; } }
</style>
