<script lang="ts" module>
  import { registerFeatureDictionaries } from '../../lib/i18n/store.svelte';
  import { OFFERED_LOCALES } from '../../lib/i18n/offered';
  import { aiTranslations } from './ai-translations';

  registerFeatureDictionaries(Object.fromEntries(OFFERED_LOCALES.map((l) => [l, aiTranslations[l]])));
</script>

<script lang="ts">
  import { tPublic as t } from '../../lib/i18n/store.svelte';
  import Eyebrow from './Eyebrow.svelte';
  import LoopVideo from './LoopVideo.svelte';
  import PublicLink from './PublicLink.svelte';
  import LandingAiCase from './LandingAiCase.svelte';

  const points = ['aiPt1', 'aiPt5', 'aiPt2', 'aiPt3', 'aiPt4'];
</script>

<section class="sec sec--paper ai" data-section="ai" id="ai" aria-labelledby="ai-title">
  <div class="wrap">
    <Eyebrow n="04" label={t('landingAi.ebAi')} />

    <div class="mode-split">
      <div class="mode-split-text">
        <div class="mode-head">
          <h2 id="ai-title" class="display">{t('landingAi.aiH')}</h2>
          <span class="badge badge-dev">{t('landingAi.badgeDevPaid')}</span>
        </div>
        <p class="lead">{t('landingAi.aiP')}</p>
        <ul class="tick-list">
          {#each points as key}<li>{t('landingAi.' + key)}</li>{/each}
        </ul>
        <p class="mode-note">{t('landingAi.aiStatus')}</p>
        <p class="ai-paper-link"><PublicLink to="/paper" class="link-arrow">{t('landingAi.aiPaper')}</PublicLink></p>
      </div>

      <figure class="mode-split-shot">
        <LoopVideo src="/videos/ai-from-dxf.mp4" poster="/screenshots/ai-from-dxf-1600.webp" w={864} h={1080} label={t('landingAi.shotAiAlt')} />
        <figcaption>{t('landingAi.shotAiTitle')}</figcaption>
      </figure>
    </div>

    <LandingAiCase />
  </div>
</section>

<style>
  .ai-paper-link {
    margin-top: 1rem;
  }
  .ai-paper-link :global(a) {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
  }
</style>
