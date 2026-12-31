<script lang="ts">
  import { publicI18n, tPublic as t } from '../../lib/i18n/store.svelte';
  import { offerCopy } from '../../lib/offer/i18n';
  import { OFFER } from '../../lib/offer/offer';
  import { OFFER_PUBLISHED } from '../../lib/offer/published';
  import Eyebrow from './Eyebrow.svelte';

  const copy = $derived(offerCopy[publicI18n.locale] ?? offerCopy.en);

  const FREE = { k: 'priceFree', tone: 'free' } as const;

  /*
   * Footnote markers live in the markup, not in the strings.
   *
   * A translator moving an asterisk, or dropping one, would silently point a
   * cell at the wrong note — and the page would still look right in the one
   * language the reader who noticed does not speak.
   */
  const mark = (n: number) => '*'.repeat(n);
  const rows = [
    { mod: 'modBasic',     firms: FREE, unis: FREE },
    { mod: 'modProCalc',   firms: FREE, unis: FREE },
    { mod: 'modProDesign', firms: { k: 'priceFreeTesters', tone: 'free', note: 1 }, unis: FREE },
    { mod: 'modAi', firms: { k: 'pricePaid', tone: 'paid', note: 2 },
      unis: { k: 'pricePaid', tone: 'paid', note: 2 } },
    { mod: 'modEdu',       firms: null, unis: FREE },
  ];
</script>

<main class="sec sec--ink pricing" data-section="pricing" id="pricing" aria-labelledby="pricing-title">
  <div class="wrap">
    <Eyebrow n="" label={t('landing.ebPricing')} />

    <h1 id="pricing-title" tabindex="-1" class="display">{t('landing.pricingH')}</h1>
    <p class="lead">{t('landing.pricingP')}</p>
    {#if OFFER_PUBLISHED}<p class="lead">{copy.intro}</p>{/if}

    <div class="model-table-wrap">
      <table class="model-table">
        <thead>
          <tr>
            <th scope="col"><span class="sr-only">{t('landing.navPricing')}</span></th>
            <th scope="col">{t('landing.colFirms')}</th>
            <th scope="col">{t('landing.colUnis')}</th>
          </tr>
        </thead>
        <tbody>
          {#each rows as r}
            <tr>
              <th scope="row">{t('landing.' + r.mod)}</th>
              {#each [r.firms, r.unis] as cell}
                {#if cell}
                  <td class="price is-{cell.tone}"
                    >{#if OFFER_PUBLISHED && cell.tone === 'paid'}<a href="#offer-title">{t('landing.' + cell.k)} · {OFFER.plan.name}</a>{:else}{t('landing.' + cell.k)}{/if}{#if cell.note}<sup class="fn">{mark(cell.note)}</sup>{/if}</td
                  >
                {:else}
                  <td class="price"><span aria-hidden="true">—</span><span class="sr-only">{copy.na}</span></td>
                {/if}
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    <p class="mode-note"><span class="fn">{mark(1)}</span> {t('landing.pricingFreeNowNote')}</p>
    <p class="mode-note"><span class="fn">{mark(2)}</span> {OFFER_PUBLISHED ? copy.aiNote : t('landing.pricingAiNote')}</p>
    {#if OFFER_PUBLISHED}<p class="jump"><a href="#offer-title" data-testid="see-offer">{copy.see} <span aria-hidden="true">↓</span></a></p>{/if}
  </div>
</main>

<style>
  a { color: var(--accent-text); text-decoration: underline; text-underline-offset: 0.25em; font-weight: 600; }
  td a { display: inline-block; padding: 0.35rem 0; }
  .jump { margin: 1rem 0 0; }
  .jump a { display: inline-flex; align-items: center; gap: 0.35rem; min-height: 44px; }
</style>
