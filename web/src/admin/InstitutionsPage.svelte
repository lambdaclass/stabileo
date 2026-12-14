<script lang="ts">
  import { onMount } from 'svelte';
  import { adminInstitutions, parseDomains } from './admin-institutions.svelte';
  import { PAGE_SIZE } from './list-store.svelte';
  import { adminErrorText } from './error-text';
  import { countryName } from './format';
  import { PAGE_PATHS, adminRoute } from './admin-route.svelte';
  import { t, tp } from '../lib/i18n';
  import type { Institution, InstitutionKind } from '../lib/api/admin';

  const KINDS: InstitutionKind[] = ['university', 'company', 'government', 'professional', 'school', 'other'];

  type Draft = { id: string | null; name: string; kind: InstitutionKind; country: string; city: string; engineering: boolean; website: string; notes: string; domains: string };

  const EMPTY: Draft = { id: null, name: '', kind: 'university', country: '', city: '', engineering: false, website: '', notes: '', domains: '' };

  let search = $state('');
  let origin = $state('');
  let timer: ReturnType<typeof setTimeout> | null = null;
  let draft = $state<Draft | null>(null);
  let saving = $state(false);
  let formError = $state<string | null>(null);
  let removing = $state<Institution | null>(null);

  onMount(() => {
    void adminInstitutions.load({ offset: 0, sort_by: 'name', sort_dir: 'asc' });
  });

  const offset = $derived(Number(adminInstitutions.params.offset ?? 0));

  function onSearch() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void adminInstitutions.load({ search, offset: 0 }), 250);
  }

  function edit(i: Institution | null) {
    formError = null;
    draft = i
      ? { id: i.id, name: i.name, kind: i.kind, country: i.country ?? '', city: i.city ?? '', engineering: i.engineering, website: i.website ?? '', notes: i.notes ?? '', domains: i.domains.join('\n') }
      : { ...EMPTY };
  }

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (!draft || saving) return;
    saving = true;
    formError = null;
    try {
      await adminInstitutions.save(draft.id, {
        name: draft.name,
        kind: draft.kind,
        country: draft.country,
        city: draft.city,
        engineering: draft.engineering,
        website: draft.website,
        notes: draft.notes,
        domains: parseDomains(draft.domains),
      });
      draft = null;
    } catch (err) {
      formError = adminErrorText(err);
    } finally {
      saving = false;
    }
  }

  let removeError = $state<string | null>(null);

  async function confirmRemove() {
    if (!removing) return;
    removeError = null;
    try {
      await adminInstitutions.remove(removing.id);
      removing = null;
    } catch (err) {
      removeError = adminErrorText(err);
    }
  }

  function usersOf(i: Institution): string {
    return `${PAGE_PATHS.users}?inst=${encodeURIComponent(i.id)}`;
  }

  function openUsers(e: MouseEvent, i: Institution) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    adminRoute.open(usersOf(i));
  }
</script>

<section class="ins" aria-labelledby="inst-title" data-testid="admin-institutions">
  <div class="ins-head">
    <h1 id="inst-title" class="ins-h1">{t('admin.institutions.title')}</h1>
    <span class="ins-sub">{tp('admin.users.total', { count: adminInstitutions.total })}</span>
  </div>
  <div class="ins-explain">
    <p>{t('admin.institutions.what')}</p>
    <p>{t('admin.institutions.how')}</p>
  </div>

  <div class="ins-toolbar">
    <input class="ins-input" type="search" bind:value={search} oninput={onSearch} placeholder={t('admin.institutions.search')} data-testid="admin-institutions-search" />
    <select class="ins-select" bind:value={origin} onchange={() => adminInstitutions.load({ origin: origin || undefined, offset: 0 })} aria-label={t('admin.institutions.origin')} data-testid="admin-institutions-origin">
      <option value="">{t('admin.institutions.origin.all')}</option>
      <option value="manual">{t('admin.institutions.origin.manual')}</option>
      <option value="auto">{t('admin.institutions.origin.auto')}</option>
    </select>
    <button type="button" class="ins-btn on" onclick={() => edit(null)} data-testid="admin-institutions-new">{t('admin.institutions.new')}</button>
  </div>

  {#if draft}
    <form class="inst-form" onsubmit={save} data-testid="admin-institution-form">
      <h2>{draft.id ? t('admin.institutions.edit') : t('admin.institutions.new')}</h2>
      <div class="inst-grid">
        <label class="wide"><span>{t('admin.institutions.name')}</span><input class="ins-input" required maxlength="255" bind:value={draft.name} data-testid="admin-institution-name" /></label>
        <label><span>{t('admin.institutions.kind')}</span>
          <select class="ins-select" bind:value={draft.kind} data-testid="admin-institution-kind">
            {#each KINDS as k (k)}<option value={k}>{t(`admin.institutions.kind.${k}`)}</option>{/each}
          </select>
        </label>
        <label><span>{t('admin.institutions.country')}</span>
          <span class="inst-country"><input class="ins-input" maxlength="2" placeholder="AR" bind:value={draft.country} data-testid="admin-institution-country" /><small>{draft.country.length === 2 ? countryName(draft.country.toUpperCase()) : ''}</small></span>
        </label>
        <label><span>{t('admin.institutions.city')}</span><input class="ins-input" maxlength="255" bind:value={draft.city} /></label>
        <label><span>{t('admin.institutions.website')}</span><input class="ins-input" maxlength="255" placeholder="https://" bind:value={draft.website} /></label>
        <label class="check"><input type="checkbox" bind:checked={draft.engineering} data-testid="admin-institution-engineering" /><span>{t('admin.institutions.engineering')}</span></label>
        <label class="wide"><span>{t('admin.institutions.domains')}</span>
          <textarea class="ins-input" rows="3" placeholder={'fi.uba.ar\ningenieria.unlp.edu.ar'} bind:value={draft.domains} data-testid="admin-institution-domains"></textarea>
          <small>{t('admin.institutions.domainsHelp')}</small>
        </label>
        <label class="wide"><span>{t('admin.institutions.notes')}</span><textarea class="ins-input" rows="2" maxlength="2000" bind:value={draft.notes}></textarea></label>
      </div>
      {#if formError}<p class="inst-error" role="alert" data-testid="admin-institution-error">{formError}</p>{/if}
      <div class="inst-actions">
        <button type="button" class="ins-btn" onclick={() => (draft = null)} disabled={saving}>{t('admin.confirm.cancel')}</button>
        <button type="submit" class="ins-btn on" disabled={saving} data-testid="admin-institution-save">{saving ? t('admin.working') : t('admin.institutions.save')}</button>
      </div>
    </form>
  {/if}

  {#if removing}
    <div class="inst-confirm" role="alertdialog" aria-label={t('admin.institutions.remove')}>
      <p>{tp('admin.institutions.removeConfirm', { name: removing.name })}</p>
      {#if removeError}<p class="inst-error" role="alert" data-testid="admin-institution-remove-error">{removeError}</p>{/if}
      <div class="inst-actions">
        <button type="button" class="ins-btn" onclick={() => { removing = null; removeError = null; }}>{t('admin.confirm.cancel')}</button>
        <button type="button" class="ins-btn danger" onclick={confirmRemove} data-testid="admin-institution-remove-yes">{t('admin.institutions.remove')}</button>
      </div>
    </div>
  {/if}

  {#if adminInstitutions.error}<div class="ins-banner" role="alert">{adminErrorText(adminInstitutions.error)}</div>{/if}

  <div class="ins-table-wrap">
    <table class="ins-table" data-testid="admin-institutions-table">
      <thead>
        <tr>
          <th>{t('admin.institutions.name')}</th>
          <th>{t('admin.institutions.kind')}</th>
          <th>{t('admin.institutions.country')}</th>
          <th>{t('admin.institutions.domains')}</th>
          <th class="num">{t('admin.metrics.accounts')}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {#each adminInstitutions.rows as i (i.id)}
          <tr data-testid="admin-institution-row">
            <td>
              <strong>{i.name}</strong>
              {#if i.auto}<span class="ins-tag" title={t('admin.institutions.autoHelp')} data-testid="admin-institution-auto">{t('admin.institutions.auto')}</span>{/if}
              {#if i.engineering}<span class="ins-tag ok">{t('admin.institutions.engineeringShort')}</span>{/if}
              {#if i.city}<div class="ins-muted">{i.city}</div>{/if}
            </td>
            <td>{t(`admin.institutions.kind.${i.kind}`)}</td>
            <td>{i.country ? countryName(i.country) : '—'}</td>
            <td>
              {#each i.domains as d (d)}<span class="ins-tag inst-domain">@{d}</span>{:else}<span class="ins-muted">{t('admin.institutions.noDomains')}</span>{/each}
            </td>
            <td class="num"><a class="inst-count" href={usersOf(i)} onclick={(e) => openUsers(e, i)}>{i.accounts}</a></td>
            <td class="inst-row-actions">
              <button type="button" class="ins-btn" onclick={() => edit(i)} data-testid="admin-institution-edit">{t('admin.institutions.editShort')}</button>
              <button type="button" class="ins-btn" onclick={() => (removing = i)} data-testid="admin-institution-remove">{t('admin.institutions.remove')}</button>
            </td>
          </tr>
        {:else}
          <tr><td colspan="6" class="ins-muted">{adminInstitutions.loading ? t('admin.loading') : t('admin.institutions.empty')}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>

  <nav class="ins-pager" aria-label={t('admin.users.pagination')}>
    <span>{tp('admin.users.range', { from: adminInstitutions.total ? offset + 1 : 0, to: Math.min(offset + PAGE_SIZE, adminInstitutions.total), total: adminInstitutions.total })}</span>
    <span>
      <button class="ins-btn" disabled={offset === 0} onclick={() => adminInstitutions.load({ offset: Math.max(0, offset - PAGE_SIZE) })}>{t('admin.users.prev')}</button>
      <button class="ins-btn" disabled={offset + PAGE_SIZE >= adminInstitutions.total} onclick={() => adminInstitutions.load({ offset: offset + PAGE_SIZE })}>{t('admin.users.next')}</button>
    </span>
  </nav>
</section>

<style>
  .inst-form, .inst-confirm {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-left: 2px solid var(--st-accent);
    border-radius: var(--st-radius-lg);
  }

  .inst-confirm { border-left-color: var(--st-warn); }
  .inst-confirm p { margin: 0; font-size: 0.8rem; color: var(--st-text); }
  .inst-form h2 { margin: 0; font-size: 0.9rem; font-weight: 600; color: var(--st-text); }
  .inst-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px 14px; }
  .inst-grid label { display: flex; flex-direction: column; gap: 4px; font-size: 0.72rem; color: var(--st-text-2); }
  .inst-grid label.wide { grid-column: 1 / -1; }
  .inst-grid .ins-input, .inst-grid .ins-select { flex: none; width: 100%; }
  .inst-grid label.check { flex-direction: row; align-items: center; gap: 8px; font-size: 0.78rem; color: var(--st-text); }
  .inst-grid small { font-size: 0.68rem; color: var(--st-text-2); }
  .inst-grid textarea { resize: vertical; font-family: var(--st-mono); font-size: 0.76rem; }
  .inst-country { display: flex; align-items: center; gap: 8px; }
  .inst-grid .inst-country .ins-input { width: 4.5em; flex: 0 0 auto; text-transform: uppercase; }
  .inst-country small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .inst-count { color: var(--st-interactive, var(--st-accent)); font-weight: 600; }
  .inst-error { margin: 0; font-size: 0.78rem; color: var(--st-danger); }
  .inst-actions { display: flex; justify-content: flex-end; gap: 8px; }
  .inst-row-actions { white-space: nowrap; text-align: right; }
  .inst-row-actions .ins-btn { padding: 3px 9px; font-size: 0.7rem; }
  .inst-domain { margin: 0 4px 4px 0; font-family: var(--st-mono); }
  .ins-btn.danger { border-color: color-mix(in srgb, var(--st-danger) 55%, transparent); color: var(--st-danger); }
</style>
