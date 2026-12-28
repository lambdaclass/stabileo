<script lang="ts">
  import { t } from '../../../lib/i18n';
  import { masonryCode, masonrySettings, patchMasonrySheet } from '../../../lib/store/masonry-sheets.svelte';
  import { MASONRY_SHEET_CODES, kindUnder, type MasonrySheetCode, type MasonrySheetData } from '../../../lib/masonry-sheets/types';
  import { E070_UNITS, type E070Unit } from '../../../lib/engine/design/masonry/e070';
  import { masonryStrengths } from '../../../lib/engine/design/masonry/confined-masonry';
  import { EC6_K, ec6Strengths } from '../../../lib/engine/design/masonry/ec6';
  import { TMS_FM } from '../../../lib/masonry-sheets/design-tms402';
  import InfoTip from '../../InfoTip.svelte';

  const s = $derived(masonrySettings()), code = $derived(masonryCode()), pe = $derived(code === 'e070');
  const us = $derived(code === 'tms402'), eu = $derived(code === 'ec6'), ar = $derived(code === 'inpres-cirsoc-103-iii');
  const kinds = $derived(MASONRY_SHEET_CODES[code].kinds), kind = $derived(kindUnder(code, s.kind));
  const PE_NAMES: Record<E070Unit, string> = {
    kingKongHandmade: 'King Kong artesanal', kingKongIndustrial: 'King Kong industrial', rejilla: 'Rejilla industrial', silicaKingKong: 'King Kong normal (sílice-cal)', silicaDedalo: 'Dédalo (sílice-cal)',
    silicaStandard: 'Estándar y mecano (sílice-cal)', blockP49: 'Bloque tipo P 4,9', blockP64: 'Bloque tipo P 6,4', blockP74: 'Bloque tipo P 7,4', blockP83: 'Bloque tipo P 8,3',
  };
  const table = $derived(us ? { fm: TMS_FM[s.usUnit], vm: 0 } : eu ? ((x) => ({ fm: +x.fk.toFixed(2), vm: x.fvk0 }))(ec6Strengths(s.euUnit, s.group, s.fb, s.fj)) : pe ? { fm: E070_UNITS[s.peUnit].fm, vm: E070_UNITS[s.peUnit].vm } : ((x) => ({ fm: x.fm, vm: x.fv }))(masonryStrengths(s.unit, s.mortar)));
  /** A tested strength is of one unit and mortar: another starts from its table. */
  const TABLE = { fm: undefined, vm: undefined };
  type NumberKey = 'fb' | 'fj' | 'gammaM' | 'fm' | 'vm' | 'fc' | 'fy' | 'u' | 'soil' | 'r' | 'c1' | 'liveShare';
  function number(key: NumberKey, e: Event) {
    const el = e.currentTarget as HTMLInputElement, n = el.valueAsNumber;
    if (Number.isFinite(n) && n >= 0) patchMasonrySheet({ [key]: n } as Partial<MasonrySheetData>);
    else if (key === 'fm' || key === 'vm') patchMasonrySheet({ [key]: undefined } as Partial<MasonrySheetData>);
    el.value = String(masonrySettings()[key] ?? '');
  }
  const pickCode = (c: MasonrySheetCode) => patchMasonrySheet({ code: c, ...TABLE, kind: kindUnder(c, s.kind) });
</script>

{#snippet field(key: NumberKey, label: string, placeholder = '')}
  <label><span>{label}</span><input type="number" step="any" min="0" value={s[key] ?? ''} {placeholder} onchange={(e) => number(key, e)} data-testid="masonry-set-{key}" /></label>
{/snippet}

<div class="set" data-testid="masonry-settings">
  <label><span>{t('masonrySheet.code')}</span><select value={code} onchange={(e) => pickCode(e.currentTarget.value as MasonrySheetCode)} data-testid="masonry-code">{#each Object.entries(MASONRY_SHEET_CODES) as [k, v] (k)}<option value={k}>{v.name} · {v.country}</option>{/each}</select></label>
  <label><span>{t('sel.mas.kind')}</span><select value={kind} disabled={kinds.length < 2} onchange={(e) => patchMasonrySheet({ kind: e.currentTarget.value as MasonrySheetData['kind'] })} data-testid="masonry-set-kind">{#each kinds as k (k)}<option value={k}>{t(`masonrySheet.kind.${k}`)}</option>{/each}</select></label>
  {#if pe}
    <label><span>{t('sel.mas.unit')}</span><select value={s.peUnit} onchange={(e) => patchMasonrySheet({ peUnit: e.currentTarget.value as E070Unit, ...TABLE })} data-testid="masonry-set-unit">{#each Object.entries(PE_NAMES) as [k, v] (k)}<option value={k}>{v}</option>{/each}</select></label>
  {:else if us}
    <label><span>{t('sel.mas.unit')}</span><select value={s.usUnit} onchange={(e) => patchMasonrySheet({ usUnit: e.currentTarget.value as MasonrySheetData['usUnit'], ...TABLE })} data-testid="masonry-set-unit">{#each ['concrete', 'clay'] as k (k)}<option value={k}>{t(`masonrySheet.unit.${k}`)}</option>{/each}</select></label>
    <label><span>{t('masonrySheet.wallClass')}</span><select value={s.wallClass} onchange={(e) => patchMasonrySheet({ wallClass: e.currentTarget.value as MasonrySheetData['wallClass'] })} data-testid="masonry-set-class">{#each ['special', 'intermediate', 'ordinary'] as k (k)}<option value={k}>{t(`masonrySheet.wallClass.${k}`)}</option>{/each}</select></label>
    <label><span>{t('masonrySheet.grout')}</span><select value={s.grout} onchange={(e) => patchMasonrySheet({ grout: e.currentTarget.value as MasonrySheetData['grout'] })} data-testid="masonry-set-grout">{#each ['full', 'partial'] as k (k)}<option value={k}>{t(`masonrySheet.grout.${k}`)}</option>{/each}</select></label>
  {:else if eu}
    <label><span>{t('sel.mas.unit')}</span><select value={s.euUnit} onchange={(e) => patchMasonrySheet({ euUnit: e.currentTarget.value as MasonrySheetData['euUnit'], ...(e.currentTarget.value === 'silicate' && s.group > 2 ? { group: 2 as const } : {}), ...TABLE })} data-testid="masonry-set-unit">{#each ['clay', 'silicate', 'concrete'] as k (k)}<option value={k}>{t(`masonrySheet.unit.${k}`)}</option>{/each}</select></label>
    <label><span>{t('masonrySheet.group')}</span><select value={String(s.group)} onchange={(e) => patchMasonrySheet({ group: Number(e.currentTarget.value) as MasonrySheetData['group'], ...TABLE })} data-testid="masonry-set-group">{#each EC6_K[s.euUnit] as _, i (i)}<option value={String(i + 1)}>{i + 1}</option>{/each}</select></label>
    {@render field('fb', 'fb (MPa)')}
    {@render field('fj', 'fm (MPa)')}
    {@render field('gammaM', 'γM')}
    <InfoTip text={t('masonrySheet.ecHint')} />
  {:else}
    <label><span>{t('sel.mas.unit')}</span><select value={s.unit} onchange={(e) => patchMasonrySheet({ unit: e.currentTarget.value as MasonrySheetData['unit'], ...TABLE })} data-testid="masonry-set-unit">{#each ['solidBrick', 'hollowCeramic', 'hollowConcrete'] as k (k)}<option value={k}>{t(`sel.mas.unit.${k}`)}</option>{/each}</select></label>
    <label><span>{t('sel.mas.mortar')}</span><select value={s.mortar} onchange={(e) => patchMasonrySheet({ mortar: e.currentTarget.value as MasonrySheetData['mortar'], ...TABLE })}>{#each ['E', 'I', 'N', 'NA'] as k (k)}<option value={k}>{k}</option>{/each}</select></label>
  {/if}
  {#if pe || ar}<label><span>{t('sel.mas.zone')}</span><select value={String(s.zone)} onchange={(e) => patchMasonrySheet({ zone: Number(e.currentTarget.value) as MasonrySheetData['zone'] })} data-testid="masonry-set-zone">{#each [1, 2, 3, 4] as z (z)}<option value={String(z)}>{z}</option>{/each}</select></label>{/if}
  {@render field('fm', eu ? 'fk (MPa)' : "f'm (MPa)", String(table.fm))}
  {#if !us}{@render field('vm', eu ? 'fvk0 (MPa)' : pe ? "v'm (MPa)" : "f'v (MPa)", String(table.vm))}{/if}
  <InfoTip text={t('masonrySheet.strengthHint')} />
  {#if !us && kind !== 'reinforced'}{@render field('fc', eu ? 'fck (MPa)' : "f'c (MPa)")}{/if}
  {@render field('fy', eu ? 'fyk (MPa)' : 'fy (MPa)')}
  {#if pe}
    {@render field('u', 'U')}
    {@render field('soil', 'S')}
    {@render field('r', 'R')}
    {@render field('c1', 'C1')}
    {@render field('liveShare', t('masonrySheet.liveShare'))}
    <InfoTip text={t('masonrySheet.factorsHint')} />
  {/if}
</div>

<style>
  .set { display: flex; flex-wrap: wrap; align-items: end; gap: 8px 12px; }
  label { display: grid; gap: 3px; font-size: 0.74rem; color: var(--st-text-2); }
  select, input { font: inherit; font-size: 0.78rem; height: 30px; box-sizing: border-box; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; padding: 0 6px; max-width: 220px; }
  input { width: 76px; }
  select:focus-visible, input:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
</style>
