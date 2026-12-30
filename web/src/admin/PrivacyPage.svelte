<script lang="ts">
  import { onMount } from 'svelte';
  import { i18n } from '../lib/i18n';
  import { adminAuth } from './admin-auth.svelte';
  import { formatDateTime } from './format';
  import { privacyCopy, privacyErrorText, fill } from './privacy-copy';
  import {
    adminPrivacyApi,
    type ClosingCode,
    type DeliveryChannel,
    type DeliveryKind,
    type PrivacyKind,
    type PrivacyRequestDetail,
    type PrivacyRequestRow,
    type PrivacyTask,
    type RegisterStatus,
    type TaskStatus,
  } from './privacy-api';
  import type { ErasureImpact } from '../lib/api/privacy';

  const copy = $derived(privacyCopy(i18n.locale));
  const KINDS: PrivacyKind[] = ['erasure', 'access', 'objection', 'cancellation', 'withdrawal'];
  const PAGE = 50;
  const SAME_PERSON = 'same_person_confirmed';
  const CONTRACT: PrivacyKind[] = ['cancellation', 'withdrawal'];
  const CLOSED = ['closed', 'rejected', 'cancelled'];
  const EVIDENCE: Record<TaskStatus, string[]> = {
    pending: [],
    done: ['provider_confirmation', 'system_check', 'records_checked', 'message_sent'],
    not_applicable: ['system_not_used', 'no_data_found', 'outside_scope'],
    failed: [],
  };
  const CHANNELS: DeliveryChannel[] = ['email', 'profile', 'form', 'post', 'other'];
  const CODES: ClosingCode[] = ['done', 'no_account', 'unverified', 'duplicate', 'withdrawn_by_requester', 'out_of_scope', 'other'];

  let filter = $state<'open' | 'overdue' | 'all'>('open');
  let kindFilter = $state<PrivacyKind | ''>('');
  let offset = $state(0);
  let rows = $state<PrivacyRequestRow[]>([]);
  let total = $state(0);
  let externalRecord = $state<RegisterStatus | null>(null);
  let error = $state<string | null>(null);
  let busy = $state(false);

  let selected = $state<PrivacyRequestDetail | null>(null);
  let impact = $state<ErasureImpact | null>(null);
  let registering = $state(false);

  let form = $state({ kind: 'erasure' as PrivacyKind, received_at: '', contact_email: '', account_email: '', account_id: '', notes: '' });
  let verifyMethod = $state('registered_mailbox');
  let verifyNote = $state('');
  let linkAccount = $state('');
  let typedReference = $state('');
  let review = $state<Record<string, { decision: string; basis: string; note: string; reference: string; items: string[] }>>({});
  let tasksDraft = $state<Record<string, { status: TaskStatus; evidence: string; note: string }>>({});
  let delivery = $state({ kind: 'receipt' as DeliveryKind, at: '', channel: 'email' as DeliveryChannel, code: '' });
  let closing = $state({ code: 'done' as ClosingCode, reason: '' });

  async function load() {
    try {
      const params: Record<string, string | number> = filter === 'open' ? { status: 'open' } : filter === 'overdue' ? { overdue: 'true' } : {};
      if (kindFilter) params.kind = kindFilter;
      const page = await adminAuth.call(() => adminPrivacyApi.list({ ...params, limit: PAGE, offset }));
      rows = page.data;
      total = page.meta.total;
      externalRecord = page.meta.register ?? null;
    } catch (e) {
      error = privacyErrorText(e, copy);
    }
  }

  function refilter(next: () => void) {
    next();
    offset = 0;
    void load();
  }

  function page(delta: number) {
    offset = Math.max(0, offset + delta * PAGE);
    void load();
  }

  // One action at a time; what it answers is shown and the list refreshed after `busy` is released.
  async function run<T>(call: () => Promise<T>, after?: (value: T) => void | Promise<void>) {
    if (busy) return;
    busy = true;
    error = null;
    let value: T | undefined;
    let ok = false;
    try {
      value = await adminAuth.call(call);
      ok = true;
    } catch (e) {
      error = privacyErrorText(e, copy);
    } finally {
      busy = false;
    }
    if (ok) await after?.(value as T);
  }

  // A refresh of the same request keeps what the operator was typing; another request starts clean.
  function show(detail: PrivacyRequestDetail) {
    const same = selected?.id === detail.id;
    selected = detail;
    if (!same) {
      impact = null;
      typedReference = '';
      verifyNote = '';
      linkAccount = '';
      delivery = { kind: detail.receipt_sent_at || !detail.ack_due_at ? 'answer' : 'receipt', at: '', channel: 'email', code: '' };
      const notFound = (detail.results?.profile as { action?: string } | undefined)?.action === 'not_found';
      closing = { code: detail.kind === 'erasure' && notFound ? 'no_account' : 'done', reason: '' };
    }
    review = Object.fromEntries(
      Object.keys(detail.review_options).map((code) => {
        const known = new Set(detail.review_items[code]?.map((item) => item.id));
        const typed = same ? review[code] : undefined;
        const options = detail.review_options[code];
        return [code, typed ? { ...typed, items: typed.items.filter((i) => known.has(i)) } : { decision: options.length === 1 ? options[0] : '', basis: '', note: '', reference: '', items: [] }];
      }),
    );
    tasksDraft = Object.fromEntries(
      detail.tasks.map((t) => [t.id, (same && t.status === 'pending' && tasksDraft[t.id]) || { status: t.status === 'pending' ? 'done' : t.status, evidence: t.evidence_kind ?? '', note: t.note ?? '' }]),
    );
    void load();
  }

  const refresh = () => (selected ? adminPrivacyApi.get(selected.id).then(show) : Promise.resolve());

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

  // Without an answer from the external record the order stays, and the request says so.
  async function execute(r: PrivacyRequestDetail) {
    await run(() => adminPrivacyApi.execute(r.id, typedReference), show);
    if (error) await adminAuth.call(() => adminPrivacyApi.get(r.id)).then(show, () => {});
  }

  function saveTask(task: PrivacyTask) {
    const draft = tasksDraft[task.id];
    void run(() => adminPrivacyApi.updateTask(task.id, task.action, draft.status, EVIDENCE[draft.status].length ? draft.evidence : null, draft.note), refresh);
  }

  function decide(r: PrivacyRequestDetail, code: string) {
    const d = review[code];
    void run(() => adminPrivacyApi.review(r.id, { code, decision: d.decision, basis: d.basis, note: d.note.trim() || undefined, items: choosing(r, code) ? d.items : undefined, confirm_reference: d.reference }), show);
  }

  const choosing = (r: PrivacyRequestDetail, code: string) => code in r.review_items && !['', 'keep'].includes(review[code].decision);

  function reviewReady(r: PrivacyRequestDetail, code: string) {
    const d = review[code];
    if (!d.decision || !d.basis || d.reference.trim().toUpperCase() !== r.reference) return false;
    return !choosing(r, code) || (d.items.length > 0 && d.basis === SAME_PERSON);
  }

  const localInput = (iso: string) => {
    const at = new Date(iso);
    return new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  };
  const latest = () => localInput(new Date().toISOString());
  function dateProblem(value: string, receivedAt: string | null = null) {
    if (!value) return null;
    if (new Date(value).getTime() > Date.now()) return copy.errors.date_future;
    return receivedAt && value < localInput(receivedAt) ? copy.errors.date_before : null;
  }
  // The input drops the seconds; within the minute it arrived, the hour of arrival is the answer's.
  const sentAt = (r: PrivacyRequestDetail) => new Date(Math.max(new Date(delivery.at).getTime(), new Date(r.received_at).getTime())).toISOString();

  const dt = (iso: string | null) => (iso ? formatDateTime(iso) : '—');
  const isOpen = (s: string) => !CLOSED.includes(s);
  const authTime = (r: PrivacyRequestDetail) => {
    const at = r.verification?.auth_time;
    return typeof at === 'number' ? formatDateTime(new Date(at * 1000).toISOString()) : null;
  };
  const taskReady = (task: PrivacyTask) => {
    const d = tasksDraft[task.id];
    if (!d) return false;
    const noted = d.note.trim().length >= 10;
    return d.status === 'failed' ? noted : EVIDENCE[d.status].includes(d.evidence) && noted;
  };

  const needsCode = (r: PrivacyRequestDetail) => CONTRACT.includes(r.kind) && delivery.kind !== 'answer';
  const deliveryReady = (r: PrivacyRequestDetail) =>
    !!delivery.at && !dateProblem(delivery.at, r.received_at) && (!needsCode(r) || delivery.code.trim().toUpperCase() === r.reference);

  function saveDelivery(r: PrivacyRequestDetail) {
    const code = needsCode(r) ? delivery.code.trim() : undefined;
    void run(() => adminPrivacyApi.delivery(r.id, delivery.kind, sentAt(r), delivery.channel, code), show);
  }

  // From a user's page: the erasure already open for that account, or the form with its id.
  function manage(account: string) {
    void run(() => adminPrivacyApi.list({ account_id: account, kind: 'erasure', status: 'open', limit: 1 }), (page) => {
      if (page.data[0]) return open(page.data[0]);
      registering = true;
      form.account_id = account;
    });
  }

  onMount(() => {
    const account = new URLSearchParams(location.search).get('account');
    if (account) manage(account);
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
      <button type="button" class="ins-btn" class:active={filter === f} aria-pressed={filter === f} onclick={() => refilter(() => (filter = f))} data-testid="privacy-filter-{f}">
        {f === 'open' ? copy.filterOpen : f === 'overdue' ? copy.filterOverdue : copy.filterAll}
      </button>
    {/each}
    <label>
      <span class="ins-muted">{copy.filterKind}</span>
      <select class="ins-input" bind:value={kindFilter} onchange={() => refilter(() => {})} data-testid="privacy-filter-kind">
        <option value="">{copy.allKinds}</option>
        {#each KINDS as k (k)}<option value={k}>{copy.kinds[k]}</option>{/each}
      </select>
    </label>
  </div>

  {#if externalRecord?.status === 'failing'}
    <p class="ins-banner" role="status" data-testid="privacy-register-failing">
      {externalRecord.problem && externalRecord.problem !== 'unreachable' ? fill(copy.registerProblem, { problem: externalRecord.problem }) : fill(copy.registerDown, { date: dt(externalRecord.seen_at) })}
    </p>
  {/if}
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
        <input class="ins-input" type="datetime-local" max={latest()} bind:value={form.received_at} data-testid="privacy-form-received" />
        {#if dateProblem(form.received_at)}<span class="privacy-overdue" role="alert" data-testid="privacy-form-received-error">{dateProblem(form.received_at)}</span>{/if}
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
        <button type="submit" class="ins-btn" disabled={busy || !!dateProblem(form.received_at)} data-testid="privacy-form-submit">{busy ? copy.working : copy.formSubmit}</button>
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
            <td>
              {copy.statuses[row.status] ?? row.status}
              {#if row.pending_tasks > 0 && isOpen(row.status)}<span class="ins-muted privacy-pending" data-testid="privacy-pending-tasks">{fill(copy.pendingTasks, { count: row.pending_tasks })}</span>{/if}
            </td>
            <td>{dt(row.received_at)}</td>
            <td>
              {dt(row.due_at)}
              {#each row.late as l (l)}<span class="ins-tag privacy-overdue" data-testid="privacy-late">{copy.late[l] ?? l}</span>{/each}
              {#if row.uncertain}<span class="ins-tag privacy-overdue" data-testid="privacy-row-uncertain">{copy.uncertain}</span>{/if}
            </td>
          </tr>
        {:else}
          <tr><td colspan="6" class="ins-muted">{copy.empty}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if total > PAGE}
    <div class="privacy-pager" data-testid="privacy-pager">
      <button type="button" class="ins-btn" disabled={offset === 0} onclick={() => page(-1)} data-testid="privacy-page-prev">{copy.pagePrev}</button>
      <span class="ins-muted" data-testid="privacy-page-range">{fill(copy.pageRange, { from: offset + 1, to: Math.min(offset + PAGE, total), total })}</span>
      <button type="button" class="ins-btn" disabled={offset + PAGE >= total} onclick={() => page(1)} data-testid="privacy-page-next">{copy.pageNext}</button>
    </div>
  {/if}

  {#if selected}
    {@const r = selected}
    <article class="ins-panel privacy-detail" data-testid="privacy-detail" data-status={r.status}>
      <div class="privacy-detail-head">
        <h2 class="ins-mono" data-testid="privacy-reference">{r.reference}</h2>
        <button type="button" class="ins-btn" onclick={() => (selected = null)}>{copy.close}</button>
      </div>
      <p><strong>{copy.kinds[r.kind]}</strong> · {copy.channels[r.channel]} · <span data-testid="privacy-status">{copy.statuses[r.status]}</span>{#if r.closing_code} · {copy.closedAs} {copy.closingCodes[r.closing_code]}{/if}</p>
      <p>{copy.detailMatch}: <span data-testid="privacy-match">{copy.match[r.match.status]}</span>{#if r.match.account_id} <span class="ins-mono">{r.match.account_id}</span>{/if}</p>
      {#if r.contact_email}<p>{copy.formContact}: <span class="ins-mono">{r.contact_email}</span></p>{/if}
      {#if r.subject_email && r.subject_email !== r.contact_email}<p>{copy.subject}: <span class="ins-mono">{r.subject_email}</span></p>{/if}
      {#if r.open_duplicates > 0}<p class="ins-notice">{fill(copy.duplicates, { count: r.open_duplicates })}</p>{/if}
      {#if r.identifiers_purged_at}<p class="ins-muted">{fill(copy.identifiersPurged, { date: dt(r.identifiers_purged_at) })}</p>{/if}
      <p class="ins-muted" data-testid="privacy-milestones">
        {copy.colReceived} {dt(r.received_at)}{#if r.ack_due_at} · {copy.ackDue} {dt(r.ack_due_at)}{/if} · {copy.answerDue} {dt(r.due_at)}{#if r.review_due_at} · {copy.reviewDue} {dt(r.review_due_at)}{/if}
      </p>
      {#if r.late.length}<p>{#each r.late as l (l)}<span class="ins-tag privacy-overdue">{copy.late[l] ?? l}</span>{/each}</p>{/if}
      {#if r.delays.length}<p>{#each r.delays as d (d)}<span class="ins-tag privacy-overdue" data-testid="privacy-delay">{copy.delays[d]}</span>{/each}</p>{/if}
      <p class="ins-muted">{copy.stageTimes}:{#if r.verified_at} {copy.statuses.verified} {dt(r.verified_at)}{/if}{#if r.restricted_at} · {copy.statuses.restricted} {dt(r.restricted_at)}{/if}{#if r.executed_at} · {copy.statuses.executed} {dt(r.executed_at)}{/if}{#if r.closed_at} · {copy.statuses.closed} {dt(r.closed_at)}{/if}</p>
      {#if r.ledger !== 'none'}<p class={r.ledger === 'recorded' ? 'ins-muted' : 'ins-banner'} data-testid="privacy-ledger" data-ledger={r.ledger}>{copy.ledger[r.ledger]}</p>{/if}
      {#if r.ordered}<p class="ins-notice" data-testid="privacy-ordered">{fill(copy.executionOrdered, { date: dt(r.ordered) })}</p>{/if}
      {#if r.uncertain}<p class="ins-banner" data-testid="privacy-uncertain">{copy.executionUncertain}</p>{/if}
      {#if r.results.restored_from_ledger}<p class="ins-notice" data-testid="privacy-restored">{copy.restoredRequest}</p>{/if}
      {#if r.verification_method}<p>{copy.verifiedBy}: {copy.methods[r.verification_method] ?? r.verification_method}{#if authTime(r)} · {copy.authTime} {authTime(r)}{/if}</p>{/if}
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

      {#if !r.account_id && ['received', 'verified'].includes(r.status)}
        <section class="privacy-step" data-testid="privacy-link">
          <h3>{copy.linkTitle}</h3>
          <p class="ins-muted">{copy.linkBody}</p>
          <input class="ins-input ins-mono" bind:value={linkAccount} placeholder={copy.formAccountId} data-testid="privacy-link-account" />
          <button type="button" class="ins-btn" disabled={busy || !linkAccount.trim()} onclick={() => run(() => adminPrivacyApi.link(r.id, linkAccount.includes('@') ? { account_email: linkAccount.trim() } : { account_id: linkAccount.trim() }), show)} data-testid="privacy-link-submit">{copy.linkSubmit}</button>
        </section>
      {/if}

      {#if r.kind === 'erasure' && !r.account_id && r.status === 'verified'}
        <section class="privacy-step" data-testid="privacy-no-account">
          <h3>{copy.noAccountTitle}</h3>
          <p class="ins-muted">{copy.noAccountBody}</p>
          <button type="button" class="ins-btn" disabled={busy} onclick={() => run(() => adminPrivacyApi.withoutAccount(r.id), show)} data-testid="privacy-no-account-submit">{copy.noAccountSubmit}</button>
        </section>
      {/if}

      {#if r.kind === 'erasure' && r.match.account_id && ['received', 'verified', 'restricted'].includes(r.status)}
        <section class="privacy-step" data-testid="privacy-impact">
          <h3>{copy.impactTitle}</h3>
          {#if !impact}
            <button type="button" class="ins-btn" disabled={busy} onclick={() => run(() => adminPrivacyApi.impact(r.id), (v) => { impact = v; })} data-testid="privacy-impact-load">{copy.impactLoad}</button>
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

      {#if r.kind === 'erasure' && r.status === 'verified' && r.account_id}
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
          <button type="button" class="ins-btn privacy-danger" disabled={busy || typedReference.trim().toUpperCase() !== r.reference} onclick={() => execute(r)} data-testid="privacy-execute">{copy.executeSubmit}</button>
        </section>
      {/if}

      {#if r.review_reasons.length}
        <section class="privacy-step" data-testid="privacy-review">
          <h3>{copy.reviewTitle}</h3>
          <p class="ins-muted">{copy.reviewBody}</p>
          {#each r.review_reasons as code (code)}
            {@const decided = r.results.review?.[code]}
            <div class="privacy-review-item" data-code={code} data-testid="privacy-review-{code}">
              <p class="ins-notice">{copy.reviews[code] ?? code}</p>
              {#if decided}
                <p data-testid="privacy-review-decided">{copy.reviewDecided}: {copy.decisions[decided.decision] ?? decided.decision} · {copy.bases[decided.basis] ?? decided.basis}{#if decided.erased?.length} · {fill(copy.itemsErased, { count: decided.erased.length })}{/if}{#if decided.restored} · {copy.restored}{/if}</p>
              {:else if review[code]}
                <label>{copy.reviewTitle}
                  <select class="ins-input" bind:value={review[code].decision} data-testid="privacy-review-decision">
                    {#if (r.review_options[code] ?? []).length > 1}<option value="" disabled>—</option>{/if}
                    {#each r.review_options[code] ?? [] as d (d)}<option value={d}>{copy.decisions[d] ?? d}</option>{/each}
                  </select>
                </label>
                {#if choosing(r, code)}
                  <fieldset class="privacy-items" data-testid="privacy-review-items">
                    <legend>{copy.itemsTitle}</legend>
                    <p class="ins-muted">{copy.itemsHint}</p>
                    {#each r.review_items[code] as item (item.id)}
                      <label class="privacy-item">
                        <input type="checkbox" value={item.id} bind:group={review[code].items} data-testid="privacy-review-item" />
                        <span>
                          {#if item.at}{dt(item.at)} · {/if}{item.kind ?? item.platform ?? ''}{#if item.event} · {item.event}{/if}{#if item.reason} · {copy.itemReasons[item.reason] ?? item.reason}{/if}
                          {#if item.excerpt}<span class="privacy-excerpt">{item.excerpt}</span>{/if}
                        </span>
                      </label>
                    {:else}
                      <p class="ins-muted">{copy.itemsNone}</p>
                    {/each}
                  </fieldset>
                {/if}
                <label>{copy.basisLabel}
                  <select class="ins-input" bind:value={review[code].basis} data-testid="privacy-review-basis">
                    <option value="" disabled>—</option>
                    {#each r.bases as b (b)}<option value={b} disabled={choosing(r, code) && b !== SAME_PERSON}>{copy.bases[b] ?? b}</option>{/each}
                  </select>
                </label>
                <label>{copy.reviewNote}<input class="ins-input" bind:value={review[code].note} data-testid="privacy-review-note" /></label>
                <label>{copy.executeTypeReference}<input class="ins-input ins-mono" bind:value={review[code].reference} autocomplete="off" data-testid="privacy-review-reference" /></label>
                <button type="button" class="ins-btn" disabled={busy || !reviewReady(r, code)} onclick={() => decide(r, code)} data-testid="privacy-review-submit">{copy.reviewSubmit}</button>
              {/if}
            </div>
          {/each}
        </section>
      {/if}

      {#if Object.keys(r.results).length}
        <section class="privacy-step">
          <h3>{copy.resultsTitle}</h3>
          <table class="ins-table" data-testid="privacy-results">
            <tbody>
              {#each Object.entries(r.results).filter(([key, v]) => key !== 'review' && v && typeof v === 'object' && 'action' in v) as [key, v] (key)}
                {@const item = v as { count: number; action: string }}
                <tr><td>{copy.categories[key] ?? key}</td><td class="ins-mono">{item.count}</td><td>{copy.actions[item.action] ?? item.action}</td></tr>
              {/each}
            </tbody>
          </table>
        </section>
      {/if}

      {#if r.tasks.length}
        <section class="privacy-step" data-testid="privacy-tasks">
          <h3>{copy.tasksTitle}</h3>
          {#each r.tasks as task (task.id)}
            {@const draft = tasksDraft[task.id]}
            <div class="privacy-task" data-system={task.system} data-status={task.status} data-testid="privacy-task">
              <p><strong>{copy.systems[task.system] ?? task.system}</strong> · {copy.taskActions[task.action] ?? task.action} · <span data-testid="privacy-task-status">{copy.taskStatuses[task.status]}</span>{#if task.evidence_kind} · {copy.evidence[task.evidence_kind] ?? task.evidence_kind}{/if}{#if Object.keys(task.details).length} · <span class="ins-mono">{JSON.stringify(task.details)}</span>{/if}</p>
              {#if task.action !== 'decide' && isOpen(r.status) && draft}
                <div class="privacy-task-form">
                  <select class="ins-input" bind:value={draft.status} data-testid="privacy-task-status-select">
                    {#each ['done', 'not_applicable', 'failed', 'pending'] as const as s (s)}<option value={s}>{copy.taskStatuses[s]}</option>{/each}
                  </select>
                  {#if EVIDENCE[draft.status].length}
                    <select class="ins-input" bind:value={draft.evidence} data-testid="privacy-task-evidence">
                      <option value="" disabled>{copy.evidenceLabel}</option>
                      {#each EVIDENCE[draft.status] as ev (ev)}<option value={ev}>{copy.evidence[ev] ?? ev}</option>{/each}
                    </select>
                  {/if}
                  <input class="ins-input" bind:value={draft.note} placeholder={copy.taskNote} data-testid="privacy-task-note" />
                  <button type="button" class="ins-btn" disabled={busy || (draft.status !== 'pending' && !taskReady(task))} onclick={() => saveTask(task)} data-testid="privacy-task-save">{copy.taskSave}</button>
                </div>
                <span class="ins-muted">{copy.taskNoteHint}</span>
              {/if}
            </div>
          {/each}
        </section>
      {/if}

      {#if isOpen(r.status)}
        <section class="privacy-step" data-testid="privacy-delivery">
          <h3>{copy.deliveryTitle}</h3>
          <p class="ins-muted">{copy.deliveryHint}</p>
          <p>
            {copy.deliveryReceipt}: {r.receipt_sent_at ? `${dt(r.receipt_sent_at)} · ${copy.deliveryChannels[r.receipt_channel ?? 'other']}` : '—'}
            · {copy.deliveryAnswer}: <span data-testid="privacy-answered">{r.answered_at ? `${dt(r.answered_at)} · ${copy.deliveryChannels[r.answer_channel ?? 'other']}` : '—'}</span>
          </p>
          <div class="privacy-task-form">
            <select class="ins-input" bind:value={delivery.kind} data-testid="privacy-delivery-kind">
              <option value="receipt">{copy.deliveryReceipt}</option>
              <option value="answer">{copy.deliveryAnswer}</option>
              <option value="both">{copy.deliveryBoth}</option>
            </select>
            <input class="ins-input" type="datetime-local" min={localInput(r.received_at)} max={latest()} bind:value={delivery.at} aria-label={copy.deliveryAt} data-testid="privacy-delivery-at" />
            <select class="ins-input" bind:value={delivery.channel} aria-label={copy.deliveryChannel} data-testid="privacy-delivery-channel">
              {#each CHANNELS as c (c)}<option value={c}>{copy.deliveryChannels[c]}</option>{/each}
            </select>
            {#if needsCode(r)}<input class="ins-input ins-mono" bind:value={delivery.code} placeholder={copy.deliveryCode} aria-label={copy.deliveryCode} autocomplete="off" data-testid="privacy-delivery-code" />{/if}
            <button type="button" class="ins-btn" disabled={busy || !deliveryReady(r)} onclick={() => saveDelivery(r)} data-testid="privacy-delivery-save">{copy.receiptSentSave}</button>
          </div>
          {#if dateProblem(delivery.at, r.received_at)}<p class="privacy-overdue" role="alert" data-testid="privacy-delivery-error">{dateProblem(delivery.at, r.received_at)}</p>{/if}
        </section>
        <section class="privacy-step" data-testid="privacy-close">
          <h3>{copy.closeTitle}</h3>
          <p class="ins-muted">{copy.closeHint}</p>
          <div class="privacy-task-form">
            <select class="ins-input" bind:value={closing.code} aria-label={copy.closeCode} data-testid="privacy-close-code">
              {#each CODES as c (c)}<option value={c}>{copy.closingCodes[c]}</option>{/each}
            </select>
            <input class="ins-input" bind:value={closing.reason} placeholder={copy.closeReason} data-testid="privacy-close-reason" />
            <button type="button" class="ins-btn" disabled={busy || !r.answered_at} onclick={() => run(() => adminPrivacyApi.close(r.id, closing.code, closing.reason.trim() || undefined), show)} data-testid="privacy-close-submit">{copy.closeSubmit}</button>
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
  .privacy-task-form { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .privacy-task-form .ins-input { flex: 1 1 10rem; }
  .privacy-review-item { display: flex; flex-direction: column; gap: 6px; padding: 6px 0; }
  .privacy-items { display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 8px 10px; border: 1px solid var(--adm-hair, rgb(127 127 127 / 0.2)); }
  .privacy-step .privacy-item { flex-direction: row; align-items: flex-start; gap: 8px; }
  .privacy-excerpt { display: block; white-space: pre-wrap; overflow-wrap: anywhere; opacity: 0.8; }
  .privacy-pending { margin-left: 0.5em; }
  .privacy-pending::before { content: '· '; }
  .privacy-pager { display: flex; gap: 8px; align-items: center; justify-content: flex-end; margin: 8px 0; }
  .privacy-ref { padding: 0; background: none; border: none; color: inherit; font: inherit; font-family: var(--st-mono, monospace); cursor: pointer; text-decoration: underline; }
  .privacy-overdue { color: #b3261e; }
  .privacy-danger { border-color: #b3261e; color: #b3261e; }
  .privacy-notes { white-space: pre-wrap; font-size: 0.8rem; margin: 0; }
  tr.selected { outline: 1px solid var(--adm-accent, #e05a2b); }
</style>
