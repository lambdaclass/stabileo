<script lang="ts">
  import { onMount } from 'svelte';
  import { publicI18n, tPublic as t } from '../../lib/i18n/store.svelte';
  import { OFFER, offerPrice } from '../../lib/offer/offer';
  import { offerCopy } from '../../lib/offer/i18n';
  import { offerOnSale } from '../../lib/offer/on-sale';
  import PublicLink from './PublicLink.svelte';

  const copy = $derived(offerCopy[publicI18n.locale] ?? offerCopy.en);
  const count = (n: number) => n.toLocaleString(publicI18n.locale);
  const price = (amount: number) => offerPrice(amount, publicI18n.locale);
  let onSale = $state(false);

  onMount(async () => { onSale = await offerOnSale(); });
</script>

<section class="sec sec--ink offer" aria-labelledby="offer-title" data-testid="offer">
  <div class="wrap">
    <h2 id="offer-title" tabindex="-1" class="display">{copy.title}</h2>
    {#if !onSale}<p class="soon" data-testid="offer-soon">{copy.soon}</p>{/if}
    <div class="offer-cards">
      <article class="plan">
        <h3>{OFFER.plan.name}</h3>
        <p>{copy.adds} {copy.free}</p>
        <p class="example">{copy.example}</p>
        <p class="amount" data-offer={OFFER.plan.key}>{copy.perMonth.replace('{price}', price(OFFER.plan.amount))}</p>
        <p class="included">{copy.credits.replace('{n}', count(OFFER.plan.credits))}</p>
        <p class="small">{copy.monthly}</p>
        <p class="small">{copy.renews}</p>
      </article>
      <article>
        <h3>{copy.packsTitle}</h3>
        <ul>
          {#each OFFER.packs as pack (pack.key)}
            <li data-offer={pack.key}><span>{copy.pack.replace('{n}', count(pack.credits))}</span><strong>{price(pack.amount)}</strong></li>
          {/each}
        </ul>
        <p class="small">{copy.packs}</p>
      </article>
    </div>
    {#if __PUBLIC_FEATURES__.billing && onSale}{#await import('../billing/BillingPricingLink.svelte') then { default: BillingPricingLink }}<BillingPricingLink />{/await}{/if}
    <p class="condition">{copy.usage}</p>
    <p class="condition">{copy.tax} {copy.seller}</p>
    <p class="condition">{copy.refund}</p>
    <nav aria-label={copy.conditions}>
      <PublicLink to="/refunds">{t('landing.footRefunds')}</PublicLink>
      <PublicLink to="/terms">{t('landing.footTerms')}</PublicLink>
      <PublicLink to="/privacy">{t('landing.footPrivacy')}</PublicLink>
      <a href="#pricing-title">{copy.back} <span aria-hidden="true">↑</span></a>
    </nav>
  </div>
</section>

<style>
  :global(.prices-site .sec.pricing) { padding: clamp(1.7rem, 4vw, 3.5rem) 0 1.5rem; }
  :global(.prices-site .sec.offer) { padding: 0 0 3rem; }
  :global(.prices-site .sec:not(.lp-footer) .wrap) { max-width: calc(56rem + 2 * var(--lp-gut)); }
  :global(.prices-site .sec .display) { max-width: 100%; margin: 0; scroll-margin-top: 1rem; font-size: clamp(2rem, 4vw, 3.1rem); }
  :global(.prices-site .sec .display:focus) { outline: none; }
  :global(.prices-site .sec .lead) { max-width: 46rem; margin: 0.8rem 0 0; }
  :global(.prices-site .sec .model-table .price) { white-space: normal; }
  :global(.prices-site .sec .mode-note) { max-width: 100%; }
  :global(.prices-site .sec.offer .display) { border-top: 1px solid var(--hair); padding-top: 1.75rem; font-size: clamp(1.65rem, 3.2vw, 2.2rem); }
  .soon { margin: 0.65rem 0; color: var(--fg-2); }
  .offer-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 21rem), 1fr)); gap: 1rem; margin: 1.1rem 0 1.35rem; }
  article { border: 1px solid var(--hair); border-radius: 10px; padding: 1.35rem; }
  .plan { border-top: 3px solid var(--lp-accent); padding-top: calc(1.35rem - 2px); }
  h3 { margin: 0 0 0.6rem; font-size: 1.1rem; }
  p { margin: 0 0 0.6rem; }
  .example { color: var(--fg-2); }
  .amount { margin: 0; font-size: 1.65rem; font-weight: 650; }
  .included { margin: 0 0 1rem; font-weight: 550; }
  .small, .condition { margin: 0.4rem 0; color: var(--fg-2); font-size: 0.96rem; line-height: 1.5; }
  .condition { margin: 0.6rem 0; max-width: 52rem; }
  ul { list-style: none; margin: 0 0 1rem; padding: 0; }
  li { display: flex; justify-content: space-between; gap: 0.5rem; padding: 0.52rem 0; border-bottom: 1px solid var(--hair); }
  nav { display: flex; flex-wrap: wrap; gap: 0 1.25rem; margin-top: 1rem; }
  nav :global(a) { display: inline-flex; align-items: center; gap: 0.35rem; min-height: 44px; color: var(--accent-text); text-decoration: underline; text-underline-offset: 0.22em; font-weight: 550; }
  @media (max-width: 440px) { article { padding: 1rem; } }
</style>
