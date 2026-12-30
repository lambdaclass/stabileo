<script lang="ts">
  import { adminRoute, PAGE_PATHS, type AdminPage } from './admin-route.svelte';
  import { NAV_GROUPS } from './nav';
  import { overviewCopy } from './overview-copy';
  import { i18n, t, tp } from '../lib/i18n';
  import type { AiProviderAlert } from '../lib/api/admin';
  import { providerCopy } from './provider-copy';

  let {
    collapsed = $bindable(false),
    mobileOpen = $bindable(false),
    unreadFeedback = 0,
    autoresearchRunning = 0,
    autoresearchQueued = 0,
    providerAlerts = [],
  }: {
    collapsed?: boolean;
    mobileOpen?: boolean;
    unreadFeedback?: number;
    autoresearchRunning?: number;
    autoresearchQueued?: number;
    providerAlerts?: AiProviderAlert[];
  } = $props();

  const copy = $derived(overviewCopy(i18n.locale));
  const alertsLabel = $derived(`${providerCopy(i18n.locale).alerts}: ${providerAlerts.length}`);
  const arTotal = $derived(autoresearchRunning + autoresearchQueued);

  function go(e: MouseEvent, page: AdminPage) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    adminRoute.navigate(page);
    mobileOpen = false;
  }

  const ICON_PATHS: Record<AdminPage, string> = {
    overview: 'M3 3h6v6H3V3zm8 0h6v4h-6V3zM3 11h6v6H3v-6zm8-2h6v8h-6V9z',
    users: 'M10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm-6 7c0-3 2.7-5 6-5s6 2 6 5',
    institutions: 'M3 17h14M4 17V7l6-4 6 4v10M8 10h4M8 13h4',
    map: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM3.5 10h13M10 3c2 2.2 2 11.8 0 14M10 3c-2 2.2-2 11.8 0 14',
    metrics: 'M4 16V9m4 7V5m4 11v-5m4 5V7',
    projects: 'M3 5h5l2 2h7v9H3V5z',
    feedback: 'M4 4h12v9H8l-4 3V4z',
    autoresearch: 'M10 3l5.5 3.2v6.4L10 15.8l-5.5-3.2V6.2L10 3zm0 4v5m-2.5-2.5h5',
    ads: 'M4 11V8l10-4v11L4 11zm3 1.2V16h2v-3.2',
    provider: 'M3 14a7 7 0 1 1 14 0M10 14l3.5-4.5M3 14h1.5M15.5 14H17',
    settings: 'M10 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4',
    allowlist: 'M10 3l6 2.5V10c0 3.7-2.6 6.2-6 7.5-3.4-1.3-6-3.8-6-7.5V5.5L10 3zm-2 7.2l1.6 1.6L13 8.4',
    audit: 'M5 4h10v12H5V4zm2.5 3.5h5M7.5 10h5M7.5 12.5h3.5',
  };
</script>

{#if mobileOpen}
  <div class="sb-backdrop" role="presentation" onclick={() => (mobileOpen = false)}></div>
{/if}

<aside
  class="sb"
  class:is-collapsed={collapsed}
  class:is-mobile-open={mobileOpen}
  aria-label={t('admin.nav.label')}
  data-testid="admin-sidebar"
>
  <div class="sb-head">
    <a
      href={PAGE_PATHS.overview}
      class="sb-brand"
      onclick={(e) => go(e, 'overview')}
      title={t('admin.brand')}
    >
      <span class="sb-mark" aria-hidden="true"></span>
      {#if !collapsed}
        <span class="sb-brand-text">
          <span class="sb-brand-name">{t('admin.brand')}</span>
          <span class="sb-brand-tag">{t('admin.brandTag')}</span>
        </span>
      {/if}
    </a>
    <button
      type="button"
      class="sb-collapse-btn"
      onclick={() => (collapsed = !collapsed)}
      aria-label={collapsed ? copy.expandSidebar : copy.collapseSidebar}
      title={collapsed ? copy.expandSidebar : copy.collapseSidebar}
      data-testid="admin-sidebar-toggle"
    >
      <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
        {#if collapsed}
          <path d="M7.5 5l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        {:else}
          <path d="M12.5 5l-5 5 5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        {/if}
      </svg>
    </button>
  </div>

  <nav class="sb-nav" aria-label={t('admin.nav.label')}>
    {#each NAV_GROUPS as group (group.key)}
      <div
        class="sb-group"
        role="group"
        aria-label={t(`admin.nav.group.${group.key}`)}
        data-testid={`admin-nav-group-${group.key}`}
      >
        {#if !collapsed}
          <span class="sb-group-label">{t(`admin.nav.group.${group.key}`)}</span>
        {/if}
        {#each group.pages as page (page)}
          {@const active = adminRoute.page === page}
          <a
            href={PAGE_PATHS[page]}
            class="sb-link"
            class:on={active}
            aria-current={active ? 'page' : undefined}
            title={collapsed ? t(`admin.nav.${page}`) : undefined}
            onclick={(e) => go(e, page)}
            data-testid={`admin-nav-${page}`}
          >
            <svg class="sb-ico" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
              <path d={ICON_PATHS[page]} fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            {#if !collapsed}
              <span class="sb-link-label">{t(`admin.nav.${page}`)}</span>
            {/if}
            {#if page === 'feedback' && unreadFeedback > 0}
              <span
                class="sb-badge"
                aria-label={tp('admin.nav.unread', { count: unreadFeedback })}
                data-testid="admin-nav-unread"
              >{unreadFeedback}</span>
            {:else if page === 'autoresearch' && arTotal > 0}
              <span
                class="sb-badge is-live"
                class:is-running={autoresearchRunning > 0}
                data-testid="admin-nav-autoresearch-count"
              >
                {#if autoresearchRunning > 0}<span class="sb-dot" aria-hidden="true"></span>{/if}
                {arTotal}
              </span>
            {:else if page === 'provider' && providerAlerts.length > 0}
              <span
                class="sb-badge"
                class:is-critical={providerAlerts.some((a) => a.severity === 'critical')}
                aria-label={alertsLabel}
                title={alertsLabel}
                data-testid="admin-nav-provider-alerts"
              >{providerAlerts.length}</span>
            {/if}
          </a>
        {/each}
      </div>
    {/each}
  </nav>
</aside>

<style>
  .sb-backdrop {
    display: none;
  }
  .sb {
    position: sticky;
    top: 0;
    height: 100vh;
    width: 236px;
    flex: none;
    background: var(--st-surface);
    border-right: 1px solid var(--st-hair);
    display: flex;
    flex-direction: column;
    z-index: 30;
    transition: width 140ms ease;
  }
  .sb.is-collapsed { width: 64px; }
  .sb-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 12px 10px;
    border-bottom: 1px solid var(--st-hair);
    min-height: 54px;
  }
  .sb.is-collapsed .sb-head { justify-content: center; flex-direction: column; gap: 6px; padding: 10px 8px; }
  .sb-brand {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    text-decoration: none;
    color: var(--st-text);
    min-width: 0;
  }
  .sb-mark {
    width: 0;
    height: 0;
    flex: none;
    border-left: 8px solid transparent;
    border-right: 8px solid transparent;
    border-bottom: 14px solid var(--st-accent);
  }
  .sb-brand-text {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .sb-brand-name {
    font-family: var(--st-display);
    font-weight: 700;
    font-size: 0.96rem;
    letter-spacing: -0.01em;
    color: var(--st-text);
  }
  .sb-brand-tag {
    padding: 1px 6px;
    border: 1px solid var(--st-hair-strong);
    border-radius: 4px;
    font-size: 0.68rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--st-text-2);
  }
  .sb-collapse-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    background: var(--st-surface-2);
    color: var(--st-text-2);
    cursor: pointer;
    flex: none;
  }
  .sb-collapse-btn:hover { color: var(--st-text); border-color: var(--st-hair-strong); }

  .sb-nav {
    flex: 1;
    overflow-y: auto;
    padding: 10px 8px 18px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .sb-group {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .sb-group-label {
    padding: 0 10px 4px;
    font-size: 0.68rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    color: var(--st-text-2);
  }
  .sb-link {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    text-decoration: none;
    font-size: 0.84rem;
    font-weight: 500;
    transition: background-color 120ms ease, color 120ms ease;
  }
  .sb.is-collapsed .sb-link { justify-content: center; padding: 9px 6px; }
  .sb-link:hover { background: var(--st-surface-2); color: var(--st-text); }
  .sb-link.on {
    background: color-mix(in srgb, var(--st-accent) 12%, var(--st-surface-2));
    color: var(--st-text);
    font-weight: 600;
  }
  .sb-link.on::before {
    content: '';
    position: absolute;
    left: 0;
    top: 6px;
    bottom: 6px;
    width: 3px;
    border-radius: 0 3px 3px 0;
    background: var(--st-accent);
  }
  .sb-ico { flex: none; opacity: 0.85; }
  .sb-link.on .sb-ico { color: var(--st-accent); opacity: 1; }
  .sb-link-label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sb-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 1px 6px;
    border-radius: 999px;
    background: var(--st-accent);
    color: var(--st-on-accent, #ffffff);
    font-size: 0.7rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    line-height: 1.3;
  }
  .sb-badge.is-live {
    background: color-mix(in srgb, var(--st-info) 20%, var(--st-surface-2));
    color: var(--st-text);
    border: 1px solid color-mix(in srgb, var(--st-info) 50%, transparent);
  }
  .sb-badge.is-running {
    background: color-mix(in srgb, var(--st-ok) 18%, var(--st-surface-2));
    border-color: color-mix(in srgb, var(--st-ok) 55%, transparent);
    color: var(--st-ok);
  }
  .sb-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--st-ok);
  }
  .sb.is-collapsed .sb-badge {
    position: absolute;
    top: 3px;
    right: 3px;
    padding: 0 4px;
    font-size: 0.62rem;
  }

  @media (max-width: 960px) {
    .sb-backdrop {
      display: block;
      position: fixed;
      inset: 0;
      z-index: 40;
      background: rgba(0, 0, 0, 0.5);
    }
    .sb {
      position: fixed;
      left: 0;
      top: 0;
      bottom: 0;
      width: 256px;
      z-index: 50;
      transform: translateX(-100%);
      transition: transform 160ms ease;
    }
    .sb.is-collapsed { width: 256px; }
    .sb.is-mobile-open { transform: translateX(0); }
    .sb-collapse-btn { display: none; }
  }
  @media (prefers-reduced-motion: reduce) {
    .sb, .sb-link { transition: none; }
  }
</style>
