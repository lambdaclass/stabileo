<script lang="ts">
  import type { Section } from '../kit/catalog';
  import Choice from '../kit/Choice.svelte';
  import Field from '../kit/Field.svelte';
  import { tb, tc, tl, ts } from '../kit/i18n';
  import Info from '../kit/Info.svelte';
  import SteelControls from '../kit/SteelControls.svelte';
  import { ENDS, LIMITS, topBrace, type ColumnState, type Ends } from './state';

  let { s, section, sections, onset, onrest }: { s: ColumnState; section: Section | null; sections: readonly Section[]; onset: (patch: Partial<ColumnState>) => void; onrest: () => void } = $props();
  const [min, max, step] = LIMITS.force;
</script>

<div class="group">
  <h2>{tl('column')}</h2>
  <Field label={tl('height')} value={s.height} min={LIMITS.height[0]} max={LIMITS.height[1]} step={LIMITS.height[2]} unit="m" onchange={height => onset({ height })} {onrest} testid="field-height" />
  <label class="line"><span class="name">{tl('ends')} <Info label={tl('ends')}>{tl('about.ends')}</Info></span>
    <select value={s.ends} onchange={e => { onset({ ends: e.currentTarget.value as Ends }); onrest(); }} data-testid="column-ends">{#each ENDS as id (id)}<option value={id}>{tl(`ends.${id}`)}</option>{/each}</select>
  </label>
  {#if s.brace > 0}
    <div class="brace"><Field label={tl('brace')} value={s.brace * s.height} min={LIMITS.brace[0] * s.height} max={topBrace(s.ends) * s.height} step={s.height / 100} unit="m" onchange={v => onset({ brace: v / s.height })} {onrest} testid="field-brace">{#snippet about()}{tl('about.brace')}{/snippet}</Field>
      <button type="button" class="act" aria-label={tl('brace.remove')} onclick={() => { onset({ brace: 0 }); onrest(); }}>✕</button></div>
  {:else}<button type="button" class="act" onclick={() => { onset({ brace: 0.5 }); onrest(); }} data-testid="add-brace">+ {tl('brace.add')}</button>{/if}
</div>
<div class="group">
  <h2>{tb('loads')}</h2>
  <Field label={tc('dead')} value={s.dead} {min} {max} {step} unit="kN" onchange={dead => onset({ dead })} {onrest} testid="field-dead">{#snippet about()}{tl('about.loads')}{/snippet}</Field>
  <Field label={tc('live')} value={s.live} {min} {max} {step} unit="kN" onchange={live => onset({ live })} {onrest} testid="field-live" />
</div>
<div class="group">
  <SteelControls title={ts('tubeShape')} about={tl('about.tube')} form={s.form} code={s.code} name={s.section} {section} {sections} {onset} {onrest} />
  <Choice label={ts('tubeShape')} hideLabel value={s.form} options={(['round', 'square'] as const).map(id => ({ id, label: ts(id) }))} onchange={form => { onset({ form, section: '' }); onrest(); }} testid="column-form" />
</div>

<style>
  .name { display: inline-flex; align-items: center; gap: .35rem; }
  .brace { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .5rem; align-items: center; }
</style>
