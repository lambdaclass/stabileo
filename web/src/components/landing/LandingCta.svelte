<script lang="ts">
  import { tPublic as t } from '../../lib/i18n/store.svelte';
  import OpenEditorButton from './OpenEditorButton.svelte';
  import PublicLink from './PublicLink.svelte';
</script>

<section class="sec sec--paper cta" data-section="cta" aria-labelledby="cta-title">
  <div class="wrap cta-wrap">
    <span class="cta-rule" aria-hidden="true"></span>
    <h2 id="cta-title" class="display">{t('landing.ctaH')} <em>{t('landing.ctaH2')}</em></h2>
    <p class="lead">{t('landing.ctaP')}</p>
    <div class="cta-actions">
      <OpenEditorButton class="btn btn-primary btn-lg">{t('landing.heroCtaPrimary')}</OpenEditorButton>
      <PublicLink to="/examples" class="btn btn-ghost btn-lg">{t('landing.exAll')} →</PublicLink>
    </div>
  </div>
</section>

<style>
  .cta { border-top: 1px solid var(--hair); }
  .cta-wrap { display: flex; flex-direction: column; align-items: center; text-align: center; }
  .cta-rule { width: 56px; height: 2px; background: var(--lp-accent); margin-bottom: 1.75rem; }
  .cta h2 { margin: 0 auto 1rem; font-size: clamp(2.4rem, 5.6vw, 4.6rem); max-width: 16ch; }
  .cta .lead { margin: 0 auto 2rem; text-align: center; }
  .cta-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.75rem; }
</style>
