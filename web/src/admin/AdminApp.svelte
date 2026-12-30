<script lang="ts">
  // First: every dictionary entry, before anything here renders (the store starts with the public
  // pages' entries only, and the admin keys are not among them).
  import '../lib/i18n/full-dictionaries';
  import { onMount } from 'svelte';
  import { adminAuth } from './admin-auth.svelte';
  import { i18n, t } from '../lib/i18n';
  import { adminApi } from '../lib/api/admin';
  import AdminLogin from './AdminLogin.svelte';
  import AdminHeader from './AdminHeader.svelte';
  import AdminSidebar from './AdminSidebar.svelte';
  import AdminToasts from './AdminToasts.svelte';
  import CommandPalette from './CommandPalette.svelte';
  import OverviewPage from './OverviewPage.svelte';
  import UsersPage from './UsersPage.svelte';
  import MapPage from './MapPage.svelte';
  import InstitutionsPage from './InstitutionsPage.svelte';
  import SettingsPage from './SettingsPage.svelte';
  import AllowlistPage from './AllowlistPage.svelte';
  import MetricsPage from './MetricsPage.svelte';
  import AdsPage from './AdsPage.svelte';
  import ProjectsPage from './ProjectsPage.svelte';
  import FeedbackPage from './FeedbackPage.svelte';
  import AutoresearchPage from './AutoresearchPage.svelte';
  import AuditLogPage from './AuditLogPage.svelte';
  import AiPage from './AiPage.svelte';
  import ProviderPage from './ProviderPage.svelte';
  import './admin-pages.css';
  import OAuthCallback from './OAuthCallback.svelte';
  import { adminRoute } from './admin-route.svelte';
  import { adminAutoresearch } from './admin-autoresearch.svelte';
  import { adminProvider } from './admin-provider.svelte';

  let booted = $state(false);
  let sidebarCollapsed = $state(false);
  let mobileMenuOpen = $state(false);
  let paletteOpen = $state(false);
  let unreadFeedback = $state(0);
  let arRunning = $state(0);
  let arQueued = $state(0);

  async function refreshNavBadges() {
    if (!adminAuth.isAuthenticated) return;
    try {
      const [fb, ar] = await Promise.allSettled([
        adminAuth.call(() => adminApi.listFeedback({ status: 'new', limit: 1 })),
        adminAuth.call(() => adminApi.getAutoresearch()),
        adminRoute.page === 'provider' ? null : adminProvider.load(),
      ]);
      if (fb.status === 'fulfilled') unreadFeedback = fb.value.meta.total;
      if (ar.status === 'fulfilled') {
        arRunning = ar.value.summary.running_count;
        arQueued = ar.value.summary.queued_count;
      }
    } catch {
      // Keep last known badge counts.
    }
  }

  onMount(() => {
    const onPop = () => adminRoute.sync();
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (!adminAuth.isAuthenticated) return;
        e.preventDefault();
        paletteOpen = !paletteOpen;
      }
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey);
    if (adminRoute.isCallback) booted = true;
    else void adminAuth.init().finally(() => {
      booted = true;
    });
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('keydown', onKey);
    };
  });

  $effect(() => {
    document.documentElement.lang = i18n.locale;
    document.title = t('admin.title');
  });

  $effect(() => {
    if (!adminAuth.isAuthenticated) {
      unreadFeedback = 0;
      arRunning = 0;
      arQueued = 0;
      adminProvider.reset();
      return;
    }
    void adminRoute.page;
    void refreshNavBadges();
  });

  // Keep Autoresearch nav badges immediately in sync whenever the Autoresearch store refreshes.
  $effect(() => {
    const ov = adminAutoresearch.overview;
    if (ov) {
      arRunning = ov.summary.running_count;
      arQueued = ov.summary.queued_count;
    }
  });
</script>

{#if adminRoute.isCallback}
  <OAuthCallback />
{:else if !booted}
  <div class="adm-boot" data-testid="admin-boot">{t('admin.loading')}</div>
{:else if adminAuth.isAuthenticated}
  <div class="adm-layout">
    <AdminSidebar
      bind:collapsed={sidebarCollapsed}
      bind:mobileOpen={mobileMenuOpen}
      {unreadFeedback}
      autoresearchRunning={arRunning}
      autoresearchQueued={arQueued}
      providerAlerts={adminProvider.status?.alerts ?? []}
    />
    <div class="adm-shell">
      <AdminHeader
        onOpenMenu={() => (mobileMenuOpen = true)}
        onOpenPalette={() => (paletteOpen = true)}
      />
      <main class="adm-main">
        {#if adminRoute.page === 'overview'}
          <OverviewPage />
        {:else if adminRoute.page === 'institutions'}
          <InstitutionsPage />
        {:else if adminRoute.page === 'map'}
          <MapPage />
        {:else if adminRoute.page === 'settings'}
          <SettingsPage />
        {:else if adminRoute.page === 'metrics'}
          <MetricsPage />
        {:else if adminRoute.page === 'ads'}
          <AdsPage />
        {:else if adminRoute.page === 'projects'}
          <ProjectsPage />
        {:else if adminRoute.page === 'feedback'}
          <FeedbackPage />
        {:else if adminRoute.page === 'autoresearch'}
          <AutoresearchPage />
        {:else if adminRoute.page === 'ai'}
          <AiPage />
        {:else if adminRoute.page === 'provider'}
          <ProviderPage />
        {:else if adminRoute.page === 'audit'}
          <AuditLogPage />
        {:else if adminRoute.page === 'allowlist'}
          <AllowlistPage />
        {:else}
          <UsersPage />
        {/if}
      </main>
    </div>
    <CommandPalette bind:open={paletteOpen} />
    <AdminToasts />
  </div>
{:else}
  <AdminLogin />
{/if}

<style>
  .adm-boot {
    display: grid;
    place-items: center;
    min-height: 100vh;
    color: var(--st-text-2);
    font-size: 0.85rem;
  }

  .adm-layout {
    display: flex;
    min-height: 100vh;
    width: 100%;
  }

  .adm-shell {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    min-height: 100vh;
  }

  .adm-main {
    flex: 1;
    width: 100%;
    max-width: 1360px;
    margin: 0 auto;
    padding: 20px 20px 44px;
  }

  @media (max-width: 960px) {
    .adm-main { padding: 16px 12px 36px; }
  }
</style>
