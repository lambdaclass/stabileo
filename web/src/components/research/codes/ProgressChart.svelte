<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { auditLocale, fill } from './i18n';
  import { LAB_STRINGS } from './lab-copy';
  import { RELEASE_NOTES, steps, type ReleaseId } from './progress';

  let { active = $bindable<ReleaseId>('structlean') }: { active?: ReleaseId } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const p = $derived(LAB_STRINGS[locale].progress);
  const STEPS = steps();
  const last = STEPS[STEPS.length - 1];
  const START = '2026-11-27';
  const END = '2026-12-07';
  const DAY = 864e5;
  const days = (iso: string) => (Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${START}T00:00:00Z`)) / DAY;
  const SPAN = days(END);

  let width = $state(720);
  const W = $derived(Math.max(300, width - 1));
  const narrow = $derived(W < 560);
  const L = 48;
  const R = $derived(narrow ? 16 : 24);
  const A = { top: 30, h: 170 };
  const B = $derived({ top: A.top + A.h + 52, h: narrow ? 96 : 110 });
  const H = $derived(B.top + B.h + 30);
  const x = (iso: string) => L + (days(iso) / SPAN) * (W - L - R);
  const yA = (v: number) => A.top + A.h - (v / 1800) * A.h;
  const yB = $derived((v: number) => B.top + B.h - (v / 75) * B.h);
  const TICKS_A = [0, 500, 1000, 1500];
  const TICKS_B = [0, 25, 50, 75];

  const stepPath = (y: (v: number) => number, value: (s: (typeof STEPS)[number]) => number) =>
    `M${x(START)} ${y(0)}` + STEPS.map((s) => `H${x(s.date)}V${y(value(s))}`).join('') + `H${x(END)}`;
  const areaPath = (y: (v: number) => number, value: (s: (typeof STEPS)[number]) => number) => `${stepPath(y, value)}V${y(0)}Z`;

  const ticks = $derived(Array.from({ length: SPAN }, (_, i) => new Date(Date.parse(`${START}T00:00:00Z`) + i * DAY).toISOString().slice(0, 10)).filter((_, i) => !narrow || i % 2 === 1));
  const num = (n: number) => n.toLocaleString(locale);
  const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { timeZone: 'UTC', day: 'numeric', month: 'short' });
  const current = $derived(STEPS.find((s) => s.id === active) ?? last);
  const solverAt = STEPS.find((s, i) => s.solver > (STEPS[i - 1]?.solver ?? 0))!;

  function keyed(event: KeyboardEvent, id: ReleaseId) {
    const i = STEPS.findIndex((s) => s.id === id);
    const next = event.key === 'ArrowRight' ? i + 1 : event.key === 'ArrowLeft' ? i - 1 : null;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      active = id;
      return;
    }
    if (next === null || next < 0 || next >= STEPS.length) return;
    event.preventDefault();
    active = STEPS[next].id;
    (event.currentTarget as SVGElement).parentElement?.querySelector<SVGElement>(`[data-release="${active}"]`)?.focus();
  }
</script>

<div class="pc">
  <figure class="pc-figure" bind:clientWidth={width}>
    <svg class="pc-svg" viewBox="0 0 {W} {H}" width={W} height={H} role="group" aria-label={p.label} data-testid="progress-chart">
      <text class="pc-title" x={L} y={A.top - 12}>{p.declarations}</text>
      {#each TICKS_A as t (t)}
        <line class="pc-grid" x1={L} x2={W - R} y1={yA(t)} y2={yA(t)} />
        <text class="pc-tick" x={L - 8} y={yA(t) + 4} text-anchor="end">{num(t)}</text>
      {/each}
      <text class="pc-title" x={L} y={B.top - 12}>{p.findings}</text>
      {#each TICKS_B as t (t)}
        <line class="pc-grid" x1={L} x2={W - R} y1={yB(t)} y2={yB(t)} />
        <text class="pc-tick" x={L - 8} y={yB(t) + 4} text-anchor="end">{t}</text>
      {/each}
      <line class="pc-cross" x1={x(current.date)} x2={x(current.date)} y1={A.top} y2={B.top + B.h} />
      <path class="pc-area pc-a" d={areaPath(yA, (s) => s.declarations)} />
      <path class="pc-line pc-a" d={stepPath(yA, (s) => s.declarations)} data-series="declarations" />
      <path class="pc-area pc-b" d={areaPath(yB, (s) => s.findings)} />
      <path class="pc-line pc-b" d={stepPath(yB, (s) => s.findings)} data-series="findings" />
      {#each STEPS.filter((s) => s.deltaFindings > 0) as s (s.id)}
        <circle class="pc-dot pc-b" class:pc-on={s.id === current.id} cx={x(s.date)} cy={yB(s.findings)} r="5" />
      {/each}
      <path class="pc-solver" d="M{x(solverAt.date)} {yB(solverAt.findings) - 16}l6 6l-6 6l-6 -6Z" data-solver={solverAt.id} />
      {#each ticks as t (t)}
        <text class="pc-tick" x={x(t)} y={B.top + B.h + 20} text-anchor="middle">{day(t)}</text>
      {/each}
      <text class="pc-end" x={W - R} y={yA(last.declarations) - 10} text-anchor="end">{num(last.declarations)}</text>
      <text class="pc-end" x={W - R} y={yB(last.findings) - 10} text-anchor="end">{last.findings} + {last.solver}</text>
      {#each STEPS as s (s.id)}
        <g
          class="pc-hit"
          role="button"
          tabindex={s.id === current.id ? 0 : -1}
          aria-pressed={s.id === current.id}
          aria-label="{day(s.date)} · {p.releases[s.id]}"
          data-release={s.id}
          onpointerenter={() => (active = s.id)}
          onclick={() => (active = s.id)}
          onkeydown={(e) => keyed(e, s.id)}
        >
          <circle class="pc-target" cx={x(s.date)} cy={yA(s.declarations)} r="22" />
          <circle class="pc-dot pc-a" class:pc-on={s.id === current.id} cx={x(s.date)} cy={yA(s.declarations)} r="5" />
        </g>
      {/each}
    </svg>
  </figure>

  <p class="pc-detail" aria-live="polite" data-testid="progress-detail">
    <time datetime={current.date}>{day(current.date)}</time>
    <strong>{p.releases[current.id]}</strong>
    <span>{fill(p.added, { n: num(current.delta) })} → {num(current.declarations)} · {fill(p.libraries, { n: current.libraries })}</span>
    <span>{fill(p.addedFindings, { n: current.deltaFindings })} → {current.findings}{current.solver ? ` · ${current.solver} ${p.solver}` : ''}</span>
  </p>
  <p class="pc-tally">{fill(p.tally, { n: num(last.declarations), m: last.findings, k: last.solver })}</p>
  <p class="pc-note">{p.note}</p>
  <p class="pc-notes">
    {p.notes}:
    {#each RELEASE_NOTES as href, i (href)}<a {href} rel="noreferrer" target="_blank" data-release-notes={i}>{p.notesFor[i]} ↗</a>{/each}
  </p>

  <details class="pc-table">
    <summary>{p.table}</summary>
    <table>
      <thead>
        <tr><th scope="col">{p.date}</th><th scope="col">{p.release}</th><th scope="col">{p.declarations}</th><th scope="col">{p.findings}</th></tr>
      </thead>
      <tbody>
        {#each STEPS as s (s.id)}
          <tr data-row={s.id}><td><time datetime={s.date}>{day(s.date)}</time></td><td>{p.releases[s.id]}</td><td>{num(s.declarations)}</td><td>{s.findings}</td></tr>
        {/each}
      </tbody>
    </table>
  </details>
</div>

<style>
  .pc {
    display: grid;
    gap: 0.6rem;
    min-width: 0;
  }
  .pc-figure {
    margin: 0;
    min-width: 0;
  }
  .pc-svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
    font: 12px var(--lp-sans);
  }
  .pc-title {
    fill: var(--fg);
    font-weight: 600;
    font-size: 13px;
  }
  .pc-tick {
    fill: var(--fg-2);
    font: 12px var(--lp-mono);
  }
  .pc-grid {
    stroke: var(--card-hair);
    stroke-width: 1;
  }
  .pc-cross {
    stroke: var(--fg-2);
    stroke-width: 1;
    stroke-dasharray: 3 3;
  }
  .pc-line {
    fill: none;
    stroke-width: 2;
    stroke-linejoin: round;
  }
  .pc-line.pc-a {
    stroke: var(--ok);
  }
  .pc-line.pc-b {
    stroke: var(--accent-text);
  }
  .pc-area {
    stroke: none;
    fill-opacity: 0.1;
  }
  .pc-area.pc-a {
    fill: var(--ok);
  }
  .pc-area.pc-b {
    fill: var(--accent-text);
  }
  .pc-dot {
    stroke: var(--st-surface);
    stroke-width: 2;
  }
  .pc-dot.pc-a {
    fill: var(--ok);
  }
  .pc-dot.pc-b {
    fill: var(--accent-text);
  }
  .pc-dot.pc-on {
    stroke: var(--fg);
  }
  .pc-solver {
    fill: var(--st-surface);
    stroke: var(--fg);
    stroke-width: 1.5;
  }
  .pc-end {
    fill: var(--fg);
    font: 600 13px var(--lp-mono);
  }
  .pc-hit {
    cursor: pointer;
    outline: none;
  }
  .pc-target {
    fill: transparent;
  }
  .pc-hit:focus-visible .pc-target {
    stroke: var(--lp-accent);
    stroke-width: 2;
  }
  .pc-detail {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.2rem 0.9rem;
    min-height: 3rem;
    margin: 0;
    padding: 0.5rem 0 0.5rem 0.9rem;
    border-left: 3px solid var(--ok);
    color: var(--fg-2);
    font-size: 0.9rem;
    line-height: 1.45;
  }
  .pc-detail time {
    color: var(--fg-2);
    font: 600 0.82rem var(--lp-mono);
  }
  .pc-detail strong {
    color: var(--fg);
  }
  .pc-detail span {
    font-family: var(--lp-mono);
    font-size: 0.82rem;
  }
  .pc-tally {
    margin: 0;
    color: var(--fg);
    font: 600 0.9rem var(--lp-mono);
  }
  .pc-note {
    max-width: 46rem;
    margin: 0;
    color: var(--fg-2);
    font-size: 0.82rem;
    line-height: 1.5;
  }
  .pc-notes {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 1rem;
    margin: 0;
    color: var(--fg-2);
    font-size: 0.88rem;
  }
  .pc-notes a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--fg);
  }
  .pc-table summary {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 44px;
    color: var(--fg);
    font-weight: 600;
    cursor: pointer;
  }
  .pc-table summary::before {
    content: '▸';
    color: var(--fg-2);
  }
  .pc-table[open] summary::before {
    content: '▾';
  }
  .pc-table summary:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .pc-table table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.85rem;
  }
  .pc-table th,
  .pc-table td {
    padding: 0.4rem 0.6rem 0.4rem 0;
    border-bottom: 1px solid var(--card-hair);
    color: var(--fg);
    text-align: start;
    vertical-align: top;
  }
  .pc-table th {
    color: var(--fg-2);
    font-weight: 600;
  }
  .pc-table td:nth-child(n + 3) {
    font-family: var(--lp-mono);
    text-align: end;
  }
</style>
