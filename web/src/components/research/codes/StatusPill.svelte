<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { auditLocale } from './i18n';
  import { LAB_STRINGS, type PillKind } from './lab-copy';

  let { kind }: { kind: PillKind } = $props();
  const label = $derived(LAB_STRINGS[auditLocale(publicI18n.locale)].pills[kind]);
</script>

<span class="sp sp-{kind}" data-pill={kind}>{label}</span>

<style>
  .sp {
    display: inline-block;
    padding: 0.05rem 0.5rem;
    border: 1px solid currentColor;
    border-radius: 999px;
    font: 600 0.75rem/1.5 var(--lp-mono);
    letter-spacing: 0.02em;
    white-space: nowrap;
  }
  .sp-proved,
  .sp-consistent {
    color: var(--ok);
  }
  .sp-defect {
    color: var(--accent-text);
  }
  .sp-ready {
    color: var(--rs-warn-text);
  }
  .sp-spec {
    color: var(--fg-2);
  }
</style>
