<script lang="ts">
  import { onMount } from 'svelte';
  import { adminFeedback } from './admin-insights.svelte';
  import { PAGE_SIZE } from './list-store.svelte';
  import { adminErrorText } from './error-text';
  import { formatDateTime } from './format';
  import { httpUrl } from './http-url';
  import { downloadCsv } from './csv';
  import {
    buildFeedbackIssueDraft,
    buildGitHubIssueUrlFromDraft,
    type FeedbackIssueDraft,
  } from './feedback-issue';
  import { fmtOps, opsCopy } from './admin-ops-copy';
  import FeedbackAiGrant from './FeedbackAiGrant.svelte';
  import { i18n, t, tp } from '../lib/i18n';
  import type { AdminFeedback, FeedbackStatus } from '../lib/api/admin';

  const FILTERS = ['new', 'read', 'done', ''] as const;
  const KINDS = ['', 'ai_tokens', 'bug', 'idea', 'question', 'other', 'glossary'] as const;

  let filter = $state<(typeof FILTERS)[number]>((adminFeedback.params.status as (typeof FILTERS)[number] | undefined) ?? 'new');
  let kindFilter = $state<(typeof KINDS)[number]>('');
  let focusedIdx = $state(0);
  let actionError = $state<unknown>(null);
  let issueDraft = $state<{ feedbackId: string; draft: FeedbackIssueDraft } | null>(null);

  const copy = $derived(opsCopy(i18n.locale));

  const visibleRows = $derived(
    kindFilter ? adminFeedback.rows.filter((f) => f.kind === kindFilter) : adminFeedback.rows,
  );

  $effect(() => {
    if (focusedIdx >= visibleRows.length) focusedIdx = Math.max(0, visibleRows.length - 1);
  });

  function isInteractiveTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest('button,a,input,textarea,select,[contenteditable]'));
  }

  onMount(() => {
    void adminFeedback.load({ status: filter, offset: 0 });
  });

  function onListKeydown(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey || isInteractiveTarget(e.target)) return;
    if (issueDraft !== null || visibleRows.length === 0) return;
    const key = e.key.toLowerCase();
    if (key === 'j') {
      e.preventDefault();
      focusedIdx = Math.min(visibleRows.length - 1, focusedIdx + 1);
    } else if (key === 'k') {
      e.preventDefault();
      focusedIdx = Math.max(0, focusedIdx - 1);
    } else if (key === 'r' || key === 'd' || key === 'n') {
      if (e.repeat) return;
      const current = visibleRows[focusedIdx];
      if (!current) return;
      const targetStatus: FeedbackStatus = key === 'r' ? 'read' : key === 'd' ? 'done' : 'new';
      if (current.status !== targetStatus) {
        e.preventDefault();
        void mark(current.id, targetStatus);
      }
    }
  }

  function show(next: (typeof FILTERS)[number]) {
    filter = next;
    focusedIdx = 0;
    issueDraft = null;
    void adminFeedback.load({ status: next, offset: 0 });
  }

  function openIssueReview(f: AdminFeedback) {
    issueDraft = {
      feedbackId: f.id,
      draft: buildFeedbackIssueDraft(f),
    };
  }

  async function mark(id: string, status: FeedbackStatus) {
    actionError = null;
    try {
      await adminFeedback.setStatus(id, status);
    } catch (e) {
      actionError = e;
    }
  }

  const offset = $derived(Number(adminFeedback.params.offset ?? 0));
  const sender = $derived(adminFeedback.params.account_id ? String(adminFeedback.params.owner_label ?? '') : null);

  function reply(f: { kind: string; message: string; account: { email: string; name: string } | null }): string {
    if (!f.account) return '';
    const subject = encodeURIComponent(t('admin.feedback.replySubject'));
    const quoted = encodeURIComponent(`\n\n> ${f.message.split('\n').join('\n> ')}`);
    return `mailto:${f.account.email}?subject=${subject}&body=${quoted}`;
  }

  function exportCsv() {
    const rows = visibleRows.map((f: AdminFeedback) => [
      f.id,
      f.status,
      f.kind,
      f.account?.name ?? '',
      f.account?.email ?? f.contact_email ?? '',
      f.page ?? '',
      f.app_version ?? '',
      f.inserted_at,
      f.message,
    ]);
    const suffix = kindFilter ? `${filter || 'all'}-${kindFilter}-page` : `${filter || 'all'}-page`;
    downloadCsv(
      `stabileo-feedback-${suffix}.csv`,
      ['id', 'status', 'kind', 'name', 'email', 'page', 'version', 'created_at', 'message'],
      rows,
    );
  }
</script>

<section class="ins" aria-labelledby="ins-feedback-title" data-testid="admin-feedback">
  <div class="ins-head fb-head">
    <div class="fb-head-left">
      <h1 id="ins-feedback-title" class="ins-h1">{t('admin.feedback.title')}</h1>
      <span class="ins-sub">{tp('admin.users.total', { count: adminFeedback.total })}</span>
    </div>
    <button
      type="button"
      class="ins-btn"
      disabled={visibleRows.length === 0}
      onclick={exportCsv}
      data-testid="admin-feedback-export-csv"
    >{copy.exportFeedbackCsv}</button>
  </div>

  <div class="ins-explain">
    <p>{t('admin.feedback.what')}</p>
  </div>

  <div class="ins-toolbar" data-testid="admin-feedback-kind-filters">
    {#each FILTERS as f (f)}
      <button
        type="button"
        class="ins-btn"
        class:on={filter === f}
        aria-pressed={filter === f}
        onclick={() => show(f)}
        data-testid={`admin-feedback-filter-${f || 'all'}`}
      >
        {f ? t(`admin.feedback.status.${f}`) : t('admin.status.all')}
      </button>
    {/each}
    <span class="fb-sep" aria-hidden="true"></span>
    {#each KINDS as k (k || 'all')}
      <button
        type="button"
        class="ins-btn"
        class:on={kindFilter === k}
        aria-pressed={kindFilter === k}
        onclick={() => { kindFilter = k; focusedIdx = 0; issueDraft = null; }}
        data-testid={`admin-feedback-kind-${k || 'all'}`}
      >
        {k ? t(`feedbackForm.kind.${k}`) : copy.feedbackAllKinds}
      </button>
    {/each}
    {#if sender !== null}
      <span class="ins-tag accent" data-testid="admin-feedback-sender">
        {tp('admin.feedback.senderFilter', { sender })}
        <button type="button" class="ins-chip-x" aria-label={t('admin.projects.clearOwner')}
          onclick={() => adminFeedback.load({ account_id: undefined, owner_label: undefined, offset: 0 })}>✕</button>
      </span>
    {/if}
  </div>

  <div class="fb-meta-bar">
    <p class="fb-shortcuts">{copy.feedbackShortcuts}</p>
    {#if kindFilter && adminFeedback.rows.length > 0}
      <span class="fb-page-filter-note" data-testid="admin-feedback-page-filter-note">
        {fmtOps(copy.feedbackPageFiltered, { shown: visibleRows.length, pageCount: adminFeedback.rows.length })}
      </span>
    {/if}
  </div>

  {#if adminFeedback.error}<div class="ins-banner" role="alert">{adminErrorText(adminFeedback.error)}</div>{/if}
  {#if actionError}<div class="ins-banner" role="alert">{adminErrorText(actionError)}</div>{/if}

  {#if visibleRows.length === 0}
    <p class="ins-muted" data-testid="admin-feedback-empty">
      {#if adminFeedback.loading}
        {t('admin.loading')}
      {:else if kindFilter && adminFeedback.rows.length > 0}
        {copy.feedbackPageEmpty}
      {:else}
        {t('admin.feedback.empty')}
      {/if}
    </p>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <ul
      class="ins-feed"
      tabindex="0"
      aria-label={t('admin.feedback.title')}
      onkeydown={onListKeydown}
      data-testid="admin-feedback-list"
    >
      {#each visibleRows as f, idx (f.id)}
        {@const modelLink = httpUrl(f.model_link)}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <li
          class="ins-feed-item"
          class:new={f.status === 'new'}
          class:fb-focused={idx === focusedIdx}
          onclick={() => (focusedIdx = idx)}
          onfocusin={() => (focusedIdx = idx)}
          data-testid="admin-feedback-item"
        >
          <div class="ins-feed-meta">
            <span class="ins-tag accent">{t(`feedbackForm.kind.${f.kind}`)}</span>
            <span class="ins-tag">{t(`admin.feedback.status.${f.status}`)}</span>
            <span>{f.account ? `${f.account.name} · ${f.account.email}` : '—'}</span>
            <span>{formatDateTime(f.inserted_at)}</span>
            {#if f.page}<span class="ins-mono">{f.page}</span>{/if}
            {#if f.app_version}<span class="ins-mono">v{f.app_version}</span>{/if}
          </div>
          <p class="ins-feed-msg">{f.message}</p>
          {#if f.kind === 'ai_tokens' && f.account}
            <FeedbackAiGrant request={f} accountId={f.account.id} />
          {/if}
          <div class="ins-feed-actions">
            {#each ['read', 'done', 'new'] as const as s (s)}
              {#if f.status !== s}
                <button type="button" class="ins-btn" onclick={() => mark(f.id, s)} data-testid={`admin-feedback-mark-${s}`}>{t(`admin.feedback.mark.${s}`)}</button>
              {/if}
            {/each}
            {#if f.kind !== 'ai_tokens'}
              <button
                type="button"
                class="ins-btn"
                onclick={() => openIssueReview(f)}
                data-testid="admin-feedback-github"
              >{copy.feedbackOpenIssue}</button>
            {/if}
            {#if modelLink}<a href={modelLink} target="_blank" rel="noopener noreferrer" data-testid="admin-feedback-model">{t('admin.feedback.openModel')}</a>{/if}
            {#if f.account}<a href={reply(f)} data-testid="admin-feedback-reply">{t('admin.feedback.reply')}</a>{/if}
          </div>

          {#if issueDraft && issueDraft.feedbackId === f.id}
            <div class="fb-draft" data-testid="admin-feedback-issue-draft">
              <div class="fb-draft-head">
                <strong>{copy.feedbackIssueReviewTitle}</strong>
                <p class="fb-draft-hint">{copy.feedbackIssueReviewHint}</p>
              </div>
              <label class="fb-draft-field">
                <span>{copy.feedbackIssueTitleLabel}</span>
                <input
                  type="text"
                  bind:value={issueDraft.draft.title}
                  data-testid="admin-feedback-issue-title"
                />
              </label>
              <label class="fb-draft-field">
                <span>{copy.feedbackIssueBodyLabel}</span>
                <textarea
                  rows="6"
                  bind:value={issueDraft.draft.body}
                  data-testid="admin-feedback-issue-body"
                ></textarea>
              </label>
              <div class="fb-draft-actions">
                <a
                  href={buildGitHubIssueUrlFromDraft(issueDraft.draft)}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="ins-btn on fb-issue-link"
                  onclick={() => (issueDraft = null)}
                  data-testid="admin-feedback-github-confirm"
                >{copy.feedbackIssueConfirm}</a>
                <button
                  type="button"
                  class="ins-btn"
                  onclick={() => (issueDraft = null)}
                  data-testid="admin-feedback-github-cancel"
                >{copy.feedbackIssueCancel}</button>
              </div>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}

  <nav class="ins-pager" aria-label={t('admin.users.pagination')}>
    <span>{tp('admin.users.range', { from: adminFeedback.total ? offset + 1 : 0, to: Math.min(offset + PAGE_SIZE, adminFeedback.total), total: adminFeedback.total })}</span>
    <span>
      <button type="button" class="ins-btn" disabled={offset === 0} onclick={() => { issueDraft = null; focusedIdx = 0; void adminFeedback.load({ offset: Math.max(0, offset - PAGE_SIZE) }); }}>{t('admin.users.prev')}</button>
      <button type="button" class="ins-btn" disabled={offset + PAGE_SIZE >= adminFeedback.total} onclick={() => { issueDraft = null; focusedIdx = 0; void adminFeedback.load({ offset: offset + PAGE_SIZE }); }}>{t('admin.users.next')}</button>
    </span>
  </nav>
</section>

<style>
  .fb-head { justify-content: space-between; align-items: center; }
  .fb-head-left { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
  .fb-sep { width: 1px; height: 18px; background: var(--st-hair-strong); margin: 0 2px; }
  .fb-meta-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-top: -6px; }
  .fb-shortcuts { margin: 0; font-family: var(--st-mono); font-size: 0.72rem; color: var(--st-text-2); }
  .fb-page-filter-note { font-size: 0.74rem; color: var(--st-accent); font-weight: 500; }
  .ins-feed:focus-visible { outline: 1px dashed var(--st-accent); outline-offset: 4px; border-radius: var(--st-radius); }
  .fb-focused { outline: 1px solid color-mix(in srgb, var(--st-accent) 65%, transparent); }
  .fb-issue-link { text-decoration: none; }
  .fb-draft {
    margin-top: 10px;
    padding: 12px;
    border-radius: var(--st-radius);
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .fb-draft-head strong { display: block; font-size: 0.82rem; color: var(--st-text); }
  .fb-draft-hint { margin: 2px 0 0; font-size: 0.74rem; color: var(--st-text-2); }
  .fb-draft-field { display: flex; flex-direction: column; gap: 4px; font-size: 0.74rem; color: var(--st-text-2); }
  .fb-draft-field input,
  .fb-draft-field textarea {
    width: 100%;
    padding: 6px 8px;
    border-radius: var(--st-radius);
    border: 1px solid var(--st-hair-strong);
    background: var(--st-surface);
    color: var(--st-text);
    font-family: var(--st-mono);
    font-size: 0.76rem;
    box-sizing: border-box;
  }
  .fb-draft-actions { display: flex; gap: 8px; flex-wrap: wrap; }
</style>
