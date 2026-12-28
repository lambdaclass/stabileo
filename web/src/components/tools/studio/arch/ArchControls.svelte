<script lang="ts">
  import Choice from '../kit/Choice.svelte';
  import Field from '../kit/Field.svelte';
  import Info from '../kit/Info.svelte';
  import { CODES, CODE_NAMES, STEEL, shortName, type CodeId, type Section } from '../kit/catalog';
  import { tk, ta } from '../kit/i18n';
  import { CURVES, ENDS, LIMITS, type ArchState } from './state';

  let { s, sections, section, onset, onrest }: { s: ArchState; sections: readonly Section[]; section: Section | null; onset: (patch: Partial<ArchState>) => void; onrest: () => void } = $props();
  const limits = (key: keyof typeof LIMITS) => ({ min: LIMITS[key][0], max: LIMITS[key][1], step: LIMITS[key][2] });
  const choose = (patch: Partial<ArchState>) => { onset(patch); onrest(); };
  const options = <T extends string>(ids: readonly T[]) => ids.map(id => ({ id, label: ta(id) }));
</script>

<div class="group">
  <h2>{ta('arch')}</h2>
  <Field label={ta('span')} value={s.span} {...limits('span')} unit="m" onchange={span => onset({ span, rise: s.rise * span / s.span })} {onrest} testid="field-span" />
  <Field label={ta('rise')} value={s.rise} min={LIMITS.rise[0] * s.span} max={LIMITS.rise[1] * s.span} step={0.05} unit="m" onchange={rise => onset({ rise })} {onrest} testid="field-rise" />
  <Choice label={ta('curve')} value={s.curve} options={options(CURVES)} onchange={curve => choose({ curve })} testid="arch-curve" />
  <div class="with-info"><Choice label={ta('ends')} value={s.ends} options={options(ENDS)} onchange={ends => choose({ ends })} testid="arch-ends" /><Info label={ta('ends')}>{ta('about.ends')}</Info></div>
</div>
<div class="group">
  <h2>{ta('loads')}</h2>
  <Field label={ta('load')} value={s.load} {...limits('load')} unit="kN/m" onchange={load => onset({ load })} {onrest} testid="field-load" />
  <Field label={ta('half')} value={s.half} {...limits('half')} unit="kN/m" onchange={half => onset({ half })} {onrest} testid="field-half" />
  <Field label={ta('point')} value={s.point} {...limits('point')} unit="kN" onchange={point => onset({ point })} {onrest} testid="field-point" />
</div>
<div class="group">
  <h2>{ta('build')}</h2>
  <Choice label={ta('build')} hideLabel value={s.build} options={options(['steel', 'masonry'] as const)} onchange={build => choose({ build })} testid="arch-build" />
  {#if s.build === 'masonry'}
    <Field label={ta('thickness')} value={s.thickness} {...limits('thickness')} unit="m" onchange={thickness => onset({ thickness })} {onrest} testid="field-thickness" />
  {:else}
    <label class="line">{ta('tube')}
      <select value={s.section} onchange={e => choose({ section: e.currentTarget.value })} data-testid="arch-section">
        <option value="">{tk('studio.auto')}{!s.section && section ? `: ${shortName(section)}` : ''}</option>
        {#each sections as c (c.name)}<option value={c.name}>{shortName(c)}</option>{/each}
      </select>
    </label>
    <label class="line">{tk('studio.code')}
      <select value={s.code} onchange={e => choose({ code: e.currentTarget.value as CodeId, section: '' })} data-testid="studio-code">{#each CODES as code (code)}<option value={code}>{CODE_NAMES[code]} · {STEEL[code].round.grade}</option>{/each}</select>
    </label>
  {/if}
</div>

<style>
  .with-info { position: relative; }
  .with-info > :global(.info) { position: absolute; top: 0; right: 0; }
</style>
