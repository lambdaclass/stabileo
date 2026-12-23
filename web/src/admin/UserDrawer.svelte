<script lang="ts">
  import { adminUsers, type UserAction } from './admin-users.svelte';
  import { adminErrorText } from './error-text';
  import { countryName, formatAgo, formatDateTime, placeLabel } from './format';
  import { t, tp, i18n } from '../lib/i18n';
  import { privacyCopy } from './privacy-copy';
  import { adminProjects, adminFeedback } from './admin-insights.svelte';
  import { adminRoute } from './admin-route.svelte';
  import { channelLabel } from './ads/ads-format';
  import UserAiBalance from './UserAiBalance.svelte';
  import { adminInstitutions } from './admin-institutions.svelte';
  import InstitutionPicker from './InstitutionPicker.svelte';
  import type { AdminAccount } from '../lib/api/admin';

  type Own = 'name' | 'company' | 'job_title' | 'country';

  let editing = $state(false);
  let saving = $state(false);
  let editError = $state<string | null>(null);
  let form = $state({ name: '', company: '', job_title: '', country: '', institution_id: '', notes: '' });

  function startEdit(u: AdminAccount) {
    const n = u.annotation;
    form = { name: n?.name ?? '', company: n?.company ?? '', job_title: n?.job_title ?? '', country: n?.country ?? '', institution_id: n?.institution_id ?? '', notes: n?.notes ?? '' };
    editError = null;
    editing = true;
    if (adminInstitutions.options.length === 0) void adminInstitutions.refreshOptions();
  }

  async function saveEdit(e: SubmitEvent) {
    e.preventDefault();
    if (!user || saving) return;
    saving = true;
    editError = null;
    try {
      await adminUsers.annotate(user.id, { ...form });
      editing = false;
    } catch (err) {
      editError = adminErrorText(err);
    } finally {
      saving = false;
    }
  }

  function shown(u: AdminAccount, field: Own): string {
    const own = u[field] as string | null | undefined;
    return own ? (field === 'country' ? countryName(own) : own) : '';
  }

  function mine(u: AdminAccount, field: Own): string {
    const v = u.annotation?.[field];
    return v ? (field === 'country' ? countryName(v) : v) : '';
  }

  let { onclose }: { onclose: () => void } = $props();

  const CONFIRM_KEY: Record<UserAction, string> = {
    disable: 'admin.confirm.disable',
    enable: 'admin.confirm.enable',
    'force-logout': 'admin.confirm.forceLogout',
  };

  const LABEL_KEY: Record<UserAction, string> = {
    disable: 'admin.action.disable',
    enable: 'admin.action.enable',
    'force-logout': 'admin.action.forceLogout',
  };

  let pending = $state<UserAction | null>(null);
  let busy = $state(false);
  let error = $state<string | null>(null);
  let done = $state<string | null>(null);

  const user = $derived(adminUsers.selected);

  $effect(() => {
    void adminUsers.selectedId;
    editing = false;
    pending = null;
    error = null;
    done = null;
  });

  function ask(action: UserAction) {
    pending = action;
    error = null;
    done = null;
  }

  async function confirm() {
    if (!user || !pending || busy) return;
    const action = pending;
    busy = true;
    error = null;
    try {
      const outcome = await adminUsers.act(user.id, action);
      done = action === 'force-logout'
        ? tp('admin.done.forceLogout', { count: outcome.revoked ?? 0 })
        : t(action === 'disable' ? 'admin.done.disable' : 'admin.done.enable');
      pending = null;
    } catch (e) {
      error = adminErrorText(e);
      pending = null;
    } finally {
      busy = false;
    }
  }

  function showProjects() {
    if (!user) return;
    void adminProjects.load({ account_id: user.id, owner_label: user.email, offset: 0 });
    onclose();
    adminRoute.navigate('projects');
  }

  function showFeedback() {
    if (!user) return;
    void adminFeedback.load({ account_id: user.id, owner_label: user.email, status: '', offset: 0 });
    onclose();
    adminRoute.navigate('feedback');
  }

  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    if (pending && !busy) pending = null;
    else onclose();
  }
</script>

<svelte:window onkeydown={onKey} />

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="adm-scrim" onclick={onclose}></div>
<div class="adm-drawer" role="dialog" aria-modal="true" aria-labelledby="adm-drawer-title" data-testid="admin-user-drawer">
  <div class="adm-drawer-head">
    <div class="adm-drawer-who">
      {#if user?.picture_url}<img class="adm-drawer-avatar" src={user.picture_url} alt="" referrerpolicy="no-referrer" />{/if}
      <h2 id="adm-drawer-title" class="adm-drawer-title">{user?.name ?? t('admin.detail.title')}</h2>
    </div>
    <button type="button" class="adm-close" onclick={onclose} aria-label={t('admin.detail.close')} data-testid="admin-drawer-close">✕</button>
  </div>

  {#if adminUsers.detailError && !user}
    <p class="adm-error" role="alert" data-testid="admin-drawer-error">{adminErrorText(adminUsers.detailError)}</p>
  {:else if !user}
    <p class="adm-muted">{t('admin.loading')}</p>
  {:else}
    <div class="adm-drawer-status">
      <span class="adm-badge" class:off={!user.is_active} data-testid="admin-drawer-status">
        {user.is_active ? t('admin.status.active') : t('admin.status.disabled')}
      </span>
      {#if user.is_admin}<span class="adm-admin-tag">{t('admin.isAdmin')}</span>{/if}
      {#if adminUsers.detailLoading}<span class="adm-muted">{t('admin.refreshing')}</span>{/if}
    </div>

    {#if adminUsers.detailError}
      <p class="adm-error" role="alert">{adminErrorText(adminUsers.detailError)}</p>
    {/if}

    <div class="adm-sub-row">
      <h3 class="adm-sub">{t('admin.detail.identity')}</h3>
      {#if !editing}<button type="button" class="adm-linkbtn" onclick={() => startEdit(user)} data-testid="admin-drawer-edit">{t('admin.detail.editMine')}</button>{/if}
    </div>
    {#if editing}
      <form class="adm-edit" onsubmit={saveEdit} data-testid="admin-drawer-edit-form">
        <p class="adm-muted">{t('admin.detail.editHelp')}</p>
        <label><span>{t('admin.col.name')}</span><input maxlength="255" bind:value={form.name} placeholder={user.name} /></label>
        <label><span>{t('admin.detail.company')}</span><input maxlength="255" bind:value={form.company} placeholder={user.company ?? ''} data-testid="admin-edit-company" /></label>
        <label><span>{t('admin.detail.jobTitle')}</span><input maxlength="255" bind:value={form.job_title} placeholder={user.job_title ?? ''} /></label>
        <label><span>{t('admin.detail.country')}</span><input maxlength="2" bind:value={form.country} placeholder="AR" class="adm-cc" /></label>
        <div class="adm-edit-row"><span>{t('admin.col.institution')}</span>
          <InstitutionPicker
            options={adminInstitutions.options}
            extras={[{ value: '', label: t('admin.detail.institutionByEmail') }]}
            value={form.institution_id}
            onchange={(v) => (form.institution_id = v)}
            label={t('admin.col.institution')}
            testid="admin-edit-institution"
          />
        </div>
        <label><span>{t('admin.detail.notes')}</span><textarea rows="2" maxlength="2000" bind:value={form.notes}></textarea></label>
        {#if editError}<p class="adm-error" role="alert">{editError}</p>{/if}
        <div class="adm-actions">
          <button type="button" class="adm-btn" onclick={() => (editing = false)} disabled={saving}>{t('admin.confirm.cancel')}</button>
          <button type="submit" class="adm-btn primary" disabled={saving} data-testid="admin-edit-save">{saving ? t('admin.working') : t('admin.detail.saveMine')}</button>
        </div>
      </form>
    {/if}
    <dl class="adm-fields">
      <dt>{t('admin.col.email')}</dt><dd data-testid="admin-drawer-email">{user.email}</dd>
      <dt>{t('admin.col.name')}</dt><dd>{shown(user, 'name')}{@render bracket(mine(user, 'name'))}</dd>
      {#if user.given_name || user.family_name}
        <dt>{t('admin.detail.givenName')}</dt><dd data-testid="admin-drawer-given-name">{user.given_name ?? '—'}</dd>
        <dt>{t('admin.detail.familyName')}</dt><dd data-testid="admin-drawer-family-name">{user.family_name ?? '—'}</dd>
      {/if}
      <dt>{t('admin.detail.company')}</dt><dd data-testid="admin-drawer-company">{shown(user, 'company') || (mine(user, 'company') ? '' : '—')}{@render bracket(mine(user, 'company'))}</dd>
      <dt>{t('admin.detail.jobTitle')}</dt><dd>{shown(user, 'job_title') || (mine(user, 'job_title') ? '' : '—')}{@render bracket(mine(user, 'job_title'))}</dd>
      <dt>{t('admin.detail.country')}</dt><dd>{shown(user, 'country') || (mine(user, 'country') ? '' : '—')}{@render bracket(mine(user, 'country'))}</dd>
      <dt>{t('admin.col.institution')}</dt>
      <dd data-testid="admin-drawer-institution">
        {#if user.institution}{user.institution.name} <span class="adm-muted">· {user.institution.source === 'manual' ? t('admin.detail.institutionManual') : t('admin.detail.institutionDomain')}</span>{:else}—{/if}
      </dd>
      {#if user.annotation?.notes}<dt>{t('admin.detail.notes')}</dt><dd class="adm-note">{user.annotation.notes}</dd>{/if}
      <dt>{t('admin.detail.locale')}</dt><dd>{user.locale}</dd>
      <dt>{t('admin.detail.signIn')}</dt><dd data-testid="admin-drawer-sign-in">{user.sign_in_method === 'google' ? t('admin.signIn.google') : t('admin.signIn.password')}</dd>
      <dt>{t('admin.detail.emailVerified')}</dt>
      <dd>{user.email_verified_at ? formatDateTime(user.email_verified_at) : t('admin.detail.notVerified')}</dd>
      <dt>{t('admin.detail.adminAccess')}</dt><dd>{user.is_admin ? t('admin.yes') : t('admin.no')}</dd>
      <dt>{t('admin.detail.id')}</dt><dd class="mono">{user.id}</dd>
    </dl>

    <UserAiBalance accountId={user.id} />

    <h3 class="adm-sub">{t('admin.detail.activity')}</h3>
    <dl class="adm-fields">
      <dt>{t('admin.col.lastActive')}</dt>
      <dd data-testid="admin-drawer-last-active">{formatAgo(user.last_active_at)}{#if user.last_active_at}{' · '}{formatDateTime(user.last_active_at)}{/if}</dd>
      <dt>{t('admin.col.lastSignIn')}</dt><dd>{formatDateTime(user.last_sign_in_at)}</dd>
      <dt>{t('admin.col.created')}</dt><dd>{formatDateTime(user.inserted_at)}</dd>
      <dt>{t('admin.col.sessions')}</dt><dd class="mono" data-testid="admin-drawer-sessions">{user.active_sessions}</dd>
      <dt>{t('admin.col.projects')}</dt><dd class="mono">{user.project_count ?? 0}</dd>
    </dl>

    <h3 class="adm-sub">{t('admin.detail.whereFrom')}</h3>
    <dl class="adm-fields" data-testid="admin-drawer-places">
      <dt>{t('admin.detail.lastPlace')}</dt>
      <dd>{placeLabel(user.last_place)}{#if user.last_ip}<br /><span class="mono">{user.last_ip}</span>{/if}</dd>
      <dt>{t('admin.detail.signupPlace')}</dt>
      <dd data-testid="admin-drawer-signup-ip">{placeLabel(user.signup_place)}{#if user.signup_ip}<br /><span class="mono">{user.signup_ip}</span>{:else}<br /><span class="adm-muted">{t('admin.detail.noSignupIp')}</span>{/if}</dd>
    </dl>

    <h3 class="adm-sub">{t('admin.detail.consents')}</h3>
    <dl class="adm-fields">
      <dt>{t('admin.col.terms')}</dt>
      <dd data-testid="admin-drawer-terms">{user.consents?.terms ? `${user.consents.terms.version} · ${formatDateTime(user.consents.terms.accepted_at)}` : t('admin.users.termsMissing')}</dd>
      <dt>{t('admin.detail.usageAnalytics')}</dt><dd>{user.consents?.usage_analytics ? t('admin.yes') : t('admin.no')}</dd>
      <dt>{t('admin.detail.modelResearch')}</dt><dd>{user.consents?.model_research ? t('admin.yes') : t('admin.no')}</dd>
    </dl>

    <h3 class="adm-sub" data-testid="admin-drawer-origin">{t('admin.detail.origin')}</h3>
    {#if user.signup_source}
      {@const src = user.signup_source}
      <dl class="adm-fields">
        <dt>{t('admin.detail.channel')}</dt>
        <dd data-testid="admin-drawer-channel">{channelLabel(src.channel)}{#if src.paid} · {t('admin.users.paid')}{/if}{#if src.placement} · {src.placement}{/if}</dd>
        {#if src.utm_campaign}<dt>{t('admin.detail.campaign')}</dt><dd class="mono">{src.utm_campaign}</dd>{/if}
        {#if src.utm_term}<dt>{t('admin.detail.adSet')}</dt><dd class="mono">{src.utm_term}</dd>{/if}
        {#if src.utm_content}<dt>{t('admin.detail.ad')}</dt><dd class="mono">{src.utm_content}</dd>{/if}
        {#if src.landing_path}<dt>{t('admin.detail.landing')}</dt><dd class="mono">{src.landing_path}</dd>{/if}
        {#if src.referrer}<dt>{t('admin.detail.referrer')}</dt><dd class="mono">{src.referrer}</dd>{/if}
        {#if src.first_seen_at}<dt>{t('admin.detail.firstSeen')}</dt><dd>{formatDateTime(src.first_seen_at)}</dd>{/if}
      </dl>
    {:else}
      <p class="adm-muted">{t('admin.detail.noOrigin')}</p>
    {/if}

    <h3 class="adm-sub">{t('admin.detail.milestones')}</h3>
    <dl class="adm-fields" data-testid="admin-drawer-milestones">
      {#each ['first_analysis', 'first_tutorial', 'activation', 'first_save', 'first_export'] as const as kind (kind)}
        <dt>{t(`admin.detail.m.${kind}`)}</dt><dd>{user.milestones?.[kind] ? formatDateTime(user.milestones[kind] ?? null) : '—'}</dd>
      {/each}
    </dl>

    <div class="adm-links">
      <button type="button" class="adm-linkbtn" onclick={showProjects} data-testid="admin-drawer-projects">{tp('admin.detail.seeProjects', { n: user.project_count ?? 0 })}</button>
      <button type="button" class="adm-linkbtn" onclick={showFeedback} data-testid="admin-drawer-feedback">{t('admin.detail.seeFeedback')}</button>
    </div>

    <p class="adm-actions-help">{t('admin.detail.actionsHelp')}</p>


    {#if done}
      <p class="adm-done" role="status" data-testid="admin-drawer-done">{done}</p>
    {/if}
    {#if error}
      <p class="adm-error" role="alert" data-testid="admin-drawer-action-error">{error}</p>
    {/if}

    {#if pending}
      <div class="adm-confirm" data-testid="admin-confirm">
        <p>{tp(CONFIRM_KEY[pending], { email: user.email })}</p>
        <div class="adm-actions">
          <button type="button" class="adm-btn" onclick={() => (pending = null)} disabled={busy}>{t('admin.confirm.cancel')}</button>
          <button
            type="button"
            class="adm-btn"
            class:danger={pending !== 'enable'}
            class:primary={pending === 'enable'}
            onclick={confirm}
            disabled={busy}
            data-testid="admin-confirm-yes"
          >{busy ? t('admin.working') : t(LABEL_KEY[pending])}</button>
        </div>
      </div>
    {:else}
      <div class="adm-actions">
        {#if user.is_active}
          <button type="button" class="adm-btn danger" onclick={() => ask('disable')} data-testid="admin-action-disable">
            {t('admin.action.disable')}
          </button>
        {:else}
          <button type="button" class="adm-btn primary" onclick={() => ask('enable')} data-testid="admin-action-enable">
            {t('admin.action.enable')}
          </button>
        {/if}
        <button type="button" class="adm-btn" onclick={() => ask('force-logout')} data-testid="admin-action-force-logout">
          {t('admin.action.forceLogout')}
        </button>
        <button type="button" class="adm-btn" onclick={() => adminRoute.open(`/privacy-requests?account=${encodeURIComponent(user.id)}`)} data-testid="admin-action-manage-erasure">
          {privacyCopy(i18n.locale).manageErasure}
        </button>
      </div>
    {/if}
  {/if}
</div>

{#snippet bracket(value: string)}
  {#if value}<span class="adm-mine" title={t('admin.detail.mineHelp')}>{' '}[{value}]</span>{/if}
{/snippet}

<style>
  .adm-sub-row { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-top: 6px; padding-top: 10px; border-top: 1px solid var(--st-hair); }
  .adm-sub-row .adm-sub { margin: 0; padding: 0; border: none; }
  .adm-mine { color: var(--st-text-2); font-style: italic; }
  .adm-note { white-space: pre-wrap; color: var(--st-text-2); }
  .adm-edit { display: flex; flex-direction: column; gap: 8px; padding: 10px; background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  .adm-edit-row :global(.ip) { width: 100%; max-width: none; }
  .adm-edit label, .adm-edit-row { display: grid; grid-template-columns: 8rem 1fr; align-items: center; gap: 8px; font-size: 0.72rem; color: var(--st-text-2); }

  .adm-edit input, .adm-edit textarea {
    min-width: 0;
    padding: 5px 8px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font: inherit;
    font-size: 0.78rem;
  }

  .adm-edit .adm-cc { width: 4.5em; text-transform: uppercase; }
  .adm-links { display: flex; gap: 14px; flex-wrap: wrap; margin: 4px 0 10px; }
  .adm-linkbtn { padding: 0; background: none; border: none; color: var(--st-interactive, var(--st-accent)); font: inherit; font-size: 0.78rem; cursor: pointer; text-decoration: underline; }
  .adm-actions-help { margin: 0 0 8px; font-size: 0.74rem; line-height: 1.5; color: var(--st-text-2); }
  .adm-scrim {
    position: fixed;
    inset: 0;
    z-index: 20;
    background: color-mix(in srgb, var(--st-bg) 60%, transparent);
  }

  .adm-drawer {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 21;
    display: flex;
    flex-direction: column;
    gap: 14px;
    width: min(420px, 100vw);
    padding: 18px;
    overflow-y: auto;
    background: var(--st-surface);
    border-left: 1px solid var(--st-hair-strong);
    box-shadow: -8px 0 32px rgb(0 0 0 / 0.3);
  }

  .adm-drawer-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
  .adm-drawer-title { margin: 0; font-size: 1.05rem; font-weight: 600; color: var(--st-text); word-break: break-word; }

  .adm-close {
    flex-shrink: 0;
    width: 28px;
    height: 28px;
    background: transparent;
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    cursor: pointer;
  }

  .adm-close:hover { background: var(--st-surface-3); color: var(--st-text); }

  .adm-drawer-status { display: flex; align-items: center; gap: 8px; }

  .adm-badge {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--st-ok) 55%, transparent);
    background: color-mix(in srgb, var(--st-ok) 14%, transparent);
    color: var(--st-ok);
    font-size: 0.68rem;
    font-weight: 600;
  }

  .adm-badge.off {
    border-color: color-mix(in srgb, var(--st-danger) 55%, transparent);
    background: var(--st-danger-bg);
    color: var(--st-danger);
  }

  .adm-admin-tag {
    padding: 0 5px;
    border: 1px solid var(--st-hair-strong);
    border-radius: 999px;
    font-size: 0.6rem;
    font-weight: 600;
    text-transform: uppercase;
    color: var(--st-text-2);
  }

  .adm-fields {
    display: grid;
    grid-template-columns: 11.5rem 1fr;
    gap: 7px 14px;
    margin: 0;
    font-size: 0.8rem;
  }

  .adm-fields dt {
    color: var(--st-text-2);
    font-size: 0.66rem;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    padding-top: 2px;
  }

  .adm-fields dd { margin: 0; color: var(--st-text); word-break: break-word; }
  .mono { font-family: var(--st-mono); font-size: 0.74rem; }

  .adm-muted { margin: 0; font-size: 0.74rem; color: var(--st-text-2); }
  .adm-error { margin: 0; font-size: 0.78rem; color: var(--st-danger); }

  .adm-done {
    margin: 0;
    padding: 7px 9px;
    border-left: 2px solid var(--st-ok);
    background: var(--st-surface-2);
    font-size: 0.78rem;
    color: var(--st-text);
  }

  .adm-confirm {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px 12px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-left: 2px solid var(--st-warn);
    border-radius: var(--st-radius);
  }

  .adm-confirm p { margin: 0; font-size: 0.8rem; line-height: 1.5; color: var(--st-text); }

  .adm-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }

  .adm-btn {
    padding: 6px 12px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    font-size: 0.76rem;
    font-weight: 600;
    cursor: pointer;
  }

  .adm-btn:hover:not(:disabled) { background: var(--st-surface-3); color: var(--st-text); }
  .adm-btn:disabled { opacity: 0.45; cursor: default; }

  .adm-btn.danger {
    border-color: color-mix(in srgb, var(--st-danger) 55%, transparent);
    color: var(--st-danger);
  }

  .adm-btn.danger:hover:not(:disabled) { background: var(--st-danger-bg); }

  .adm-btn.primary {
    background: color-mix(in srgb, var(--st-accent) 18%, var(--st-surface-2));
    border-color: color-mix(in srgb, var(--st-accent) 55%, transparent);
    color: var(--st-text);
  }
  .adm-sub {
    margin: 6px 0 -4px;
    padding-top: 10px;
    border-top: 1px solid var(--st-hair);
    color: var(--st-text);
    font-size: 0.8rem;
    font-weight: 600;
  }

  .adm-drawer-who { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .adm-drawer-avatar { width: 36px; height: 36px; border-radius: 50%; object-fit: cover; flex-shrink: 0; }
</style>
