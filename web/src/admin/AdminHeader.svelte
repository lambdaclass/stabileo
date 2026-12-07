<script lang="ts">
  import { adminAuth } from './admin-auth.svelte';
  import { adminUsers } from './admin-users.svelte';
  import { adminSettings } from './admin-settings.svelte';
  import { adminAllowlist } from './admin-allowlist.svelte';
  import { adminMetrics, adminProjects, adminFeedback, adminAudit } from './admin-insights.svelte';
  import { acquisition, marketingSettings } from './admin-marketing.svelte';
  import { adminMap } from './admin-map.svelte';
  import { adminInstitutions } from './admin-institutions.svelte';
  import { adminAutoresearch } from './admin-autoresearch.svelte';
  import { adminRoute, PAGE_PATHS, type AdminPage } from './admin-route.svelte';
  import { adminApi } from '../lib/api/admin';
  import { t, tp } from '../lib/i18n';
  import { NAV_GROUPS } from './nav';

  let unread = $state(0);

  async function countUnread() {
    try {
      const page = await adminAuth.call(() => adminApi.listFeedback({ status: 'new', limit: 1 }));
      unread = page.meta.total;
    } catch {
      unread = 0;
    }
  }

  $effect(() => {
    void adminRoute.page;
    void countUnread();
  });

  function go(e: MouseEvent, page: AdminPage) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    adminRoute.navigate(page);
  }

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
      marketingSettings.reset();
      adminMap.reset();
      adminInstitutions.resetAll();
      adminAutoresearch.reset();
    } finally {
      busy = false;
    }
  }
</script>

<header class="adm-header">
  <div class="adm-header-inner">
    <div class="adm-brand-row">
      <span class="adm-mark" aria-hidden="true"></span>
      <span class="adm-brand">{t('admin.brand')}</span>
      <span class="adm-tag">{t('admin.brandTag')}</span>
    </div>
    <nav class="adm-nav" aria-label={t('admin.nav.label')}>
      {#each NAV_GROUPS as group (group.key)}
        <div class="adm-nav-group" role="group" aria-label={t(`admin.nav.group.${group.key}`)} data-testid={`admin-nav-group-${group.key}`}>
          {#each group.pages as page (page)}
            <a
              href={PAGE_PATHS[page]}
              class="adm-nav-link"
              class:on={adminRoute.page === page}
              aria-current={adminRoute.page === page ? 'page' : undefined}
              onclick={(e) => go(e, page)}
              data-testid={`admin-nav-${page}`}
            >{t(`admin.nav.${page}`)}{#if page === 'feedback' && unread > 0}<span class="adm-nav-count" aria-label={tp('admin.nav.unread', { count: unread })} data-testid="admin-nav-unread">{unread}</span>{/if}</a>
          {/each}
        </div>
      {/each}
    </nav>
    <div class="adm-who">
      <span class="adm-who-label">{t('admin.signedInAs')}</span>
      <span class="adm-who-email" data-testid="admin-email">{adminAuth.account?.email}</span>
      <button type="button" class="adm-signout" onclick={signOut} disabled={busy} data-testid="admin-signout">
        {t('admin.signOut')}
      </button>
    </div>
  </div>
</header>

<style>
  .adm-header {
    position: sticky;
    top: 0;
    z-index: 10;
    background: var(--st-surface);
    border-bottom: 1px solid var(--st-hair);
  }

  .adm-header-inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    max-width: 1200px;
    margin: 0 auto;
    padding: 10px 16px;
  }

  .adm-brand-row { display: flex; align-items: center; gap: 8px; }

  .adm-mark {
    width: 0;
    height: 0;
    border-left: 7px solid transparent;
    border-right: 7px solid transparent;
    border-bottom: 12px solid var(--st-accent);
  }

  .adm-brand { font-family: var(--st-display); font-weight: 700; font-size: 0.95rem; color: var(--st-text); }

  .adm-tag {
    padding: 1px 6px;
    border: 1px solid var(--st-hair-strong);
    border-radius: 999px;
    font-size: 0.6rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--st-text-2);
  }

  .adm-nav { display: flex; align-items: center; gap: 2px; flex: 1; min-width: 0; overflow-x: auto; }
  .adm-nav-group { display: flex; align-items: center; gap: 2px; }
  .adm-nav-group + .adm-nav-group { margin-left: 6px; padding-left: 8px; border-left: 1px solid var(--st-hair-strong); }
  .adm-nav-group:last-child { margin-left: auto; }

  .adm-nav-count {
    display: inline-block;
    min-width: 1.4em;
    margin-left: 5px;
    padding: 0 5px;
    border-radius: 999px;
    background: var(--st-accent-fill);
    color: var(--st-text-on-accent);
    font-size: 0.62rem;
    font-weight: 700;
    line-height: 1.5;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }

  .adm-nav-link {
    padding: 5px 8px;
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    font-size: 0.78rem;
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
  }

  .adm-nav-link:hover { background: var(--st-surface-3); color: var(--st-text); }
  .adm-nav-link.on { color: var(--st-text); box-shadow: inset 0 -2px 0 var(--st-accent); }

  .adm-who { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 0.78rem; }
  .adm-who-label { color: var(--st-text-2); }

  .adm-who-email {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--st-text);
    font-weight: 500;
  }

  .adm-signout {
    flex-shrink: 0;
    padding: 5px 10px;
    background: transparent;
    border: 1px solid var(--st-hair-strong);
    border-radius: 999px;
    color: var(--st-text-2);
    font-size: 0.74rem;
    cursor: pointer;
  }

  .adm-signout:hover:not(:disabled) { background: var(--st-surface-3); color: var(--st-text); }
  .adm-signout:disabled { opacity: 0.5; cursor: default; }

  @media (max-width: 600px) {
    .adm-who-label { display: none; }
    .adm-who-email { display: none; }
  }
</style>
