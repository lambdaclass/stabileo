<script lang="ts">
  import { tPublic as t } from '../../lib/i18n/store.svelte';
  import Eyebrow from './Eyebrow.svelte';
  import PublicLink from './PublicLink.svelte';
  import { VERIFICATION_FIGURES as F } from './verification-figures';
  import { REPO_URL } from './landing-utils';

  const figures = $derived([
    { n: String(F.papersValidated + F.papersComparedToFigures), label: 'landing.showVfPapers', sub: t('landing.showVfPapersSub').replace('{a}', String(F.papersValidated)).replace('{b}', String(F.papersComparedToFigures)), to: '/research' },
    { n: String(F.ownPapers), label: 'landing.showVfOwn', sub: t('landing.showVfOwnSub'), to: '/research' },
    { n: String(F.advisories), label: 'landing.showVfAdv', sub: t('landing.showVfAdvSub').replace('{n}', String(F.advisoriesOpen)), to: '/blog/safety-advisories' },
    { n: 'AGPL-3.0', label: 'landing.showVfOpenL', sub: t('landing.showVfOpenSub'), href: REPO_URL },
  ]);

  /**
   * How the numbers are checked, and where the checks stop.
   *
   * Short on purpose: the claim and its limit in one paragraph, then the two
   * posts that carry the evidence and the advisories. The limit is in the
   * same paragraph as the claim, not behind a link, because a certificate
   * read as "the model is right" is exactly the misreading to prevent.
   */
</script>

<section class="sec sec--ink verification" data-section="verification" id="verification" aria-labelledby="verification-title">
  <div class="wrap">
    <Eyebrow n="05" label={t('landing.ebVerif')} />
    <h2 id="verification-title" class="display">{t('landing.verifH')}</h2>
    <p class="lead">{t('landing.verifP')}</p>
    <ul class="vf-row">
      {#each figures as f (f.label)}
        <li class="vf">
          <span class="vf-n">{f.n}</span>
          <span class="vf-label">{t(f.label)}</span>
          <span class="vf-sub">{f.sub}</span>
          {#if f.to}<PublicLink to={f.to} class="vf-link" aria-label={t(f.label)}><span aria-hidden="true">↗</span></PublicLink>{:else}<a class="vf-link" href={f.href} target="_blank" rel="noopener noreferrer" aria-label={t(f.label)}><span aria-hidden="true">↗</span></a>{/if}
        </li>
      {/each}
    </ul>
    <p class="verification-links">
      <PublicLink to="/blog/how-stabileo-checks-its-results" class="link-arrow">{t('landing.verifHow')}</PublicLink>
      <PublicLink to="/blog/safety-advisories" class="link-arrow">{t('landing.verifAdvisories')}</PublicLink>
      <PublicLink to="/reliability" class="link-arrow">{t('landing.footReliability')}</PublicLink>
      <PublicLink to="/research" class="link-arrow">{t('landing.navResearch')}</PublicLink>
      <PublicLink to="/paper" class="link-arrow">{t('landing.navPaper')}{' · JAIE 2026'}</PublicLink>
      <PublicLink to="/autoresearch" class="link-arrow">{t('landing.navAutoresearch')}</PublicLink>
    </p>
  </div>
</section>

<style>
  .vf-row {
    list-style: none;
    padding: 0;
    margin: 2.25rem 0 0;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    border: 1px solid var(--hair);
    border-radius: 8px;
    overflow: hidden;
  }
  .vf {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 1.3rem 1.4rem 1.4rem;
    background: var(--card);
  }
  .vf + .vf {
    border-left: 1px solid var(--hair);
  }
  .vf-n {
    font-family: var(--lp-display);
    font-size: clamp(2rem, 3.6vw, 2.8rem);
    font-weight: 700;
    letter-spacing: -0.03em;
    line-height: 1.05;
    color: var(--fg);
  }
  .vf-label {
    font-weight: 600;
    color: var(--fg);
  }
  .vf-sub {
    font-size: 0.85rem;
    line-height: 1.45;
    color: var(--fg-2);
  }
  .vf :global(.vf-link) {
    position: absolute;
    top: 0.6rem;
    right: 0.6rem;
    min-width: 44px;
    min-height: 44px;
    display: grid;
    place-items: center;
    color: var(--fg-2);
    text-decoration: none;
  }
  @media (max-width: 900px) {
    .vf-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .vf:nth-child(3) { border-left: 0; }
    .vf:nth-child(n + 3) { border-top: 1px solid var(--hair); }
  }
  @media (max-width: 520px) {
    .vf-row { grid-template-columns: 1fr; }
    .vf + .vf { border-left: 0; border-top: 1px solid var(--hair); }
  }
  .verification-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem 2rem;
    margin-top: 1.5rem;
  }
  .verification-links :global(a) {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
  }
</style>
