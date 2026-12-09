<script lang="ts">
  import { t } from '../../lib/i18n';
  import { resultsStore } from '../../lib/store';
  import { SHELL_CONTOUR_COMPONENTS, shellComponentLabelKey, shellGroupLabelKey, type ShellComponentGroup, type ShellContourComponent } from '../../lib/engine/shell-stress';

  let { available, stats }: {
    available: readonly ShellComponentGroup[];
    stats: Partial<Record<ShellContourComponent, { status: string }>> | null;
  } = $props();

  // In the order a slab is read; the reinforcement is the bending's, so it is a row under the moments.
  const FAMILIES: ReadonlyArray<{ id: string; groups: ShellComponentGroup[] }> = [
    { id: 'bending', groups: ['bending', 'steel'] },
    { id: 'shear', groups: ['shear'] },
    { id: 'membrane', groups: ['membrane', 'forces'] },
    { id: 'equiv', groups: ['equiv', 'principal'] },
  ];
  const families = $derived(FAMILIES.filter((f) => f.groups.some((g) => available.includes(g))));
  const groupOf = (key: ShellContourComponent) => SHELL_CONTOUR_COMPONENTS.find((c) => c.key === key)?.group;
  const current = $derived(resultsStore.shellContourComponent);
  const family = $derived(families.find((f) => f.groups.includes(groupOf(current)!)) ?? families[0]);
  const symbol = (key: ShellContourComponent) => t(shellComponentLabelKey(key)).replace(/\s*\(.*\)\s*$/, '');

  function openFamily(id: string) {
    const f = FAMILIES.find((x) => x.id === id);
    if (!f || f.groups.includes(groupOf(current)!)) return;
    const first = SHELL_CONTOUR_COMPONENTS.find((c) => f.groups.includes(c.group) && available.includes(c.group));
    if (first) resultsStore.shellContourComponent = first.key;
  }
</script>

<div class="scp" data-testid="shell-component" data-value={current}>
  <div class="scp-families" role="tablist">
    {#each families as f (f.id)}
      <button role="tab" class:on={family?.id === f.id} aria-selected={family?.id === f.id} onclick={() => openFamily(f.id)} data-testid="shell-family-{f.id}">{t(`shellFamily.${f.id}`)}</button>
    {/each}
  </div>
  {#if family}
    <p class="scp-hint">{t(`shellFamily.${family.id}Hint`)}</p>
    {#each family.groups.filter((g) => available.includes(g)) as g (g)}
      <div class="scp-row">
        <span class="scp-row-label">{t(shellGroupLabelKey(g))}</span>
        <div class="scp-chips">
          {#each SHELL_CONTOUR_COMPONENTS.filter((c) => c.group === g) as c (c.key)}
            {@const st = stats?.[c.key]?.status}
            <button class="scp-chip" class:on={current === c.key} class:quiet={st === 'negligible'} aria-pressed={current === c.key}
              title="{t(shellComponentLabelKey(c.key))} · {c.unit}{st === 'negligible' ? ' · ≈0' : st === 'uniform' ? ` · ${t('shell.uniform')}` : ''}"
              onclick={() => (resultsStore.shellContourComponent = c.key)} data-testid="shell-comp-{c.key}">{symbol(c.key)}</button>
          {/each}
        </div>
      </div>
    {/each}
  {/if}
</div>

<style>
  .scp { display: flex; flex-direction: column; gap: 8px; }
  .scp-families { display: grid; grid-template-columns: repeat(auto-fit, minmax(5.5rem, 1fr)); gap: 4px; }
  .scp-families button { display: flex; align-items: center; justify-content: center; min-height: 36px; padding: 4px 6px; border: 1px solid var(--st-hair-strong); border-radius: 6px; background: var(--st-bg); color: var(--st-text-2); font: inherit; font-size: 0.75rem; line-height: 1.2; text-align: center; cursor: pointer; }
  .scp-families button:hover { border-color: var(--st-interactive); color: var(--st-text); }
  .scp-families button.on { border-color: var(--st-accent); color: var(--st-accent); background: color-mix(in srgb, var(--st-accent) 10%, var(--st-bg)); }
  .scp-hint { margin: 0; font-size: 0.75rem; line-height: 1.45; color: var(--st-text-3); }
  .scp-row { display: flex; flex-direction: column; gap: 4px; }
  .scp-row-label { font-size: 0.75rem; color: var(--st-text-2); }
  .scp-chips { display: flex; flex-wrap: wrap; gap: 4px; }
  .scp-chip { min-width: 2.8rem; padding: 4px 10px; border: 1px solid var(--st-hair-strong); border-radius: 999px; background: var(--st-bg); color: var(--st-text); font-family: var(--st-mono); font-size: 0.78rem; cursor: pointer; }
  .scp-chip:hover { border-color: var(--st-interactive); }
  .scp-chip.on { border-color: var(--st-accent); color: var(--st-accent); background: color-mix(in srgb, var(--st-accent) 10%, var(--st-bg)); }
  .scp-chip.quiet { color: var(--st-text-3); }
</style>
