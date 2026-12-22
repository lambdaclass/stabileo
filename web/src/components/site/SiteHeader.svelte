<script lang="ts">
  import type { Snippet } from 'svelte';
  import { tPublic as t, publicI18n, PUBLIC_LOCALES } from '../../lib/i18n/store.svelte';
  import LocaleSelect from '../LocaleSelect.svelte';
  import { LOCALE_NAMES } from '../../lib/i18n/offered';
  import { REPO_URL, scrollToId, fetchGithubStars, switchPublicLocale, goPublic } from '../landing/landing-utils';
  import { publicHref } from '../../lib/i18n/public-routes';
  import { SITE_NAV, currentNav } from './site-nav';
  import './public-base.css';
  import './site-header.css';

  let { path = '/', actions }: { path?: string; actions?: Snippet } = $props();
  const current = $derived(currentNav(path));
  import BrandMark from '../landing/BrandMark.svelte';
  import PublicLink from '../landing/PublicLink.svelte';
  import OpenEditorButton from '../landing/OpenEditorButton.svelte';
  import ThemeToggle from '../ThemeToggle.svelte';
  import ConsumerLinks from '../legal/ConsumerLinks.svelte';
  import { accounts } from '../../lib/features';

  let stars = $state<number | null>(null);
  let open = $state(false);



  $effect(() => {
    if (__PUBLIC_FEATURES__.accounts && actions) return;
    fetchGithubStars().then((n) => { stars = n; });
  });

  function close() { open = false; }

  $effect(() => {
    window.addEventListener('stabileo-navigate', close);
    return () => window.removeEventListener('stabileo-navigate', close);
  });

  function fmtStars(n: number) {
    return n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n);
  }

  function plain(e: MouseEvent) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
    e.preventDefault();
    return true;
  }

  function go(id: string) {
    open = false;
    if (path === '/') {
      scrollToId(id);
      return;
    }
    goPublic(`/#${encodeURIComponent(id)}`);
  }
</script>

<svelte:window onpopstate={close} onkeydown={(e) => { if (e.key === 'Escape') open = false; }} />

<nav class="nav site-header" class:with-consumer={__PUBLIC_FEATURES__.accounts && accounts()} aria-label={t('landing.navPrimary')} data-current={current ?? ''}>
  <div class="nav-inner">
    <a class="nav-brand" href={publicHref('/', publicI18n.locale)} aria-label={path === '/' ? t('landing.navBackToTop') : undefined} onclick={(e) => { if (!plain(e)) return; if (path === '/') go('top'); else goPublic('/'); }}>
      <span class="nav-logo"><BrandMark /></span>
      <span class="nav-name">Stabileo</span>
    </a>

    {#if !__PUBLIC_FEATURES__.accounts || !actions}
    <div class="nav-links" id="nav-links" class:open>
      {#each SITE_NAV as item (item.id)}
        {#if item.kind === 'section'}
          {@const here = path === '/' && item.id === 'basic'}
          <a class="nav-link" class:current={here} aria-current={here ? 'page' : undefined} data-nav={item.id} href="{publicHref('/', publicI18n.locale)}#{item.id}" onclick={(e) => { if (plain(e)) go(item.id); }}>{t(item.key)}</a>
        {:else}
          <PublicLink to={item.to} class="nav-link{current === item.id ? ' current' : ''}" data-nav={item.id} aria-current={current === item.id ? 'page' : undefined}>{t(item.key)}</PublicLink>
        {/if}
      {/each}
      <OpenEditorButton class="btn btn-primary nav-menu-cta">{t('landing.navOpenEditor')}</OpenEditorButton>
    </div>
    {/if}

    <div class="nav-actions" style:margin-left={__PUBLIC_FEATURES__.accounts && actions ? 'auto' : null}>
      <ThemeToggle class="nav-theme" toLight={t('landing.themeToLight')} toDark={t('landing.themeToDark')} />
      {#if !__PUBLIC_FEATURES__.accounts || !actions}
      <a class="nav-gh" href={REPO_URL} target="_blank" rel="noreferrer" aria-label={t('landing.navGithubRepo')}>
        <svg viewBox="0 0 24 24" fill="currentColor" width="13" height="13" aria-hidden="true" focusable="false">
          <path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7 0-.7 0-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17 4.7 18 5 18 5c.6 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3z"/>
        </svg>
        <span>{stars != null ? fmtStars(stars) : 'GitHub'}</span>
      </a>
      {/if}

      <!--
        A drawn list rather than a native `<select>`: the platform decides
        where a native popup lands, and on macOS it floats beside the control
        instead of belonging to it. See `LocaleSelect.svelte`.
      -->
      <LocaleSelect
        value={publicI18n.locale}
        options={PUBLIC_LOCALES}
        label={(c) => LOCALE_NAMES[c as (typeof PUBLIC_LOCALES)[number]]}
        short={(c) => c}
        onChange={(c) => switchPublicLocale(c as (typeof PUBLIC_LOCALES)[number])}
        ariaLabel={t('landing.navLanguage')}
        testid="nav-lang"
      />

      {#if __PUBLIC_FEATURES__.accounts && actions}
        {@render actions()}
      {:else}
      <OpenEditorButton class="btn btn-primary btn-sm">{t('landing.navOpenEditor')}</OpenEditorButton>

      <button
        class="nav-toggle"
        aria-expanded={open}
        aria-controls="nav-links"
        aria-label={t('landing.navMenuOpen')}
        onclick={() => (open = !open)}
      >
        <span aria-hidden="true"></span>
        <span aria-hidden="true"></span>
      </button>
      {/if}
    </div>
  </div>
  {#if __PUBLIC_FEATURES__.accounts && accounts()}
    <div class="consumer-row"><ConsumerLinks /></div>
  {/if}
</nav>
