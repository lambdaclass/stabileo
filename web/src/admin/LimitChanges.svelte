<script lang="ts">
  import type { AiLimitChange } from '../lib/api/admin';
  import { i18n } from '../lib/i18n';
  import { limitCopy } from './limit-copy';
  import { day, usd } from './provider-text';

  let { changes }: { changes: AiLimitChange[] } = $props();
  const copy = $derived(limitCopy(i18n.locale));
  const why = (change: AiLimitChange) => (change.failure ? (copy.failures[change.failure] ?? copy.reasons[change.failure]) : undefined);
</script>

<ul class="lc" data-testid="admin-limit-changes">
  {#each changes as change (change.id)}
    <li>
      <span class="lc-what">{change.previous_micros === null ? copy.none : usd(change.previous_micros)} → {usd(change.requested_micros)}</span>
      <span class="lc-state" class:ok={change.status === 'confirmed'} class:warn={change.status !== 'confirmed'}><span aria-hidden="true"></span>{copy.statuses[change.status]}{#if why(change)}: {why(change)}{/if}</span>
      <span class="lc-who">{change.origin === 'automatic' ? copy.automatic : (change.by ?? copy.nobody)} · {day(change.requested_at, true)}</span>
    </li>
  {/each}
</ul>

<style>
  .lc { display: flex; flex-direction: column; gap: 8px; margin: 0; padding: 0; list-style: none; font-size: 0.8rem; color: var(--st-text); }
  .lc li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 14px; }
  .lc-what { font-variant-numeric: tabular-nums; font-weight: 600; }
  .lc-state { display: inline-flex; align-items: center; gap: 6px; }
  .lc-state span { width: 7px; height: 7px; flex: none; border-radius: 50%; background: var(--st-ok); }
  .lc-state.warn span { background: var(--st-warn); }
  .lc-who { margin-left: auto; font-size: 0.72rem; color: var(--st-text-2); }
</style>
