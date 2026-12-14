<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { LEDGERS } from './autoresearch';
  import { auditLocale } from './i18n';
  import { LAB_STRINGS } from './lab-copy';

  const l = $derived(LAB_STRINGS[auditLocale(publicI18n.locale)].ledgers);
</script>

<section class="ll" aria-labelledby="ll-heading" data-testid="ledgers">
  <h2 id="ll-heading">{l.heading}</h2>
  <ul>
    {#each LEDGERS as ledger (ledger.id)}
      <li data-ledger={ledger.id}>
        <a href={ledger.href} rel="noreferrer" target="_blank">{l.items[ledger.id].name} ↗</a>
        <span class="ll-format" lang="en">{ledger.format}</span>
        <span>{l.items[ledger.id].text}</span>
      </li>
    {/each}
  </ul>
</section>

<style>
  .ll {
    display: grid;
    gap: 0.5rem;
    min-width: 0;
  }
  .ll h2 {
    margin: 3.5rem 0 0.4rem;
    font-family: var(--lp-display);
    font-size: clamp(1.4rem, 2.6vw, 1.75rem);
    color: var(--fg);
  }
  .ll ul {
    display: grid;
    gap: 0;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .ll li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 0.75rem;
    min-width: 0;
  }
  .ll a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    max-width: 100%;
    color: var(--fg);
  }
  .ll a:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .ll a {
    font-weight: 600;
  }
  .ll .ll-format {
    padding: 0 0.4rem;
    border: 1px solid var(--card-hair);
    border-radius: 4px;
    font: 0.75rem/1.5 var(--lp-mono);
  }
  .ll span {
    color: var(--fg-2);
    font-size: 0.88rem;
  }
</style>
