<script lang="ts">
  import { adminAuth } from './admin-auth.svelte';
  import { adminUsers } from './admin-users.svelte';
  import { adminSettings } from './admin-settings.svelte';
  import { adminAllowlist } from './admin-allowlist.svelte';
  import { adminMetrics, adminProjects, adminFeedback, adminAudit } from './admin-insights.svelte';
  import { acquisition, adAccounts, lifecycle, marketingSettings } from './admin-marketing.svelte';
  import { panelDefinition } from './active-definition.svelte';
  import { activeHistory, activeNow } from './overview-active.svelte';
  import { adminMap } from './admin-map.svelte';
  import { adminInstitutions } from './admin-institutions.svelte';
  import { adminAutoresearch } from './admin-autoresearch.svelte';
  import { adminRoute } from './admin-route.svelte';
  import { adminTheme } from './admin-theme.svelte';
  import { adminToast } from './admin-toast.svelte';
  import { overviewCopy } from './overview-copy';
  import { i18n, setLocale, t } from '../lib/i18n';

  let {
    onOpenMenu = () => {},
    onOpenPalette = () => {},
  }: {
    onOpenMenu?: () => void;
    onOpenPalette?: () => void;
  } = $props();

  const copy = $derived(overviewCopy(i18n.locale));
  const LOCALES = ['en', 'es', 'pt'] as const;

  let busy = $state(false);

  async function signOut() {
    if (busy) return;
    busy = true;
    try {
      await adminAuth.logout();
      adminUsers.reset();
      adminSettings.reset();
      adminAllowlist.reset();
      adminMetrics.reset();
      adminProjects.reset();
      adminFeedback.reset();
      adminAudit.reset();
      acquisition.reset();
      adAccounts.reset();
      lifecycle.reset();
      panelDefinition.reset();
      activeNow.reset();
      activeHistory.reset();
      marketingSettings.reset();
      adminMap.reset();
      adminInstitutions.resetAll();
      adminAutoresearch.reset();
      adminToast.clear();
    } finally {
      busy = false;
    }
  }
</script>

<header class="adm-header">
  <div class="adm-header-inner">
    <div class="adm-left">
      <button
        type="button"
        class="adm-menu-btn"
        onclick={onOpenMenu}
        aria-label={copy.openMenu}
        data-testid="admin-mobile-menu"
      >
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
      </button>
      <span class="adm-crumb" data-testid="admin-page-crumb">{t(`admin.nav.${adminRoute.page}`)}</span>
    </div>

    <div class="adm-right">
      <button
        type="button"
        class="adm-search-trigger"
        onclick={onOpenPalette}
        data-testid="admin-command-trigger"
      >
        <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
          <circle cx="9" cy="9" r="6" fill="none" stroke="currentColor" stroke-width="1.6" />
          <path d="M13.5 13.5L17.5 17.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
        <span class="adm-search-text">{copy.searchHint}</span>
        <kbd class="adm-kbd">⌘K</kbd>
      </button>

      <select
        class="adm-locale"
        value={i18n.locale.split('-')[0] ?? 'en'}
        onchange={(e) => setLocale((e.currentTarget.value as 'en' | 'es' | 'pt'))}
        aria-label="Language"
        data-testid="admin-locale-select"
      >
        {#each LOCALES as loc (loc)}
          <option value={loc}>{loc.toUpperCase()}</option>
        {/each}
      </select>

      <button
        type="button"
        class="adm-icon-btn"
        onclick={() => adminTheme.toggle()}
        aria-label={adminTheme.current === 'dark' ? copy.themeToLight : copy.themeToDark}
        title={adminTheme.current === 'dark' ? copy.themeToLight : copy.themeToDark}
        data-testid="admin-theme-toggle"
      >
        {#if adminTheme.current === 'dark'}
          <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
            <circle cx="10" cy="10" r="3.6" fill="none" stroke="currentColor" stroke-width="1.5" />
            <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
          </svg>
        {:else}
          <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
            <path d="M15.5 12.2A6.2 6.2 0 0 1 7.8 4.5a6.2 6.2 0 1 0 7.7 7.7z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
          </svg>
        {/if}
      </button>

      <div class="adm-who">
        <span class="adm-who-email" data-testid="admin-email">{adminAuth.account?.email}</span>
        <button type="button" class="adm-signout" onclick={signOut} disabled={busy} data-testid="admin-signout">
          {t('admin.signOut')}
        </button>
      </div>
    </div>
  </div>
</header>

<style>
  .adm-header {
    position: sticky;
    top: 0;
    z-index: 20;
    background: var(--st-surface);
    border-bottom: 1px solid var(--st-hair);
    min-height: 54px;
    display: flex;
    align-items: center;
  }
  .adm-header-inner {
    width: 100%;
    max-width: 1360px;
    margin: 0 auto;
    padding: 8px 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .adm-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .adm-menu-btn {
    display: none;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    background: var(--st-surface-2);
    color: var(--st-text);
    cursor: pointer;
  }
  .adm-crumb {
    font-family: var(--st-display);
    font-size: 0.96rem;
    font-weight: 600;
    color: var(--st-text);
    white-space: nowrap;
  }
  .adm-right {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .adm-search-trigger {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 5px 10px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    font-size: 0.78rem;
    cursor: pointer;
  }
  .adm-search-trigger:hover { color: var(--st-text); border-color: var(--st-accent); }
  .adm-kbd {
    padding: 1px 5px;
    border: 1px solid var(--st-hair-strong);
    border-radius: 4px;
    font-family: var(--st-mono);
    font-size: 0.7rem;
    color: var(--st-text-2);
  }
  .adm-locale {
    padding: 5px 7px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font-size: 0.76rem;
    cursor: pointer;
  }
  .adm-icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    cursor: pointer;
  }
  .adm-icon-btn:hover { color: var(--st-text); background: var(--st-surface-3); }
  .adm-who {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-left: 6px;
    border-left: 1px solid var(--st-hair);
    font-size: 0.78rem;
    color: var(--st-text-2);
  }
  .adm-who-email {
    color: var(--st-text);
    font-weight: 500;
    max-width: 190px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .adm-signout {
    padding: 5px 10px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font-size: 0.76rem;
    cursor: pointer;
  }
  .adm-signout:hover:not(:disabled) { background: var(--st-surface-3); }
  .adm-signout:disabled { opacity: 0.55; cursor: default; }

  @media (max-width: 960px) {
    .adm-menu-btn { display: inline-flex; }
    .adm-header-inner { padding: 8px 12px; }
    .adm-who-email, .adm-search-text { display: none; }
  }
  @media (max-width: 560px) {
    .adm-kbd { display: none; }
  }
</style>
