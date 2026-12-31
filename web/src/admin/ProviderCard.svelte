<script lang="ts">
  import type { Snippet } from 'svelte';
  import InfoTip from '../components/InfoTip.svelte';
  import type { AiProviderCard } from '../lib/api/admin';
  import { i18n } from '../lib/i18n';
  import { fillCopy } from './autoresearch-copy';
  import { formatAgo } from './format';
  import { providerCopy } from './provider-copy';
  import { dailySpend, day, meterTone, outlookText, percent, reserveMark, usd } from './provider-text';

  let { card, shownState, now, settings, actions, editor }: {
    card: AiProviderCard;
    /** Overrides the card's own state when it came from another environment that stopped answering. */
    shownState?: AiProviderCard['state'];
    now: string;
    settings: { levels: number[]; intervention_hours: number; reserve_margin_percent: number };
    actions?: Snippet;
    editor?: Snippet;
  } = $props();

  const copy = $derived(providerCopy(i18n.locale));
  const reading = $derived(shownState ?? card.state);
  const tone = $derived(meterTone(card, settings.levels));
  const mark = $derived(reserveMark(card));
  const days = $derived(dailySpend(card, now));
  const peak = $derived(Math.max(1, ...days.map((d) => d.micros)));
  const failures = $derived(Object.entries(card.inference.failures_day).sort((a, b) => b[1] - a[1]));
  const rotatedThisMonth = $derived(!!card.rotated_at && card.rotated_at.slice(0, 7) === now.slice(0, 7));
  const id = $derived(`provider-${card.environment}`);
  let hovered = $state<number | null>(null);
  const peakDay = $derived(days.reduce((best, d, i) => (d.micros > days[best]!.micros ? i : best), 0));
  const readout = $derived(days[hovered ?? peakDay]!);
  const dayText = $derived(fillCopy(copy.dailyTip, { day: day(`${readout.date}T12:00:00Z`), amount: usd(readout.micros) }));

  function point(e: PointerEvent & { currentTarget: HTMLInputElement }) {
    const box = e.currentTarget.getBoundingClientRect();
    hovered = Math.min(days.length - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * days.length)));
  }
</script>

<article class="pc" aria-labelledby={id} data-testid={`admin-provider-${card.environment}`}>
  <header class="pc-head">
    <h2 {id}>{copy.environments[card.environment] ?? card.environment}</h2>
    <span class="pc-state" class:ok={reading === 'ok'} class:warn={reading !== 'ok'} data-testid="admin-provider-state">
      <span class="pc-dot" aria-hidden="true"></span>{copy.states[reading]}
    </span>
    <InfoTip text={copy.statesHelp[reading]} />
    <span class="pc-read">{card.taken_at ? fillCopy(copy.updated, { ago: formatAgo(card.taken_at, Date.parse(now)) }) : copy.never}</span>
  </header>

  {#if card.limit}
    <div class="pc-left">
      <span class="pc-hero" data-testid="admin-provider-left">{usd(card.limit.remaining_micros)}</span>
      <span class="pc-of">{copy.left} {fillCopy(copy.ofLimit, { limit: usd(card.limit.limit_micros), reset: copy.resets[card.limit.reset ?? 'none'] })}</span>
      <InfoTip>
        <p>{copy.leftHelp}</p>
        <p>{fillCopy(copy.scopeNote, { scope: copy.scopes[card.limit.scope] ?? copy.scopes.other })}
          {#if card.key_limit && card.limit.scope !== 'key_limit'}{fillCopy(copy.keyLimit, { limit: usd(card.key_limit.limit_micros) })}{/if}</p>
      </InfoTip>
      {#if actions}<span class="pc-actions">{@render actions()}</span>{/if}
    </div>
    <div class="pc-meter {tone}" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.min(100, Math.max(0, card.limit.used_percent))} aria-label={fillCopy(copy.used, { percent: percent(card.limit.used_percent) })}>
      <span class="pc-fill" style={`width:${Math.min(100, Math.max(0, card.limit.used_percent))}%`}></span>
      {#if mark !== null}<span class="pc-mark" style={`left:${mark}%`}></span>{/if}
    </div>
    <div class="pc-meter-text">
      <span class={tone} data-testid="admin-provider-used">{card.limit.remaining_micros <= 0 ? copy.usedAll : fillCopy(copy.used, { percent: percent(card.limit.used_percent) })}</span>
      <span class="pc-reserve">{fillCopy(copy.reserve, { amount: usd(card.outlook.reserve_micros) })}
        <InfoTip text={fillCopy(copy.reserveHelp[card.outlook.reserve_basis], { hours: settings.intervention_hours, margin: settings.reserve_margin_percent })} /></span>
    </div>
    <p class="pc-outlook" class:bad={card.outlook.before_reset === true || card.limit.remaining_micros <= 0} data-testid="admin-provider-outlook">
      {outlookText(copy, card)}
      {#if card.limit.resets_at}{fillCopy(copy.renews, { date: day(card.limit.resets_at, true) })}.{:else if card.limit.reset}{copy.outlookUnknown}{/if}
    </p>
  {:else if card.spent}
    <div class="pc-left"><span class="pc-hero">{copy.noLimit}</span><InfoTip text={copy.noLimitHelp} />{#if actions}<span class="pc-actions">{@render actions()}</span>{/if}</div>
  {/if}
  {@render editor?.()}

  {#if card.spent}
    <dl class="pc-spent">
      {#each ['day', 'week', 'month', 'total'] as const as span (span)}
        <div><dt>{copy.spent[span]}</dt><dd data-testid={`admin-provider-spent-${span}`}>{usd(card.spent[span])}</dd></div>
      {/each}
      <InfoTip text={card.byok && card.byok.month > 0 ? `${copy.spentHelp} ${fillCopy(copy.byok, { amount: usd(card.byok.month) })}` : copy.spentHelp} />
    </dl>

    <section class="pc-daily" aria-label={copy.dailyTitle}>
      <h3>{copy.dailyTitle} <InfoTip text={copy.dailyHelp} />
        <span class="pc-readout" data-testid="admin-provider-day">{card.days.length ? dayText : copy.dailyEmpty}</span>
      </h3>
      <div class="pc-cols">
        {#each days as d, i (d.date)}
          <span class="pc-col" class:on={i === (hovered ?? peakDay) && d.micros > 0}><span style={`height:${(d.micros / peak) * 100}%`}></span></span>
        {/each}
        <input type="range" min="0" max={days.length - 1} step="1" value={hovered ?? peakDay} aria-label={copy.dailyTitle} aria-valuetext={dayText}
          oninput={(e) => (hovered = Number(e.currentTarget.value))} onpointermove={point} onpointerleave={() => (hovered = null)} onblur={() => (hovered = null)} data-testid="admin-provider-chart" />
      </div>
    </section>
  {/if}

  <section class="pc-rows">
    <div class="pc-row">
      <h3>{copy.inference} <InfoTip text={copy.inferenceHelp} /></h3>
      <p>
        {#if card.inference.last_success_at}{fillCopy(copy.lastAnswer, { ago: formatAgo(card.inference.last_success_at, Date.parse(now)) })}{:else}{copy.noAnswer}{/if}
        <span class="pc-sep">·</span>
        {card.inference.finished_day > 0 ? fillCopy(copy.finished, { n: card.inference.finished_day }) : copy.noTraffic}
        {#if card.inference.active > 0}<span class="pc-sep">·</span>{fillCopy(copy.active, { n: card.inference.active })}{/if}
      </p>
      {#if failures.length}
        <p class="pc-tags" aria-label={copy.failures} data-testid="admin-provider-failures">
          <span class="pc-muted">{copy.failures}</span>
          {#each failures as [category, n] (category)}<span class="ins-tag">{copy.categories[category] ?? category} <b>{n}</b></span>{/each}
        </p>
      {:else if card.inference.finished_day > 0}<p class="pc-muted">{copy.noFailures}</p>{/if}
    </div>
    <div class="pc-row">
      <h3>{copy.recorded} <InfoTip text={copy.recordedHelp} /></h3>
      {#if card.spent}
        <p data-testid="admin-provider-recorded">{fillCopy(copy.recordedDay, { ours: usd(card.recorded.day.micros), theirs: usd(card.spent.day) })}<span class="pc-sep">·</span>{fillCopy(copy.recordedMonth, { ours: usd(card.recorded.month.micros), theirs: usd(card.spent.month) })}</p>
      {/if}
      {#if card.recorded.month.pending > 0 || card.recorded.month.missing > 0}
        <p class="pc-muted">
          {#if card.recorded.month.pending > 0}{fillCopy(copy.recordedPending, { n: card.recorded.month.pending })}{/if}{#if card.recorded.month.pending > 0 && card.recorded.month.missing > 0}<span class="pc-sep">·</span>{/if}{#if card.recorded.month.missing > 0}{fillCopy(copy.recordedMissing, { n: card.recorded.month.missing })}{/if}
        </p>
      {/if}
      {#if rotatedThisMonth}<p class="pc-muted">{copy.recordedRotated}</p>{/if}
    </div>
    {#if card.rotated_at || card.expires_at}
      <p class="pc-muted">
        {#if card.rotated_at}{fillCopy(copy.rotated, { ago: formatAgo(card.rotated_at, Date.parse(now)) })}{/if}{#if card.rotated_at && card.expires_at}<span class="pc-sep">·</span>{/if}{#if card.expires_at}{fillCopy(copy.expires, { date: day(card.expires_at) })}{/if}
      </p>
    {/if}
  </section>
</article>

<style>
  .pc { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 14px 16px; background: var(--st-surface); border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); }
  .pc-head { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
  .pc-head h2 { margin: 0; font-size: 0.95rem; font-weight: 600; color: var(--st-text); }
  .pc-state { display: inline-flex; align-items: center; gap: 5px; font-size: 0.72rem; color: var(--st-text-2); }
  .pc-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--st-text-3); }
  .pc-state.ok .pc-dot { background: var(--st-ok); }
  .pc-state.warn .pc-dot { background: var(--st-warn); }
  .pc-read { margin-left: auto; font-size: 0.72rem; color: var(--st-text-2); }
  .pc-left { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; }
  .pc-hero { font-family: var(--st-display); font-size: 1.9rem; font-weight: 600; line-height: 1.1; color: var(--st-text); font-variant-numeric: tabular-nums; }
  .pc-of { font-size: 0.8rem; color: var(--st-text-2); }
  .pc-actions { margin-left: auto; }
  .pc-meter { position: relative; height: 10px; background: var(--st-surface-3); border-radius: 4px; }
  .pc-fill { position: absolute; inset: 0 auto 0 0; border-radius: 4px; background: var(--st-ok); }
  .pc-meter.warn .pc-fill { background: var(--st-warn); }
  .pc-meter.bad .pc-fill { background: var(--st-danger); }
  .pc-mark { position: absolute; top: -3px; bottom: -3px; width: 2px; margin-left: -1px; background: var(--st-text); box-shadow: 0 0 0 1px var(--st-surface); }
  .pc-meter-text { display: flex; justify-content: space-between; gap: 8px; margin-top: -6px; font-size: 0.74rem; color: var(--st-text-2); }
  .pc-meter-text .warn, .pc-meter-text .bad { font-weight: 600; color: var(--st-text); }
  .pc-reserve { display: inline-flex; align-items: center; gap: 4px; }
  .pc-outlook { margin: 0; font-size: 0.8rem; color: var(--st-text-2); }
  .pc-outlook.bad { color: var(--st-text); }
  .pc-spent { position: relative; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)) auto; gap: 8px; align-items: start; margin: 0; padding: 10px 0; border-block: 1px solid var(--st-hair); }
  .pc-spent dt { font-size: 0.7rem; color: var(--st-text-2); }
  .pc-spent dd { margin: 2px 0 0; font-size: 0.95rem; font-weight: 600; color: var(--st-text); font-variant-numeric: tabular-nums; }
  .pc h3 { display: flex; align-items: center; gap: 5px; margin: 0; font-size: 0.74rem; font-weight: 600; color: var(--st-text); }
  .pc-readout { margin-left: auto; font-weight: 400; color: var(--st-text-2); font-variant-numeric: tabular-nums; }
  .pc-cols { position: relative; display: flex; align-items: flex-end; gap: 2px; height: 64px; margin-top: 6px; border-bottom: 1px solid var(--st-hair-strong); }
  .pc-col { display: flex; flex: 1; align-items: flex-end; height: 100%; min-width: 0; }
  .pc-col span { width: 100%; background: color-mix(in srgb, var(--st-blue-text) 55%, var(--st-surface-3)); border-radius: 3px 3px 0 0; }
  .pc-col.on span { background: var(--st-blue-text); }
  .pc-cols input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: crosshair; }
  .pc-cols:has(input:focus-visible) { outline: 2px solid var(--st-blue-text); outline-offset: 2px; }
  .pc-rows { display: flex; flex-direction: column; gap: 10px; }
  .pc-row p { margin: 3px 0 0; font-size: 0.78rem; line-height: 1.5; color: var(--st-text-2); }
  .pc-sep { margin: 0 6px; color: var(--st-text-3); }
  .pc-tags { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; }
  .pc-tags b { color: var(--st-text); }
  .pc .pc-muted { margin: 3px 0 0; font-size: 0.74rem; color: var(--st-text-2); }
  @media (max-width: 560px) {
    .pc { padding: 12px; }
    .pc-spent { grid-template-columns: repeat(2, minmax(0, 1fr)) auto; }
    .pc-spent > :global(:last-child) { grid-area: 1 / 3; }
    .pc-read { width: 100%; margin-left: 0; }
  }
</style>
