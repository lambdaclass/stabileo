<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { HUB_STRINGS } from './hub-copy';
  import { LAKE_REQUIRE, LAKE_VERIFY, STAGES, TRACKS } from './hub';
  import { auditLocale } from './i18n';
  import { AUTORESEARCH_URL, QUICKSTART } from './autoresearch';
  import { LAB_STRINGS } from './lab-copy';

  const locale = $derived(auditLocale(publicI18n.locale));
  const h = $derived(HUB_STRINGS[locale]);
  const q = $derived(LAB_STRINGS[locale].quick);

  let width = $state(720);
  const W = $derived(Math.max(280, width - 1));
  const horizontal = $derived(W >= 600);
  const R = 18;

  const layout = $derived.by(() => {
    if (horizontal) {
      const H = 200;
      const tracks = TRACKS.map((track, i) => ({ ...track, x: 30, y: 40 + i * 60 }));
      const left = 130;
      const step = (W - 30 - left) / (STAGES.length - 1);
      const stages = STAGES.map((id, i) => ({ id, x: left + i * step, y: 100 }));
      return { H, tracks, stages };
    }
    const tracks = TRACKS.map((track, i) => ({ ...track, x: W / 2 + (i - 1) * Math.min(90, (W - 60) / 3), y: 30 }));
    const top = 110;
    const step = 64;
    const stages = STAGES.map((id, i) => ({ id, x: W / 2, y: top + i * step }));
    return { H: top + (STAGES.length - 1) * step + 34, tracks, stages };
  });

  const feeder = (t: { x: number; y: number }, s: { x: number; y: number }) =>
    horizontal
      ? `M${t.x + R} ${t.y}C${(t.x + s.x) / 2} ${t.y} ${(t.x + s.x) / 2} ${s.y} ${s.x - R} ${s.y}`
      : `M${t.x} ${t.y + R}C${t.x} ${(t.y + s.y) / 2} ${s.x} ${(t.y + s.y) / 2} ${s.x} ${s.y - R}`;
  const link = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    horizontal ? `M${a.x + R} ${a.y}H${b.x - R - 4}` : `M${a.x} ${a.y + R}V${b.y - R - 4}`;
</script>

<div class="ap">
  <figure class="ap-figure" bind:clientWidth={width}>
    <svg class="ap-svg" viewBox="0 0 {W} {layout.H}" width={W} height={layout.H} role="img" aria-label={h.pipeline.label} data-orientation={horizontal ? 'horizontal' : 'vertical'}>
      <defs>
        <marker id="ap-arrow" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="8" markerHeight="8" orient="auto">
          <path class="ap-head" d="M0 0L8 4L0 8Z" />
        </marker>
      </defs>
      {#each layout.tracks as track (track.id)}
        <path class="ap-flow" d={feeder(track, layout.stages[0])} />
      {/each}
      {#each layout.stages.slice(1) as stage, i (stage.id)}
        <path class="ap-flow ap-main" d={link(layout.stages[i], stage)} marker-end="url(#ap-arrow)" />
      {/each}
      {#each layout.tracks as track (track.id)}
        <g class="ap-track" data-track={track.id}>
          <circle cx={track.x} cy={track.y} r={R} />
          <text x={track.x} y={track.y + 5} text-anchor="middle">{track.id.toUpperCase()}</text>
        </g>
      {/each}
      {#each layout.stages as stage, i (stage.id)}
        <g class="ap-stage ap-{stage.id}" data-stage={stage.id}>
          <circle cx={stage.x} cy={stage.y} r={R} />
          <text x={stage.x} y={stage.y + 5} text-anchor="middle">{i + 1}</text>
        </g>
      {/each}
    </svg>
  </figure>

  <div class="ap-lists">
    <div>
      <h3>{h.pipeline.tracksHeading}</h3>
      <ul class="ap-tracks">
        {#each TRACKS as track (track.id)}
          <li><span class="ap-key">{track.id.toUpperCase()}</span><span><strong>{h.pipeline.tracks[track.id].name}</strong><a class="ap-track-link" href={track.href} rel="noreferrer" target="_blank">{h.pipeline.tracks[track.id].link} ↗</a></span></li>
        {/each}
      </ul>
    </div>
    <div>
      <h3>{h.pipeline.stagesHeading}</h3>
      <ol class="ap-stages">
        {#each STAGES as id, i (id)}
          <li class="ap-item-{id}"><span class="ap-key">{i + 1}</span><span><strong>{h.pipeline.stages[id].name}</strong>{h.pipeline.stages[id].detail}</span></li>
        {/each}
      </ol>
    </div>
  </div>

  <details class="ap-dev">
    <summary class="ap-dev-summary">{q.toggle}</summary>
    <div class="ap-dev-body">
      <section class="ap-start" aria-labelledby="ap-start" data-testid="ap-start">
        <h3 id="ap-start">{q.heading}</h3>
        <p>{q.text}</p>
        <pre lang="en"><code>{QUICKSTART}</code></pre>
        <a class="ap-loop" href={AUTORESEARCH_URL} rel="noreferrer" target="_blank">{q.link} ↗</a>
      </section>

      <section class="ap-quick" aria-labelledby="ap-quick">
        <h3 id="ap-quick">{h.pipeline.quickstart.heading}</h3>
        <div class="ap-cols">
          <div>
            <p>{h.pipeline.quickstart.import}</p>
            <pre lang="en"><code>{LAKE_REQUIRE}</code></pre>
          </div>
          <div>
            <p>{h.pipeline.quickstart.verify}</p>
            <pre lang="en"><code>{LAKE_VERIFY}</code></pre>
          </div>
        </div>
      </section>
    </div>
  </details>
</div>

<style>
  .ap {
    display: grid;
    gap: 1.5rem;
    min-width: 0;
  }
  .ap-figure {
    margin: 0;
    min-width: 0;
  }
  .ap-svg {
    display: block;
    width: 100%;
    height: auto;
    font: 600 13px var(--lp-mono);
  }
  .ap-flow {
    fill: none;
    stroke: var(--fg-2);
    stroke-width: 1.5;
    stroke-dasharray: 4 4;
  }
  .ap-main {
    stroke-dasharray: none;
  }
  .ap-head {
    fill: var(--fg-2);
  }
  .ap-track circle {
    fill: var(--st-surface);
    stroke: var(--fg-2);
    stroke-width: 1.5;
  }
  .ap-stage circle {
    fill: var(--st-surface);
    stroke: var(--fg);
    stroke-width: 1.5;
  }
  .ap-svg text {
    fill: var(--fg);
  }
  .ap-lean circle {
    stroke: var(--ok);
    stroke-width: 3;
  }
  .ap-feed circle {
    fill: var(--lp-accent);
    stroke: var(--lp-accent);
  }
  .ap-svg .ap-feed text {
    fill: var(--st-surface);
  }
  .ap-lists {
    display: grid;
    gap: 1rem 2.5rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
  }
  .ap h3 {
    margin: 0 0 0.6rem;
    font-size: 1rem;
    color: var(--fg);
  }
  .ap-tracks,
  .ap-stages {
    display: grid;
    gap: 0.6rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .ap-tracks li,
  .ap-stages li {
    display: grid;
    grid-template-columns: 2rem minmax(0, 1fr);
    gap: 0.6rem;
    color: var(--fg-2);
    font-size: 0.9rem;
    line-height: 1.45;
  }
  .ap-tracks li > span:last-child,
  .ap-stages li > span:last-child {
    display: grid;
    gap: 0.1rem;
  }
  .ap-tracks strong,
  .ap-stages strong {
    color: var(--fg);
    font-weight: 600;
  }
  .ap-track-link {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    min-height: 44px;
    color: var(--fg);
  }
  .ap-key {
    display: inline-grid;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    border: 1.5px solid var(--fg-2);
    border-radius: 50%;
    color: var(--fg);
    font: 600 0.8rem var(--lp-mono);
  }
  .ap-item-lean .ap-key {
    border-color: var(--ok);
  }
  .ap-item-feed .ap-key {
    border-color: var(--lp-accent);
    color: var(--accent-text);
  }
  .ap-dev {
    min-width: 0;
    border-top: 1px solid var(--card-hair);
  }
  .ap-dev-summary {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 44px;
    padding: 0.65rem 0;
    cursor: pointer;
    font: 600 0.92rem/1.4 var(--lp-sans);
    color: var(--fg);
    list-style: none;
  }
  .ap-dev-summary::-webkit-details-marker {
    display: none;
  }
  .ap-dev-summary::before {
    content: '▸';
    color: var(--lp-accent);
    font-size: 0.9rem;
    transition: transform 0.15s ease;
  }
  .ap-dev[open] > .ap-dev-summary::before {
    transform: rotate(90deg);
  }
  .ap-dev-summary:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .ap-dev-body {
    display: grid;
    gap: 1.5rem;
    padding-top: 0.5rem;
  }
  .ap-quick {
    min-width: 0;
  }
  .ap-start {
    display: grid;
    gap: 0.5rem;
    min-width: 0;
    padding: 1rem 0 0;
    border-top: 2px solid var(--lp-accent);
  }
  .ap-start h3,
  .ap-start p {
    margin: 0;
  }
  .ap-start p {
    max-width: 46rem;
    color: var(--fg-2);
    font-size: 0.95rem;
    line-height: 1.5;
  }
  .ap-loop {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    min-height: 44px;
    min-width: 44px;
    color: var(--fg);
    font-weight: 600;
  }
  .ap-loop:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .ap-cols {
    display: grid;
    gap: 1rem 1.5rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
  }
  .ap-cols > div {
    min-width: 0;
  }
  .ap-cols p {
    margin: 0 0 0.4rem;
    color: var(--fg-2);
    font-size: 0.9rem;
  }
  .ap pre {
    margin: 0;
    padding: 0.75rem 1rem;
    overflow-x: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    border-left: 3px solid var(--card-hair);
    background: var(--card);
    color: var(--fg);
    font: 0.82rem/1.6 var(--lp-mono);
  }
</style>
