<script lang="ts">
  import { onMount } from 'svelte';
  import InfoTip from '../components/InfoTip.svelte';
  import type { AiProviderAlert } from '../lib/api/admin';
  import { i18n } from '../lib/i18n';
  import { adminProvider } from './admin-provider.svelte';
  import { adminToast } from './admin-toast.svelte';
  import { fillCopy } from './autoresearch-copy';
  import { formatAgo } from './format';
  import { limitCopy } from './limit-copy';
  import LimitChanges from './LimitChanges.svelte';
  import LimitEditor from './LimitEditor.svelte';
  import LimitRaise from './LimitRaise.svelte';
  import ProviderCard from './ProviderCard.svelte';
  import ProviderSettings from './ProviderSettings.svelte';
  import { providerCopy } from './provider-copy';
  import { providerErrorText } from './provider-error';
  import { alertText, coverageMet, day, duration, usd } from './provider-text';

  const REFRESH_MS = 60_000;

  const copy = $derived(providerCopy(i18n.locale));
  const limits = $derived(limitCopy(i18n.locale));
  const status = $derived(adminProvider.status);
  const openChange = $derived(status?.limits.changes.find((c) => c.status === 'pending' || c.status === 'uncertain'));
  let editing = $state(false);
  const missing = $derived(status?.coverage.filter((c) => !c.met) ?? []);
  const now = $derived(status ? Date.parse(status.now) : Date.now());

  onMount(() => {
    void adminProvider.load();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void adminProvider.load();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  });

  async function refresh() {
    const error = await adminProvider.refresh();
    if (error) adminToast.push(providerErrorText(error, copy), 'error');
  }

  async function acknowledge(alert: AiProviderAlert) {
    const error = await adminProvider.acknowledge(alert.id);
    if (error) adminToast.push(providerErrorText(error, copy), 'error');
  }

  async function test() {
    const error = await adminProvider.testChannel();
    if (error) adminToast.push(`${copy.testFailed} ${providerErrorText(error, copy)}`, 'error');
    else adminToast.push(copy.tested);
  }
</script>

<section class="ins" aria-labelledby="ins-provider-title" data-testid="admin-provider">
  <div class="ins-head">
    <h1 id="ins-provider-title" class="ins-h1">OpenRouter</h1>
    <InfoTip text={copy.lede} />
    <button type="button" class="ins-btn pp-refresh" onclick={refresh} disabled={!!adminProvider.busy} data-testid="admin-provider-refresh">{adminProvider.busy === 'refresh' ? copy.refreshing : copy.refresh}</button>
  </div>

  {#if adminProvider.error}<div class="ins-banner" role="alert" data-testid="admin-provider-error">{providerErrorText(adminProvider.error, copy)}</div>{/if}

  {#if status}
    {#if !status.available}<div class="ins-notice" data-testid="admin-provider-no-key"><p>{copy.noKey}</p></div>{/if}

    {#if status.available}
      <section class="pp-alerts" aria-label={copy.alerts} data-testid="admin-provider-alerts">
        {#each status.alerts as alert (alert.id)}
          <article class="pp-alert" class:critical={alert.severity === 'critical'} data-testid={`admin-provider-alert-${alert.kind}`}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d={alert.severity === 'critical' ? 'M8 1.8 14.8 14H1.2zM8 6v4M8 12v.1' : 'M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM8 4.8v4M8 11.2v.1'} fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
            <div>
              <p>{alertText(copy, alert)}</p>
              <p class="pp-meta">{fillCopy(copy.since, { date: day(alert.opened_at, true) })}<span>·</span>{fillCopy(copy.delivery[alert.delivery], { ago: formatAgo(alert.notified_at, now) })}{#if alert.escalated_at}<span>·</span>{fillCopy(copy.escalated, { ago: formatAgo(alert.escalated_at, now) })}{/if}</p>
            </div>
            {#if alert.acknowledged_at}<span class="pp-seen">{fillCopy(copy.acknowledged, { ago: formatAgo(alert.acknowledged_at, now) })}</span>
            {:else}<button type="button" class="ins-btn" onclick={() => acknowledge(alert)} disabled={!!adminProvider.busy} data-testid="admin-provider-ack">{copy.acknowledge}</button>{/if}
          </article>
        {:else}
          <p class="pp-quiet" data-testid="admin-provider-quiet"><span class="pp-dot" aria-hidden="true"></span>{copy.noAlerts}</p>
        {/each}
      </section>
    {/if}

    <div class="pp-cards">
      {#if status.own}
        <ProviderCard card={status.own} now={status.now} settings={status.settings}>
          {#snippet actions()}
            {#if !status.limits.access.ready || !status.limits.access.allowed}
              <span class="pp-locked" data-testid="admin-limit-read-only">{limits.readOnly} <InfoTip text={status.limits.access.ready ? limits.readOnlyPerson : limits.readOnlyServer} /></span>
            {:else}
              <button type="button" class="ins-btn" aria-expanded={editing} disabled={!!openChange} onclick={() => (editing = !editing)} data-testid="admin-limit-edit">{limits.edit}</button>
            {/if}
          {/snippet}
          {#snippet editor()}
            {#if openChange}
              <p class="pp-open" role="status" data-testid="admin-limit-open">{fillCopy(limits.open, { from: openChange.previous_micros === null ? limits.none : usd(openChange.previous_micros), to: usd(openChange.requested_micros) })}</p>
            {:else if editing && status.own}
              <LimitEditor card={status.own} account={status.account} access={status.limits.access} onclose={() => (editing = false)} />
            {/if}
          {/snippet}
        </ProviderCard>
      {/if}
      <div class="pp-side">
      {#if status.peer}
        {#if status.peer.card}
          <ProviderCard card={status.peer.card} shownState={status.peer.state === 'ok' ? status.peer.card.state : 'stale'} now={status.now} settings={status.settings}>
            {#snippet actions()}<span class="pp-locked">{limits.readOnly} <InfoTip text={limits.readOnlyPeer} /></span>{/snippet}
          </ProviderCard>
        {:else}
          <article class="pp-peer" data-testid="admin-provider-peer-off">
            <h2>{copy.environments[status.peer.environment]} <span>{copy.states[status.peer.state === 'not_connected' ? 'not_connected' : 'stale']}</span> <InfoTip text={copy.statesHelp.not_connected} /></h2>
            <p>{status.peer.state === 'not_connected' ? copy.peerMissing : fillCopy(copy.peerOld, { ago: status.peer.taken_at ? formatAgo(status.peer.taken_at, now) : copy.never })}</p>
          </article>
        {/if}
      {/if}
      {#if status.available}
        <article class="pp-peer" data-testid="admin-provider-account">
          <h2>{status.account.state === 'unavailable' ? copy.accountUnavailable : copy.account} <InfoTip text={status.account.state === 'measured' ? copy.accountHelp : `${copy.accountHelp} ${copy.accountUnavailableHelp}`} /></h2>
          {#if status.account.state === 'measured'}
            <p class="pp-hero" data-testid="admin-provider-balance">{usd(status.account.balance_micros)}</p>
            <p>
              {#if status.account.reserve_micros !== null && status.account.balance_micros !== null && status.account.balance_micros < status.account.reserve_micros}{fillCopy(copy.accountReserve, { amount: usd(status.account.reserve_micros) })}{/if}
              {#if status.account.hours_left !== null && status.account.hours_left > 0}{fillCopy(copy.accountMeasured, { time: duration(copy, status.account.hours_left) })}{/if}
            </p>
            <p class="pp-meta">{#if status.first_at_risk}{copy.first[status.first_at_risk]}<span>·</span>{/if}{fillCopy(copy.updated, { ago: formatAgo(status.account.taken_at, now) })}</p>
          {:else if status.account.state === 'declared' && status.settings.operator.balance !== 'unknown'}
            <p>{copy.accountDeclared[status.settings.operator.balance]}{#if status.settings.operator.confirmed_at}{` · ${fillCopy(copy.confirmed, { ago: formatAgo(status.settings.operator.confirmed_at, now) })}`}{/if}</p>
          {:else}
            <p>{copy.accountWatched}</p>
          {/if}
        </article>
      {/if}
      </div>
    </div>

    <details class="pp-fold" data-testid="admin-provider-coverage">
      <summary>
        <span class="pp-dot" class:warn={missing.length > 0} aria-hidden="true"></span>
        {fillCopy(copy.coverage, { met: coverageMet(status), total: status.coverage.length })}
        <span class="pp-summary">{missing.length ? fillCopy(copy.coverageMissing, { n: missing.length }) : copy.coverageAll}</span>
      </summary>
      <p class="ins-muted">{copy.coverageHelp}</p>
      <ul class="pp-coverage">
        {#each status.coverage as item (item.key)}
          <li class:met={item.met} data-testid={`admin-provider-cover-${item.key}`} data-met={item.met}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d={item.met ? 'M3 8.5 6.5 12 13 4.5' : 'M3.5 8h9'} fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
            <span>{copy.coverageItems[item.key] ?? item.key}{#if !item.met}<small>{copy.coverageHow[item.key] ?? ''}</small>{/if}</span>
          </li>
        {/each}
      </ul>
    </details>

    <details class="pp-fold" data-testid="admin-provider-settings">
      <summary>{copy.setup}<span class="pp-summary">{status.settings.levels.join(' / ')} % · {fillCopy(copy.reserve, { amount: usd(status.settings.reserve_micros) })} · {status.channel.configured ? copy.channelOn : copy.channelOff}</span></summary>
      <div class="pp-channel" data-testid="admin-provider-channel">
        <strong>{copy.channel}</strong>
        <span>{status.channel.undelivered ? copy.channelUndelivered : status.channel.configured ? copy.channelOn : copy.channelOff}</span>
        <button type="button" class="ins-btn" onclick={test} disabled={!status.channel.configured || !!adminProvider.busy} data-testid="admin-provider-test">{copy.test}</button>
      </div>
      <ProviderSettings settings={status.settings} />
    </details>

    {#if status.own && status.limits.raise && status.environment === 'production'}
      {@const raise = status.limits.raise}
      <details class="pp-fold" data-testid="admin-provider-raise">
        <summary>
          {#if raise.enabled}<span class="pp-dot" class:warn={raise.state === 'stopped'} aria-hidden="true"></span>{/if}
          {limits.raise} <InfoTip text={limits.raiseHelp} />
          <span class="pp-summary">{!raise.enabled ? limits.raiseOff : raise.state === 'stopped' ? fillCopy(limits.raiseStopped, { reason: limits.reasons[raise.reason ?? ''] ?? '—' }) : fillCopy(limits.raiseOn, { date: day(raise.expires_at), raised: usd(raise.raised_micros), cap: usd(raise.period_cap_micros) })}</span>
        </summary>
        <LimitRaise {raise} card={status.own} access={status.limits.access} now={status.now} />
      </details>
    {/if}

    <details class="pp-fold" data-testid="admin-provider-changes">
      <summary>{limits.changes} <InfoTip text={limits.changesHelp} /><span class="pp-summary">{status.limits.changes.length || limits.changesEmpty}</span></summary>
      {#if status.limits.changes.length}<LimitChanges changes={status.limits.changes} />{/if}
    </details>

    <details class="pp-fold" data-testid="admin-provider-history">
      <summary>{copy.history}<span class="pp-summary">{status.history.length || copy.historyEmpty}</span></summary>
      {#if status.history.length}
        <ul class="pp-history">
          {#each status.history as alert (alert.id)}<li><span>{copy.kinds[alert.kind]}</span><span class="pp-meta">{day(alert.opened_at, true)} → {day(alert.resolved_at, true)}</span></li>{/each}
        </ul>
      {/if}
    </details>
  {:else if !adminProvider.error}
    <p class="ins-muted">{copy.refreshing}</p>
  {/if}
</section>

<style>
  .pp-refresh { margin-left: auto; }
  .pp-alerts { display: flex; flex-direction: column; gap: 8px; }
  .pp-alert { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; background: var(--st-warn-bg); border: 1px solid color-mix(in srgb, var(--st-warn) 35%, transparent); border-radius: var(--st-radius-lg); color: var(--st-warn); }
  .pp-alert.critical { background: var(--st-danger-bg); border-color: color-mix(in srgb, var(--st-danger) 40%, transparent); color: var(--st-danger); }
  .pp-alert svg { flex: none; margin-top: 1px; }
  .pp-alert div { flex: 1; min-width: 0; }
  .pp-alert p { margin: 0; font-size: 0.84rem; line-height: 1.45; color: var(--st-text); }
  .pp-alert .pp-meta { margin-top: 3px; }
  .pp-meta, .pp-alert .pp-meta, .pp-seen { font-size: 0.72rem; color: var(--st-text-2); }
  .pp-meta span { margin: 0 6px; }
  .pp-seen { white-space: nowrap; }
  .pp-quiet { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 0.8rem; color: var(--st-text-2); }
  .pp-dot { width: 8px; height: 8px; flex: none; border-radius: 50%; background: var(--st-ok); }
  .pp-dot.warn { background: var(--st-warn); }
  .pp-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 1fr)); gap: 12px; align-items: start; }
  .pp-side { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .pp-peer { display: flex; flex-direction: column; gap: 6px; padding: 14px 16px; background: var(--st-surface); border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); }
  .pp-peer h2 { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 0; font-size: 0.95rem; font-weight: 600; color: var(--st-text); }
  .pp-peer h2 span { font-size: 0.72rem; font-weight: 400; color: var(--st-text-2); }
  .pp-peer p { margin: 0; font-size: 0.8rem; line-height: 1.5; color: var(--st-text-2); }
  .pp-peer p:empty { display: none; }
  .pp-peer .pp-hero { font-family: var(--st-display); font-size: 1.5rem; font-weight: 600; color: var(--st-text); font-variant-numeric: tabular-nums; }
  .pp-fold { padding: 0 14px; background: var(--st-surface); border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); }
  .pp-fold[open] { padding-bottom: 14px; }
  .pp-fold summary { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; padding: 11px 0; font-size: 0.82rem; font-weight: 600; color: var(--st-text); cursor: pointer; list-style: none; }
  .pp-fold summary::-webkit-details-marker { display: none; }
  .pp-fold summary::after { content: ''; width: 7px; height: 7px; margin-left: auto; border: solid var(--st-text-2); border-width: 0 1.5px 1.5px 0; transform: rotate(45deg) translateY(-2px); }
  .pp-fold[open] summary::after { transform: rotate(-135deg) translateY(-2px); }
  .pp-locked { display: inline-flex; align-items: center; gap: 4px; font-size: 0.72rem; color: var(--st-text-2); }
  .pp-open { margin: 0; padding-left: 9px; border-left: 2px solid var(--st-warn); font-size: 0.78rem; line-height: 1.5; color: var(--st-text); }
  .pp-summary { font-size: 0.74rem; font-weight: 400; color: var(--st-text-2); }
  .pp-coverage { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 8px 18px; margin: 10px 0 0; padding: 0; list-style: none; }
  .pp-coverage li { display: flex; gap: 8px; font-size: 0.8rem; color: var(--st-text); }
  .pp-coverage svg { flex: none; margin-top: 2px; color: var(--st-warn); }
  .pp-coverage .met svg { color: var(--st-ok); }
  .pp-coverage small { display: block; margin-top: 1px; font-size: 0.73rem; line-height: 1.45; color: var(--st-text-2); }
  .pp-channel { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid var(--st-hair); font-size: 0.78rem; color: var(--st-text-2); }
  .pp-channel strong { color: var(--st-text); }
  .pp-channel button { margin-left: auto; }
  .pp-history { display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 0; list-style: none; font-size: 0.8rem; color: var(--st-text); }
  .pp-history li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 12px; }
</style>
