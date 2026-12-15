<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import StatusPill from './StatusPill.svelte';
  import { AISC_CONTROLS, DOSSIERS, REGIONS, SURVEY_CONTROLS, codeGroups, codeOf, dossierUrl, filterFindings, leanUrl, type CodeId, type Finding, type RegionFilter, type TierFilter } from './data';
  import { AUDIT_STRINGS, auditLocale, fill } from './i18n';

  let {
    region = $bindable<RegionFilter>('all'),
    tier = $bindable<TierFilter>('all'),
    query = $bindable(''),
  }: { region?: RegionFilter; tier?: TierFilter; query?: string } = $props();

  let openState = $state<Record<string, boolean>>({});
  const t = $derived(AUDIT_STRINGS[auditLocale(publicI18n.locale)]);
  const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const tokens = $derived(fold(query.trim()).split(/\s+/).filter(Boolean));
  const searchIndex = $derived.by(() => {
    const map = new Map<string, string>();
    for (const g of codeGroups('all', 'all')) {
      const scope = t.codes[g.code.id] ?? '';
      for (const f of g.findings) {
        const copy = t.findings[f.id];
        if (!copy) continue;
        map.set(`${g.code.id}:${f.id}`, fold([
          g.code.name,
          scope,
          copy.clause,
          copy.magnitude,
          copy.what,
          copy.fix,
          ...f.codes.map((id) => codeOf(id).name),
          ...f.theorems.map((th) => th.name),
        ].join(' ')));
      }
    }
    return map;
  });
  const matchesQuery = (codeId: CodeId, f: Finding) => {
    if (!tokens.length) return true;
    const haystack = searchIndex.get(`${codeId}:${f.id}`);
    if (!haystack) return false;
    return tokens.every((tok) => haystack.includes(tok));
  };
  const groups = $derived.by(() => {
    const base = codeGroups(region, tier);
    if (!tokens.length) return base;
    return base
      .map((g) => ({
        ...g,
        findings: g.findings.filter((f) => matchesQuery(g.code.id, f)),
      }))
      .filter((g) => g.findings.length > 0);
  });
  const shown = $derived.by(() => {
    const base = filterFindings(region, tier);
    if (!tokens.length) return base;
    const matched = new Set(groups.flatMap((g) => g.findings.map((f) => f.id)));
    return base.filter((f) => matched.has(f.id));
  });
  const tiers: TierFilter[] = ['all', 1, 2];
  const regionFilters: RegionFilter[] = ['all', ...REGIONS];
  const filtered = $derived(region !== 'all' || tier !== 'all' || tokens.length > 0);
  const filterKey = $derived(`${region}:${tier}:${tokens.join(' ')}`);

  let prevFilterKey = '';
  $effect(() => {
    if (filterKey !== prevFilterKey) {
      prevFilterKey = filterKey;
      openState = {};
    }
  });

  const isGroupOpen = (id: CodeId) => openState[id] ?? filtered;
  const allOpen = $derived(groups.length > 0 && groups.every((g) => isGroupOpen(g.code.id)));
  function toggleAll() {
    const next = !allOpen;
    openState = Object.fromEntries(groups.map((g) => [g.code.id, next]));
  }
  function resetAll() {
    region = 'all';
    tier = 'all';
    query = '';
  }

  const badge = (f: Finding) => (f.observation ? 'observation' : f.mitigated ? 'mitigated' : f.tier === 1 ? 'tier1' : 'tier2');
  const tierLabel = (v: TierFilter) => (v === 'all' ? t.audit.tierAll : v === 1 ? t.audit.tier1 : t.audit.tier2);
  const regionLabel = (v: RegionFilter) => (v === 'all' ? t.audit.all : t.audit.regions[v]);
  const sharedWith = (f: Finding, here: CodeId) => f.codes.filter((c) => c !== here).map((c) => codeOf(c).name);
  const findingCount = (n: number) => fill(n === 1 ? t.audit.findingOne : t.audit.findingMany, { n });
</script>

<p class="ca-design" role="note" data-testid="ca-design-note">{t.designNote}</p>
<p class="ca-prose">{t.audit.intro}</p>

<h3 class="ca-sub">{t.tiersHeading}</h3>
<dl class="ca-tiers">
  <div class="ca-tier ca-tier-1"><dt>{t.tier1.name}</dt><dd>{t.tier1.text}</dd></div>
  <div class="ca-tier ca-tier-2"><dt>{t.tier2.name}</dt><dd>{t.tier2.text}</dd></div>
</dl>
<p class="ca-prose">{t.controlsWhy}</p>

<div class="ca-filters">
  <div class="ca-search-wrap">
    <label class="sr-only" for="ca-findings-search">{t.audit.searchLabel}</label>
    <input
      id="ca-findings-search"
      type="search"
      class="ca-search"
      bind:value={query}
      placeholder={t.audit.searchPlaceholder}
      autocomplete="off"
      data-testid="ca-search"
    />
    {#if query.trim()}
      <button type="button" class="ca-search-clear" aria-label={t.audit.clearSearch} onclick={() => (query = '')}>×</button>
    {/if}
  </div>
  <div class="ca-pills" role="group" aria-label={t.audit.region}>
    {#each regionFilters as option (option)}
      <button type="button" class="ca-pill" aria-pressed={region === option} data-filter-region={option} onclick={() => (region = option)}>{regionLabel(option)}</button>
    {/each}
  </div>
  <div class="ca-pills" role="group" aria-label={t.audit.tier}>
    {#each tiers as option (option)}
      <button type="button" class="ca-pill" aria-pressed={tier === option} onclick={() => (tier = option)}>{tierLabel(option)}</button>
    {/each}
  </div>
</div>

<div class="ca-bar">
  <p class="ca-count" aria-live="polite" data-testid="ca-count">{fill(t.audit.shown, { n: shown.length })}</p>
  {#if groups.length > 0}
    <button type="button" class="ca-pill ca-toggle" aria-pressed={allOpen} onclick={toggleAll}>
      {allOpen ? t.audit.collapseAll : t.audit.expandAll}
    </button>
  {/if}
</div>

{#if groups.length === 0}
  <div class="ca-empty" role="status" data-testid="ca-empty">
    <p>{t.audit.noMatches}</p>
    <button type="button" class="ca-pill" onclick={resetAll}>{t.audit.resetFilters}</button>
  </div>
{/if}

<div class="ca-groups">
  {#each groups as group (group.code.id)}
    {@const leadFinding = group.findings[0]}
    <details
      class="ca-code"
      data-code={group.code.id}
      open={isGroupOpen(group.code.id)}
      ontoggle={(e) => {
        const next = e.currentTarget.open;
        if (isGroupOpen(group.code.id) !== next) openState = { ...openState, [group.code.id]: next };
      }}
    >
      <summary class="ca-code-summary">
        <span class="ca-code-title-wrap">
          <h3>{group.code.name}</h3>
          <span class="ca-code-scope">{t.codes[group.code.id]}</span>
        </span>
        <span class="ca-code-right">
          {#if leadFinding}
            <span class="ca-code-peak">{t.findings[leadFinding.id].magnitude}</span>
          {/if}
          <span class="ca-code-count">{findingCount(group.findings.length)}</span>
        </span>
      </summary>

      <div class="ca-code-body">
        <header class="ca-code-head">
          <ul class="ca-code-meta">
            {#if group.code.codecheck}
              {@const cc = group.code.codecheck}
              <li>{cc.examples ? fill(t.audit.examples, { n: cc.examples }) : t.audit.noExamples}</li>
              <li>{fill(t.audit.contradictions, { n: cc.contradictions })}</li>
              <li>{cc.handProofs ? fill(t.audit.handProofs, { n: cc.autoProofs, m: cc.handProofs }) : fill(t.audit.proofs, { n: cc.autoProofs })}</li>
            {:else}
              <li>{t.audit.survey}</li>
            {/if}
          </ul>
          <ul class="ca-links">
            {#if group.code.dossier}
              <li><a href={dossierUrl(group.code.dossier)} rel="noreferrer" target="_blank" data-kind="dossier">{t.audit.dossier} ({t.audit.dossierLang[DOSSIERS[group.code.dossier].lang]}) ↗</a></li>
            {/if}
            <li><a href={leanUrl(group.code.module)} rel="noreferrer" target="_blank" data-kind="lean">{t.audit.module} ↗</a></li>
          </ul>
        </header>

        <ul class="ca-cards">
          {#each group.findings as finding (finding.id)}
            {@const copy = t.findings[finding.id]}
            <li class="ca-card ca-card-{badge(finding)}" data-finding={finding.id} data-scope={finding.scope} data-source={finding.source}>
              <p class="ca-card-top">
                <StatusPill kind={finding.observation ? 'observation' : 'defect'} />
                <span class="ca-badge">{t.audit.badges[badge(finding)]}</span>
                <span class="ca-clause">{copy.clause}</span>
              </p>
              <p class="ca-provenance">{t.audit.scopes[finding.scope]} · {t.audit.sources[finding.source]}</p>
              <p class="ca-magnitude"><span class="ca-label">{t.audit.magnitude}</span><strong>{copy.magnitude}</strong></p>
              <dl class="ca-detail">
                <dt>{t.audit.what}</dt>
                <dd>{copy.what}</dd>
                <dt>{t.audit.fix}</dt>
                <dd>{copy.fix}</dd>
              </dl>
              {#if sharedWith(finding, group.code.id).length}
                <p class="ca-shared">{fill(t.audit.shared, { code: sharedWith(finding, group.code.id).join(', ') })}</p>
              {/if}
              <div class="ca-theorems">
                <span class="ca-label">{t.audit.theorem}</span>
                {#if finding.theorems.length}
                  <ul>
                    {#each finding.theorems as theorem (theorem.name)}
                      <li><a href={leanUrl(theorem)} rel="noreferrer" target="_blank" data-kind="lean" lang="en"><code>{theorem.name}</code></a></li>
                    {/each}
                  </ul>
                {:else}
                  <p>{t.audit.noTheorem}</p>
                {/if}
              </div>
            </li>
          {/each}
        </ul>
      </div>
    </details>
  {/each}
</div>

<details class="ca-controls-wrap">
  <summary class="ca-controls-summary">
    <h3 id="ca-controls">{t.controls.heading} <StatusPill kind="consistent" /></h3>
  </summary>
  <aside class="ca-controls" aria-labelledby="ca-controls">
    <p>{t.controls.intro}</p>
    <ul>
      {#each AISC_CONTROLS as control (control)}<li data-control={control}>{t.controls.items[control]}</li>{/each}
    </ul>
    <h4>{t.controls.surveyHeading}</h4>
    <ul>
      {#each SURVEY_CONTROLS as control (control.id)}
        <li data-control={control.id}>
          {t.controls.survey[control.id]}
          {#if control.theorem}
            <a href={leanUrl(control.theorem)} rel="noreferrer" target="_blank" data-kind="lean" lang="en"><code>{control.theorem.name}</code></a>
          {/if}
        </li>
      {/each}
    </ul>
    <h4>{t.controls.laterHeading}</h4>
    <ul>
      {#each t.controls.later as item (item)}<li>{item}</li>{/each}
    </ul>
  </aside>
</details>

<style>
  h3 {
    font-size: 1.05rem;
    margin: 0;
    color: var(--fg);
  }
  h4 {
    font-size: 0.95rem;
    margin: 1rem 0 0.4rem;
    color: var(--fg);
  }
  a:link,
  a:visited {
    color: var(--fg);
  }
  a:hover {
    color: var(--lp-accent);
  }
  .ca-links a,
  .ca-theorems a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    min-width: 44px;
    max-width: 100%;
    box-sizing: border-box;
    overflow-wrap: anywhere;
  }
  .ca-design {
    max-width: 46rem;
    margin: 0 0 1rem;
    padding: 0.1rem 0 0.1rem 1rem;
    border-left: 3px solid var(--lp-accent);
    font-size: 0.95rem;
    font-weight: 600;
    line-height: 1.5;
  }
  .ca-prose {
    max-width: 46rem;
    margin: 0 0 1rem;
    font-size: 1rem;
    line-height: 1.6;
    color: var(--fg-2);
  }
  .ca-sub {
    margin: 1.25rem 0 0.6rem;
  }
  .ca-tiers {
    margin: 0 0 1rem;
    display: grid;
    gap: 0.75rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
  }
  .ca-tier {
    padding-top: 0.6rem;
    border-top: 2px solid var(--fg-2);
  }
  .ca-tier-1 {
    border-top-color: var(--lp-accent);
  }
  .ca-tier dt {
    margin-bottom: 0.3rem;
    font-weight: 600;
    color: var(--fg);
  }
  .ca-tier dd {
    margin: 0;
    font-size: 0.95rem;
    line-height: 1.5;
    color: var(--fg-2);
  }
  .ca-filters {
    display: grid;
    gap: 0.6rem;
    margin: 0 0 0.75rem;
  }
  .ca-search-wrap {
    position: relative;
    display: flex;
    align-items: center;
    max-width: 38rem;
  }
  .ca-search {
    width: 100%;
    min-height: 44px;
    padding: 0.5rem 2.9rem 0.5rem 0.9rem;
    box-sizing: border-box;
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    background: var(--card);
    color: var(--fg);
    font: 0.92rem/1.3 var(--lp-sans);
  }
  .ca-search::placeholder {
    color: var(--fg-2);
  }
  .ca-search::-webkit-search-cancel-button,
  .ca-search::-webkit-search-decoration {
    -webkit-appearance: none;
    appearance: none;
  }
  .ca-search:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
    border-color: var(--lp-accent);
  }
  .ca-search-clear {
    position: absolute;
    right: 0;
    top: 0;
    min-width: 44px;
    min-height: 44px;
    border: 0;
    background: transparent;
    color: var(--fg-2);
    font-size: 1.25rem;
    line-height: 1;
    cursor: pointer;
  }
  .ca-search-clear:hover {
    color: var(--fg);
  }
  .ca-empty {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1rem;
    padding: 1rem 1.15rem;
    border: 1px dashed var(--card-hair);
    border-radius: 6px;
    background: var(--card);
    color: var(--fg-2);
  }
  .ca-empty p {
    margin: 0;
    font-size: 0.95rem;
  }
  .ca-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .ca-pill {
    min-height: 44px;
    min-width: 44px;
    padding: 0.4rem 0.85rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: transparent;
    color: var(--fg);
    font: 500 0.88rem/1.3 var(--lp-sans);
    text-align: start;
    cursor: pointer;
  }
  .ca-pill[aria-pressed='true'] {
    border-color: var(--lp-accent);
    color: var(--accent-text);
    font-weight: 600;
  }
  .ca-pill:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .ca-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    margin: 0 0 0.75rem;
  }
  .ca-count {
    margin: 0;
    color: var(--fg-2);
    font-size: 0.9rem;
  }
  .ca-groups {
    display: grid;
    gap: 0.5rem;
  }
  .ca-code {
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    background: var(--card);
    min-width: 0;
  }
  .ca-code[open] {
    border-color: var(--fg-2);
  }
  .ca-code-summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem 1rem;
    min-height: 54px;
    padding: 0.75rem 1rem;
    cursor: pointer;
    list-style: none;
  }
  .ca-code-summary::-webkit-details-marker {
    display: none;
  }
  .ca-code-summary:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
    border-radius: 6px;
  }
  .ca-code-title-wrap {
    display: grid;
    gap: 0.15rem;
    min-width: 0;
    flex: 1 1 16rem;
    padding-left: 1.25rem;
    position: relative;
  }
  .ca-code-title-wrap::before {
    content: '▸';
    position: absolute;
    left: 0;
    top: 0.05rem;
    color: var(--lp-accent);
    font-size: 0.95rem;
    transition: transform 0.15s ease;
  }
  .ca-code[open] .ca-code-title-wrap::before {
    transform: rotate(90deg);
  }
  .ca-code-summary h3 {
    font-family: var(--lp-display);
    font-size: 1.1rem;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
  .ca-code-scope {
    color: var(--fg-2);
    font-size: 0.86rem;
    line-height: 1.35;
  }
  .ca-code-right {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.75rem;
    max-width: 100%;
  }
  .ca-code-peak {
    font: 600 0.82rem/1.3 var(--lp-mono);
    color: var(--accent-text);
    max-width: 24rem;
    overflow-wrap: anywhere;
  }
  .ca-code-count {
    font: 600 0.78rem/1.3 var(--lp-mono);
    color: var(--fg-2);
    padding: 0.2rem 0.55rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    white-space: nowrap;
  }
  .ca-code-body {
    padding: 0 1rem 1.1rem;
    border-top: 1px solid var(--card-hair);
  }
  .ca-code-head {
    padding-top: 0.75rem;
  }
  .ca-code-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    margin: 0 0 0.25rem;
    padding: 0;
    list-style: none;
    font: 0.82rem var(--lp-mono);
    color: var(--fg-2);
  }
  .ca-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1rem;
    margin: 0 0 0.5rem;
    padding: 0;
    list-style: none;
    font-size: 0.9rem;
  }
  .ca-cards {
    display: grid;
    gap: 1rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .ca-card {
    display: grid;
    align-content: start;
    gap: 0.6rem;
    min-width: 0;
    padding-top: 0.75rem;
    border-top: 2px solid var(--fg-2);
    font-size: 0.95rem;
    line-height: 1.5;
  }
  .ca-card-tier1 {
    border-top-color: var(--lp-accent);
  }
  .ca-card-mitigated {
    border-top-color: var(--ok);
  }
  .ca-card-observation {
    border-top-style: dashed;
  }
  .ca-card p {
    margin: 0;
  }
  .ca-card-top {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.3rem 0.6rem;
  }
  .ca-badge {
    font: 600 0.78rem/1.5 var(--lp-sans);
    color: var(--fg-2);
  }
  .ca-card-tier1 .ca-badge {
    color: var(--accent-text);
  }
  .ca-card-mitigated .ca-badge {
    color: var(--ok);
  }
  .ca-provenance {
    color: var(--fg-2);
    font: 0.78rem/1.4 var(--lp-mono);
  }
  .ca-clause {
    font: 600 0.9rem var(--lp-mono);
    color: var(--fg);
    overflow-wrap: anywhere;
  }
  .ca-magnitude {
    display: grid;
    gap: 0.1rem;
  }
  .ca-magnitude strong {
    font: 600 1.25rem/1.25 var(--lp-display);
    color: var(--fg);
    overflow-wrap: anywhere;
  }
  .ca-label {
    color: var(--fg-2);
    font-size: 0.8rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .ca-detail {
    display: grid;
    gap: 0.2rem;
    margin: 0;
  }
  .ca-detail dt {
    color: var(--fg-2);
    font-size: 0.8rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .ca-detail dd {
    margin: 0 0 0.4rem;
  }
  .ca-shared {
    color: var(--fg-2);
    font-size: 0.88rem;
  }
  .ca-theorems ul {
    margin: 0.1rem 0 0;
    padding: 0;
    list-style: none;
  }
  .ca-theorems code {
    font: 0.8rem/1.4 var(--lp-mono);
    overflow-wrap: anywhere;
  }
  .ca-theorems p {
    color: var(--fg-2);
    font-size: 0.88rem;
  }
  .ca-controls-wrap {
    margin-top: 1.25rem;
    border: 1px solid var(--card-hair);
    border-left: 3px solid var(--ok);
    border-radius: 6px;
    background: var(--card);
  }
  .ca-controls-summary {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 48px;
    padding: 0.65rem 1rem;
    cursor: pointer;
    list-style: none;
  }
  .ca-controls-summary::-webkit-details-marker {
    display: none;
  }
  .ca-controls-summary::before {
    content: '▸';
    color: var(--ok);
    font-size: 0.9rem;
    transition: transform 0.15s ease;
  }
  .ca-controls-wrap[open] > .ca-controls-summary::before {
    transform: rotate(90deg);
  }
  .ca-controls-summary:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .ca-controls-summary h3 {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.98rem;
  }
  .ca-controls {
    padding: 0.5rem 1rem 1rem 1.25rem;
    border-top: 1px solid var(--card-hair);
    font-size: 0.93rem;
    line-height: 1.5;
  }
  .ca-controls p {
    margin: 0 0 0.5rem;
  }
  .ca-controls ul {
    margin: 0;
    padding-left: 1.1rem;
  }
  .ca-controls li + li {
    margin-top: 0.3rem;
  }
  .ca-controls a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    max-width: 100%;
    overflow-wrap: anywhere;
  }
  .ca-controls code {
    font: 0.8rem/1.4 var(--lp-mono);
    overflow-wrap: anywhere;
  }
</style>
