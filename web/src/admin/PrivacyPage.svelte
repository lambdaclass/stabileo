<script lang="ts">
  import { onMount } from 'svelte';
  import { i18n } from '../lib/i18n';
  import { adminAuth } from './admin-auth.svelte';
  import { adminErrorText } from './error-text';
  import { formatDateTime } from './format';
  import { privacyCopy, fill } from './privacy-copy';
  import { adminPrivacyApi, type PrivacyKind, type PrivacyRequestDetail, type PrivacyRequestRow, type PrivacyTask } from '../lib/api/admin-privacy';
  import type { ErasureImpact } from '../lib/api/privacy';

  const copy = $derived(privacyCopy(i18n.locale));
  const KINDS: PrivacyKind[] = ['erasure', 'access', 'objection', 'cancellation', 'withdrawal'];

  let filter = $state<'open' | 'overdue' | 'all'>('open');
  let kindFilter = $state<PrivacyKind | ''>('');
  let rows = $state<PrivacyRequestRow[]>([]);
  let total = $state(0);
  let error = $state<string | null>(null);
  let busy = $state(false);

  let selected = $state<PrivacyRequestDetail | null>(null);
  let impact = $state<ErasureImpact | null>(null);
  let registering = $state(false);

  let form = $state({ kind: 'erasure' as PrivacyKind, received_at: '', contact_email: '', account_email: '', account_id: '', notes: '' });
  let verifyMethod = $state('registered_mailbox');
  let verifyNote = $state('');
  let typedReference = $state('');
  let reviewReason = $state('');
  let closeReason = $state('');
  let receiptSentAt = $state('');
  let taskNotes = $state<Record<string, string>>({});

  async function load() {
    error = null;
    try {
      const params: Record<string, string> = filter === 'open' ? { status: 'open' } : filter === 'overdue' ? { overdue: 'true' } : {};
      if (kindFilter) params.kind = kindFilter;
      const page = await adminAuth.call(() => adminPrivacyApi.list({ ...params, limit: 100 }));
      rows = page.data;
      total = page.meta.total;
    } catch (e) {
      error = adminErrorText(e);
    }
  }

  async function run<T>(call: () => Promise<T>, after?: (value: T) => void) {
    if (busy) return;
    busy = true;
    error = null;
    try {
      const value = await adminAuth.call(call);
      after?.(value);
    } catch (e) {
      error = adminErrorText(e);
    } finally {
      busy = false;
    }
  }

  function show(detail: PrivacyRequestDetail) {
    selected = detail;
    impact = null;
    typedReference = '';
    verifyNote = '';
    reviewReason = '';
    closeReason = '';
    receiptSentAt = '';
    taskNotes = Object.fromEntries(detail.tasks.map((task) => [task.id, task.note ?? '']));
    void load();
  }

  function open(row: PrivacyRequestRow) {
    void run(() => adminPrivacyApi.get(row.id), show);
  }

  function register(e: SubmitEvent) {
    e.preventDefault();
    const input = {
      kind: form.kind,
      channel: 'email' as const,
      received_at: form.received_at ? new Date(form.received_at).toISOString() : undefined,
      contact_email: form.contact_email.trim() || undefined,
      account_email: form.account_email.trim() || undefined,
      account_id: form.account_id.trim() || undefined,
      notes: form.notes.trim() || undefined,
    };
    void run(() => adminPrivacyApi.register(input), (detail) => {
      registering = false;
      form = { kind: 'erasure', received_at: '', contact_email: '', account_email: '', account_id: '', notes: '' };
      show(detail);
    });
  }

  function saveTask(task: PrivacyTask, status: PrivacyTask['status']) {
    void run(() => adminPrivacyApi.updateTask(task.id, status, taskNotes[task.id] ?? ''), () => {
      if (selected) void run(() => adminPrivacyApi.get(selected!.id), show);
    });
  }

  const dt = (iso: string | null) => (iso ? formatDateTime(iso) : '—');
  const reachable = (s: string) => ['received', 'verified', 'restricted', 'needs_review', 'executed'].includes(s);

  onMount(() => {
    const params = new URLSearchParams(location.search);
    const account = params.get('account');
    if (account) {
      registering = true;
      form.account_id = account;
    }
    void load();
  });
</script>

<section class="ins" aria-labelledby="privacy-title" data-testid="admin-privacy">
  <div class="ins-head">
    <div>
      <h1 id="privacy-title" class="ins-h1">{copy.title}</h1>
      <span class="ins-sub">{fill(copy.sub, { count: total })}</span>
    </div>
    <button type="button" class="ins-btn" onclick={() => (registering = !registering)} data-testid="privacy-register-open">{copy.register}</button>
  </div>
  <p class="ins-explain">{copy.explain}</p>

  <div class="ins-toolbar" role="group">
    {#each ['open', 'overdue', 'all'] as const as f (f)}
      <button type="button" class="ins-btn" class:active={filter === f} aria-pressed={filter === f} onclick={() => { filter = f; void load(); }} data-testid="privacy-filter-{f}">
        {f === 'open' ? copy.filterOpen : f === 'overdue' ? copy.filterOverdue : copy.filterAll}
      </button>
    {/each}
    <label>
      <span class="ins-muted">{copy.filterKind}</span>
      <select class="ins-input" bind:value={kindFilter} onchange={() => void load()} data-testid="privacy-filter-kind">
        <option value="">{copy.allKinds}</option>
        {#each KINDS as k (k)}<option value={k}>{copy.kinds[k]}</option>{/each}
      </select>
    </label>
  </div>

  {#if error}<p class="ins-banner" role="alert" data-testid="privacy-error">{error}</p>{/if}

  {#if registering}
    <form class="ins-panel privacy-form" onsubmit={register} data-testid="privacy-register-form">
      <h2>{copy.formTitle}</h2>
      <label>{copy.formKind}
        <select class="ins-input" bind:value={form.kind} data-testid="privacy-form-kind">
          {#each KINDS as k (k)}<option value={k}>{copy.kinds[k]}</option>{/each}
        </select>
      </label>
      <label>{copy.formReceived}
        <input class="ins-input" type="datetime-local" bind:value={form.received_at} data-testid="privacy-form-received" />
        <span class="ins-muted">{copy.formReceivedHint}</span>
      </label>
      <label>{copy.formContact}<input class="ins-input" type="email" bind:value={form.contact_email} data-testid="privacy-form-contact" /></label>
      <label>{copy.formAccountEmail}
        <input class="ins-input" type="email" bind:value={form.account_email} data-testid="privacy-form-account-email" />
        <span class="ins-muted">{copy.formAccountEmailHint}</span>
      </label>
      <label>{copy.formAccountId}<input class="ins-input ins-mono" bind:value={form.account_id} data-testid="privacy-form-account-id" /></label>
      <label>{copy.formNotes}
        <textarea class="ins-input" rows="3" bind:value={form.notes} data-testid="privacy-form-notes"></textarea>
        <span class="ins-muted">{copy.formNotesHint}</span>
      </label>
      <div class="privacy-actions">
        <button type="button" class="ins-btn" onclick={() => (registering = false)}>{copy.cancel}</button>
        <button type="submit" class="ins-btn" disabled={busy} data-testid="privacy-form-submit">{busy ? copy.working : copy.formSubmit}</button>
      </div>
    </form>
  {/if}

  <div class="ins-table-wrap">
    <table class="ins-table" data-testid="privacy-table">
      <thead><tr><th>{copy.colReference}</th><th>{copy.colKind}</th><th>{copy.colChannel}</th><th>{copy.colStatus}</th><th>{copy.colReceived}</th><th>{copy.colDue}</th></tr></thead>
      <tbody>
        {#each rows as row (row.id)}
          <tr class:selected={selected?.id === row.id}>
            <td><button type="button" class="privacy-ref" onclick={() => open(row)} data-testid="privacy-row">{row.reference}</button></td>
            <td>{copy.kinds[row.kind] ?? row.kind}</td>
            <td>{copy.channels[row.channel] ?? row.channel}</td>
            <td>{copy.statuses[row.status] ?? row.status}</td>
            <td>{dt(row.received_at)}</td>
            <td>{dt(row.due_at)} {#if row.overdue}<span class="ins-tag privacy-overdue">{copy.overdue}</span>{/if}</td>
          </tr>
        {:else}
          <tr><td colspan="6" class="ins-muted">{copy.empty}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>

  {#if selected}
    {@const r = selected}
    <article class="ins-panel privacy-detail" data-testid="privacy-detail" data-status={r.status}>
      <div class="privacy-detail-head">
        <h2 class="ins-mono">{r.reference}</h2>
        <button type="button" class="ins-btn" onclick={() => (selected = null)}>{copy.close}</button>
      </div>
      <p><strong>{copy.kinds[r.kind]}</strong> · {copy.channels[r.channel]} · {copy.statuses[r.status]}</p>
      <p>{copy.detailMatch}: <span data-testid="privacy-match">{copy.match[r.match.status]}</span>{#if r.match.account_id} <span class="ins-mono">{r.match.account_id}</span>{/if}</p>
      {#if r.contact_email}<p>{copy.formContact}: <span class="ins-mono">{r.contact_email}</span></p>{/if}
      {#if r.open_duplicates > 0}<p class="ins-notice">{fill(copy.duplicates, { count: r.open_duplicates })}</p>{/if}
      {#if r.identifiers_purged_at}<p class="ins-muted">{fill(copy.identifiersPurged, { date: dt(r.identifiers_purged_at) })}</p>{/if}
      <p class="ins-muted">{copy.stageTimes}: {copy.colReceived} {dt(r.received_at)} · {copy.colDue} {dt(r.due_at)}{#if r.verified_at} · {copy.statuses.verified} {dt(r.verified_at)}{/if}{#if r.restricted_at} · {copy.statuses.restricted} {dt(r.restricted_at)}{/if}{#if r.executed_at} · {copy.statuses.executed} {dt(r.executed_at)}{/if}{#if r.closed_at} · {copy.statuses.closed} {dt(r.closed_at)}{/if}</p>
      {#if r.verification_method}<p>{copy.verifiedBy}: {copy.methods[r.verification_method] ?? r.verification_method}</p>{/if}
      {#if r.notes}<pre class="privacy-notes">{r.notes}</pre>{/if}

      {#if r.status === 'received'}
        <section class="privacy-step" data-testid="privacy-verify">
          <h3>{copy.verifyTitle}</h3>
          <select class="ins-input" bind:value={verifyMethod} data-testid="privacy-verify-method">
            {#each Object.entries(copy.methods).filter(([m]) => m !== 'google_reauth') as [m, label] (m)}<option value={m}>{label}</option>{/each}
          </select>
          <label>{copy.verifyNote}<textarea class="ins-input" rows="2" bind:value={verifyNote} data-testid="privacy-verify-note"></textarea></label>
          <span class="ins-muted">{copy.verifyNoteHint}</span>
          <button type="button" class="ins-btn" disabled={busy || !verifyNote.trim()} onclick={() => run(() => adminPrivacyApi.verify(r.id, verifyMethod, verifyNote), show)} data-testid="privacy-verify-submit">{copy.verifySubmit}</button>
        </section>
      {/if}

      {#if r.kind === 'erasure' && r.match.account_id && ['received', 'verified', 'restricted'].includes(r.status)}
        <section class="privacy-step" data-testid="privacy-impact">
          <h3>{copy.impactTitle}</h3>
          {#if !impact}
            <button type="button" class="ins-btn" disabled={busy} onclick={() => run(() => adminPrivacyApi.impact(r.id), (v) => (impact = v))} data-testid="privacy-impact-load">{copy.impactLoad}</button>
          {:else}
            <table class="ins-table">
              <tbody>
                {#each impact.categories.filter((c) => c.count > 0) as c (c.key)}
                  <tr><td>{copy.categories[c.key] ?? c.key}</td><td class="ins-mono">{c.count}</td><td>{copy.actions[c.action] ?? c.action}</td></tr>
                {/each}
              </tbody>
            </table>
            {#each impact.blockers as b (b)}<p class="ins-banner" data-testid="privacy-blocker">{copy.blockers[b] ?? b}</p>{/each}
            {#each impact.reviews as rv (rv)}<p class="ins-notice">{copy.reviews[rv] ?? rv}</p>{/each}
            {#each impact.warnings as w (w)}<p class="ins-notice">{copy.warnings[w] ?? w}</p>{/each}
          {/if}
        </section>
      {/if}

      {#if r.kind === 'erasure' && r.status === 'verified'}
        <section class="privacy-step">
          <h3>{copy.restrictTitle}</h3>
          <p class="ins-muted">{copy.restrictBody}</p>
          <button type="button" class="ins-btn" disabled={busy} onclick={() => run(() => adminPrivacyApi.restrict(r.id), show)} data-testid="privacy-restrict">{copy.restrictSubmit}</button>
        </section>
      {/if}

      {#if r.kind === 'erasure' && r.status === 'restricted'}
        <section class="privacy-step">
          <h3>{copy.executeTitle}</h3>
          <p class="ins-muted">{copy.executeBody}</p>
          <label>{copy.executeTypeReference}<input class="ins-input ins-mono" bind:value={typedReference} autocomplete="off" data-testid="privacy-execute-reference" /></label>
          <button type="button" class="ins-btn privacy-danger" disabled={busy || typedReference.trim().toUpperCase() !== r.reference} onclick={() => run(() => adminPrivacyApi.execute(r.id, typedReference), show)} data-testid="privacy-execute">{copy.executeSubmit}</button>
        </section>
      {/if}

      {#if r.status === 'needs_review'}
        <section class="privacy-step" data-testid="privacy-review">
          <h3>{copy.reviewTitle}</h3>
          {#each r.review_reasons as rv (rv)}<p class="ins-notice">{copy.reviews[rv] ?? rv}</p>{/each}
          <p class="ins-muted">{copy.reviewBody}</p>
          <label>{copy.reviewReason}<textarea class="ins-input" rows="2" bind:value={reviewReason} data-testid="privacy-review-reason"></textarea></label>
          <div class="privacy-actions">
            <button type="button" class="ins-btn" disabled={busy || !reviewReason.trim()} onclick={() => run(() => adminPrivacyApi.review(r.id, 'pseudonymize', reviewReason), show)} data-testid="privacy-review-pseudonymize">{copy.reviewPseudonymize}</button>
            <button type="button" class="ins-btn privacy-danger" disabled={busy || !reviewReason.trim()} onclick={() => run(() => adminPrivacyApi.review(r.id, 'erase', reviewReason), show)} data-testid="privacy-review-erase">{copy.reviewErase}</button>
          </div>
        </section>
      {/if}

      {#if Object.keys(r.results).length}
        <section class="privacy-step">
          <h3>{copy.resultsTitle}</h3>
          <table class="ins-table" data-testid="privacy-results">
            <tbody>
              {#each Object.entries(r.results) as [key, v] (key)}
                <tr><td>{copy.categories[key] ?? key}</td><td class="ins-mono">{v.count}</td><td>{copy.actions[v.action] ?? v.action}{#if v.reason} · {v.reason}{/if}</td></tr>
              {/each}
            </tbody>
          </table>
        </section>
      {/if}

      {#if r.tasks.length}
        <section class="privacy-step" data-testid="privacy-tasks">
          <h3>{copy.tasksTitle}</h3>
          {#each r.tasks as task (task.id)}
            <div class="privacy-task" data-system={task.system} data-status={task.status}>
              <p><strong>{copy.systems[task.system] ?? task.system}</strong> · {copy.taskActions[task.action] ?? task.action} · {copy.taskStatuses[task.status]}{#if Object.keys(task.details).length} · <span class="ins-mono">{JSON.stringify(task.details)}</span>{/if}</p>
              <label>{copy.taskNote}<input class="ins-input" bind:value={taskNotes[task.id]} data-testid="privacy-task-note" /></label>
              <div class="privacy-actions">
                {#each ['done', 'not_applicable', 'failed'] as const as s (s)}
                  <button type="button" class="ins-btn" disabled={busy || task.status === s} onclick={() => saveTask(task, s)} data-testid="privacy-task-{s}">{copy.taskStatuses[s]}</button>
                {/each}
              </div>
            </div>
          {/each}
        </section>
      {/if}

      {#if reachable(r.status)}
        <section class="privacy-step">
          <label>{copy.receiptSent}<input class="ins-input" type="datetime-local" bind:value={receiptSentAt} data-testid="privacy-receipt-sent" /></label>
          <span class="ins-muted">{copy.receiptSentHint}{#if r.receipt_sent_at} ({dt(r.receipt_sent_at)}){/if}</span>
          <button type="button" class="ins-btn" disabled={busy || !receiptSentAt} onclick={() => run(() => adminPrivacyApi.update(r.id, { receipt_sent_at: new Date(receiptSentAt).toISOString() }), show)}>{copy.receiptSentSave}</button>
        </section>
        <section class="privacy-step">
          <h3>{copy.closeTitle}</h3>
          <label>{copy.closeReason}<input class="ins-input" bind:value={closeReason} data-testid="privacy-close-reason" /></label>
          <div class="privacy-actions">
            {#each Object.entries(copy.closeAs) as [status, label] (status)}
              <button type="button" class="ins-btn" disabled={busy || !closeReason.trim()} onclick={() => run(() => adminPrivacyApi.update(r.id, { status, reason: closeReason }), show)} data-testid="privacy-close-{status}">{label}</button>
            {/each}
          </div>
        </section>
      {/if}
    </article>
  {/if}
</section>

<style>
  .privacy-form, .privacy-detail { display: flex; flex-direction: column; gap: 10px; margin: 12px 0; }
  .privacy-form label, .privacy-step label { display: flex; flex-direction: column; gap: 4px; }
  .privacy-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
  .privacy-detail-head { display: flex; justify-content: space-between; align-items: center; }
  .privacy-step { display: flex; flex-direction: column; gap: 6px; padding-top: 10px; border-top: 1px solid var(--adm-hair, rgb(127 127 127 / 0.2)); }
  .privacy-task { display: flex; flex-direction: column; gap: 4px; padding: 6px 0; }
  .privacy-ref { padding: 0; background: none; border: none; color: inherit; font: inherit; font-family: var(--st-mono, monospace); cursor: pointer; text-decoration: underline; }
  .privacy-overdue { color: #b3261e; }
  .privacy-danger { border-color: #b3261e; color: #b3261e; }
  .privacy-notes { white-space: pre-wrap; font-size: 0.8rem; margin: 0; }
  tr.selected { outline: 1px solid var(--adm-accent, #e05a2b); }
</style>
