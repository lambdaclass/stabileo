<script lang="ts">
  import { i18n } from '../lib/i18n';
  import { panelDefinition, type ActiveDefinition } from './active-definition.svelte';
  import { definitionCopy, definitionRule } from './definition-copy';
  import { activeHistory, activeNow } from './overview-active.svelte';
  import { adminErrorText } from './error-text';
  import { adminToast } from './admin-toast.svelte';
  import { fmtOverview } from './overview-copy';
  import DefinitionFields from './DefinitionFields.svelte';

  const copy = $derived(definitionCopy(i18n.locale));
  let helpOpen = $state(false);

  function edit(next: Partial<ActiveDefinition>) {
    panelDefinition.edit(next);
    void activeNow.load();
  }

  function discard() {
    panelDefinition.discard();
    void activeNow.load();
  }

  async function save() {
    if (!(await panelDefinition.save())) return;
    adminToast.push(copy.saved);
    void activeNow.load();
    void activeHistory.load();
  }
</script>

<div class="ins-panel crit" class:changed={panelDefinition.changed} data-testid="overview-criterion">
  <div class="crit-row">
    <h2>{copy.panelTitle}</h2>
    <DefinitionFields
      value={panelDefinition.value}
      disabled={!panelDefinition.saved || panelDefinition.saving}
      onchange={edit}
      testid="panel"
    />
  </div>
  {#if panelDefinition.changed && panelDefinition.saved}
    <div class="crit-row">
      <p class="ins-muted" data-testid="criterion-result">
        <strong class:busy={activeNow.loading}>{fmtOverview(copy.result, { n: activeNow.count === null ? '—' : new Intl.NumberFormat(i18n.locale).format(activeNow.count) })}</strong>
        {fmtOverview(copy.panelRule, { rule: definitionRule(panelDefinition.saved) })}
      </p>
      <span class="crit-actions">
        <button type="button" class="ins-btn" onclick={discard} disabled={panelDefinition.saving} data-testid="criterion-discard">{copy.discard}</button>
        <button type="button" class="ins-btn crit-save" onclick={save} disabled={panelDefinition.saving} data-testid="criterion-save">
          {panelDefinition.saving ? copy.saving : copy.save}
        </button>
      </span>
    </div>
  {/if}
  {#if panelDefinition.error ?? activeNow.error}
    <div class="ins-banner" role="alert">{adminErrorText(panelDefinition.error ?? activeNow.error)}</div>
  {/if}
  {#if helpOpen}<p id="crit-help" class="crit-help">{copy.panelHelp}</p>{/if}
  <button
    type="button"
    class="crit-info"
    aria-label={copy.panelHelpLabel}
    title={copy.panelHelpLabel}
    aria-expanded={helpOpen}
    aria-controls="crit-help"
    onclick={() => (helpOpen = !helpOpen)}
    data-testid="criterion-help"
  >ⓘ</button>
</div>

<style>
  .crit { position: relative; display: flex; flex-direction: column; gap: 8px; padding-right: 40px; }
  .crit.changed { border-color: color-mix(in srgb, var(--st-warn, #e0a030) 60%, var(--st-hair)); }
  .crit-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; }
  .crit h2 { margin: 0; }
  .crit-actions { display: inline-flex; gap: 6px; margin-left: auto; }
  .crit-save { border-color: var(--st-accent); color: var(--st-text); font-weight: 600; }
  .crit strong { margin-right: 6px; color: var(--st-text); font-variant-numeric: tabular-nums; }
  .crit strong.busy { opacity: 0.5; }
  .crit-info { position: absolute; top: 9px; right: 12px; padding: 2px 4px; background: none; border: none; color: var(--st-text-2); font: inherit; cursor: pointer; }
  .crit-info:hover, .crit-info[aria-expanded='true'] { color: var(--st-text); }
  .crit-help { margin: 0; max-width: 100ch; font-size: 0.76rem; line-height: 1.5; color: var(--st-text-2); }
</style>
