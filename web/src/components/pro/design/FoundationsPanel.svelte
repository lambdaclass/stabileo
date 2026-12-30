<script lang="ts">
  import InfoTip from '../../InfoTip.svelte';
  /**
   * Foundations — the property surface for footings and the project's ground.
   *
   * This is the editor the footing engine was missing. `checkFooting` has been complete
   * since PR18 opened and unreachable, because the model carried no footing and no soil.
   *
   * Two sections, because they own different things and a footing references rather than
   * copies the ground:
   *
   *   * GEOMETRY per footing — plan dimensions, thickness, cover, founding level, plan
   *     eccentricity, pedestal, and which stratum it bears on;
   *   * the PROJECT's strata — allowable bearing pressure and its provenance, shared by
   *     every footing that references one.
   *
   * Nothing here invents a value that decides an outcome. A new footing arrives at B = L = 0
   * and a new stratum at "not stated", and both say so. The blocking issues are listed
   * verbatim from `validateFooting`/`validateSoilProfile` rather than turned into a disabled
   * control with no explanation.
   */
  import { t, tp } from '../../../lib/i18n';
  import { identifyMessages } from '../../../lib/codes/message';
  import { modelStore } from '../../../lib/store/model.svelte';
  import { uiStore } from '../../../lib/store/ui.svelte';
  import {
    validateFooting, FOOTING_LAYER_ORDER_PREFERENCES, SUPPORTED_MAT_DIAMETERS_MM,
  } from '../../../lib/model/footing';
  import { validateSoilProfile } from '../../../lib/model/geotechnical';
  import FootingCadHandoffPanel from './FootingCadHandoffPanel.svelte';
  import FootingMatPanel from './FootingMatPanel.svelte';
  import FootingGeometryFields from './FootingGeometryFields.svelte';
  import QuantityInput from '../loads/QuantityInput.svelte';
  import { fmtQ, unitQ } from '../../../lib/store/display-units.svelte';

  const footings = $derived([...modelStore.model.footings.values()].sort((a, b) => a.id - b.id));
  const profiles = $derived(modelStore.model.geotechnical?.profiles ?? []);

  /**
   * The project's bottom-mat preferences.
   *
   * Read through the store's resolver, so a project saved before these existed shows the
   * 16/16 default it is already being designed to rather than an empty control.
   */
  const mat = $derived(modelStore.footingMatPreferences());

  /** Nodes that can take a footing: a support is where a reaction exists to carry. */
  const candidateNodes = $derived(
    [...modelStore.model.supports.values()]
      .map((s) => s.nodeId)
      .filter((id) => modelStore.model.nodes.has(id))
      .sort((a, b) => a - b),
  );

  /*
   * The footing being edited. With none chosen, the first: the panel is a place of design now and
   * is mounted again each time it is shown, and a return that showed no footing at all read as if
   * the one being edited had gone.
   */
  let selectedId = $state<number | null>(null);
  const selected = $derived(
    selectedId === null ? modelStore.model.footings.values().next().value : modelStore.model.footings.get(selectedId),
  );

  function addFooting(nodeId: number) {
    selectedId = modelStore.addFooting(nodeId);
  }

  /** Numeric field write-through. Blank clears to 0 rather than to NaN. */
  function num(v: string): number {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }



</script>

<div class="foundations" data-testid="foundations-panel">
  <section class="footings">
    <header>
      <h4>{t('footing.ui.title')}</h4>
      <span class="count" data-testid="footing-count">{footings.length}</span>
    </header>

    {#if candidateNodes.length === 0}
      <p class="empty" data-testid="footing-no-supports">{t('footing.ui.noSupports')}</p>
    {:else}
      <div class="add-row">
        <label for="footing-add-node">{t('footing.ui.addOnNode')}</label>
        <select id="footing-add-node" data-testid="footing-add-node"
                onchange={(e) => {
                  const v = (e.currentTarget as HTMLSelectElement).value;
                  if (v !== '') addFooting(Number(v));
                  (e.currentTarget as HTMLSelectElement).value = '';
                }}>
          <option value="">{t('footing.ui.chooseNode')}</option>
          {#each candidateNodes as n (n)}
            <option value={n}>{tp('footing.ui.nodeOption', { node: n })}</option>
          {/each}
        </select>
      </div>
    {/if}

    {#if footings.length === 0}
      <p class="empty" data-testid="footing-empty">{t('footing.ui.empty')}</p>
    {:else}
      <ul role="listbox" aria-label={t('footing.ui.title')}>
        {#each footings as f (f.id)}
          {@const issues = validateFooting(f).filter((i) => i.severity === 'blocking')}
          <li>
            <button role="option" aria-selected={f.id === selected?.id}
                    class:selected={f.id === selected?.id}
                    data-testid={`footing-${f.id}`}
                    onclick={() => (selectedId = f.id)}>
              <span class="label">{f.name || tp('footing.ui.unnamed', { id: f.id })}</span>
              <span class="dims">{fmtQ(f.B, 'length')} × {fmtQ(f.L, 'length')} × {fmtQ(f.thickness, 'length')} {unitQ('length')}</span>
              {#if issues.length > 0}
                <!-- Incomplete is never green. -->
                <span class="badge incomplete" data-testid={`footing-${f.id}-incomplete`}>
                  {t('footing.ui.incomplete')}
                </span>
              {/if}
            </button>
          </li>
        {/each}
      </ul>
    {/if}

    {#if selected}
      {@const f = selected}
      <div class="editor" data-testid="footing-editor">
        <FootingGeometryFields footing={f} />


        <!--
          The designed bottom mat, in its own component. See `FootingMatPanel.svelte`: the
          footing editor owns geometry and the ground, that owns the design that follows from
          them, and the split is what keeps both inside the design-tab size ceiling.
        -->
        <!--
          The CAD handoff, in its own component.
          `FootingCadHandoffPanel.svelte` owns the export attempt, the refusal that must not
          outlive its cause, and the link to the RC CAD handoff tool. Split out when this file
          crossed the 600-line component ceiling the suite enforces — the same reason
          `FootingMatPanel` was split out before it, and the same boundary: this file owns footing
          geometry and the ground, that one owns what follows from them.
        -->
        <!-- The footing's design (its mat and its drawing) with design on; its geometry and ground either way. -->
        {#if uiStore.designInPro}
          <FootingCadHandoffPanel footingId={f.id} />

          <FootingMatPanel footingId={f.id} />
        {/if}
        {#if __PUBLIC_FEATURES__.proRcSheets}
          <p class="note" data-testid="footing-to-sheets">{t('footing.ui.inSheets')}</p>
          <button data-testid="footing-open-sheets" onclick={() => { uiStore.proActiveTab = 'rcSheets'; uiStore.proPanelVisible = true; }}>{t('footing.ui.openSheets')}</button>
        {/if}

        <button class="danger" data-testid="footing-delete"
                onclick={() => { modelStore.removeFooting(f.id); selectedId = null; }}>
          {t('footing.ui.delete')}
        </button>
      </div>
    {/if}
  </section>

  <!--
    The bottom-mat convention. A PROJECT preference, in its own section for the same reason the
    ground has one: it is shared by every footing rather than owned by any.

    It exists as a control at all because it used to be `DEFAULT_FOOTING_BAR_DIA_MM = 16`, a
    private constant in the detailing store that fixed the effective depth of every footing
    check in the project and that no user could see. The note says out loud what it is — a
    preference — so nobody reads Ø16 as something the design chose.
  -->
  {#if uiStore.designInPro}
  <section class="mat-prefs" data-testid="footing-mat-prefs">
    <header><h4>{t('footing.ui.matTitle')}<InfoTip text={t('footing.ui.matNote')} /></h4></header>
    <div class="grid">
      <label>{t('footing.ui.matDiameterX')}
        <select data-testid="footing-mat-dia-x"
                onchange={(e) => modelStore.setFootingMatPreferences({
                  bottomMatDiameterXmm: num(e.currentTarget.value),
                })}>
          {#each SUPPORTED_MAT_DIAMETERS_MM as d (d)}
            <option value={d} selected={mat.bottomMatDiameterXmm === d}>Ø{d}</option>
          {/each}
        </select>
      </label>
      <label>{t('footing.ui.matDiameterY')}
        <select data-testid="footing-mat-dia-y"
                onchange={(e) => modelStore.setFootingMatPreferences({
                  bottomMatDiameterYmm: num(e.currentTarget.value),
                })}>
          {#each SUPPORTED_MAT_DIAMETERS_MM as d (d)}
            <option value={d} selected={mat.bottomMatDiameterYmm === d}>Ø{d}</option>
          {/each}
        </select>
      </label>
      <!--
        Which perpendicular mat physically goes down.

        A real design decision with a real cost — the lower layer is worth a full bar diameter
        of effective depth — and no clause makes it: §13.3.3 governs distribution, §13.2.8 and
        §25.4 govern anchorage, and neither says which mat goes first. So it is the engineer's,
        and AUTO is an instruction to evaluate BOTH arrangements completely and select by a
        stated rule rather than an absence of one.
      -->
      <label>{t('footing.ui.matLayerOrder')}
        <select data-testid="footing-mat-layer-order"
                onchange={(e) => modelStore.setFootingMatPreferences({
                  bottomMatLayerOrder:
                    e.currentTarget.value as (typeof FOOTING_LAYER_ORDER_PREFERENCES)[number],
                })}>
          {#each FOOTING_LAYER_ORDER_PREFERENCES as o (o)}
            <option value={o} selected={mat.bottomMatLayerOrder === o}>
              {t(`footing.ui.matLayerOrder.${o}`)}
            </option>
          {/each}
        </select>
      </label>
      <label>{t('footing.ui.matSpacingPolicy')}
        <!--
          One option, and it is still a control rather than a caption: the project RECORDS that
          its spacings were derived from the code. A future hand-entered mode becomes another
          option here, not a reinterpretation of a missing field.
        -->
        <select data-testid="footing-mat-spacing-policy"
                onchange={(e) => modelStore.setFootingMatPreferences({
                  bottomMatSpacingPolicy: e.currentTarget.value as 'AUTO_CODE_COMPLIANT',
                })}>
          <option value="AUTO_CODE_COMPLIANT"
                  selected={mat.bottomMatSpacingPolicy === 'AUTO_CODE_COMPLIANT'}>
            {t('footing.ui.matSpacingPolicyAuto')}
          </option>
        </select>
      </label>
    </div>
  </section>
  {/if}

  <!--
    The ground. A PROJECT entity referenced by footings, never copied into them: a bearing
    pressure belongs to a stratum shared by many footings, and two copies is how two
    footings end up verified against different soils by accident.
  -->
  <section class="geotechnical">
    <header>
      <h4>{t('geotechnical.ui.title')}</h4>
      <button data-testid="soil-add" onclick={() => modelStore.addSoilProfile()}>
        {t('geotechnical.ui.add')}
      </button>
    </header>
    <p class="note">{t('geotechnical.ui.noRegulatoryDefault')}</p>

    {#if profiles.length === 0}
      <p class="empty" data-testid="soil-empty">{t('geotechnical.ui.empty')}</p>
    {:else}
      <ul class="profiles">
        {#each profiles as p (p.id)}
          <li data-testid={`soil-${p.id}`}>
            <div class="grid">
              <label>{t('geotechnical.ui.name')}
                <input type="text" value={p.name} data-testid={`soil-${p.id}-name`}
                       oninput={(e) => modelStore.updateSoilProfile(p.id, { name: e.currentTarget.value })} />
              </label>
              <!-- kPa is kN/m²: the stored value is already the SI one. -->
              <label>{t('geotechnical.ui.field.allowableBearing')}
                <QuantityInput quantity="areaLoad" min={0} nullable
                       testid={`soil-${p.id}-bearing`}
                       value={p.bearing.kind === 'allowablePressure' ? p.bearing.allowableBearingKPa : null}
                       placeholder={t('geotechnical.ui.notStated')}
                       onchange={(v) => {
                         modelStore.updateSoilProfile(p.id, {
                           bearing: v === null
                             ? { kind: 'unstated' }
                             : { kind: 'allowablePressure', allowableBearingKPa: v, ...(p.bearing.kind === 'allowablePressure' && p.bearing.edgeFactor ? { edgeFactor: p.bearing.edgeFactor } : {}) },
                         });
                       }} />
              </label>
              {#if p.bearing.kind === 'allowablePressure'}
                {@const b = p.bearing}
                <label title={t('geotechnical.ui.field.edgeFactorHint')}>{t('geotechnical.ui.field.edgeFactor')}
                  <input type="number" min="1" max="1.5" step="0.05" value={b.edgeFactor ?? 1} data-testid={`soil-${p.id}-edge`}
                         onchange={(e) => {
                           const k = Number(e.currentTarget.value);
                           modelStore.updateSoilProfile(p.id, { bearing: { kind: 'allowablePressure', allowableBearingKPa: b.allowableBearingKPa, ...(k > 1 && k <= 1.5 ? { edgeFactor: k } : {}) } });
                         }} />
                </label>
              {/if}
              <label>{t('geotechnical.ui.source')}
                <select data-testid={`soil-${p.id}-source`}
                        onchange={(e) => modelStore.updateSoilProfile(p.id, {
                          provenance: { ...p.provenance, source: e.currentTarget.value as never },
                        })}>
                  {#each ['report', 'assumed', 'unstated'] as s (s)}
                    <option value={s} selected={p.provenance.source === s}>
                      {t(`geotechnical.ui.source.${s}`)}
                    </option>
                  {/each}
                </select>
              </label>
              <label class="wide">{t('geotechnical.ui.reference')}
                <input type="text" value={p.provenance.reference}
                       data-testid={`soil-${p.id}-reference`}
                       placeholder={t('geotechnical.ui.referencePlaceholder')}
                       oninput={(e) => modelStore.updateSoilProfile(p.id, {
                         provenance: { ...p.provenance, reference: e.currentTarget.value },
                       })} />
              </label>
              <label>{t('geotechnical.ui.field.unitWeight')}
                <QuantityInput quantity="density" min={0} nullable value={p.unitWeightKNm3 ?? null}
                       placeholder={t('geotechnical.ui.notStated')}
                       testid={`soil-${p.id}-unit-weight`}
                       onchange={(v) => modelStore.updateSoilProfile(p.id, { unitWeightKNm3: v })} />
              </label>
              <!-- kN/m³: the dimension of a unit weight, so it converts as one. -->
              <label>{t('geotechnical.ui.field.subgradeModulus')}
                <QuantityInput quantity="density" min={0} nullable value={p.subgradeModulusKNm3 ?? null}
                       placeholder={t('geotechnical.ui.onlyWinkler')}
                       testid={`soil-${p.id}-subgrade`}
                       onchange={(v) => modelStore.updateSoilProfile(p.id, { subgradeModulusKNm3: v })} />
              </label>
              <label>{t('geotechnical.ui.field.groundwater')}
                <QuantityInput quantity="length" nullable value={p.groundwaterDepthM ?? null}
                       placeholder={t('geotechnical.ui.notStated')}
                       testid={`soil-${p.id}-groundwater`}
                       onchange={(v) => modelStore.updateSoilProfile(p.id, { groundwaterDepthM: v })} />
              </label>
            </div>
            {#each [validateSoilProfile(p)] as issues (p.id)}
              {#if issues.length > 0}
                <ul class="issues" data-testid={`soil-${p.id}-issues`}>
                  {#each identifyMessages(issues.map((i) => i.message)) as m, ix (m.id)}
                    <li class={issues[ix].severity}>
                      {tp(m.message.key, m.message.params ?? {})}
                    </li>
                  {/each}
                </ul>
              {/if}
            {/each}
            <button class="danger" data-testid={`soil-${p.id}-delete`}
                    onclick={() => modelStore.removeSoilProfile(p.id)}>
              {t('geotechnical.ui.delete')}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</div>

<style>
  .foundations { display: flex; flex-direction: column; gap: 1rem; padding: 0.75rem 1rem; font-size: 0.82rem; }
  header { display: flex; align-items: center; gap: 0.5rem; }
  h4 { margin: 0; font-size: 0.85rem; }
  .count { font-size: 0.72rem; font-weight: 600; padding: 0.1rem 0.4rem; border-radius: 3px; background: var(--st-hair); }
  .note { margin: 0.2rem 0 0.4rem; font-size: 0.75rem; opacity: 0.85; }
  .empty { opacity: 0.75; font-style: italic; }
  ul { list-style: none; margin: 0.4rem 0; padding: 0; display: flex; flex-direction: column; gap: 0.3rem; }
  .profiles > li { border: 1px solid var(--st-hair); border-radius: 4px; padding: 0.5rem; }
  [role='option'] {
    width: 100%; display: flex; align-items: center; gap: 0.5rem; text-align: left;
    padding: 0.3rem 0.45rem; background: none; border: 1px solid transparent; border-radius: 3px;
    cursor: pointer; color: inherit; font: inherit;
  }
  [role='option'].selected { border-color: currentColor; background: var(--st-surface-3); }
  .label { font-weight: 600; }
  .dims { opacity: 0.8; font-variant-numeric: tabular-nums; }
  .add-row { display: flex; align-items: center; gap: 0.5rem; }
  .editor { border: 1px solid var(--st-hair); border-radius: 4px; padding: 0.6rem; margin-top: 0.4rem; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.45rem; }
  label { display: flex; flex-direction: column; gap: 0.15rem; font-size: 0.75rem; }
  label.wide { grid-column: 1 / -1; }
  label.check { flex-direction: row; align-items: center; gap: 0.35rem; margin-top: 0.5rem; }
  input, select, label :global(input) { font: inherit; padding: 0.2rem 0.3rem; }
  .issues { margin-top: 0.5rem; gap: 0.15rem; }
  .issues li { font-size: 0.74rem; padding: 0.15rem 0.4rem; border-radius: 3px; }
  /* Blocking is never green; advisory is never red. */
  .issues li.blocking { background: var(--st-surface-2); color: var(--st-danger); }
  .issues li.advisory { background: var(--st-surface-3); color: var(--st-warn); }
  .badge.incomplete {
    margin-left: auto; font-size: 0.7rem; font-weight: 600; padding: 0.1rem 0.35rem;
    border-radius: 3px; background: var(--st-surface-3); color: var(--st-danger);
  }
  /*
    Controls on the design system, not on the browser's defaults.

    `button { font: inherit; cursor: pointer }` was the whole button style in this file: no
    background, no border, no focus ring — so Chrome painted them white on a dark panel, and a
    keyboard user got whatever the UA happened to draw. Same rule, same tokens, same focus ring as
    Project regulations and the Documents stage, so the four sections read as one product.
  */
  button {
    font: inherit;
    cursor: pointer;
    padding: 0.2rem 0.6rem;
    border: 1px solid var(--st-hair-strong);
    border-radius: 4px;
    background: var(--st-surface-3);
    color: var(--st-text);
    font-size: 0.7rem;
  }
  button:hover:not(:disabled) { background: var(--st-hair-strong); }
  button:active:not(:disabled) { background: var(--st-hair); }
  button:focus-visible { outline: 2px solid var(--st-value); outline-offset: 1px; }
  /* Disabled is dimmer and still readable: it has to be legible to be an explanation. */
  button:disabled { opacity: 0.6; cursor: not-allowed; border-color: var(--st-hair); }
  /* The one that starts the work reads as the one that starts the work. */
  .primary:not(:disabled) { border-color: var(--st-interactive); font-weight: 600; }
  .danger { margin-top: 0.5rem; }

  /* A refusal reads as a refusal. Nothing here is styled as a success. */
</style>
