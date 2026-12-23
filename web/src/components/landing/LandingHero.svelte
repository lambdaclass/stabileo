<script lang="ts">
  import { tPublic as t } from '../../lib/i18n/store.svelte';
  import { tools } from '../../lib/features';
  import OpenEditorButton from './OpenEditorButton.svelte';
  import PublicLink from './PublicLink.svelte';
  import Eyebrow from './Eyebrow.svelte';
  import HeroFigures from './HeroFigures.svelte';
  import CommunityCount from './community/CommunityCount.svelte';
  import { headingSentences } from './hero-heading';
  import ConsumerLinks from '../legal/ConsumerLinks.svelte';
  import { accounts } from '../../lib/features';

  type Props = { prefersReducedMotion?: boolean };
  let { prefersReducedMotion = false }: Props = $props();

  const sentences = $derived(headingSentences(t('landing.heroH')));
</script>

<section class="sec sec--ink hero" data-section="hero" id="top" aria-labelledby="hero-title">
  {#if __PUBLIC_FEATURES__.accounts && accounts()}
    <div class="wrap hero-consumer"><ConsumerLinks variant="top" /></div>
  {/if}
  <div class="wrap hero-grid">
    <div class="hero-heading">
      <Eyebrow n="01" label={t('landing.ebHero')} />
      <h1 id="hero-title">{#each sentences as sentence}<span class="hero-sentence">{sentence}</span>{/each}</h1>
    </div>

    <div class="hero-figure">
      <HeroFigures {prefersReducedMotion} />
    </div>

    <div class="hero-copy">
      <p class="lead">{t('landing.heroP')}</p>

      <div class="hero-ctas">
        <OpenEditorButton class="btn btn-primary btn-lg">{t('landing.heroCtaPrimary')}</OpenEditorButton>
        <PublicLink to={tools() ? '/tools' : '/examples'} class="btn btn-ghost btn-lg">{t(tools() ? 'landing.navTools' : 'landing.navExamples')} →</PublicLink>
      </div>

      <!--
        The blog, on the first screen but deliberately at a third level: a mono
        link on its own line, not a third button. The hero's job is to get
        someone into the editor, and two buttons plus a link reads as one
        decision with a footnote, where three buttons would read as three
        equal choices.
      -->
      <PublicLink to="/blog" class="link-arrow hero-blog">{t('landing.heroBlogLink')}</PublicLink>

      {#if __PUBLIC_FEATURES__.accounts}<CommunityCount />{/if}

      <!--
        The three modes, named in the first screen.
        The hero used to lead on live re-solving, which is a real
        differentiator but answers "how does it feel?" before the visitor knows
        what the product is or which parts of it exist. Re-solving now appears
        as its own section further down; positioning belongs here.
      -->
      <!--
        The three mode cards used to sit here. The model table is the next
        thing on the page and says the same in more detail — who each mode is
        for and what it costs — so repeating it in the hero was the deck
        arguing with itself before it had started.
      -->

      <dl class="hero-meta">
        <div><dt>{t('landing.heroMetaA')}</dt></div>
        <div><dt>{t('landing.heroMetaB')}</dt></div>
        <div><dt>{t('landing.heroMetaC')}</dt></div>
      </dl>
    </div>

  </div>
</section>
