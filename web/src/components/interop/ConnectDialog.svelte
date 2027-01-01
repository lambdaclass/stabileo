<script lang="ts">
  import { combinationNameShown } from '../../lib/axes/case-names';
  import { onDestroy, untrack } from 'svelte';
  import { t, tp } from '../../lib/i18n';
  import { modelStore, uiStore } from '../../lib/store';
  import ExportDialog from '../export/ExportDialog.svelte';
  import DiffList from './DiffList.svelte';
  import IdeaChecks from './IdeaChecks.svelte';
  import type { IdeaCheckReport } from '../../lib/interop/connect/idea-checks';
  import { ConnectClient, ConnectError } from '../../lib/interop/connect/client';
  import type { Program, Session } from '../../lib/interop/connect/protocol';
  import type { Incoming, Outgoing } from '../../lib/interop/connect/flows';
  import type { ModelDiff } from '../../lib/interop/diff';
  import { findLink } from '../../lib/interop/link';
  import { groupFindings, type Finding } from '../../lib/interop/report';
  import { findingText } from '../../lib/interop/finding-text';

  let { open = $bindable(false) }: { open: boolean } = $props();

  const PROGRAM: Record<Program, string> = { staad: 'STAAD.Pro', revit: 'Revit', tekla: 'Tekla Structures', demo: 'Demo', idea: 'IDEA StatiCa', sap2000: 'SAP2000', etabs: 'ETABS' };

  type View = 'search' | 'absent' | 'pair' | 'sessions' | 'read' | 'diff' | 'send' | 'checks';
  let view = $state<View>('search');
  let client: ConnectClient | null = null;
  let sessions = $state<Session[]>([]);
  let code = $state('');
  let error = $state('');
  let busy = $state('');
  let session = $state<Session | null>(null);
  let incoming = $state.raw<Incoming | null>(null);
  let checks = $state.raw<IdeaCheckReport | null>(null);
  let diff = $state.raw<ModelDiff | null>(null);
  let accepted = $state(new Set<string>());
  let sendSections = $state(true);
  let sendForces = $state(false);
  let combination = $state<number | null>(null);
  let outgoing = $state.raw<(Outgoing & { connections?: number; combinations?: number }) | null>(null);
  let stopSessions: (() => void) | null = null;

  const docOf = (s: Session) => s.document.path || s.document.title;
  const linked = (s: Session) => !!findLink(modelStore.model, s.program, docOf(s));
  const combos = $derived(modelStore.model.combinations);

  $effect(() => {
    const shown = open;
    untrack(() => { if (shown) void start(); else stop(); });
  });
  onDestroy(stop);

  function stop() {
    stopSessions?.(); stopSessions = null;
    client?.close(); client = null;
    view = 'search'; error = ''; busy = ''; incoming = null; checks = null; diff = null; outgoing = null; session = null; code = '';
  }

  function fail(err: unknown) {
    const c = err instanceof ConnectError ? err.code : '';
    error = c === 'badCode' ? t('interop.connect.badCode') : c === 'tooManyTries' ? t('interop.connect.tooManyTries')
      : tp('interop.failed', { error: err instanceof Error ? err.message : String(err) });
  }

  async function start() {
    stop();
    view = 'search';
    client = new ConnectClient({ version: 'web' });
    client.onClose(() => { if (open) { error = t('interop.connect.lost'); view = 'absent'; } });
    const state = await client.connect();
    if (state === 'absent') { view = 'absent'; return; }
    if (state === 'unpaired') { view = 'pair'; return; }
    await listSessions();
  }

  async function pair() {
    if (!client) return;
    error = '';
    try { await client.pair(code); await listSessions(); } catch (err) { fail(err); }
  }

  async function listSessions() {
    if (!client) return;
    try {
      sessions = await client.sessions();
      stopSessions?.();
      stopSessions = client.onSessions((s) => { sessions = s; });
      view = 'sessions';
    } catch (err) { fail(err); }
  }

  async function readFrom(s: Session): Promise<Incoming | null> {
    if (!client) return null;
    busy = tp('interop.connect.reading', { program: PROGRAM[s.program] });
    error = '';
    try {
      const snap = await client.read(s.id);
      const { readSnapshot } = await import('../../lib/interop/connect/flows');
      return await readSnapshot(snap, s.program, docOf(s));
    } catch (err) { fail(err); return null; } finally { busy = ''; }
  }

  async function bringChecks(s: Session) {
    session = s; error = '';
    busy = tp('interop.connect.reading', { program: PROGRAM[s.program] });
    try {
      const snap = await client!.read(s.id);
      const { ideaCheckReport } = await import('../../lib/interop/connect/idea-checks');
      const report = ideaCheckReport(snap.data);
      if (!report) throw new Error('not IDEA StatiCa checks');
      checks = report;
      view = 'checks';
    } catch (err) { fail(err); } finally { busy = ''; }
  }

  async function bringResults(s: Session) {
    if (!client || (s.program !== 'sap2000' && s.program !== 'etabs')) return;
    session = s; error = '';
    busy = tp('interop.connect.readingResults', { program: PROGRAM[s.program] });
    try {
      const snap = await client.read(s.id, 'results');
      const { secondOpinion, resultsFromSnapshot, linkedProgram } = await import('../../lib/interop/second-opinion/state.svelte');
      const results = resultsFromSnapshot(snap.data, s.program);
      if (!results) throw new Error(`${PROGRAM[s.program]} sent no results`);
      secondOpinion.take(results, `${PROGRAM[s.program]}: ${s.document.title}`);
      if (linkedProgram()?.program === s.program) await secondOpinion.compare();
      secondOpinion.open = true;
      open = false;
    } catch (err) {
      if (err instanceof ConnectError && err.code === 'noResults') error = tp('interop.connect.noResults', { program: PROGRAM[s.program] });
      else fail(err);
    } finally { busy = ''; }
  }

  async function bring(s: Session) {
    if (s.program === 'idea') return bringChecks(s);
    session = s;
    const got = await readFrom(s);
    if (!got) return;
    incoming = got;
    if (linked(s)) {
      const { diffWithModel } = await import('../../lib/interop/update');
      diff = diffWithModel(got.model, { program: s.program, document: docOf(s) }).diff;
      accepted = new Set(diff.changes.map((c) => c.key));
      view = 'diff';
    } else view = 'read';
  }

  async function install() {
    if (!incoming || !session) return;
    const { installLinked } = await import('../../lib/interop/update');
    const n = installLinked(incoming.model, { program: session.program, document: docOf(session) });
    uiStore.toast(tp('interop.loaded', { format: PROGRAM[session.program], n: n.nodes, e: n.elements }) + (n.unplacedAreas ? ` ${tp('interop.unplacedAreas', { n: n.unplacedAreas })}` : ''), n.unplacedAreas ? 'info' : 'success');
    for (const ms of [200, 600]) setTimeout(() => window.dispatchEvent(new Event('stabileo-zoom-to-fit')), ms);
    view = 'sessions';
  }

  async function applyDiff() {
    if (!incoming || !session || !diff) return;
    const { applyChanges } = await import('../../lib/interop/update');
    const out = applyChanges(incoming.model, diff, accepted, { program: session.program, document: docOf(session) });
    const notes = [out.skipped.length ? tp('interop.diff.skipped', { n: out.skipped.length }) : '', out.unplacedAreas ? tp('interop.unplacedAreas', { n: out.unplacedAreas }) : ''].filter(Boolean);
    uiStore.toast([tp('interop.diff.applied', { n: out.applied }), ...notes].join(' '), notes.length ? 'info' : 'success');
    view = 'sessions';
  }

  async function prepareSend(s: Session) {
    session = s; outgoing = null; error = '';
    if (s.program === 'idea') {
      const { ideaOutgoing } = await import('../../lib/interop/connect/flows');
      try { outgoing = await ideaOutgoing(); } catch (err) { fail(err); }
      view = 'send';
      return;
    }
    const got = await readFrom(s);
    if (!got) return;
    incoming = got;
    const { hasForces } = await import('../../lib/interop/connect/flows');
    combination = combos.find((c) => hasForces(c.id))?.id ?? null;
    sendForces = false;
    view = 'send';
    await preview();
  }

  async function preview() {
    if (!incoming) return;
    try {
      const { outgoingFor } = await import('../../lib/interop/connect/flows');
      outgoing = await outgoingFor(incoming, { sections: sendSections, ...(sendForces && combination !== null ? { combination } : {}) });
    } catch (err) { fail(err); }
  }

  async function send() {
    if (!client || !session || !outgoing) return;
    busy = tp('interop.connect.writing', { program: PROGRAM[session.program] });
    try {
      const out = await client.write(session.id, outgoing.changes);
      uiStore.toast(tp('interop.connect.sent', { program: PROGRAM[session.program], n: out.applied }), 'success');
      view = 'sessions';
    } catch (err) { fail(err); } finally { busy = ''; }
  }

  const writesForces = (s: Session | null) => !!s && s.can.write.includes('forces');
  const findingGroups = (list: Finding[]) => groupFindings(list);
  const blocked = $derived(!!outgoing?.findings.some((f) => f.level === 'blocking'));
</script>

<ExportDialog bind:open width={660} title={t('interop.connect.title')} testid="connect-dialog">
  <p class="cx-intro">{t('interop.connect.intro')}</p>

  {#if view === 'search'}
    <p class="cx-note" role="status" data-testid="connect-searching">{t('interop.connect.searching')}</p>
  {:else if view === 'absent'}
    <div class="cx-box" data-testid="connect-absent">
      <strong>{t('interop.connect.absent')}</strong>
      <p>{t('interop.connect.absentHelp')}</p>
      <button type="button" onclick={start} data-testid="connect-retry">{t('interop.connect.retry')}</button>
    </div>
  {:else if view === 'pair'}
    <form class="cx-box" onsubmit={(e) => { e.preventDefault(); void pair(); }} data-testid="connect-pair">
      <p>{t('interop.connect.pairIntro')}</p>
      <div class="cx-row">
        <input bind:value={code} inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="000000" aria-label={t('interop.connect.code')} data-testid="connect-code" />
        <button type="submit" class="primary" disabled={code.replace(/\D/g, '').length !== 6} data-testid="connect-pair-go">{t('interop.connect.pair')}</button>
      </div>
    </form>
  {:else if view === 'sessions'}
    <h4 class="cx-h">{t('interop.connect.sessions')}</h4>
    {#if sessions.length === 0}
      <p class="cx-note" data-testid="connect-no-sessions">{t('interop.connect.noSessions')}</p>
    {:else}
      <ul class="cx-sessions">
        {#each sessions as s (s.id)}
          <li data-testid={`connect-session-${s.id}`}>
            <div class="cx-doc">
              <strong>{PROGRAM[s.program]} <small>{s.programVersion}</small></strong>
              <span title={s.document.path}>{s.document.title}</span>
              {#if linked(s)}<em>{t('interop.connect.linked')}</em>{/if}
            </div>
            <div class="cx-actions">
              <button type="button" onclick={() => bring(s)} disabled={!!busy || !s.can.read} data-testid={`connect-bring-${s.id}`}>{t(s.program === 'idea' ? 'interop.connect.bringChecks' : linked(s) ? 'interop.connect.update' : 'interop.connect.bring')}</button>
              <button type="button" onclick={() => prepareSend(s)} disabled={!!busy || !s.can.write.length || (!linked(s) && s.program !== 'idea')} data-testid={`connect-send-${s.id}`}>{t('interop.connect.send')}</button>
              {#if s.can.results}
                <button type="button" onclick={() => bringResults(s)} disabled={!!busy || !linked(s)} title={linked(s) ? '' : t('interop.connect.resultsNeedModel')} data-testid={`connect-results-${s.id}`}>{t('interop.connect.bringResults')}</button>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  {:else if view === 'checks' && checks}
    <IdeaChecks report={checks} />
  {:else if view === 'read' && incoming}
    <p class="cx-note" data-testid="connect-counts">{tp('interop.counts', { ...incoming.report.counts })}</p>
    {@render findingsList(incoming.report.findings)}
  {:else if view === 'diff' && incoming && diff}
    <h4 class="cx-h">{tp('interop.diff.title', { program: session ? PROGRAM[session.program] : '' })}</h4>
    {#if diff.changes.length === 0}
      <p class="cx-ok" data-testid="connect-diff-none">{t('interop.diff.none')}</p>
    {:else}
      <p class="cx-note">{t('interop.diff.keepNote')}</p>
      <DiffList {diff} incoming={incoming.model} bind:accepted />
    {/if}
    {@render findingsList(incoming.report.findings)}
  {:else if view === 'send' && session && session.program === 'idea'}
    <div class="cx-box">
      {#if outgoing}
        <p class="cx-note" data-testid="connect-send-count">{outgoing.combinations ? tp('interop.connect.ideaCount', { n: outgoing.connections ?? 0, m: outgoing.combinations }) : t('interop.connect.sendNoResults')}</p>
        {@render findingsList(outgoing.findings)}
      {/if}
    </div>
  {:else if view === 'send' && session}
    <div class="cx-box">
      <label class="cx-check"><input type="checkbox" bind:checked={sendSections} onchange={preview} data-testid="connect-send-sections" /> {t('interop.connect.sendSections')}</label>
      {#if writesForces(session)}
        <label class="cx-check">
          <input type="checkbox" bind:checked={sendForces} onchange={preview} disabled={combination === null} data-testid="connect-send-forces" /> {t('interop.connect.sendForces')}
          <select bind:value={combination} onchange={preview} disabled={!sendForces} data-testid="connect-send-combination">
            {#each combos as c (c.id)}<option value={c.id}>{combinationNameShown(c)}</option>{/each}
          </select>
        </label>
        {#if combination === null}<p class="cx-note">{t('interop.connect.sendNoResults')}</p>{/if}
      {/if}
      {#if outgoing}
        <p class="cx-note" data-testid="connect-send-count">{outgoing.count ? tp('interop.connect.sendCount', { n: outgoing.count, program: PROGRAM[session.program] }) : t('interop.connect.nothingToSend')}</p>
        {@render findingsList(outgoing.findings)}
      {/if}
    </div>
  {/if}

  {#if busy}<p class="cx-note" role="status">{busy}</p>{/if}
  {#if error}<p class="cx-error" role="alert" data-testid="connect-error">{error}</p>{/if}

  {#snippet actions()}
    {#if view === 'read' || view === 'diff' || view === 'send' || view === 'checks'}
      <button type="button" onclick={() => (view = 'sessions')} data-testid="connect-back">{t('interop.connect.back')}</button>
    {:else}
      <button type="button" onclick={() => (open = false)}>{t('ribbon.close')}</button>
    {/if}
    {#if view === 'read'}
      <button type="button" class="primary" onclick={install} disabled={!!incoming?.report.findings.some((f) => f.level === 'blocking')} title={t('interop.replaceTip')} data-testid="connect-open">{t('interop.open')}</button>
    {:else if view === 'diff' && diff?.changes.length}
      <button type="button" class="primary" onclick={applyDiff} disabled={accepted.size === 0} data-testid="connect-apply">{tp('interop.diff.apply', { n: accepted.size })}</button>
    {:else if view === 'send'}
      <button type="button" class="primary" onclick={send} disabled={!outgoing?.count || blocked || !!busy || (session?.program === 'idea' && !outgoing?.combinations)} data-testid="connect-send-go">{t('interop.connect.send')}</button>
    {/if}
  {/snippet}
</ExportDialog>

{#snippet findingsList(list: Finding[])}
  {@const groups = findingGroups(list)}
  {#if groups.length}
    <ul class="cx-findings" data-testid="connect-findings">
      {#each groups.slice(0, 30) as g}
        <li class={`lv-${g.level}`}>{findingText(g)}{#if g.count > 1}<em> ×{g.count}</em>{/if}</li>
      {/each}
    </ul>
  {/if}
{/snippet}

<style>
  .cx-intro, .cx-note, .cx-ok { margin: 0; font-size: 0.78rem; color: var(--st-text-2); }
  .cx-ok { color: var(--st-ok, var(--st-text-2)); }
  .cx-error { margin: 0; font-size: 0.78rem; color: var(--st-error, var(--st-warn)); }
  .cx-h { margin: 0; font-size: 0.8rem; font-weight: 600; }
  .cx-box { display: flex; flex-direction: column; gap: 8px; padding: 10px; border: 1px solid var(--st-hair); border-radius: var(--st-radius); background: var(--st-surface-2); font-size: 0.78rem; }
  .cx-box p { margin: 0; color: var(--st-text-2); }
  .cx-box button { align-self: flex-start; }
  .cx-row { display: flex; gap: 8px; }
  .cx-row input { width: 120px; font-size: 1rem; letter-spacing: 0.2em; text-align: center; padding: 4px 6px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: var(--st-surface); color: var(--st-text); }
  .cx-sessions { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .cx-sessions li { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 10px; border: 1px solid var(--st-hair); border-radius: var(--st-radius); background: var(--st-surface-2); }
  .cx-doc { display: flex; flex-direction: column; gap: 2px; min-width: 0; font-size: 0.78rem; }
  .cx-doc small { color: var(--st-text-3); font-weight: 400; }
  .cx-doc span { color: var(--st-text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cx-doc em { font-style: normal; font-size: 0.7rem; color: var(--st-ok, var(--st-text-3)); }
  .cx-actions { display: flex; gap: 6px; flex-shrink: 0; }
  .cx-actions button, .cx-box button { padding: 5px 10px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: var(--st-surface); color: var(--st-text); cursor: pointer; font-size: 0.76rem; }
  .cx-actions button:disabled { opacity: 0.5; cursor: default; }
  .cx-check { display: flex; align-items: center; gap: 6px; }
  .cx-findings { margin: 0; padding-left: 16px; font-size: 0.74rem; color: var(--st-text-2); display: flex; flex-direction: column; gap: 2px; }
  .cx-findings .lv-blocking { color: var(--st-error, var(--st-warn)); }
  .cx-findings em { font-style: normal; color: var(--st-text-3); }
</style>
