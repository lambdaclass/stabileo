<script lang="ts">
  import { onMount } from 'svelte';
  import { adminProjects } from './admin-insights.svelte';
  import { PAGE_SIZE } from './list-store.svelte';
  import { adminErrorText } from './error-text';
  import { formatDateTime } from './format';
  import { t, tp } from '../lib/i18n';
  import { adminApi } from '../lib/api/admin';
  import { adminAuth } from './admin-auth.svelte';
  import { gunzipBase64 } from '../lib/utils/gzip-base64';
  import { MAX_LINK, researchLink } from './research-link';
  import { productUrl } from './product-url';

  let search = $state(String(adminProjects.params.search ?? ''));
  let research = $state(adminProjects.params.research === 'true');
  let mode = $state(String(adminProjects.params.app_mode ?? ''));
  let timer: ReturnType<typeof setTimeout> | null = null;
  let busy = $state<string | null>(null);
  let actionError = $state<string | null>(null);
  let copied = $state<string | null>(null);

  async function ded(id: string): Promise<{ name: string; mode: 'basic' | 'pro'; text: string }> {
    const project = await adminAuth.call(() => adminApi.researchProject(id));
    return { name: project.name, mode: project.app_mode, text: await gunzipBase64(project.content) };
  }

  async function run(id: string, action: () => Promise<void>) {
    if (busy) return;
    busy = id;
    actionError = null;
    copied = null;
    try {
      await action();
    } catch (e) {
      actionError = adminErrorText(e);
    } finally {
      busy = null;
    }
  }

  function download(id: string) {
    void run(id, async () => {
      const file = await ded(id);
      const url = URL.createObjectURL(new Blob([file.text], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${file.name.replace(/[\\/:*?"<>|]+/g, '_') || 'project'}.ded`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  async function link(id: string): Promise<string> {
    const file = await ded(id);
    const built = researchLink(file.text, file.mode, productUrl());
    if (built.length > MAX_LINK) throw new Error(t('admin.projects.linkTooLong'));
    return built.url;
  }

  function open(id: string) {
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    void run(id, async () => {
      if (!tab) throw new Error(t('admin.projects.popupBlocked'));
      try {
        tab.location.href = await link(id);
      } catch (e) {
        tab.close();
        throw e;
      }
    });
  }

  function copy(id: string) {
    void run(id, async () => {
      await navigator.clipboard.writeText(await link(id));
      copied = id;
    });
  }

  onMount(() => {
    void adminProjects.load({ offset: 0 });
  });

  const owner = $derived(adminProjects.params.account_id ? String(adminProjects.params.owner_label ?? '') : null);

  function onSearch() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void adminProjects.load({ search, offset: 0 }), 250);
  }

  const offset = $derived(Number(adminProjects.params.offset ?? 0));
  const size = (b: number) => (b >= 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1000))} kB`);
</script>

<section class="ins" aria-labelledby="ins-projects-title" data-testid="admin-projects">
  <div class="ins-head">
    <h1 id="ins-projects-title" class="ins-h1">{t('admin.projects.title')}</h1>
    <span class="ins-sub">{tp('admin.users.total', { count: adminProjects.total })}</span>
  </div>
  <div class="ins-explain">
    <p>{t('admin.projects.what')}</p>
    <p>{t('admin.projects.privacy')}</p>
  </div>

  <div class="ins-toolbar">
    <input class="ins-input" type="search" bind:value={search} oninput={onSearch} placeholder={t('admin.projects.search')} data-testid="admin-projects-search" />
    <select class="ins-select" bind:value={mode} onchange={() => adminProjects.load({ app_mode: mode, offset: 0 })} aria-label={t('admin.projects.mode')}>
      <option value="">{t('admin.status.all')}</option>
      <option value="basic">{t('cloud.modeBasic')}</option>
      <option value="pro">{t('cloud.modePro')}</option>
    </select>
    <label class="ins-check">
      <input type="checkbox" bind:checked={research} onchange={() => adminProjects.load({ research: research ? 'true' : undefined, offset: 0 })} data-testid="admin-projects-research" />
      {t('admin.projects.researchOnly')}
    </label>
    {#if owner !== null}
      <span class="ins-tag accent" data-testid="admin-projects-owner">
        {tp('admin.projects.ownerFilter', { owner })}
        <button type="button" class="ins-chip-x" aria-label={t('admin.projects.clearOwner')}
          onclick={() => adminProjects.load({ account_id: undefined, owner_label: undefined, offset: 0 })}>✕</button>
      </span>
    {/if}
  </div>

  {#if adminProjects.error}<div class="ins-banner" role="alert">{adminErrorText(adminProjects.error)}</div>{/if}
  {#if actionError}<div class="ins-banner" role="alert" data-testid="admin-project-action-error">{actionError}</div>{/if}

  <div class="ins-table-wrap">
    <table class="ins-table">
      <thead>
        <tr>
          <th>{t('admin.projects.name')}</th>
          <th>{t('admin.projects.owner')}</th>
          <th>{t('admin.projects.mode')}</th>
          <th class="num">{t('admin.projects.members')}</th>
          <th class="num">{t('admin.projects.size')}</th>
          <th>{t('admin.projects.version')}</th>
          <th>{t('admin.projects.updated')}</th>
          <th title={t('admin.projects.researchHelp')}>{t('admin.projects.research')}</th>
        </tr>
      </thead>
      <tbody>
        {#each adminProjects.rows as p (p.id)}
          <tr data-testid="admin-project-row">
            <td>{p.name}</td>
            <td><span title={p.owner.name}>{p.owner.email}</span></td>
            <td><span class="ins-tag">{p.app_mode === 'pro' ? t('cloud.modePro') : t('cloud.modeBasic')}</span></td>
            <td class="num">{p.element_count ?? '—'}</td>
            <td class="num">{size(p.content_bytes)}</td>
            <td class="ins-mono">{p.app_version ?? '—'}</td>
            <td>{formatDateTime(p.updated_at)}</td>
            <td>
              <span class="ins-tag" class:ok={p.research_consent}>{p.research_consent ? t('admin.yes') : t('admin.no')}</span>
              {#if p.research_consent}
                <span class="ins-research">
                  <button type="button" class="ins-btn ins-download" disabled={busy !== null} onclick={() => open(p.id)} data-testid="admin-project-open">{busy === p.id ? t('admin.working') : t('admin.projects.open')}</button>
                  <button type="button" class="ins-btn ins-download" disabled={busy !== null} onclick={() => copy(p.id)} data-testid="admin-project-copy">{copied === p.id ? t('admin.projects.copied') : t('admin.projects.copyLink')}</button>
                  <button type="button" class="ins-btn ins-download" disabled={busy !== null} onclick={() => download(p.id)} data-testid="admin-project-download">{t('admin.projects.download')}</button>
                </span>
              {/if}
            </td>
          </tr>
        {:else}
          <tr><td colspan="8" class="ins-muted">{adminProjects.loading ? t('admin.loading') : t('admin.projects.empty')}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>

  {@render pager()}
</section>

{#snippet pager()}
  <nav class="ins-pager" aria-label={t('admin.users.pagination')}>
    <span>{tp('admin.users.range', { from: adminProjects.total ? offset + 1 : 0, to: Math.min(offset + PAGE_SIZE, adminProjects.total), total: adminProjects.total })}</span>
    <span>
      <button class="ins-btn" disabled={offset === 0} onclick={() => adminProjects.load({ offset: Math.max(0, offset - PAGE_SIZE) })}>{t('admin.users.prev')}</button>
      <button class="ins-btn" disabled={offset + PAGE_SIZE >= adminProjects.total} onclick={() => adminProjects.load({ offset: offset + PAGE_SIZE })}>{t('admin.users.next')}</button>
    </span>
  </nav>
{/snippet}

<style>
  .ins-check { display: inline-flex; align-items: center; gap: 6px; font-size: 0.76rem; color: var(--st-text-2); }
  .ins-research { display: inline-flex; flex-wrap: wrap; gap: 4px; margin-left: 6px; vertical-align: middle; }
  .ins-download { padding: 2px 8px; font-size: 0.68rem; }
</style>
