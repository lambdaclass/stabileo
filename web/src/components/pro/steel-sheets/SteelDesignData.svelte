<script lang="ts">
  /** What the steel sheets read besides the model: what a proposal must meet, the typical joints, how angles are loaded and how profiles are unified. */
  import { t, tp } from '../../../lib/i18n';
  import type { MissingData } from '../../../lib/steel-sheets/missing';
  import { modelStore } from '../../../lib/store';
  import { designData } from '../../../lib/store/design-data';
  import { proposalCriteria, steelSheets, unifyCriteria } from '../../../lib/store/steel-sheets.svelte';
  import { ROLE_ORDER } from '../../../lib/steel-sheets/groups';
  import { hasSeismicLoads } from '../../../lib/store/seismic-design.svelte';
  import { BRACED_FRAMES, MOMENT_FRAMES, steelSeismicOf } from '../../../lib/model/steel-seismic';
  import SteelTypicalJoint from './SteelTypicalJoint.svelte';
  import Tip from './Tip.svelte';

  let { missing }: { missing?: MissingData } = $props();
  const dd = $derived.by(() => { void modelStore.designData; return designData().steelSheets; });
  const criteria = $derived.by(() => { void modelStore.designData; return proposalCriteria(); });
  const unify = $derived.by(() => { void modelStore.designData; return unifyCriteria(); });
  const angles = $derived(dd?.angles);
  const CONDITIONS = ['concentric', 'e5aLong', 'e5aShort', 'e5bLong', 'e5bShort'] as const;
  const setAngles = (patch: Record<string, unknown>) => {
    const next = Object.fromEntries(Object.entries({ ...angles, ...patch }).filter(([, v]) => v !== undefined && v !== ''));
    void steelSheets.setTypical({ angles: Object.keys(next).length ? next : null });
  };
  const seismic = $derived(dd?.seismic);
  const seismicDue = $derived(!seismic && hasSeismicLoads());
  const setSeismic = (patch: { moment?: string; braced?: string }) => void steelSheets.setTypical({ seismic: steelSeismicOf({ ...seismic, ...patch }) ?? null });
  const num = (raw: string) => { const v = Number(raw.replace(',', '.')); return Number.isFinite(v) ? v : NaN; };
</script>

<div class="sdd" data-testid="steel-design-data">
  <section>
    <h4>{t('steelSheet.dd.proposals')}</h4>
    <label class="row"><span>{t('steelSheet.criteria.target')}</span><Tip text={t('steelSheet.criteria.targetTitle')} />
      <input type="number" min="50" max="100" step="5" value={Math.round((criteria.target ?? 1) * 100)} onchange={(e) => { const v = num(e.currentTarget.value); if (v >= 50 && v <= 100) steelSheets.setCriteria({ target: v / 100 }); }} disabled={steelSheets.busy} data-testid="steel-criteria-target" />
    </label>
    <label class="row"><span>{t('steelSheet.criteria.depth')}</span><Tip text={t('steelSheet.criteria.depthTitle')} />
      <input type="number" min="0" step="10" value={criteria.maxDepth ?? ''} placeholder="—" onchange={(e) => steelSheets.setCriteria({ maxDepth: num(e.currentTarget.value) || 0 })} disabled={steelSheets.busy} data-testid="steel-criteria-depth" />
    </label>
    <label class="row chk"><input type="checkbox" checked={criteria.builtUp} onchange={(e) => steelSheets.setCriteria({ builtUp: e.currentTarget.checked })} disabled={steelSheets.busy || !angles?.connectors || !angles?.connector} data-testid="steel-criteria-builtup" /><span>{t('steelSheet.dd.builtUp')}</span><Tip text={t('steelSheet.dd.builtUpHint')} /></label>
    {#if criteria.builtUp}
      <label class="row"><span>{t('steelSheet.dd.gap')}</span>
        <input type="number" min="0" max="50" step="1" value={criteria.gapMm} onchange={(e) => { const v = num(e.currentTarget.value); if (v >= 0 && v <= 50) steelSheets.setCriteria({ gapMm: v }); }} disabled={steelSheets.busy} data-testid="steel-criteria-gap" />
      </label>
    {/if}
  </section>

  {#if steelSheets.code === 'cirsoc301-2018'}
    <section>
      <h4>{t('ic103iv.dd.title')} <Tip text={t('ic103iv.dd.tip')} />{#if seismicDue}<span class="due" data-testid="steel-missing-seismic">{t('ic103iv.dd.due')}</span><Tip text={t('ic103iv.dd.dueTip')} />{/if}</h4>
      <label class="row"><span>{t('ic103iv.dd.moment')}</span>
        <select value={seismic?.moment ?? ''} onchange={(e) => setSeismic({ moment: e.currentTarget.value })} disabled={steelSheets.busy} data-testid="steel-seismic-moment">
          <option value="">{t('ic103iv.dd.none')}</option>
          {#each MOMENT_FRAMES as k (k)}<option value={k}>{t(`ic103iv.dd.${k}`)}</option>{/each}
        </select>
      </label>
      <label class="row"><span>{t('ic103iv.dd.braced')}</span>
        <select value={seismic?.braced ?? ''} onchange={(e) => setSeismic({ braced: e.currentTarget.value })} disabled={steelSheets.busy} data-testid="steel-seismic-braced">
          <option value="">{t('ic103iv.dd.none')}</option>
          {#each BRACED_FRAMES as k (k)}<option value={k}>{t(`ic103iv.dd.${k}`)}</option>{/each}
        </select>
      </label>
    </section>
  {/if}

  <section>
    <h4>{t('steelSheet.dd.joints')} <Tip text={t('steelSheet.dd.jointsHint')} />{#if missing?.joints}<span class="due" data-testid="steel-missing-joints">{tp('steelSheet.missing.count', { n: missing.joints })}</span><Tip warn text={tp('steelSheet.missing.joints', { n: missing.joints })} />{/if}</h4>
    <div class="joints">{#each ROLE_ORDER as role (role)}<SteelTypicalJoint {role} joint={dd?.connections?.[role]} />{/each}</div>
  </section>

  <section>
    <h4>{t('steelSheet.dd.angles')} <Tip text={t('steelSheet.dd.anglesHint')} />{#if missing?.angles}<span class="due" data-testid="steel-missing-angles">{tp('steelSheet.missing.count', { n: missing.angles })}</span><Tip warn text={tp('steelSheet.missing.angles', { n: missing.angles })} />{/if}</h4>
    <label class="row"><span>{t('steelSheet.dd.angleCond')}</span>
      <select value={angles?.endCondition ?? ''} onchange={(e) => setAngles({ endCondition: e.currentTarget.value || undefined })} disabled={steelSheets.busy} data-testid="steel-angles-condition">
        <option value="">{t('steel.angle.notStated')}</option>
        {#each CONDITIONS as c (c)}<option value={c}>{t(`steel.angle.cond.${c}`)}</option>{/each}
      </select>
    </label>
    <label class="row"><span>{t('steelSheet.dd.connectors')}</span>
      <input type="number" min="0" max="20" step="1" value={angles?.connectors ?? ''} placeholder="—" onchange={(e) => { const v = num(e.currentTarget.value); setAngles({ connectors: v >= 1 && v <= 20 ? Math.round(v) : undefined }); }} disabled={steelSheets.busy} data-testid="steel-angles-connectors" />
      <select value={angles?.connector ?? ''} onchange={(e) => setAngles({ connector: e.currentTarget.value || undefined })} disabled={steelSheets.busy} data-testid="steel-angles-connector">
        <option value="">—</option>
        <option value="welded">{t('steel.angle.conn.welded')}</option>
        <option value="snugBolts">{t('steel.angle.conn.snugBolts')}</option>
      </select>
    </label>
  </section>

  <section>
    <h4>{t('steelSheet.dd.unify')} <Tip text={t('steelSheet.unify.lede')} /></h4>
    <label class="row"><span>{t('steelSheet.unify.maxPerSet')}</span>
      <select value={unify.maxPerSet} onchange={(e) => steelSheets.setUnifyCriteria({ maxPerSet: Number(e.currentTarget.value) })} data-testid="steel-unify-max">
        {#each [1, 2, 3, 4] as n (n)}<option value={n}>{n}</option>{/each}
      </select>
    </label>
    <label class="row"><span>{t('steelSheet.unify.extra')}</span>
      <input type="number" min="0" max="100" step="1" value={Math.round(unify.extra * 100)} onchange={(e) => { const v = num(e.currentTarget.value); if (v >= 0 && v <= 100) steelSheets.setUnifyCriteria({ extra: v / 100 }); }} data-testid="steel-unify-extra" />
    </label>
    <label class="row chk"><input type="checkbox" checked={unify.byLevel} onchange={(e) => steelSheets.setUnifyCriteria({ byLevel: e.currentTarget.checked })} data-testid="steel-unify-bylevel" /><span>{t('steelSheet.unify.byLevel')}</span></label>
    <label class="row chk"><input type="checkbox" checked={unify.chordsTogether} onchange={(e) => steelSheets.setUnifyCriteria({ chordsTogether: e.currentTarget.checked })} data-testid="steel-unify-chords" /><span>{t('steelSheet.unify.chordsTogether')}</span></label>
    <label class="row chk"><input type="checkbox" checked={unify.webTogether} onchange={(e) => steelSheets.setUnifyCriteria({ webTogether: e.currentTarget.checked })} data-testid="steel-unify-web" /><span>{t('steelSheet.unify.webTogether')}</span></label>
  </section>
</div>

<style>
  .sdd { display: flex; flex-direction: column; gap: 10px; font-size: 0.74rem; color: var(--st-text); padding-top: 8px; }
  section { display: flex; flex-direction: column; gap: 5px; }
  .due { margin-left: auto; padding: 0 6px; border-radius: 8px; background: color-mix(in srgb, var(--st-warn) 18%, transparent); color: var(--st-amber-text); text-transform: none; letter-spacing: 0; font-weight: 600; }
  h4 { margin: 0; display: flex; align-items: center; gap: 6px; font-size: 0.66rem; letter-spacing: 0.05em; text-transform: uppercase; color: var(--st-text-3); font-weight: 600; }
  .joints { display: grid; grid-template-columns: max-content minmax(0, 1fr); align-items: center; gap: 5px 8px; color: var(--st-text-2); }
  .row { display: flex; align-items: center; gap: 6px; color: var(--st-text-2); }
  .row > span:first-child { flex: 0 1 auto; }
  .row:not(.chk) > input, .row:not(.chk) > select { margin-left: auto; }
  .chk > span { flex: 1; }
  input[type='number'] { width: 56px; }
  select { max-width: 150px; }
  input[type='number'], select { font: inherit; font-size: 0.72rem; height: 24px; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  input:focus-visible, select:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
</style>
