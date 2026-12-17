<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { i18n } from '../lib/i18n';
  import { activeDefinition, panelDefinition, type ActiveDefinition } from './active-definition.svelte';
  import { definitionCopy } from './definition-copy';
  import DefinitionFields from './DefinitionFields.svelte';

  let { onchange, children }: { onchange?: () => void; children?: Snippet } = $props();

  const copy = $derived(definitionCopy(i18n.locale));

  onMount(() => {
    if (!panelDefinition.saved) void panelDefinition.load();
  });

  function set(next: Partial<ActiveDefinition>) {
    activeDefinition.set(next);
    onchange?.();
  }

  function reset() {
    activeDefinition.reset();
    onchange?.();
  }
</script>

<DefinitionFields value={activeDefinition.value} disabled={!activeDefinition.ready} onchange={set}>
  {#if !activeDefinition.isPanel}
    <button type="button" class="trial-reset" onclick={reset} title={copy.toPanel} aria-label={copy.toPanel} data-testid="active-reset">↺</button>
  {/if}
  {#if !activeDefinition.ready && panelDefinition.error}
    <button type="button" class="trial-reset trial-retry" onclick={() => void panelDefinition.load()} data-testid="active-retry">{copy.retry}</button>
  {/if}
  {@render children?.()}
</DefinitionFields>

<style>
  .trial-reset { padding: 0 4px; background: none; border: none; color: var(--st-text-2); font: inherit; cursor: pointer; }
  .trial-retry { text-decoration: underline; }
  .trial-reset:hover { color: var(--st-text); }
</style>
