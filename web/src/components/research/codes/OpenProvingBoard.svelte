<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { HUB_STRINGS } from './hub-copy';
  import { ADDING_A_CODE, BOARD_TABS, CODE_QUEUE, OPEN_PROBLEMS, OPEN_PROBLEMS_URL, OPEN_PROBLEM_COUNT, SOLVER_TARGETS, openProblemUrl, type BoardTab } from './hub';
  import { auditLocale, fill } from './i18n';
  import { codePrompt, solverPrompt, theoremPrompt } from './autoresearch';
  import CopyPrompt from './CopyPrompt.svelte';
  import StatusPill from './StatusPill.svelte';

  let { tab = $bindable<BoardTab>('theorems') }: { tab?: BoardTab } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const h = $derived(HUB_STRINGS[locale]);
  const b = $derived(h.board);
  const en = HUB_STRINGS.en;

  function keyed(event: KeyboardEvent) {
    const i = BOARD_TABS.indexOf(tab);
    const next = event.key === 'ArrowRight' ? i + 1 : event.key === 'ArrowLeft' ? i - 1 : null;
    if (next === null) return;
    event.preventDefault();
    tab = BOARD_TABS[(next + BOARD_TABS.length) % BOARD_TABS.length];
    (event.currentTarget as HTMLElement).parentElement?.querySelector<HTMLElement>(`[data-board-tab="${tab}"]`)?.focus();
  }
</script>

<div class="pb" data-board={tab}>
  <div class="pb-tabs" role="tablist" aria-label={b.tabs}>
    {#each BOARD_TABS as option (option)}
      <button
        type="button"
        class="pb-tab"
        role="tab"
        id="pb-tab-{option}"
        aria-selected={tab === option}
        aria-controls="pb-panel"
        tabindex={tab === option ? 0 : -1}
        data-board-tab={option}
        onclick={() => (tab = option)}
        onkeydown={keyed}>{b.names[option]}</button
      >
    {/each}
  </div>

  <div class="pb-panel" id="pb-panel" role="tabpanel" aria-labelledby="pb-tab-{tab}">
    <p class="pb-intro">{b.intros[tab]}</p>
    {#if tab === 'codes'}
      <table class="pb-table">
        <thead>
          <tr>
            <th scope="col">{h.feed.target}</th>
            <th scope="col">{b.queue.lineage}</th>
            <th scope="col">{b.queue.status}</th>
          </tr>
        </thead>
        <tbody>
          {#each CODE_QUEUE as item (item.id)}
            <tr data-queue={item.id}>
              <th scope="row"><strong>{item.code}</strong><span>{h.map.countries[item.country]}</span></th>
              <td>{b.queue.lineages[item.id]}</td>
              <td class="pb-act"><StatusPill kind="spec" /><CopyPrompt text={codePrompt(item, en.map.countries[item.country])} target={item.code} /></td>
            </tr>
          {/each}
        </tbody>
      </table>
      <a class="pb-cta" href={ADDING_A_CODE} rel="noreferrer" target="_blank">{b.queue.cta} ↗</a>
    {:else if tab === 'theorems'}
      <ul class="pb-list">
        {#each OPEN_PROBLEMS as problem (problem.id)}
          {@const copy = b.problems.items[problem.id]}
          <li data-problem={problem.id}>
            <p class="pb-meta"><code>{problem.id}</code><span class="pb-difficulty pb-{problem.difficulty}">{b.problems.difficulties[problem.difficulty]}</span><span>{copy.domain}</span></p>
            <h3>{copy.title}</h3>
            <dl class="pb-statement">
              <dt>{b.problems.goal}</dt>
              <dd>{copy.goal}</dd>
              <dt>{b.problems.stub}</dt>
              <dd>{copy.stub}</dd>
            </dl>
            <div class="pb-act">
              <StatusPill kind="ready" />
              <a class="pb-link" href={openProblemUrl(problem)} rel="noreferrer" target="_blank" data-problem-link={problem.id}>{fill(b.problems.link, { id: problem.id })} ↗</a>
              <CopyPrompt text={theoremPrompt(problem.id, en.board.problems.items[problem.id].title)} target="{problem.id} {copy.title}" />
            </div>
          </li>
        {/each}
      </ul>
      <p class="pb-shown" data-testid="pb-shown">{fill(b.problems.shown, { n: OPEN_PROBLEMS.length, m: OPEN_PROBLEM_COUNT })}</p>
      <a class="pb-cta" href={OPEN_PROBLEMS_URL} rel="noreferrer" target="_blank">{b.problems.cta} ↗</a>
    {:else}
      <ul class="pb-list">
        {#each SOLVER_TARGETS as target (target.id)}
          {@const copy = b.solvers.items[target.id]}
          <li data-solver={target.id}>
            <h3>{copy.title}</h3>
            <p>{copy.text}</p>
            <div class="pb-act"><StatusPill kind={target.id === 'masonry' ? 'ready' : 'spec'} /><CopyPrompt text={solverPrompt(target, en.board.solvers.items[target.id].title, en.board.solvers.items[target.id].text)} target={copy.title} /></div>
            <a class="pb-cta" href={target.href} rel="noreferrer" target="_blank">{b.solvers.cta} ↗</a>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</div>

<style>
  .pb {
    display: grid;
    gap: 1rem;
    min-width: 0;
  }
  .pb-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.25rem;
    border-bottom: 1px solid var(--card-hair);
  }
  .pb-tab {
    min-height: 44px;
    min-width: 44px;
    margin-bottom: -1px;
    padding: 0.5rem 0;
    border: 0;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: var(--fg-2);
    font: 500 0.92rem/1.3 var(--lp-sans);
    text-align: start;
    cursor: pointer;
  }
  .pb-tab[aria-selected='true'] {
    border-bottom-color: var(--lp-accent);
    color: var(--fg);
    font-weight: 600;
  }
  .pb-tab:focus-visible,
  .pb-cta:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .pb-panel {
    display: grid;
    gap: 1rem;
    min-width: 0;
  }
  .pb-intro {
    margin: 0;
    max-width: 46rem;
    color: var(--fg-2);
    line-height: 1.55;
  }
  .pb-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.9rem;
  }
  .pb-table th,
  .pb-table td {
    padding: 0.55rem 0.75rem 0.55rem 0;
    border-bottom: 1px solid var(--card-hair);
    color: var(--fg);
    text-align: start;
    vertical-align: top;
    line-height: 1.45;
  }
  .pb-table thead th {
    color: var(--fg-2);
    font: 600 0.75rem var(--lp-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .pb-table tbody th {
    display: grid;
    font-weight: 400;
  }
  .pb-table tbody th strong {
    font: 600 0.88rem var(--lp-mono);
  }
  .pb-table tbody th span {
    color: var(--fg-2);
    font-size: 0.82rem;
  }
  .pb-act {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.75rem;
  }
  td.pb-act {
    display: table-cell;
  }
  td.pb-act > :global(*) {
    margin: 0 0.5rem 0.4rem 0;
  }
  .pb-list {
    display: grid;
    gap: 1.25rem 2rem;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .pb-list li {
    display: grid;
    align-content: start;
    gap: 0.35rem;
    min-width: 0;
    padding-top: 0.75rem;
    border-top: 1px solid var(--card-hair);
  }
  .pb-list h3 {
    margin: 0;
    font-size: 1rem;
    color: var(--fg);
  }
  .pb-list p {
    margin: 0;
    color: var(--fg-2);
    font-size: 0.9rem;
    line-height: 1.5;
  }
  .pb-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.2rem 0.75rem;
    font-size: 0.8rem;
  }
  .pb-meta code {
    color: var(--fg);
    font: 600 0.8rem var(--lp-mono);
  }
  .pb-difficulty {
    font-weight: 600;
  }
  .pb-grand {
    color: var(--accent-text);
  }
  .pb-veryHard {
    color: var(--rs-warn-text);
  }
  .pb-hard {
    color: var(--fg);
  }
  .pb-statement {
    display: grid;
    gap: 0.15rem;
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.5;
  }
  .pb-statement dt {
    color: var(--fg-2);
    font-size: 0.76rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .pb-statement dd {
    margin: 0 0 0.35rem;
    color: var(--fg);
  }
  .pb-statement dd + dt + dd {
    color: var(--fg-2);
  }
  .pb-shown {
    margin: 0;
    color: var(--fg-2);
    font-size: 0.88rem;
  }
  .pb-link,
  .pb-cta {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    min-height: 44px;
    min-width: 44px;
    color: var(--fg);
    font-weight: 600;
  }
  @media (max-width: 40rem) {
    .pb-table thead {
      display: none;
    }
    .pb-table tr {
      display: grid;
      padding: 0.5rem 0;
      border-bottom: 1px solid var(--card-hair);
    }
    .pb-table th,
    .pb-table td {
      padding: 0.15rem 0;
      border: 0;
    }
  }
</style>
