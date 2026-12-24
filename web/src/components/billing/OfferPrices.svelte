<script lang="ts">
  import { publicI18n } from '../../lib/i18n/store.svelte';
  import { billingTranslations } from '../../lib/billing/i18n';
  import { OFFER, offerPrice } from '../../lib/billing/offer';
  import { offerCopy } from '../../lib/billing/offer-i18n';

  const copy = $derived(offerCopy[publicI18n.locale] ?? offerCopy.en);
  const text = $derived(billingTranslations[publicI18n.locale] ?? billingTranslations.en);
  const count = (n: number) => n.toLocaleString(publicI18n.locale);
  const price = (amount: number) => offerPrice(amount, publicI18n.locale);
</script>

<section class="sec sec--ink offer" aria-labelledby="offer-title" data-testid="offer">
  <div class="wrap">
    <h2 id="offer-title" class="display">{text['billing.tab.plans']}</h2>
    {#if !__PUBLIC_FEATURES__.billing}<p class="lead" data-testid="offer-soon">{copy.soon}</p>{/if}
    <div class="offer-cards">
      <article>
        <h3>{copy.plan}</h3>
        <p>{copy.adds}</p>
        <p class="amount" data-offer="pro">{text['billing.perMonth'].replace('{price}', price(OFFER.plan.amount))}</p>
        <p>{text['billing.creditsPerPeriod'].replace('{n}', count(OFFER.plan.credits))}</p>
        <p class="small">{copy.monthly}</p>
        <p class="small">{text['billing.confirmRenews']}</p>
      </article>
      <article>
        <h3>{text['billing.packsTitle']}</h3>
        <ul>
          {#each OFFER.packs as pack (pack.key)}
            <li data-offer={pack.key}><span>{text['billing.creditsPack'].replace('{n}', count(pack.credits))}</span><strong>{price(pack.amount)}</strong></li>
          {/each}
        </ul>
        <p class="small">{copy.packs}</p>
      </article>
    </div>
    <p class="mode-note">{copy.refund.replace('{n}', String(OFFER.refundDays))}</p>
    <p class="mode-note">{copy.tax} {copy.seller}</p>
  </div>
</section>

<style>
  .offer-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr)); gap: 1.2rem; max-width: 56rem; margin-top: 1.6rem; }
  article { border: 1px solid var(--hair); border-radius: 10px; padding: 1.3rem 1.4rem; }
  h3 { margin: 0 0 0.6rem; font-size: 1rem; }
  p { margin: 0 0 0.6rem; }
  .amount { font-size: 1.5rem; font-weight: 600; }
  .small { color: var(--fg-2); font-size: 0.9rem; }
  ul { list-style: none; margin: 0 0 0.9rem; padding: 0; }
  li { display: flex; justify-content: space-between; gap: 1rem; padding: 0.5rem 0; border-bottom: 1px solid var(--hair); }
</style>
