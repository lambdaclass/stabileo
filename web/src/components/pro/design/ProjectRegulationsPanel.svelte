<script lang="ts">
  /**
   * Project regulations: one code per topic, and what a reader needs only sometimes (what the topic
   * decides, the state, the verification, the provenance, the codes not offered yet) behind each
   * topic's More information.
   *
   * The panel never applies a load-affecting change itself. It asks, and routes the user
   * to Loads where the before/after preview lives.
   */
  import { t, tp } from '../../../lib/i18n';
  import { te } from '../../../lib/i18n/engine-text';
  import { regulationsStore } from '../../../lib/store/regulations.svelte';
  import { proNav } from '../../../lib/store/pro-nav.svelte';
  import {
    REGULATION_ROLES, isLoadAffecting, optionLabel,
    allOptionsForRole, availabilityOf, optionIsAvailable,
    FOREIGN_LOAD_OPTIONS,
    findOption, type RegulationRole, type RoleBinding, type RoleOption,
  } from '../../../lib/codes/roles';
  import { reinforcementSheets, unifiedPlates } from '../../../lib/features';
  import { roleSelectOptions } from './role-select-options';
  import { hasLoadModule } from '../../../lib/codes/families';
  import { FAMILY_STACKS, loadFamilyOfRegulations } from '../../../lib/codes/families/stacks';
  import { consequenceOf } from '../../../lib/codes/revisions';
  import { maturityLabelKey } from '../../../lib/codes/maturity';
  import { choiceOf, roleCodes } from './role-codes';
  import { i18n } from '../../../lib/i18n/store.svelte';
  import { regionLabel } from '../../../lib/i18n/variants/registry';
  import { SHEET_CODES } from '../../../lib/rc-sheets/types';
  import { STEEL_SHEET_CODES } from '../../../lib/steel-sheets/codes';
  import { modelStore } from '../../../lib/store';
  import { sheetCode } from '../../../lib/store/rc-sheets.svelte';
  import { changeSheetCode } from '../../../lib/store/rc-sheets-view.svelte';
  import { steelSheetCode, steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import { concreteSheetOf, sheetsFollowing, steelSheetOf } from '../../../lib/store/design-code-choice';

  /** The codes of a topic listed but not offered: no official text supplied, or not implemented in this build. */
  const notYet = (role: RegulationRole): RoleOption[] => {
    const all = [...allOptionsForRole(role), ...(unifiedPlates() ? [] : FOREIGN_LOAD_OPTIONS.filter((o) => o.role === role))];
    return all.filter((o, i) => all.findIndex((x) => x.adapterId === o.adapterId) === i
      && (!optionIsAvailable(o) || (isLoadAffecting(role) && !hasLoadModule(o.adapterId))));
  };

  /** Set when a load-affecting change was staged and needs review in Loads. */
  let pendingRole = $state<RegulationRole | null>(null);
  let refusal = $state<string | null>(null);

  const roles = $derived(regulationsStore.roles);
  const family = $derived(loadFamilyOfRegulations(roles));
  const notInFamily = (role: RegulationRole) => isLoadAffecting(role) && !!family && FAMILY_STACKS[family][role] === null;
  const validation = $derived(regulationsStore.validation);

  /** The code the project names for concrete or steel, where the sheets on screen design to another one. */
  const concreteDiffers = $derived.by(() => {
    void modelStore.designData;
    const project = roles.concrete.adapterId ? findOption(roles.concrete.adapterId) : undefined;
    const projectSheet = concreteSheetOf(roles.concrete.adapterId);
    if (!reinforcementSheets() || !project || !projectSheet) return null;
    const sheets = sheetCode();
    return sheets === projectSheet ? null : { project, projectSheet, sheets };
  });
  const steelDiffers = $derived.by(() => {
    void modelStore.designData;
    const project = roles.steel.adapterId ? findOption(roles.steel.adapterId) : undefined;
    const projectSheet = steelSheetOf(roles.steel.adapterId);
    if (!project || !projectSheet) return null;
    const sheets = steelSheetCode();
    return sheets === projectSheet ? null : { project, projectSheet, sheets };
  });

  function onSelect(role: RegulationRole, adapterId: string) {
    refusal = null;
    if (adapterId === '') return;
    const { concrete, steel } = sheetsFollowing(role, adapterId, reinforcementSheets());
    if (concrete) void changeSheetCode(concrete);
    if (steel) void steelSheets.setCode(steel);
    if ((concrete || steel) && roles[role].adapterId === adapterId && roles[role].state === 'applied') { pendingRole = null; return; }
    const r = regulationsStore.requestChange(role, adapterId);
    if (r.kind === 'refused') {
      refusal = r.problems.map((p) => te({ key: p.key, params: p.params })).join(' ');
      return;
    }
    if (r.kind === 'needsLoadReview') {
      pendingRole = role;
      return;
    }
    pendingRole = null;
  }

  function goToLoads() {
    // The Design surface asks; Loads decides. The preview and Apply live there.
    proNav.showTab('loads');
    pendingRole = null;
  }

  function cancelChange() {
    regulationsStore.cancelPending();
    pendingRole = null;
  }

  function stateKey(b: RoleBinding): string {
    return `regulations.state.${b.state}`;
  }
</script>

<section class="regs" aria-labelledby="regs-title" data-testid="project-regulations">
  <h3 id="regs-title" class="sr-only">{t('regulations.title')}</h3>

  {#if pendingRole}
    {@const c = consequenceOf('loadRegulation')}
    <div class="notice warning" role="alert" data-testid="pending-load-change">
      <strong>{tp('regulations.pendingLoadChange', { role: t(`regulations.role.${pendingRole}`) })}</strong>
      <p>{t(c.explanationKey)}</p>
      <p class="req-solve">{t('regulations.requiresSolve')}</p>
      <div class="actions">
        <button data-testid="pending-review-in-loads" onclick={goToLoads}>
          {t('regulations.reviewInLoads')}
        </button>
        <button class="secondary" data-testid="pending-cancel" onclick={cancelChange}>
          {t('regulations.cancelChange')}
        </button>
      </div>
    </div>
  {/if}

  {#if refusal}
    <p class="notice error" role="alert" data-testid="regulation-refused">{refusal}</p>
  {/if}

  <details class="advanced jurisdiction-more" data-testid="regs-jurisdiction-more">
    <summary>{t('regulations.jurisdictionMore')}</summary>
    <div class="jurisdiction">
      <label for="regs-jur">{t('regulations.jurisdiction')}</label>
      <input
        id="regs-jur" type="text" data-testid="regs-jurisdiction"
        value={roles.concrete.jurisdiction}
        placeholder={t('regulations.jurisdictionPlaceholder')}
        oninput={(e) => regulationsStore.setJurisdictionForAll(
          e.currentTarget.value, roles.concrete.adoption)}
      />
      <label for="regs-adoption">{t('regulations.adoption')}</label>
      <select
        id="regs-adoption" data-testid="regs-adoption" value={roles.concrete.adoption}
        onchange={(e) => regulationsStore.setJurisdictionForAll(
          roles.concrete.jurisdiction, e.currentTarget.value as RoleBinding['adoption'])}
      >
        {#each ['national', 'adopted', 'voluntary', 'unstated'] as a (a)}
          <option value={a}>{t(`regulations.adoption.${a}`)}</option>
        {/each}
      </select>
    </div>
  </details>

  <ul class="roles">
    {#each REGULATION_ROLES as role (role)}
      {@const b = roles[role]}
      {@const opts = roleSelectOptions(role, b.adapterId)}
      {@const later = notYet(role).filter((x) => !opts.some((y) => y.option.adapterId === x.adapterId))}
      {@const bound = opts.find((x) => x.option.adapterId === b.adapterId)?.option}
      {@const codes = roleCodes(opts, later, b.adapterId)}
      {@const choice = choiceOf(codes, b.adapterId)}
      {#if role === 'basis' || role === 'concrete'}
        <li class="group" data-testid={`regs-group-${role === 'basis' ? 'loads' : 'design'}`}>{t(role === 'basis' ? 'regulations.group.loads' : 'regulations.group.design')}</li>
      {/if}
      <li data-testid={`role-${role}`}>
        <div class="row">
          <label class="role-name" for={`sel-${role}`}>{t(`regulations.role.${role}`)}</label>
          <div class="pickers">
            <select
              id={`sel-${role}`} data-testid={`role-select-${role}`}
              value={choice?.pick ?? ''}
              onchange={(e) => onSelect(role, e.currentTarget.value)}
            >
              <option value="">{t(notInFamily(role) ? 'regulations.notInFamily' : 'regulations.none')}</option>
              {#each codes as c (c.code)}
                <option value={c.pick} disabled={!c.selectable && c.pick !== b.adapterId} data-testid={c.selectable ? undefined : `not-yet-option-${c.pick}`}>{c.region ? `${regionLabel(c.region, i18n.locale)} · ` : ''}{c.name}{c.selectable ? '' : ` · ${t('regulations.notYet')}`}</option>
              {/each}
            </select>
            <select
              id={`ed-${role}`} data-testid={`role-edition-${role}`} aria-label={tp('regulations.editionOf', { role: t(`regulations.role.${role}`) })}
              value={b.adapterId ?? ''}
              disabled={!choice || choice.editions.length < 2}
              onchange={(e) => onSelect(role, e.currentTarget.value)}
            >
              {#if choice}
                {#each choice.editions as e (e.adapterId)}
                  <option value={e.adapterId} disabled={e.disabled && e.adapterId !== b.adapterId}>{e.edition} · {t(e.status === 'current' ? 'regulations.editionCurrent' : 'regulations.editionSuperseded')}{e.noModule ? ` · ${t('regulations.noGeneratorModule')}` : e.disabled ? ` · ${t('regulations.notYet')}` : ''}</option>
                {/each}
              {:else}
                <option value="">—</option>
              {/if}
            </select>
          </div>
          {#if b.adapterId && b.state !== 'applied'}
            <span class="badge state-{b.state}" data-testid={`role-attention-${role}`}>{t(stateKey(b))}</span>
          {/if}
        </div>
        {#if role === 'concrete' && concreteDiffers}
          <div class="notice warning tools-differ" data-testid="tools-differ-concrete">
            <p>{tp('regulations.toolsDifferConcrete', { sheets: SHEET_CODES[concreteDiffers.sheets].name, project: te(optionLabel(concreteDiffers.project)) })}</p>
            <div class="actions">
              <button data-testid="tools-align-sheets" onclick={() => void changeSheetCode(concreteDiffers!.projectSheet)}>{tp('regulations.useInSheets', { name: SHEET_CODES[concreteDiffers.projectSheet].name })}</button>
              <button class="secondary" data-testid="tools-align-project" onclick={() => onSelect('concrete', SHEET_CODES[concreteDiffers!.sheets].option)}>{tp('regulations.useInProject', { name: SHEET_CODES[concreteDiffers.sheets].name })}</button>
            </div>
          </div>
        {/if}
        {#if role === 'steel' && steelDiffers}
          <div class="notice warning tools-differ" data-testid="tools-differ-steel">
            <p>{tp('regulations.toolsDifferSteel', { sheets: STEEL_SHEET_CODES[steelDiffers.sheets].name, project: te(optionLabel(steelDiffers.project)) })}</p>
            <div class="actions">
              <button data-testid="tools-align-steel-sheets" onclick={() => void steelSheets.setCode(steelDiffers!.projectSheet)}>{tp('regulations.useInSheets', { name: STEEL_SHEET_CODES[steelDiffers.projectSheet].name })}</button>
              <button class="secondary" data-testid="tools-align-steel-project" onclick={() => onSelect('steel', STEEL_SHEET_CODES[steelDiffers!.sheets].adapterId)}>{tp('regulations.useInProject', { name: STEEL_SHEET_CODES[steelDiffers.sheets].name })}</button>
            </div>
          </div>
        {/if}

        <details class="advanced" data-testid={`role-info-${role}`}>
          <summary>{t('regulations.moreInfo')}</summary>
          <p class="role-purpose" data-testid={`role-purpose-${role}`}>{t(`regulations.rolePurpose.${role}`)}</p>
          {#if b.adapterId}
            <dl>
              <dt>{t('regulations.edition')}</dt><dd data-testid={`role-value-${role}`}>{b.edition}</dd>
              <dt>{t('regulations.stateLabel')}</dt>
              <dd><span class="badge state-{b.state}" data-testid={`role-state-${role}`}>{t(stateKey(b))}</span></dd>
              <dt>{t('regulations.verification')}</dt>
              <dd><span class="badge maturity-{b.maturity.toLowerCase()}" data-testid={`role-maturity-${role}`}>{t(maturityLabelKey(b.maturity))}</span></dd>
              <dt>{t('regulations.provenanceLabel')}</dt>
              <dd>{b.jurisdiction || t('regulations.jurisdictionUnstated')} — {t(`regulations.adoption.${b.adoption}`)}</dd>
              <dt>{t('regulations.configLabel')}</dt>
              <dd>{b.configComplete ? t('regulations.configComplete') : t('regulations.configPending')}</dd>
              <dt>{t('regulations.invalidatesLabel')}</dt>
              <dd>{isLoadAffecting(role) ? `${t('regulations.affectsLoads')} ` : ''}{t(consequenceOf(isLoadAffecting(role) ? 'loadRegulation' : 'designRegulation').explanationKey)}</dd>
            </dl>
            {#if bound?.noteKey}<p class="note">{t(bound.noteKey)}</p>{/if}
          {/if}
          {#if later.length > 0}
            <p class="later-title">{t('regulations.notYetList')}</p>
            <ul class="later">
              {#each later as x (x.adapterId)}
                <li data-testid={`unavailable-${x.adapterId}`}>
                  <strong>{te(optionLabel(x))}</strong>
                  <span class="badge unavailable">
                    {t(availabilityOf(x) === 'UNAVAILABLE_SOURCE'
                      ? 'regulations.availability.unavailableSource'
                      : 'regulations.availability.unsupported')}
                  </span>
                  {#if x.noteKey}<p class="note">{t(x.noteKey)}</p>{/if}
                </li>
              {/each}
            </ul>
          {/if}
          {#if role === 'concrete'}
            <div class="crossref" data-testid="aggregate-crossref">
              <strong>{t('regulations.aggregateRequirement')}</strong>
              <p>{t('regulations.aggregateOwnedByMaterial')}</p>
              <button data-testid="regs-edit-materials" onclick={() => proNav.showTab('materials')}>
                {t('regulations.editInMaterials')}
              </button>
            </div>
          {/if}
        </details>
      </li>
    {/each}
  </ul>


  {#if validation.problems.length > 0}
    <div class="notice {validation.ok ? 'warning' : 'error'}" data-testid="stack-problems">
      <strong>{t('regulations.stackProblems')}</strong>
      <ul>
        {#each validation.problems as p (p.key + p.roles.join())}
          <li class={p.severity}>{te({ key: p.key, params: p.params })}</li>
        {/each}
      </ul>
    </div>
  {/if}
</section>

<style>
  .regs {
    container-type: inline-size;
    padding: 0.1rem 0 0.3rem;
    font-size: 0.72rem;
    color: var(--st-text-2);
  }

  .sr-only {
    position: absolute;
    width: 1px; height: 1px;
    padding: 0; margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  }

  /* ── One control style for the whole section ──────────────────── */
  .regs :global(select),
  .regs :global(input[type='text']) {
    width: 100%;
    min-width: 0;
    padding: 0.2rem 0.35rem;
    border: 1px solid var(--st-hair-strong);
    border-radius: 4px;
    background: var(--st-bg);
    color: var(--st-text);
    font: inherit;
    font-size: 0.72rem;
  }
  .regs :global(select:hover),
  .regs :global(input[type='text']:hover) { border-color: var(--st-interactive); }
  .regs :global(select:focus-visible),
  .regs :global(input[type='text']:focus-visible),
  .regs :global(button:focus-visible),
  .regs :global(summary:focus-visible) {
    outline: 2px solid var(--st-value);
    outline-offset: 1px;
  }
  /* Disabled is dimmer and still readable: it has to be legible to be an explanation. */
  .regs :global(select:disabled),
  .regs :global(input:disabled) {
    opacity: 0.6;
    cursor: not-allowed;
    border-color: var(--st-hair);
  }

  .regs :global(button) {
    padding: 0.2rem 0.6rem;
    border: 1px solid var(--st-hair-strong);
    border-radius: 4px;
    background: var(--st-surface-3);
    color: var(--st-text);
    font-size: 0.7rem;
    cursor: pointer;
  }
  .regs :global(button:hover) { background: var(--st-hair-strong); }
  .regs :global(button:active) { background: var(--st-hair); }

  /* ── Jurisdiction ─────────────────────────────────────────────── */
  .jurisdiction {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.15rem;
    margin-bottom: 0.6rem;
  }
  .jurisdiction label { font-size: 0.68rem; color: var(--st-text-2); }
  .jurisdiction label:nth-of-type(2) { margin-top: 0.25rem; }
  @container (min-width: 26rem) {
    .jurisdiction { grid-template-columns: auto minmax(0, 1fr) auto minmax(0, 1fr); align-items: baseline; gap: 0.25rem 0.5rem; }
    .jurisdiction label:nth-of-type(2) { margin-top: 0; }
  }

  /* ── One role per row ─────────────────────────────────────────── */
  ul.roles { list-style: none; margin: 0; padding: 0; }
  ul.roles > li {
    border-top: 1px solid var(--st-hair);
    padding: 0.35rem 0;
  }
  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.15rem;
    align-items: center;
  }
  @container (min-width: 26rem) {
    .row { grid-template-columns: 9rem minmax(0, 1fr) auto; gap: 0.5rem; }
  }
  .role-name { font-size: 0.72rem; font-weight: 600; color: var(--st-text); }
  .pickers {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 9.5rem);
    gap: 0.3rem;
  }
  .tools-differ { margin: 0.35rem 0 0; }
  .roles > li.group {
    padding: 0.6rem 0 0.15rem;
    border: 0;
    font-size: 0.66rem;
    font-weight: 600;
    letter-spacing: 0.02em;
    color: var(--st-text-3);
  }
  .roles > li.group:first-child { padding-top: 0.45rem; }
  .tools-differ p { margin: 0 0 0.3rem; }
  .role-purpose { margin: 0.2rem 0 0; font-size: 0.66rem; line-height: 1.35; color: var(--st-text-2); }
  .row .badge { justify-self: start; }
  .badge {
    display: inline-block;
    font-size: 0.66rem; font-weight: 600;
    padding: 0.02rem 0.35rem; border-radius: 3px;
    background: var(--st-surface-3); color: var(--st-text);
    white-space: nowrap;
  }
  /* Applied, pending and stale are three words. Colour only supports them. */
  .state-applied { color: var(--st-ok); }
  .state-pending { color: var(--st-warn); }
  .state-stale { color: var(--st-warn); }
  .maturity-implemented_provisional { color: var(--st-warn); }
  .maturity-unsupported { color: var(--st-danger); }
  .maturity-validated { color: var(--st-text-2); }
  .unavailable { color: var(--st-warn); }

  details.advanced { margin: 0.25rem 0 0; }
  details.advanced summary {
    cursor: pointer;
    font-size: 0.68rem;
    color: var(--st-interactive);
  }
  dl {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 0.1rem 0.5rem;
    margin: 0.2rem 0 0;
    font-size: 0.68rem;
  }
  dt { font-weight: 600; color: var(--st-text-2); }
  dd { margin: 0; color: var(--st-text-2); }
  .note { font-size: 0.66rem; line-height: 1.35; color: var(--st-text-2); margin: 0.25rem 0 0; }

  /* ── Notices ──────────────────────────────────────────────────── */
  .notice {
    margin: 0.4rem 0;
    padding: 0.4rem 0.5rem;
    border-radius: 4px;
    line-height: 1.4;
    font-size: 0.68rem;
    background: var(--st-surface-3);
    color: var(--st-text);
  }
  .notice.warning { background: var(--st-warn-bg); border-radius: var(--st-radius); }
  .notice.error { background: var(--st-danger-bg); border-radius: var(--st-radius); }
  .notice p { margin: 0.25rem 0; }
  .notice strong { color: var(--st-text); }
  .req-solve { font-weight: 600; }
  .actions { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-top: 0.35rem; }
  /* The cancel is the quieter of the two, by weight rather than by being invisible. */
  .actions :global(button.secondary) { background: none; }

  .later-title { margin: 0.35rem 0 0; font-size: 0.66rem; font-weight: 600; color: var(--st-text-2); }
  .later { list-style: none; margin: 0.15rem 0 0; padding: 0; font-size: 0.68rem; }
  .later li { padding: 0.2rem 0; border-top: 1px solid var(--st-hair); }
  .later strong { color: var(--st-text); font-weight: 600; margin-right: 0.3rem; }
  .jurisdiction-more { margin-bottom: 0.4rem; }
  .jurisdiction-more .jurisdiction { margin: 0.3rem 0 0; }

  .crossref {
    margin-top: 0.4rem;
    padding: 0.4rem 0.5rem;
    border: 1px dashed var(--st-hair-strong);
    border-radius: 4px;
  }
  .crossref strong { font-size: 0.7rem; color: var(--st-text); }
  .crossref p { margin: 0.2rem 0 0.35rem; font-size: 0.66rem; line-height: 1.35; color: var(--st-text-2); }

  li.error { color: var(--st-danger); }
  li.warning { color: var(--st-warn); }
</style>
