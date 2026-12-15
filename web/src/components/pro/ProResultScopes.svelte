<script lang="ts">
  import { caseNameShown, combinationNameShown } from '../../lib/axes/case-names';
  import Hint from './Hint.svelte';
  import { uiStore } from '../../lib/store';
  /**
   * Which combinations design reads, and named envelopes over them.
   *
   * Both are project definitions (`engine/result-scopes.ts`): stating them is an edit, so it is
   * undoable and it retires the results on hand, exactly like editing a combination. Showing a
   * named envelope is not an edit: it only changes what the viewport draws, and design keeps
   * reading the active list's envelope.
   */
  import { modelStore, resultsStore } from '../../lib/store';
  import { t, tp } from '../../lib/i18n';
  import { completeEnvelopeSelection, envelopeOver, designComboIds, isMagnitudeCombination, scopeEdits, type NamedEnvelope, type EnvelopePurpose, type ResultScopes } from '../../lib/engine/result-scopes';

  const PURPOSES: EnvelopePurpose[] = ['strength', 'service', 'other'];

  const combos = $derived(modelStore.combinations);
  const cases = $derived(modelStore.loadCases);
  const scopes = $derived<ResultScopes>(modelStore.resultScopes ?? {});
  const active = $derived(scopes.active ? new Set(scopes.active) : null);
  const envelopes = $derived(scopes.envelopes ?? []);
  // "All" is every combination for design: the service ones a code wrote are a service envelope's.
  // An SRSS or ABS combination is never read by design, ticked or not (`isMagnitudeCombination`).
  const nActive = $derived(active ? combos.filter((c) => active.has(c.id) && !isMagnitudeCombination(c)).length : designComboIds(combos).length);
  /** The envelope whose combinations are being picked. */
  let editing = $state<number | null>(null);
  const available = $derived(resultsStore.displaySets3D);
  function canShow(env: NamedEnvelope) {
    return completeEnvelopeSelection(available, env);
  }

  function write(next: ResultScopes) {
    const clean: ResultScopes = {
      ...(next.active ? { active: next.active } : {}),
      ...(next.envelopes && next.envelopes.length > 0 ? { envelopes: next.envelopes } : {}),
    };
    modelStore.setResultScopes(clean.active || clean.envelopes ? clean : null);
  }

  function setAll(all: boolean) {
    // "Chosen" starts from what design reads now, not from every combination (`scopeEdits`).
    write({ ...scopes, active: all ? undefined : scopeEdits.current(undefined, combos) });
  }

  function toggleActive(id: number) {
    // In the model's order, so the list reads like the combination table.
    write({ ...scopes, active: scopeEdits.toggle(scopes, combos, id) });
  }

  /** A formula's combinations (its wind or seismic variants) chosen or left together. */
  function setGroup(ids: readonly number[], on: boolean) {
    const next = new Set(active ?? []);
    for (const id of ids) { if (on) next.add(id); else next.delete(id); }
    write({ ...scopes, active: combos.filter((c) => next.has(c.id) && !isMagnitudeCombination(c)).map((c) => c.id) });
  }
  let query = $state('');
  const fold = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  /** The combinations by their factors, the part of a name before its variant in brackets. */
  const grouped = $derived.by(() => {
    const q = fold(query.trim());
    const out = new Map<string, typeof combos>();
    for (const c of combos) {
      const name = combinationNameShown(c);
      if (q && !fold(name).includes(q)) continue;
      const key = name.split(' (')[0]!.trim();
      out.set(key, [...(out.get(key) ?? []), c]);
    }
    return [...out.entries()];
  });

  function markActive(all: boolean) {
    write({ ...scopes, active: scopeEdits.mark(combos, all) });
  }

  function addEnvelope() {
    const id = envelopes.reduce((m, e) => Math.max(m, e.id), 0) + 1;
    const env: NamedEnvelope = {
      id, name: tp('scopes.newName', { n: id }), purpose: 'strength',
      comboIds: scopeEdits.current(scopes, combos),
    };
    write({ ...scopes, envelopes: [...envelopes, env] });
    editing = id;
  }

  function updateEnvelope(id: number, patch: Partial<NamedEnvelope>) {
    write({ ...scopes, envelopes: envelopes.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  }

  function removeEnvelope(id: number) {
    if (editing === id) editing = null;
    write({ ...scopes, envelopes: envelopes.filter((e) => e.id !== id) });
  }

  function toggleEnvelopeCombo(env: NamedEnvelope, id: number) {
    const has = env.comboIds.includes(id);
    const next = has ? env.comboIds.filter((x) => x !== id) : [...env.comboIds, id];
    updateEnvelope(env.id, { comboIds: combos.map((c) => c.id).filter((x) => next.includes(x)) });
  }

  function toggleEnvelopeCase(env: NamedEnvelope, id: number) {
    const cur = env.caseIds ?? [];
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    updateEnvelope(env.id, { caseIds: cases.map((c) => c.id).filter((x) => next.includes(x)) });
  }

  function show(env: NamedEnvelope) {
    if (!canShow(env)) return;
    const e = envelopeOver(available.combos, env.comboIds, available.cases, env.caseIds ?? []);
    if (!e) return;
    resultsStore.viewEnvelope3D(e, env.name, env);
    resultsStore.activeView = 'envelope';
  }

  function backToActive() {
    resultsStore.viewEnvelope3D(null);
  }
</script>

{#if combos.length > 0}
  <details class="rs pk-card" data-testid="result-scopes">
    <summary>
      {t(uiStore.designInPro ? 'scopes.title' : 'scopes.titleNoDesign')}:
      <strong>{active ? tp('scopes.summarySome', { n: nActive, total: combos.length }) : tp('scopes.summaryAll', { n: nActive })}</strong>
      {#if envelopes.length > 0} · {tp('scopes.nEnvelopes', { n: envelopes.length })}{/if}
    </summary>

    <div class="rs-mode">
      <div class="rs-seg" role="radiogroup" aria-label={t(uiStore.designInPro ? 'scopes.title' : 'scopes.titleNoDesign')}>
        <button role="radio" aria-checked={!active} class:on={!active} onclick={() => setAll(true)} data-testid="rs-all">{t('scopes.all')}</button>
        <button role="radio" aria-checked={!!active} class:on={!!active} onclick={() => setAll(false)} data-testid="rs-chosen">{t('scopes.chosen')}</button>
      </div>
      {#if active}
        <button class="rs-link" onclick={() => markActive(true)}>{t('scopes.markAll')}</button>
        <button class="rs-link" onclick={() => markActive(false)}>{t('scopes.markNone')}</button>
      {/if}
    </div>
    {#if active}
      <input class="rs-search" type="search" bind:value={query} placeholder={t('proResults.loadSearch')} data-testid="rs-search" />
      <div class="rs-list" data-testid="rs-active-list">
        {#each grouped as [group, list] (group)}
          {@const usable = list.filter((c) => !isMagnitudeCombination(c))}
          {@const on = usable.filter((c) => active.has(c.id)).length}
          {#if list.length > 1}
            <label class="rs-group">
              <input type="checkbox" checked={on === usable.length && on > 0} indeterminate={on > 0 && on < usable.length} disabled={!usable.length}
                onchange={(e) => setGroup(usable.map((c) => c.id), e.currentTarget.checked)} />
              <span class="rs-group-name">{group}</span><span class="rs-n">{on}/{usable.length}</span>
            </label>
          {/if}
          {#each list as c (c.id)}
            <label class="rs-item" class:nested={list.length > 1} title={isMagnitudeCombination(c) ? t('combos.method.hint') : combinationNameShown(c)}>
              <input type="checkbox" checked={active.has(c.id) && !isMagnitudeCombination(c)} disabled={isMagnitudeCombination(c)} onchange={() => toggleActive(c.id)} />
              <span>{list.length > 1 ? combinationNameShown(c).slice(group.length).replace(/^\s*\(|\)\s*$/g, '') : combinationNameShown(c)}</span>
            </label>
          {/each}
        {/each}
      </div>
      {#if nActive === 0}<p class="pk-warn" role="alert">{t('scopes.noneActive')}</p>{/if}
    {/if}
    <Hint text={t(uiStore.designInPro ? 'scopes.hint' : 'scopes.hintNoDesign')} />

    <h4 class="pk-heading rs-sub">{t('scopes.envelopes')}</h4>
    {#if resultsStore.viewedEnvelopeName}
      <p class="rs-onscreen" data-testid="rs-onscreen">
        {#if resultsStore.activeView === 'envelope' && resultsStore.screen.envelopeActive && resultsStore.results3D}
          {tp('scopes.onScreen', { name: resultsStore.viewedEnvelopeName })}
        {:else}
          {resultsStore.viewedEnvelopeName}{#if !resultsStore.fullEnvelope3D} · {t('pro.noResults')}{/if}
        {/if}
        <button class="pk-btn" onclick={backToActive}>{t('scopes.backToActive')}</button>
      </p>
    {/if}
    {#each envelopes as env (env.id)}
      <div class="rs-env" data-testid="rs-envelope">
        <input
          class="rs-name" value={env.name} aria-label={t('scopes.name')}
          onchange={(e) => { const v = (e.target as HTMLInputElement).value.trim(); if (v && v !== env.name) updateEnvelope(env.id, { name: v }); }}
        />
        <select value={env.purpose} onchange={(e) => updateEnvelope(env.id, { purpose: (e.target as HTMLSelectElement).value as EnvelopePurpose })} aria-label={t('scopes.purpose')}>
          {#each PURPOSES as p (p)}<option value={p}>{t(`scopes.purpose.${p}`)}</option>{/each}
        </select>
        <button class="pk-btn" class:on={editing === env.id} onclick={() => (editing = editing === env.id ? null : env.id)}>
          {tp('scopes.nCombos', { n: env.comboIds.length })}{#if env.caseIds?.length} · {tp('scopes.nCases', { n: env.caseIds.length })}{/if}
        </button>
        <button class="pk-btn" disabled={!canShow(env)} onclick={() => show(env)} title={canShow(env) ? '' : t(env.comboIds.length || env.caseIds?.length ? 'scopes.solveFirst' : 'scopes.chooseSources')} data-testid="rs-show">{t('scopes.show')}</button>
        <button class="pk-btn pk-btn-icon" onclick={() => removeEnvelope(env.id)} aria-label={t('scopes.remove')}>×</button>
      </div>
      {#if editing === env.id}
        <ul class="rs-list">
          {#each combos as c (c.id)}
            <li><label><input type="checkbox" checked={env.comboIds.includes(c.id)} onchange={() => toggleEnvelopeCombo(env, c.id)} /> {combinationNameShown(c)}</label></li>
          {/each}
        </ul>
        <Hint text={t('scopes.casesToo')} />
        <ul class="rs-list" data-testid="rs-env-cases">
          {#each cases as c (c.id)}
            <li><label><input type="checkbox" checked={env.caseIds?.includes(c.id) ?? false} onchange={() => toggleEnvelopeCase(env, c.id)} /> {caseNameShown(c)}</label></li>
          {/each}
        </ul>
      {/if}
    {/each}
    <button class="pk-btn" onclick={addEnvelope} data-testid="rs-add-envelope">+ {t('scopes.addEnvelope')}</button>
    <Hint text={t('scopes.serviceHint')} />
  </details>
{/if}

<style>
  .rs { margin: 0; padding: 0; border: none; background: none; }
  .rs summary { cursor: pointer; color: var(--st-text-2); font-size: 0.75rem; }
  .rs summary strong { color: var(--st-text); font-weight: 600; }
  .rs[open] summary { margin-bottom: 8px; }
  .rs :global(.pk-hint) { font-size: 0.75rem; }
  .rs-sub { margin-top: 10px; }
  .rs-mode { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .rs-seg { display: inline-flex; border: 1px solid var(--st-hair-strong); border-radius: 6px; overflow: hidden; }
  .rs-seg button { padding: 4px 12px; border: none; background: none; color: var(--st-text-2); font: inherit; font-size: 0.76rem; cursor: pointer; }
  .rs-seg button + button { border-left: 1px solid var(--st-hair); }
  .rs-seg button.on { background: var(--st-surface-3); color: var(--st-accent); }
  .rs-link { padding: 0; border: none; background: none; color: var(--st-interactive); font: inherit; font-size: 0.75rem; cursor: pointer; }
  .rs-search { width: 100%; min-height: 28px; margin-top: 8px; padding: 3px 8px; background: var(--st-bg); border: 1px solid var(--st-hair-strong); border-radius: 4px; color: var(--st-text); font: inherit; font-size: 0.76rem; }
  .rs-list { display: flex; flex-direction: column; max-height: 240px; margin-top: 6px; overflow-y: auto; border: 1px solid var(--st-hair); border-radius: 4px; padding: 4px; }
  ul.rs-list { list-style: none; margin: 6px 0 0; }
  ul.rs-list label { display: flex; align-items: center; gap: 6px; padding: 3px 4px; font-size: 0.75rem; color: var(--st-text-2); }
  .rs-group, .rs-item { display: flex; align-items: center; gap: 6px; padding: 3px 4px; font-size: 0.75rem; color: var(--st-text-2); cursor: pointer; }
  .rs-group { font-weight: 600; color: var(--st-text); }
  .rs-group-name, .rs-item span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rs-item.nested { padding-left: 22px; }
  .rs-n { font-family: var(--st-mono); font-size: 0.75rem; color: var(--st-text-3); font-weight: 400; }
  .rs-onscreen { margin: 0; color: var(--st-accent); font-size: 0.75rem; }
  .rs-env { display: flex; gap: 4px; align-items: center; }
  .rs-name { flex: 1; min-width: 0; }
  .rs :global(.pk-btn) { min-height: 24px; padding: 0.1rem 0.5rem; font-size: 0.75rem; }
</style>
