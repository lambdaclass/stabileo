<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { auditLocale } from './i18n';
  import { ENGINEER_STRINGS } from './engineer-copy';
  import type { EvidenceTier } from './engineer-data';

  let { kind, showDetail = false }: { kind: EvidenceTier; showDetail?: boolean } = $props();
  const info = $derived(ENGINEER_STRINGS[auditLocale(publicI18n.locale)].evidence[kind]);
</script>

{#if showDetail}
  <span class="eb-wrap">
    <span class="eb eb-{kind}" data-evidence-badge={kind}>{info.label}</span>
    <span class="eb-detail">{info.detail}</span>
  </span>
{:else}
  <span class="eb eb-{kind}" data-evidence-badge={kind} title={info.detail}>{info.label}</span>
{/if}

<style>
  .eb-wrap {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.45rem;
  }
  .eb {
    display: inline-flex;
    align-items: center;
    padding: 0.1rem 0.52rem;
    border: 1px solid currentColor;
    border-radius: 999px;
    font: 600 0.74rem/1.45 var(--lp-mono);
    letter-spacing: 0.02em;
    white-space: nowrap;
  }
  .eb-proved {
    color: var(--ok);
  }
  .eb-counterexample {
    color: var(--accent-text);
  }
  .eb-editorial {
    color: var(--fg-2);
  }
  .eb-simulation {
    color: var(--dev);
  }
  .eb-repro {
    color: var(--rs-warn-text);
  }
  .eb-detail {
    font-size: 0.84rem;
    line-height: 1.45;
    color: var(--fg-2);
  }
</style>
