<script lang="ts">
  import { axisName } from '../../../../lib/axes/display';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { INDUSTRIAL_DEFAULTS, categoryOf, type ClIndustrialInput } from '../../../../lib/codes/chile/inputs';
  import { CAPPED_ABOVE_R, IMPORTANCE, JOINTS, SITE, SYSTEMS, ZONE_AR, dampingOf, findIndustrialSystem, industrialCoefficient, verticalCoefficient, type Joints } from '../../../../lib/codes/chile/nch2369-tables';
  import { comuna } from '../../../../lib/codes/chile/nch433-comunas';
  import Num from './ClNumber.svelte';
  import ClSite from './ClSite.svelte';

  let { value, onchange, codeInputs }: CodeInputProps<ClIndustrialInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<ClIndustrialInput>) => onchange({ ...v, ...patch });
  const dirs = $derived(v.directions ?? { x: true, y: true });
  const site = $derived(v.site ?? INDUSTRIAL_DEFAULTS.site);
  const zone = $derived(comuna(v.comuna)?.zone ?? v.nchZone);
  const joints = $derived(v.joints ?? INDUSTRIAL_DEFAULTS.joints);
  const systems = $derived({ x: findIndustrialSystem(v.system ?? INDUSTRIAL_DEFAULTS.system), y: findIndustrialSystem(v.systemY ?? v.system ?? INDUSTRIAL_DEFAULTS.system) });
  const storage = $derived(v.storage === undefined ? '' : v.storage ? 'yes' : 'no');
  const preview = $derived.by(() => {
    if (zone === undefined || !Object.hasOwn(ZONE_AR, String(zone)) || site === 'F' || !Object.hasOwn(SITE, site)) return null;
    const ar = ZONE_AR[zone], st = SITE[site], importance = IMPORTANCE[categoryOf({ codeInputs })];
    const of = (s: ReturnType<typeof findIndustrialSystem>, period: number | undefined) =>
      s && industrialCoefficient({ r: s.r, damping: dampingOf(s, joints), site: st, ar, importance, t: period !== undefined && period > 0 ? period : undefined, uncapped: v.uncapped }).c;
    const x = of(systems.x, v.tx), y = of(systems.y, v.ty);
    return x === undefined || y === undefined ? null : { ar, s: st.s, i: importance, x: x.toFixed(4), y: y.toFixed(4), cv: verticalCoefficient({ site: st, ar, importance }).toFixed(4) };
  });
</script>

<div class="al-sub" data-testid="cl-industrial-input">
  <ClSite value={v} {site} hint={t('loads.cl.seismic.ind.siteHint')} symbol="Aᵣ" accelerations={ZONE_AR} onchange={set} prefix="cl-ind" />
  {#if zone === undefined}<p class="pk-warn" data-testid="cl-ind-missing">{t('loads.cl.seismic.ind.blocked.zone')}</p>
  {:else if site === 'F'}<p class="pk-warn">{t('loads.cl.seismic.ind.blocked.siteStudy')}</p>
  {:else if preview}<p class="pk-hint" data-testid="cl-ind-preview">{tp('loads.cl.seismic.ind.preview', preview)}</p>{/if}
</div>

<div class="al-sub">
  <span class="al-sub-title">{t('loads.cl.seismic.systemTitle')}<InfoTip text={t('loads.cl.seismic.ind.systemHint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.cl.seismic.systemLabel')}</span>
      <select value={v.system ?? INDUSTRIAL_DEFAULTS.system} onchange={(e) => set({ system: e.currentTarget.value })} data-testid="cl-ind-system">
        {#each SYSTEMS as s (s.key)}<option value={s.key}>R = {s.r} · {t(`loads.cl.seismic.ind.system.${s.key}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.cl.seismic.systemY')}</span>
      <select value={v.systemY ?? ''} onchange={(e) => set({ systemY: e.currentTarget.value || undefined })} data-testid="cl-ind-system-y">
        <option value="">{t('loads.tr.seismic.sameSystem')}</option>
        {#each SYSTEMS as s (s.key)}<option value={s.key}>R = {s.r} · {t(`loads.cl.seismic.ind.system.${s.key}`)}</option>{/each}
      </select></label>
    {#if systems.x?.damping === 'joints' || systems.y?.damping === 'joints'}
      <label class="al-field al-field-wide"><span class="al-label">{t('loads.cl.seismic.ind.joints')}</span>
        <select value={joints} onchange={(e) => set({ joints: e.currentTarget.value as Joints })} data-testid="cl-ind-joints">
          {#each JOINTS as j (j)}<option value={j}>{t(`loads.cl.seismic.ind.joints.${j}`)}</option>{/each}
        </select></label>
    {/if}
    <Num label="T*" sub="x" unit="s" hint={t('loads.cl.seismic.ind.periodHint')} value={v.tx} onchange={(tx) => set({ tx })} testid="cl-ind-tx" />
    <Num label="T*" sub="y" unit="s" value={v.ty} onchange={(ty) => set({ ty })} testid="cl-ind-ty" />
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.cl.seismic.ind.storage')}</span>
      <select value={storage} onchange={(e) => set({ storage: e.currentTarget.value === '' ? undefined : e.currentTarget.value === 'yes' })} data-testid="cl-ind-storage">
        <option value="">{t('loads.cl.seismic.crowded.byUse')}</option>
        <option value="no">{t('loads.cl.seismic.ind.storage.no')}</option>
        <option value="yes">{t('loads.cl.seismic.ind.storage.yes')}</option>
      </select></label>
  </div>
  {#if (systems.x?.r ?? 0) > CAPPED_ABOVE_R || (systems.y?.r ?? 0) > CAPPED_ABOVE_R}
    <label class="pk-check"><input type="checkbox" checked={v.uncapped ?? false} onchange={(e) => set({ uncapped: e.currentTarget.checked || undefined })} data-testid="cl-ind-uncapped" />{t('loads.cl.seismic.ind.uncapped')}</label>
  {/if}
  <div class="pk-row">
    <span class="pk-label">{t('loads.tr.directions')}</span>
    <label class="pk-check"><input type="checkbox" checked={dirs.x} onchange={(e) => set({ directions: { ...dirs, x: e.currentTarget.checked } })} data-testid="cl-ind-x" />{axisName(0)}</label>
    <label class="pk-check"><input type="checkbox" checked={dirs.y} onchange={(e) => set({ directions: { ...dirs, y: e.currentTarget.checked } })} data-testid="cl-ind-y" />{axisName(1)}</label>
  </div>
</div>
