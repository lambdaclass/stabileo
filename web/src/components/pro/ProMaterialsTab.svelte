<script lang="ts">
  import Icon from '../ribbon/Icon.svelte';
  import { plainNumber } from '../../lib/utils/units';
  import { readAlpha, alphaField } from '../../lib/material/custom-material';
  import { thermalAlphaForDisplay } from '../../lib/engine/thermal-alpha';
  /**
   * The PRO materials tab: the list of materials, and one way to add to it.
   *
   * ── Why there is only one ──────────────────────────────────────────
   *
   * This tab used to carry a whole second material picker inline — six category tabs, a search
   * box, a strip of preset buttons that added a material on click, and a `<details>` form for a
   * hand-entered one — beside the button that opens `ProMaterialModal`. THREE controls on one
   * panel that all added a material, which is the finding that was closed for sections and left
   * open here.
   *
   * The two catalogue paths were not the old defect: both went through `toMaterialFields`, so
   * `gradeId`, `standard`, `region` and `fu` travelled by either. What the inline strip did not
   * have was the origin filter, the data sheet with the per-field authority, the thickness bands
   * with the standard that publishes them, the deep grade panel, and the dialog's keyboard. A
   * user who took the short route saw a poorer catalogue and had no way to know a richer one
   * existed — and the short route was the one nearer to hand.
   *
   * The custom form WAS exclusive, so it moved into the dialog as its second division
   * (`CustomMaterialPanel`) before any of this was deleted. Removing the only surface that
   * offers a capability is a different decision from relocating it, and only one of the two was
   * asked for.
   *
   * What stays here is what this tab is for: the materials already in the model, and the two
   * per-material project settings — maximum aggregate size and bar-spacing margin — which edit
   * a material rather than create one.
   */
  import { modelStore, uiStore } from '../../lib/store';
  import { t, tp } from '../../lib/i18n';
  import { regulationsStore } from '../../lib/store/regulations.svelte';
  import { DAGG_MAX_MM, DAGG_MIN_MM } from '../../lib/codes/project-code-settings';
  import ProMaterialModal from './material/ProMaterialModal.svelte';
  import { toMaterialFields, type MaterialChoice } from '../../lib/material/material-choice';
  import { concreteStrengthConflict, materialFamilyOf } from '../../lib/engine/steel/material-family';
  import { catalogueGradeFamily } from '../../lib/engine/steel/grade-family';
  import { fmtQ, unitQ } from '../../lib/store/display-units.svelte';

  /**
   * Whether a material is one these two columns have anything to say about.
   *
   * D_agg is the maximum nominal coarse-aggregate size and the margin is
   * extra clear spacing over the code minimum. Both belong to DETAILING
   * reinforcement in concrete — §25.2's clear spacing is the larger of the
   * bar, 25 mm and 4/3 of the aggregate — and neither means anything for a
   * steel section. They were shown for every material all the same, so
   * "Acero A36" carried an aggregate box, which is not a conservative
   * default or a harmless blank: it is a question with no answer.
   */
  function takesConcreteDetailing(m: { fy?: number; gradeId?: string; name?: string }): boolean {
    return materialFamilyOf(m as never).family === 'concrete';
  }

  /** Which material's detail is open. One at a time. */
  let expandedId = $state<number | null>(null);

  const fmt = (v: number, d = 2) =>
    Number.isFinite(v) ? plainNumber(v, d) : '—';

  /**
   * The properties a reader needs and the table has no room for.
   *
   * `G` because every torsional and shear term in the analysis is written in
   * it, and it was derivable from two visible columns and stated nowhere.
   * The FAMILY because it decides which code path a member takes — a steel
   * check or concrete detailing — and the application was reaching that
   * verdict silently, from `fy` or a declared grade.
   */
  function conflictNote(m: { e: number; fy?: number; gradeId?: string }): string | undefined {
    const c = concreteStrengthConflict(m, catalogueGradeFamily);
    if (c === 'stiffnessSaysConcrete') return t('diag.model.concreteFyReadAsSteel');
    if (c === 'gradeSaysConcrete') return t('diag.model.concreteGradeFyOutOfRange');
    return undefined;
  }

  function detailOf(m: {
    e: number; nu: number; rho: number; fy?: number; gradeId?: string; name?: string;
    maxAggregateSizeMm?: number; spacingMarginMm?: number;
  }): Array<{ label: string; value: string; note?: string }> {
    const verdict = materialFamilyOf(m as never);
    const rows: Array<{ label: string; value: string; note?: string }> = [
      { label: 'E', value: `${fmtQ(m.e, 'stress')} ${unitQ('stress')}` },
      { label: 'ν', value: fmt(m.nu, 3) },
      {
        label: 'G',
        value: `${fmtQ(m.e / (2 * (1 + m.nu)), 'stress')} ${unitQ('stress')}`,
        note: t('materials.shearModulusNote'),
      },
      { label: 'ρ', value: `${fmtQ(m.rho, 'density')} ${unitQ('density')}` },
      { label: 'fy', value: m.fy == null ? '—' : `${fmtQ(m.fy, 'stress')} ${unitQ('stress')}` },
      {
        label: t('materials.family'),
        value: t(`steel.family.${verdict.family}`) ?? verdict.family,
        // A concrete filed as steel by its fy is decided right here, so this is where it is said.
        note: conflictNote(m) ?? t(`steel.basis.${verdict.basis}`) ?? undefined,
      },
    ];
    if (verdict.family === 'concrete') {
      rows.push({
        label: t('materials.aggregateShort'),
        value: m.maxAggregateSizeMm == null
          ? t('materials.aggregateNotStated') : `${fmt(m.maxAggregateSizeMm)} mm`,
      });
      rows.push({
        label: t('material.spacingMarginShort'),
        value: `${fmt(m.spacingMarginMm ?? 0)} mm`,
      });
    }
    return rows;
  }

  let aggError = $state<string | null>(null);
  let marginError = $state<string | null>(null);
  /** A margin larger than this is a data-entry error, not a conservative project. */
  const MARGIN_MAX_MM = 50;

  /** The PRO material modal: the shipped catalogue, plus the axes Basic's picker cannot show. */
  let modalOpen = $state(false);

  /**
   * The one place this tab writes a material.
   *
   * The conversion lives in `material-choice.ts` because more than one surface writes materials,
   * and a field dropped in one of them stays invisible until something downstream misclassifies
   * a member. `materialFamilyOf` prefers a declared grade and otherwise falls back to `fy > 80`,
   * so a dropped `gradeId` is not cosmetic: aluminium 5052-H32, at fy = 195, came back
   * classified as **steel** and joined the metallic inventory. Measured in
   * `material/__tests__/material-choice.test.ts`.
   */
  function applyChoice(choice: MaterialChoice) {
    modelStore.addMaterial(toMaterialFields(choice) as never);
  }

  const materials = $derived([...modelStore.materials.values()]);

  /**
   * Set (or clear) the maximum nominal coarse-aggregate size.
   *
   * Changing it does NOT invalidate the analysis or the member design: it changes whether
   * the bars fit, not what the section can carry. The revision graph records that as a
   * `detailingSpec` change, so the solve and the verification survive.
   */
  function setAggregate(id: number, raw: string) {
    aggError = null;
    const trimmed = raw.trim();
    if (trimmed === '') {
      modelStore.updateMaterial(id, { maxAggregateSizeMm: null });
      regulationsStore.noteChange('detailingSpec');
      return;
    }
    const v = Number(trimmed.replace(',', '.'));
    if (!Number.isFinite(v) || v < DAGG_MIN_MM || v > DAGG_MAX_MM) {
      aggError = tp('materials.aggregateInvalid', { min: DAGG_MIN_MM, max: DAGG_MAX_MM });
      return;
    }
    modelStore.updateMaterial(id, { maxAggregateSizeMm: v });
    regulationsStore.noteChange('detailingSpec');
  }

  /**
   * Additional bar-spacing margin. A PROJECT decision, above the regulatory minimum.
   *
   * Blank and zero both mean no margin. Negative is refused outright: this setting exists
   * to make detailing more conservative and can never be used to erode the code minimum.
   * Changing it invalidates coordination, constructibility and documents — but NOT the
   * loads or the structural analysis, which is why it notes `detailingSpec` and nothing
   * further.
   */
  function setSpacingMargin(id: number, raw: string) {
    marginError = null;
    const trimmed = raw.trim();
    if (trimmed === '') {
      modelStore.updateMaterial(id, { spacingMarginMm: null });
      regulationsStore.noteChange('detailingSpec');
      return;
    }
    const v = Number(trimmed.replace(',', '.'));
    if (!Number.isFinite(v) || v < 0 || v > MARGIN_MAX_MM) {
      marginError = tp('materials.spacingMarginInvalid', { max: MARGIN_MAX_MM });
      return;
    }
    modelStore.updateMaterial(id, { spacingMarginMm: v });
    regulationsStore.noteChange('detailingSpec');
  }

  /** α in 10⁻⁶/°C. Blank goes back to the family's value. */
  function setAlpha(id: number, input: HTMLInputElement) {
    const alpha = readAlpha(input.value, modelStore.materials.get(id)?.alpha);
    if (alpha === null) {
      input.value = alphaField(modelStore.materials.get(id)?.alpha);
      uiStore.toast(t('materials.alphaInvalid'), 'error');
      return;
    }
    modelStore.updateMaterial(id, { alpha });
  }

  function removeMat(id: number) {
    const ok = modelStore.removeMaterial(id);
    if (!ok) uiStore.toast(t('table.cannotDeleteMaterial'), 'error');
  }
</script>

<div class="pro-mat">
  <!--
    One control, and no disclosure around it.

    It was a collapsed `<details>` because it hid a picker the height of the panel. With the
    picker gone, a disclosure would be a click that reveals a button — so the button is the
    panel. The test id stays on the region so the surface keeps its name, exactly as the
    sections tab did.
  -->
  <div class="add-panel" data-testid="pro-add-material-panel">
    <span class="mat-count">{t('pro.nMaterials').replace('{n}', String(materials.length))}</span>
    <button
      type="button" class="open-modal" data-testid="pro-open-material-modal"
      onclick={() => (modalOpen = true)}
    ><Icon name="material" size={13} />{t('pro.addMaterialPanel')}</button>
  </div>

  <!-- Materials table -->
  <div class="mat-list">
    <div class="mat-table-wrap">
      <table class="mat-table">
        <thead>
          <tr>
            <!--
              ── A symbol is not a word ────────────────────────────────
              The heading row is uppercased, which is right for ID, NAME and
              MARGIN and destroys everything else: `ν` came out as `Ν` and
              `γ` as `Γ` — capital Nu and capital Gamma, which denote other
              quantities entirely — and `fy` as `FY`, which denotes none.
              A reader was being shown the wrong symbols for Poisson's ratio
              and specific weight in a table of material constants.
            -->
            <th>ID</th>
            <th>{t('pro.thName')}</th>
            <th class="sym">E ({unitQ('stress')})</th>
            <th class="sym">{t('field.poisson')}</th>
            <th class="sym">{t('field.density')} ({unitQ('density')})</th>
            <th class="sym">f<sub>y</sub> ({unitQ('stress')})</th>
            <th class="sym" title={t('materials.alphaHelp')}>α (10⁻⁶/°C)</th>
            <th class="sym" title={t('materials.aggregateHelp')}>{t('materials.aggregateShort')}</th>
            <th title={t('material.spacingMarginHelp')}>{t('material.spacingMarginShort')}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {#each materials as m}
            <tr>
              <td class="col-id">{m.id}</td>
              <td class="col-name">{m.name}</td>
              <td class="col-num">{fmtQ(m.e, 'stress')}</td>
              <td class="col-num">{m.nu}</td>
              <td class="col-num">{fmtQ(m.rho, 'density')}</td>
              <td class="col-num">{m.fy == null ? '—' : fmtQ(m.fy, 'stress')}</td>
              <td class="col-num">
                <!-- Blank: the family's value, shown as the placeholder so the number used is
                     always on screen (`engine/thermal-alpha.ts`). -->
                <input
                  class="agg-input" type="text" inputmode="text"
                  data-testid={`mat-alpha-${m.id}`}
                  aria-label={t('materials.alpha')}
                  value={alphaField(m.alpha)}
                  placeholder={String(+(thermalAlphaForDisplay(m) * 1e6).toFixed(2))}
                  onchange={(e) => setAlpha(m.id, e.currentTarget)}
                />
              </td>
              <td class="col-num">
                {#if takesConcreteDetailing(m)}
                <!-- Maximum nominal coarse-aggregate size: a MIX property, so it lives on
                     the material. Blank means "not stated", which the design surface then
                     reports as an explicit assumption rather than a silent default. -->
                <input
                  class="agg-input" type="text" inputmode="decimal"
                  data-testid={`mat-aggregate-${m.id}`}
                  aria-label={t('materials.aggregate')}
                  value={m.maxAggregateSizeMm ?? ''}
                  placeholder={t('materials.aggregateNotStated')}
                  onchange={(e) => setAggregate(m.id, e.currentTarget.value)}
                />
                {:else}
                  <span class="na" title={t('materials.concreteOnly')}>—</span>
                {/if}
              </td>
              <td class="col-num">
                {#if takesConcreteDetailing(m)}
                <!-- Additional bar-spacing margin above the regulatory minimum. A project
                     decision: CIRSOC does not prescribe it, and the default is 0 mm. -->
                <input
                  class="agg-input" type="text" inputmode="decimal"
                  data-testid={`mat-spacing-margin-${m.id}`}
                  aria-label={t('material.spacingMargin')}
                  title={t('material.spacingMarginHelp')}
                  value={m.spacingMarginMm ?? ''}
                  placeholder="0"
                  onchange={(e) => setSpacingMargin(m.id, e.currentTarget.value)}
                />
                {:else}
                  <span class="na" title={t('materials.concreteOnly')}>—</span>
                {/if}
              </td>
              <td class="col-actions">
                <button
                  class="row-act"
                  title={t('table.showProperties')}
                  aria-expanded={expandedId === m.id}
                  onclick={() => (expandedId = expandedId === m.id ? null : m.id)}
                  data-testid="pro-mat-info-{m.id}"
                >&#9432;</button>
                <button class="del-btn" onclick={() => removeMat(m.id)}>×</button>
              </td>
            </tr>
            {#if expandedId === m.id}
              <!--
                What the table cannot hold without becoming unreadable.
                ──────────────────────────────────────────────────────
                G and the family are not decoration: G = E / 2(1+ν) is what
                every torsion and shear term in the analysis uses, and it was
                derivable from two columns the reader could see and nowhere
                stated. The family is what decides which code path a member
                takes — steel checks, concrete detailing — and it was a
                verdict the application reached silently.
              -->
              <tr class="detail-row">
                <td colspan="9">
                  <div class="mat-detail" data-testid="pro-mat-detail-{m.id}">
                    {#each detailOf(m) as row (row.label)}
                      <div class="prop">
                        <span>{row.label}</span>
                        <span title={row.note ?? ''}>{row.value}</span>
                      </div>
                    {/each}
                  </div>
                </td>
              </tr>
            {/if}
          {/each}
          {#if materials.length === 0}
            <tr><td colspan="9" class="no-results">{t('pro.noMaterials')}</td></tr>
          {/if}
        </tbody>
      </table>
      {#if marginError}
        <p class="agg-error" data-testid="margin-error">{marginError}</p>
      {/if}
      {#if aggError}
        <p class="agg-error" role="alert" data-testid="mat-aggregate-error">{aggError}</p>
      {/if}
      <!--
        The paragraph explaining that a blank d_agg means "not stated" is
        gone. The COLUMN says it: the box is empty and its placeholder reads
        "no declarado", which is the same fact where the reader is looking,
        and the header's `?` carries the consequence. Three lines of standing
        prose under a table is read once and then occupies the panel forever.
      -->
    </div>
  </div>
</div>

<!--
  `allowCustom`, because this tab is now the only surface that can state a material the
  catalogue does not carry. The generators leave it off: they keep `choiceGradeId(choice)`, and
  a custom material has no grade id to keep.
-->
<ProMaterialModal
  open={modalOpen}
  allowCustom
  onApply={applyChoice}
  onClose={() => (modalOpen = false)}
/>

<style>
  /*
     Dressed like the table it sits in. These were bare `<input>`s, so the
     browser drew them white-on-white in a dark panel — two glaring boxes on
     every row, which is what made a pair of optional detailing fields the
     loudest thing on the Materials tab.
  */
  .agg-input {
    width: 4.5rem;
    padding: 0.12rem 0.3rem;
    text-align: right;
    border: 1px solid var(--st-hair);
    border-radius: 3px;
    background: var(--st-surface-2);
    color: var(--st-text);
    font: inherit;
    font-size: 0.74rem;
  }

  .agg-input:hover { border-color: var(--st-hair-strong); }
  .agg-input:focus { outline: none; border-color: var(--st-accent); }
  .agg-input::placeholder { color: var(--st-text-3); font-family: var(--st-sans); font-size: 0.74rem; }

  /* A material with no concrete in it has no aggregate to state. */
  .na { color: var(--st-text-3); }

  .col-actions { text-align: right; white-space: nowrap; }

  .row-act {
    width: 20px;
    height: 20px;
    padding: 0;
    margin-right: 2px;
    border: 1px solid transparent;
    border-radius: 3px;
    background: none;
    color: var(--st-text-3);
    cursor: pointer;
    font-size: 0.85rem;
    line-height: 1;
  }

  .row-act:hover { color: var(--st-accent); border-color: var(--st-hair-strong); }

  .detail-row > td { padding: 0; background: var(--st-surface-2); }

  .mat-detail {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 0.15rem 0.7rem;
    padding: 0.5rem 0.6rem;
  }

  .prop {
    display: flex;
    justify-content: space-between;
    gap: 0.4rem;
    font-size: 0.74rem;
  }

  .prop > span:first-child { color: var(--st-text-3); }
  .prop > span:last-child { color: var(--st-text); font-variant-numeric: tabular-nums; }
  .agg-error { margin: 0.35rem 0 0; padding: 0.3rem 0.5rem; border-radius: 4px; background: var(--st-accent-fill); color: var(--st-text-on-accent); font-size: 0.8rem; }
  .pro-mat {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow: hidden;
  }

  /* ─── Add panel ─── */
  .add-panel {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    flex-shrink: 0;
    padding: 8px 10px;
  }
  /* The trigger. Same shape as the sections tab's, because it is the same decision. */
  .open-modal {
    display: inline-flex; align-items: center; gap: 5px; padding: 0.24rem 0.5rem; font-size: 0.74rem; white-space: nowrap; cursor: pointer;
    background: var(--st-surface-2); color: var(--st-text-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius);
  }
  .open-modal:hover { color: var(--st-text); border-color: var(--st-accent); }
  .open-modal:focus-visible { outline: 2px solid var(--st-value); outline-offset: 1px; }

  /* ─── Add panel ─── */
  /* The `.no-results` rule stays: the materials TABLE uses it for its empty row. */
  .no-results {
    text-align: center;
    color: var(--st-text-3);
    font-size: 0.75rem;
    padding: 1rem;
  }

  /* ─── Materials Table ─── */
  .mat-list {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .mat-count {
    font-size: 0.78rem;
    color: var(--st-value);
    font-weight: 600;
  }
  .mat-table-wrap {
    flex: 1;
    overflow-y: auto;
    min-height: 0;
  }
  .mat-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.74rem;
  }
  .mat-table thead { position: sticky; top: 0; z-index: 1; }
  .mat-table th {
    padding: 4px 5px;
    text-align: left;
    font-size: 0.74rem;
    font-weight: 600;
    color: var(--st-text-3);
    text-transform: uppercase;
    background: var(--st-surface);
    border-bottom: 1px solid var(--st-surface-3);
  }
  /* Symbols keep their own case; see the heading row for why. */
  .mat-table th.sym { text-transform: none; }
  .mat-table th.sym sub { font-size: 0.85em; }

  .mat-table td {
    padding: 3px 5px;
    border-bottom: 1px solid var(--st-surface-2);
    color: var(--st-text-2);
  }
  .col-id { width: 28px; color: var(--st-text-3); font-family: monospace; text-align: center; }
  .col-name { max-width: 110px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .col-num { font-family: monospace; text-align: right; font-size: 0.74rem; }
  .del-btn {
    background: none; border:  none; color: var(--st-hair-strong); font-size: 0.9rem; cursor: pointer; padding: 0;
  }
  .del-btn:hover { color: var(--st-danger); }
</style>
