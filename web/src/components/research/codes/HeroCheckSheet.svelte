<script lang="ts">
  import { onDestroy } from 'svelte';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { fmt } from '../stabileo-papers/explorer-kit';
  import { chi, column } from './cliffs';
  import { ENGINEER_STRINGS } from './engineer-copy';
  import EvidenceBadge from './EvidenceBadge.svelte';
  import { auditLocale } from './i18n';

  let {
    length = $bindable(1.8),
    onExploreAll,
  }: {
    length?: number;
    onExploreAll?: () => void;
  } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const c = $derived(ENGINEER_STRINGS[locale].checkSheet);

  const clampedL = $derived(Math.min(3.6, Math.max(1.8, Math.round(length * 20) / 20)));
  const u661 = $derived(column.u661(clampedL));
  const u662 = $derived(column.u662(clampedL));
  const governing = $derived(Math.max(u661, u662));
  const passes = $derived(column.passes(clampedL));
  const lambdaZ = $derived(column.lambdaZ(clampedL));
  const chiZ = $derived(chi(lambdaZ, 0.13));
  const lambdaLT = $derived(column.lambdaLT(clampedL));
  const chiLT = $derived(column.chiLT(clampedL));

  const shortU = column.u662(1.8);
  const longU = column.u662(3.6);
  const meterPct = $derived(Math.min(100, Math.max(8, ((governing - 0.75) / (1.1 - 0.75)) * 100)));
  const limitPct = ((1.0 - 0.75) / (1.1 - 0.75)) * 100;

  const num = (v: number, d: number) => fmt(locale, v, d);

  let copyState = $state<'idle' | 'copied' | 'failed'>('idle');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let destroyed = false;

  const workedText = $derived(
    [
      'EN 1993-1-1:2005 §6.3.3 Method 2 — HEB 400 S460 (n = 0.35, m = 0.74, Cm = 0.40)',
      `L = 1.80 m -> Eq. (6.62) = ${shortU.toFixed(3)} (FAIL)`,
      `L = 3.60 m -> Eq. (6.62) = ${longU.toFixed(3)} (PASS)`,
      `Current L = ${clampedL.toFixed(2)} m -> λ̄z = ${lambdaZ.toFixed(3)}, χz = ${chiZ.toFixed(3)}, λ̄LT = ${lambdaLT.toFixed(3)}, χLT = ${chiLT.toFixed(3)}, Eq. (6.61) = ${u661.toFixed(3)}, Eq. (6.62) = ${u662.toFixed(3)} (${passes ? 'PASS' : 'FAIL'})`,
      'Source: https://stabileo.com/en/autoresearch/',
    ].join('\n'),
  );

  async function copyWorked() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(workedText);
      ok = true;
    } catch {
      const area = document.createElement('textarea');
      area.value = workedText;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      try {
        area.focus();
        area.select();
        ok = Boolean(document.execCommand('copy'));
      } catch {
        ok = false;
      } finally {
        area.remove();
      }
    }
    if (destroyed) return;
    copyState = ok ? 'copied' : 'failed';
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!destroyed) copyState = 'idle';
    }, 3000);
  }

  onDestroy(() => {
    destroyed = true;
    clearTimeout(timer);
  });
</script>

<aside class="hcs" aria-label={c.badge} data-testid="hero-check-sheet">
  <header class="hcs-head">
    <div class="hcs-top">
      <span class="hcs-badge">{c.badge}</span>
      <EvidenceBadge kind="proved" />
    </div>
    <p class="hcs-spec">{c.spec}</p>
    <p class="hcs-sub">{c.subtitle}</p>
  </header>

  <table class="hcs-table">
    <thead>
      <tr>
        <th scope="col">{c.colLength}</th>
        <th scope="col">{c.colUtil}</th>
        <th scope="col">{c.colOutcome}</th>
      </tr>
    </thead>
    <tbody>
      <tr class:hcs-active={clampedL <= 1.85} data-endpoint="short">
        <td>{num(1.8, 2)} m</td>
        <td class="hcs-num">{num(shortU, 3)}</td>
        <td><span class="hcs-pill hcs-fail">{c.fails}</span></td>
      </tr>
      <tr class:hcs-active={clampedL >= 3.55} data-endpoint="long">
        <td>{num(3.6, 2)} m</td>
        <td class="hcs-num">{num(longU, 3)}</td>
        <td><span class="hcs-pill hcs-pass">{c.passes}</span></td>
      </tr>
    </tbody>
  </table>

  <div class="hcs-control">
    <div class="hcs-control-head">
      <label for="hcs-length-slider">{c.sliderLabel}</label>
      <output for="hcs-length-slider" class="hcs-live-val" data-testid="hcs-current-length">
        {num(clampedL, 2)} m
      </output>
    </div>

    <input
      id="hcs-length-slider"
      class="hcs-slider"
      type="range"
      min="1.8"
      max="3.6"
      step="0.05"
      bind:value={length}
      aria-valuetext="{num(clampedL, 2)} m, {num(governing, 3)} {passes ? c.passes : c.fails}"
      data-testid="hcs-slider"
    />

    <div class="hcs-endpoints">
      <button type="button" class="hcs-end-btn" aria-pressed={clampedL <= 1.85} onclick={() => (length = 1.8)}>{c.jumpShort}</button>
      <button type="button" class="hcs-end-btn" aria-pressed={clampedL >= 3.55} onclick={() => (length = 3.6)}>{c.jumpLong}</button>
    </div>

    <div class="hcs-meter-wrap">
      <div class="hcs-meter-head">
        <span>{c.currentLabel}</span>
        <strong class="hcs-meter-num" class:is-pass={passes} class:is-fail={!passes} data-testid="hcs-outcome">
          {num(governing, 3)} · {passes ? c.passes : c.fails}
        </strong>
      </div>
      <div class="hcs-track" aria-hidden="true">
        <div class="hcs-fill" class:is-pass={passes} class:is-fail={!passes} style="width: {meterPct}%"></div>
        <div class="hcs-limit" style="left: {limitPct}%"></div>
      </div>
      <p class="hcs-limit-note">{c.limitLabel}</p>
    </div>

    <p class="hcs-punchline">{c.punchline}</p>
  </div>

  <details class="hcs-calc" data-testid="hcs-arithmetic">
    <summary>{c.calcToggle}</summary>
    <p class="hcs-calc-note">{c.calcSummary}</p>
    <dl class="hcs-dl">
      <div><dt>{c.calcRows.lambdaZ}</dt><dd>{num(lambdaZ, 3)}</dd></div>
      <div><dt>{c.calcRows.chiZ}</dt><dd>{num(chiZ, 3)}</dd></div>
      <div><dt>{c.calcRows.lambdaLT}</dt><dd>{num(lambdaLT, 3)}</dd></div>
      <div><dt>{c.calcRows.chiLT}</dt><dd>{num(chiLT, 3)}</dd></div>
      <div><dt>{c.calcRows.eq661}</dt><dd>{num(u661, 3)}</dd></div>
      <div><dt>{c.calcRows.eq662}</dt><dd>{num(u662, 3)}</dd></div>
    </dl>
  </details>

  <footer class="hcs-foot">
    <button type="button" class="hcs-copy" onclick={copyWorked} data-testid="hcs-copy">
      {copyState === 'copied' ? c.copiedBtn : copyState === 'failed' ? c.copyFailed : c.copyBtn}
    </button>
    <a
      class="hcs-explore"
      href="#explorer"
      onclick={(e) => {
        if (onExploreAll) {
          e.preventDefault();
          onExploreAll();
        }
      }}>{c.exploreAll} <span aria-hidden="true">↓</span></a
    >
  </footer>
</aside>

<style>
  .hcs {
    display: grid;
    gap: 0.85rem;
    min-width: 0;
    padding: 1.05rem 1.15rem;
    border: 1px solid var(--card-hair);
    border-top: 3px solid var(--lp-accent);
    border-radius: 6px;
    background: var(--card);
  }
  .hcs-head {
    display: grid;
    gap: 0.25rem;
  }
  .hcs-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem;
  }
  .hcs-badge {
    font: 600 0.75rem/1.35 var(--lp-mono);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--accent-text);
  }
  .hcs-spec {
    margin: 0;
    font: 600 0.86rem/1.35 var(--lp-mono);
    color: var(--fg);
  }
  .hcs-sub {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.4;
    color: var(--fg-2);
  }
  .hcs-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.86rem;
    border: 1px solid var(--card-hair);
    background: var(--st-surface);
  }
  .hcs-table th,
  .hcs-table td {
    padding: 0.45rem 0.65rem;
    border-bottom: 1px solid var(--card-hair);
    text-align: start;
  }
  .hcs-table tbody tr:last-child td {
    border-bottom: 0;
  }
  .hcs-table thead th {
    font: 600 0.75rem/1.3 var(--lp-mono);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .hcs-table tbody tr.hcs-active {
    background: color-mix(in srgb, var(--lp-accent) 8%, transparent);
  }
  .hcs-num {
    font: 600 0.9rem/1.2 var(--lp-mono);
    font-variant-numeric: tabular-nums;
    color: var(--fg);
  }
  .hcs-pill {
    display: inline-block;
    padding: 0.08rem 0.45rem;
    border: 1px solid currentColor;
    border-radius: 999px;
    font: 700 0.75rem/1.35 var(--lp-mono);
    letter-spacing: 0.03em;
  }
  .hcs-fail {
    color: var(--accent-text);
  }
  .hcs-pass {
    color: var(--ok);
  }
  .hcs-control {
    display: grid;
    gap: 0.5rem;
  }
  .hcs-control-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.86rem;
    font-weight: 600;
    color: var(--fg);
  }
  .hcs-live-val {
    font: 700 0.96rem/1.2 var(--lp-mono);
    color: var(--accent-text);
    font-variant-numeric: tabular-nums;
  }
  .hcs-slider {
    width: 100%;
    height: 44px;
    margin: 0;
    background: transparent;
    appearance: none;
    -webkit-appearance: none;
    cursor: pointer;
  }
  .hcs-slider::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 2px;
    background: var(--card-hair);
  }
  .hcs-slider::-moz-range-track {
    height: 4px;
    border-radius: 2px;
    background: var(--card-hair);
  }
  .hcs-slider::-webkit-slider-thumb {
    width: 44px;
    height: 44px;
    margin-top: -20px;
    border: 0;
    border-radius: 50%;
    background: radial-gradient(circle, var(--lp-accent) 0 9px, var(--st-surface) 10px 12px, transparent 13px);
    -webkit-appearance: none;
    appearance: none;
  }
  .hcs-slider::-moz-range-thumb {
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: 50%;
    background: radial-gradient(circle, var(--lp-accent) 0 9px, var(--st-surface) 10px 12px, transparent 13px);
  }
  .hcs-endpoints {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.45rem;
  }
  .hcs-end-btn {
    min-height: 44px;
    padding: 0.3rem 0.6rem;
    border: 1px solid var(--card-hair);
    border-radius: 5px;
    background: var(--st-surface);
    color: var(--fg);
    font: 600 0.76rem/1.25 var(--lp-mono);
    cursor: pointer;
    text-align: center;
  }
  .hcs-end-btn[aria-pressed='true'] {
    border-color: var(--lp-accent);
    color: var(--accent-text);
  }
  .hcs-end-btn:focus-visible,
  .hcs-copy:focus-visible,
  .hcs-explore:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .hcs-meter-wrap {
    display: grid;
    gap: 0.25rem;
  }
  .hcs-meter-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.82rem;
    color: var(--fg-2);
  }
  .hcs-meter-num {
    font: 700 0.92rem/1.2 var(--lp-mono);
    font-variant-numeric: tabular-nums;
  }
  .hcs-meter-num.is-fail {
    color: var(--accent-text);
  }
  .hcs-meter-num.is-pass {
    color: var(--ok);
  }
  .hcs-track {
    position: relative;
    height: 10px;
    border-radius: 999px;
    background: var(--st-surface);
    border: 1px solid var(--card-hair);
    overflow: hidden;
  }
  .hcs-fill {
    height: 100%;
    transition: width 0.14s ease, background-color 0.14s ease;
  }
  .hcs-fill.is-fail {
    background: var(--lp-accent);
  }
  .hcs-fill.is-pass {
    background: var(--ok);
  }
  .hcs-limit {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    background: var(--fg);
  }
  .hcs-limit-note {
    margin: 0;
    font: 500 0.75rem/1.3 var(--lp-mono);
    color: var(--fg-2);
    text-align: end;
  }
  .hcs-punchline {
    margin: 0;
    font-size: 0.88rem;
    font-weight: 600;
    line-height: 1.4;
    color: var(--fg);
  }
  .hcs-calc {
    border-top: 1px solid var(--card-hair);
    padding-top: 0.5rem;
  }
  .hcs-calc summary {
    display: flex;
    align-items: center;
    min-height: 44px;
    cursor: pointer;
    font-size: 0.86rem;
    font-weight: 600;
    color: var(--fg);
  }
  .hcs-calc-note {
    margin: 0 0 0.5rem;
    font-size: 0.82rem;
    line-height: 1.45;
    color: var(--fg-2);
  }
  .hcs-dl {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    gap: 0.35rem 0.75rem;
    margin: 0;
    padding: 0.55rem 0.7rem;
    border-radius: 5px;
    background: var(--st-surface);
  }
  .hcs-dl > div {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.8rem;
  }
  .hcs-dl dt {
    color: var(--fg-2);
  }
  .hcs-dl dd {
    margin: 0;
    font: 600 0.82rem/1.35 var(--lp-mono);
    color: var(--fg);
    font-variant-numeric: tabular-nums;
  }
  .hcs-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding-top: 0.45rem;
    border-top: 1px solid var(--card-hair);
  }
  .hcs-copy {
    min-height: 44px;
    padding: 0.3rem 0.75rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: var(--st-surface);
    color: var(--fg);
    font: 600 0.8rem/1.2 var(--lp-sans);
    cursor: pointer;
  }
  .hcs-copy:hover {
    border-color: var(--lp-accent);
  }
  .hcs-explore {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 44px;
    font-size: 0.86rem;
    font-weight: 600;
    text-decoration: underline;
    text-decoration-color: var(--lp-accent);
    text-underline-offset: 4px;
  }
</style>
