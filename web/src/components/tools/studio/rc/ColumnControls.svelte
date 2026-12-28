<script lang="ts">
  import Choice from '../kit/Choice.svelte';
  import Field from '../kit/Field.svelte';
  import { fixed } from '../kit/units';
  import { tc } from '../kit/i18n';
  import type { Materials } from './beam-design';
  import { RC } from './codes';
  import type { ColumnBars, ColumnDesign } from './column-design';
  import MaterialControls from './MaterialControls.svelte';
  import { COLUMN_LIMITS, FACE, oneColumn, type RcColumnState } from './state';

  let { s, m, d, onset, onrest }: { s: RcColumnState; m: Materials; d: ColumnDesign | null; onset: (patch: Partial<RcColumnState>) => void; onrest: () => void } = $props();
  const limits = (key: keyof typeof COLUMN_LIMITS) => ({ min: COLUMN_LIMITS[key][0], max: COLUMN_LIMITS[key][1], step: COLUMN_LIMITS[key][2] });
  const size = (key: 'b' | 'h') => ({ value: s[key] * 100, min: COLUMN_LIMITS[key][0] * 100, max: COLUMN_LIMITS[key][1] * 100, step: 1, unit: 'cm', places: 0, onchange: (v: number) => onset({ [key]: Number((v / 100).toFixed(3)) }), onrest });
  const choose = (patch: Partial<RcColumnState>) => { onset(patch); onrest(); };
  const seed = (): ColumnBars => (d ? oneColumn(d.bars, RC[s.code].bars) : { dia: 16, nx: 1, ny: 1 });
  const inner = Array.from({ length: FACE - 1 }, (_, k) => k);
</script>

<div class="group">
  <h2>{tc('forces')}</h2>
  <Field label={tc('axial')} value={s.n} {...limits('n')} unit="kN" places={0} onchange={(n) => onset({ n })} {onrest} testid="field-n">
    {#snippet about()}{tc('about.section')}{/snippet}
  </Field>
  <Field label={tc('moment')} value={s.m} {...limits('m')} unit="kN·m" places={0} onchange={(m) => onset({ m })} {onrest} testid="field-m" />
  <Field label={tc('height')} value={s.height} {...limits('height')} unit="m" onchange={(height) => onset({ height })} {onrest} testid="field-height">
    {#snippet about()}{tc('about.height')}{/snippet}
  </Field>
</div>
<div class="group">
  <h2>{tc('section')}</h2>
  <Field label={tc('width')} {...size('b')} testid="field-b" />
  <Field label={tc('depth')} {...size('h')} testid="field-h">{#snippet about()}{tc('about.depth')}{/snippet}</Field>
</div>
<div class="group">
  <h2>{tc('bars')}</h2>
  <Choice label={tc('bars')} hideLabel value={s.bars ? 'own' : 'auto'} options={(['auto', 'own'] as const).map((id) => ({ id, label: tc(`bars.${id}`) }))} onchange={(v) => choose({ bars: v === 'own' ? seed() : null })} testid="rc-bars" />
  {#if s.bars}
    {@const own = s.bars}
    <label class="pick"><span>{tc('diameter')}</span>
      <select value={own.dia} onchange={(e) => choose({ bars: { ...own, dia: Number(e.currentTarget.value) } })} data-testid="rc-column-dia">{#each RC[s.code].bars.filter((v) => v >= 12) as dia}<option value={dia}>Ø{fixed(dia, 1)}</option>{/each}</select>
    </label>
    {#each [['nx', 'acrossWidth'], ['ny', 'acrossDepth']] as const as [key, words] (key)}
      <label class="pick"><span>{tc(words)}</span>
        <select value={own[key]} onchange={(e) => choose({ bars: { ...own, [key]: Number(e.currentTarget.value) } })} data-testid={`rc-column-${key}`}>{#each inner as n}<option value={n}>{n + 2}</option>{/each}</select>
      </label>
    {/each}
  {/if}
</div>
<MaterialControls {s} {m} {onset} {onrest} />

<style>
  .pick { display: grid; grid-template-columns: minmax(0, 1fr) 6.5rem; align-items: center; gap: .5rem; font-size: .9375rem; }
</style>
