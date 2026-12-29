<script lang="ts">
  import Choice from '../kit/Choice.svelte';
  import Field from '../kit/Field.svelte';
  import Info from '../kit/Info.svelte';
  import { CODES, CODE_NAMES, STEEL, shortName, type CodeId, type Section } from '../kit/catalog';
  import { tk, ts } from '../kit/i18n';
  import type { Sizes } from './assess';
  import type { Found } from './search';
  import { GROUPS, usesPanels } from './shapes';
  import ShapeGallery from './ShapeGallery.svelte';
  import { LIMITS, USES, type TrussState, type UseId } from './state';

  let { s, found, sections, sizes, onset, onrest }: {
    s: TrussState; found: Found | null; sections: readonly Section[]; sizes: Sizes | null; onset: (patch: Partial<TrussState>) => void; onrest: () => void;
  } = $props();
  const use = $derived((Object.keys(USES) as UseId[]).find(id => USES[id].dead === s.dead && USES[id].live === s.live && USES[id].deck === s.deck));
  const limits = (key: keyof typeof LIMITS) => ({ min: LIMITS[key][0], max: LIMITS[key][1], step: LIMITS[key][2] });
</script>

<div class="group">
  <h2>{ts('shape')}</h2>
  <ShapeGallery value={s.shape} drawn={s.drawn !== null} {found} onpick={shape => { onset({ shape, drawn: null }); onrest(); }} />
</div>
<div class="group">
  <h2>{ts('size')}</h2>
  <Field label={ts('span')} value={s.span} {...limits('span')} unit="m" onchange={span => onset({ span })} {onrest} testid="field-span" />
  <Field label={ts('height')} value={s.height} {...limits('height')} unit="m" onchange={height => onset({ height })} {onrest} testid="field-height" />
  {#if !s.drawn && usesPanels(s.shape)}<Field label={ts('panels')} value={s.panels} {...limits('panels')} places={0} onchange={v => onset({ panels: 2 * Math.round(v / 2) })} {onrest} testid="field-panels" />{/if}
</div>
<div class="group">
  <h2>{ts('carries')} <Info label={ts('carries')}>{ts('loadNote')}</Info></h2>
  <Choice label={ts('carries')} hideLabel value={use ?? ('' as UseId)} options={(Object.keys(USES) as UseId[]).map(id => ({ id, label: ts(`use.${id}`) }))} onchange={id => { onset({ ...USES[id] }); onrest(); }} testid="truss-use" />
  <Field label={ts('dead')} value={s.dead} {...limits('dead')} unit="kN/m" onchange={dead => onset({ dead })} {onrest} testid="field-dead" />
  <Field label={ts('live')} value={s.live} {...limits('live')} unit="kN/m" onchange={live => onset({ live })} {onrest} testid="field-live" />
  <Choice label={ts('deck')} value={s.deck} options={(['top', 'bottom'] as const).map(id => ({ id, label: ts(`deck.${id}`) }))} onchange={deck => onset({ deck })} />
  <Field label={ts('hang')} value={s.hang} {...limits('hang')} unit="kN" onchange={hang => onset({ hang })} {onrest} testid="field-hang" />
</div>
<div class="group">
  <h2>{ts('tubes')}</h2>
  <Choice label={ts('tubes.mode')} hideLabel value={s.auto ? 'auto' : 'manual'} options={(['auto', 'manual'] as const).map(id => ({ id, label: ts(`tubes.${id}`) }))} testid="truss-tubes"
    onchange={v => onset(v === 'auto' ? { auto: true, top: '', bottom: '', web: '' } : { auto: false, top: sizes?.top.name ?? '', bottom: sizes?.bottom.name ?? '', web: sizes?.web.name ?? '' })} />
  {#each GROUPS as group (group)}
    <label class="line">{ts(`group.${group}`)}
      {#if s.auto}<output data-testid={`tube-${group}`}>{sizes ? shortName(sizes[group]) : '…'}</output>
      {:else}<select value={sizes?.[group].name} onchange={e => onset({ [group]: e.currentTarget.value })} data-testid={`tube-${group}`}>{#each sections as section (section.name)}<option value={section.name}>{shortName(section)}</option>{/each}</select>{/if}
    </label>
  {/each}
  <Choice label={ts('tubeShape')} value={s.form} options={(['round', 'square'] as const).map(id => ({ id, label: ts(id) }))} onchange={form => onset({ form, auto: true, top: '', bottom: '', web: '' })} testid="truss-form" />
  <label class="line">{tk('studio.code')}
    <select value={s.code} onchange={e => onset({ code: e.currentTarget.value as CodeId, auto: true, top: '', bottom: '', web: '' })} data-testid="studio-code">{#each CODES as code (code)}<option value={code}>{CODE_NAMES[code]} · {STEEL[code][s.form].grade}</option>{/each}</select>
  </label>
</div>

<style>
  h2 { display: flex; align-items: center; gap: .4rem; }
  output { font: 500 .875rem var(--lp-mono); color: var(--fg); }
  .line:has(output) { grid-template-columns: 1fr auto; align-items: baseline; }
</style>
