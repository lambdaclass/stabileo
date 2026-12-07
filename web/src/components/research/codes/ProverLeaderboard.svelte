<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { HUB, STATS } from './data';
  import { CODE_QUEUE, OPEN_PROBLEMS, VERIFIED_BASELINE } from './hub';
  import { HUB_STRINGS } from './hub-copy';
  import { auditLocale } from './i18n';

  const locale = $derived(auditLocale(publicI18n.locale));
  const lb = $derived(HUB_STRINGS[locale].leaderboard);
  const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
  const fmt = (n: number) => n.toLocaleString(locale);

  const kpis = $derived([
    { id: 'mechanics', value: `0 / ${fmt(OPEN_PROBLEMS.length)}`, ...lb.metrics.mechanics },
    { id: 'codes', value: `${fmt(STATS.codes)} / ${fmt(STATS.codes + CODE_QUEUE.length)}`, ...lb.metrics.codes },
    { id: 'baseline', value: fmt(HUB.declarations), ...lb.metrics.baseline },
  ]);
</script>

<div class="pl" data-testid="ca-leaderboard">
  <dl class="pl-kpis" aria-label={lb.label}>
    {#each kpis as item (item.id)}
      <div class="pl-kpi" data-leaderboard-kpi={item.id}>
        <dt>{item.label}<span>{item.note}</span></dt>
        <dd>{item.value}</dd>
      </div>
    {/each}
  </dl>

  <p class="pl-dep">{lb.pinnedDep}</p>
  <p class="pl-note">{lb.dateNote} {lb.communityEmpty}</p>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="pl-table-wrap" role="region" aria-label={lb.label} tabindex="0">
    <table class="pl-table">
      <caption class="sr-only">{lb.caption}</caption>
      <thead>
        <tr>
          <th scope="col">{lb.columns.id}</th>
          <th scope="col">{lb.columns.contributor}</th>
          <th scope="col">{lb.columns.scope}</th>
          <th scope="col">{lb.columns.lineage}</th>
          <th scope="col">{lb.columns.gate}</th>
        </tr>
      </thead>
      <tbody>
        {#each VERIFIED_BASELINE as entry (entry.id)}
          {@const row = lb.rows[entry.id]}
          <tr data-baseline={entry.id}>
            <th scope="row">
              <div class="pl-stack">
                <code class="pl-code">{entry.code}</code>
                <span class="pl-track">{lb.tracks[entry.track]}</span>
                <code class="pl-commit">{entry.commit}</code>
              </div>
            </th>
            <td>{row.contributor}</td>
            <td>{row.scope}</td>
            <td>
              {#if entry.parentIds.length}
                <div class="pl-lineage">
                  {#each entry.parentIds as parent (parent)}
                    <code>{parent}</code>
                  {/each}
                </div>
              {:else if entry.track === 'solver'}
                <span class="pl-root">{lb.standalone}</span>
              {:else}
                <span class="pl-root">{lb.builtOnRoot}</span>
              {/if}
            </td>
            <td>
              <div class="pl-stack pl-gate">
                <time datetime={entry.date}>{day(entry.date)}</time>
                <span class="pl-gate-badge">{row.gate}</span>
                <div class="pl-links">
                  <a class="pl-link" href={entry.href} rel="noreferrer" target="_blank" aria-label="{row.linkLabel} ({entry.code})">{row.linkLabel} <span aria-hidden="true">↗</span></a>
                  {#if entry.checkHref !== entry.href}
                    <a class="pl-sublink" href={entry.checkHref} rel="noreferrer" target="_blank" aria-label="{lb.checkLink} ({entry.code})">{lb.checkLink} <span aria-hidden="true">↗</span></a>
                  {/if}
                </div>
              </div>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <div class="pl-open" data-testid="ca-leaderboard-open">
    <div class="pl-open-copy">
      <p class="pl-open-tag">{lb.openCallout.tag}</p>
      <h3>{lb.openCallout.title}</h3>
      <p>{lb.openCallout.body}</p>
    </div>
    <div class="pl-open-actions">
      <a class="btn btn-primary pl-btn" href="#open-problems">{lb.openCallout.ctaProblems} <span aria-hidden="true">↓</span></a>
      <a class="btn btn-ghost pl-btn" href="#join">{lb.openCallout.ctaJoin} <span aria-hidden="true">↓</span></a>
    </div>
  </div>
</div>

<style>
  .pl {
    display: grid;
    gap: 0.9rem;
    min-width: 0;
  }
  .pl-kpis {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
    gap: 0.75rem;
    margin: 0;
  }
  .pl-kpi {
    display: flex;
    flex-direction: column-reverse;
    justify-content: flex-end;
    gap: 0.3rem;
    min-width: 0;
    padding: 0.85rem 1rem;
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    background: var(--card);
  }
  .pl-kpi dd {
    margin: 0;
    font: 600 1.75rem/1.05 var(--lp-display);
    color: var(--fg);
    font-variant-numeric: tabular-nums lining-nums;
  }
  .pl-kpi dt {
    display: grid;
    gap: 0.15rem;
    font-size: 0.86rem;
    line-height: 1.35;
    color: var(--fg);
  }
  .pl-kpi dt span {
    color: var(--fg-2);
    font: 500 0.76rem/1.4 var(--lp-mono);
  }
  .pl-dep {
    margin: 0;
    padding: 0.55rem 0.85rem;
    border-left: 3px solid var(--ok);
    background: var(--card);
    color: var(--fg-2);
    font: 500 0.8rem/1.45 var(--lp-mono);
    overflow-wrap: anywhere;
  }
  .pl-note {
    margin: 0;
    color: var(--fg-2);
    font-size: 0.86rem;
    line-height: 1.5;
  }
  .pl-table-wrap {
    overflow-x: auto;
    min-width: 0;
    max-width: 100%;
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    background: var(--card);
  }
  .pl-table-wrap:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .pl-table {
    width: 100%;
    min-width: 44rem;
    border-collapse: collapse;
    font-size: 0.88rem;
  }
  .pl-table th,
  .pl-table td {
    padding: 0.7rem 0.85rem;
    border-bottom: 1px solid var(--card-hair);
    color: var(--fg);
    text-align: start;
    vertical-align: top;
    line-height: 1.45;
  }
  .pl-table tbody tr:last-child th,
  .pl-table tbody tr:last-child td {
    border-bottom: 0;
  }
  .pl-table thead th {
    color: var(--fg-2);
    font: 600 0.74rem var(--lp-mono);
    letter-spacing: 0.05em;
    text-transform: uppercase;
    white-space: nowrap;
  }
  .pl-table tbody th {
    font-weight: 400;
    white-space: nowrap;
  }
  .pl-stack {
    display: grid;
    gap: 0.2rem;
  }
  .pl-code {
    font: 600 0.82rem var(--lp-mono);
    color: var(--fg);
  }
  .pl-track {
    font-size: 0.78rem;
    color: var(--fg-2);
  }
  .pl-commit {
    font: 500 0.74rem var(--lp-mono);
    color: var(--fg-2);
  }
  .pl-lineage {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
  }
  .pl-lineage code {
    padding: 0.12rem 0.45rem;
    border: 1px solid var(--card-hair);
    border-radius: 4px;
    background: var(--st-surface);
    font: 600 0.76rem var(--lp-mono);
    color: var(--fg);
  }
  .pl-root {
    color: var(--fg-2);
    font: 500 0.78rem/1.4 var(--lp-mono);
  }
  .pl-gate {
    min-width: 11rem;
  }
  .pl-gate time {
    font: 600 0.78rem var(--lp-mono);
    color: var(--fg);
    font-variant-numeric: tabular-nums;
  }
  .pl-gate-badge {
    font: 500 0.76rem/1.35 var(--lp-mono);
    color: var(--ok);
  }
  .pl-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 0.85rem;
  }
  .pl-link,
  .pl-sublink {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 44px;
    min-width: 44px;
    font-weight: 600;
    color: var(--fg);
    text-decoration: underline;
    text-decoration-color: var(--lp-accent);
    text-underline-offset: 4px;
  }
  .pl-sublink {
    font-weight: 500;
    color: var(--fg-2);
    text-decoration-color: var(--fg-2);
  }
  .pl-open {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.9rem 1.25rem;
    padding: 1rem 1.15rem;
    border: 1px dashed var(--lp-accent);
    border-radius: 6px;
    background: color-mix(in srgb, var(--lp-accent) 7%, var(--card));
  }
  .pl-open-copy {
    display: grid;
    gap: 0.3rem;
    flex: 1 1 24rem;
    min-width: 0;
  }
  .pl-open-copy p,
  .pl-open-copy h3 {
    margin: 0;
  }
  .pl-open-tag {
    font: 600 0.74rem/1.35 var(--lp-mono);
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--accent-text);
  }
  .pl-open-copy h3 {
    font-size: 1.05rem;
    color: var(--fg);
  }
  .pl-open-copy p:last-child {
    color: var(--fg-2);
    font-size: 0.9rem;
    line-height: 1.5;
  }
  .pl-open-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem;
  }
  .pl-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    min-height: 44px;
    min-width: 44px;
    box-sizing: border-box;
    white-space: normal;
  }
</style>
