<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { auditLocale } from './i18n';
  import { ENGINEER_STRINGS } from './engineer-copy';

  const d = $derived(ENGINEER_STRINGS[auditLocale(publicI18n.locale)].printedDiff);
</script>

<div class="pvc" data-testid="printed-vs-corrected">
  <div class="pvc-row pvc-bad">
    <span class="pvc-tag">{d.printedLabel}</span>
    <code lang="en" class="pvc-eq">d<sub>u</sub> = C<sub>d</sub> · d<sub>e</sub> / (<del class="pvc-err">R ·</del> γ<sub>r</sub>)</code>
  </div>
  <div class="pvc-row pvc-ok">
    <span class="pvc-tag">{d.correctedLabel}</span>
    <code lang="en" class="pvc-eq">d<sub>u</sub> = C<sub>d</sub> · d<sub>e</sub> / γ<sub>r</sub></code>
  </div>
  <p class="pvc-note">{d.note}</p>
</div>

<style>
  .pvc {
    display: grid;
    gap: 0.35rem;
    padding: 0.6rem 0.75rem;
    border: 1px solid var(--card-hair);
    border-radius: 5px;
    background: var(--st-surface);
  }
  .pvc-row {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.25rem 0.75rem;
    padding: 0.3rem 0.5rem;
    border-radius: 4px;
    border-left: 3px solid var(--card-hair);
  }
  .pvc-bad {
    border-left-color: var(--lp-accent);
    background: color-mix(in srgb, var(--lp-accent) 9%, transparent);
  }
  .pvc-ok {
    border-left-color: var(--ok);
    background: color-mix(in srgb, var(--ok) 9%, transparent);
  }
  .pvc-tag {
    font: 600 0.72rem/1.3 var(--lp-mono);
    letter-spacing: 0.03em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .pvc-eq {
    font: 600 0.86rem/1.4 var(--lp-mono);
    color: var(--fg);
  }
  .pvc-err {
    padding: 0.05rem 0.25rem;
    border-radius: 3px;
    color: var(--accent-text);
    background: color-mix(in srgb, var(--lp-accent) 18%, transparent);
    text-decoration: line-through;
    text-decoration-thickness: 2px;
  }
  .pvc-note {
    margin: 0.1rem 0 0;
    font-size: 0.8rem;
    line-height: 1.4;
    color: var(--fg-2);
  }
</style>
