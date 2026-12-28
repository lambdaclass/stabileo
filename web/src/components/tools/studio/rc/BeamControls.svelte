<script lang="ts">
  import Choice from '../kit/Choice.svelte';
  import Field from '../kit/Field.svelte';
  import { fixed } from '../kit/units';
  import { tc } from '../kit/i18n';
  import type { BeamDesign, Materials } from './beam-design';
  import { RC } from './codes';
  import { ENDS } from './forces';
  import MaterialControls from './MaterialControls.svelte';
  import { BEAM_LIMITS, FACE, SPACINGS, type RcBeamState } from './state';

  let { s, m, d, onset, onrest }: { s: RcBeamState; m: Materials; d: BeamDesign | null; onset: (patch: Partial<RcBeamState>) => void; onrest: () => void } = $props();
  const limits = (key: keyof typeof BEAM_LIMITS) => ({ min: BEAM_LIMITS[key][0], max: BEAM_LIMITS[key][1], step: BEAM_LIMITS[key][2] });
  const size = (key: 'b' | 'h') => ({ value: s[key] * 100, min: BEAM_LIMITS[key][0] * 100, max: BEAM_LIMITS[key][1] * 100, step: 1, unit: 'cm', places: 0, onchange: (v: number) => onset({ [key]: Number((v / 100).toFixed(3)) }), onrest });
  const choose = (patch: Partial<RcBeamState>) => { onset(patch); onrest(); };
  const own = $derived(!!(s.bottom || s.top || s.stirrups));
  const bars = $derived(RC[s.code].bars.filter((v) => v <= 25)), counts = Array.from({ length: FACE - 1 }, (_, k) => k + 2);
  const first = (face: 'bottom' | 'top') => { const g = d?.bars[face]; return g?.[0] ? { count: Math.min(FACE, g.reduce((n, x) => n + x.count, 0)), dia: g[0].dia } : { count: 2, dia: 12 }; };
  const nearest = (v: number) => SPACINGS.reduce((a, x) => (Math.abs(x - v) < Math.abs(a - v) ? x : a));
  const seed = () => ({ bottom: first('bottom'), top: first('top'), stirrups: { dia: d?.bars.stirrups.dia ?? 8, spacing: nearest(d?.bars.stirrups.spacing ?? 0.15) } });
</script>

<div class="group">
  <h2>{tc('from')}</h2>
  <Choice label={tc('from')} hideLabel value={s.from} options={(['span', 'section'] as const).map((id) => ({ id, label: tc(`from.${id}`) }))} onchange={(from) => choose({ from })} testid="rc-from" />
  {#if s.from === 'span'}
    <Choice label={tc('ends')} value={s.ends} options={ENDS.map((id) => ({ id, label: tc(`ends.${id}`) }))} onchange={(ends) => choose({ ends })} testid="rc-ends" />
    <Field label={tc('span')} value={s.span} {...limits('span')} unit="m" onchange={(span) => onset({ span })} {onrest} testid="field-span" />
    <Field label={tc('dead')} value={s.dead} {...limits('dead')} unit="kN/m" places={1} onchange={(dead) => onset({ dead })} {onrest} testid="field-dead">
      {#snippet about()}{tc('about.loads')}{/snippet}
    </Field>
    <Field label={tc('live')} value={s.live} {...limits('live')} unit="kN/m" places={1} onchange={(live) => onset({ live })} {onrest} testid="field-live" />
    <Field label={tc('point')} value={s.point} {...limits('point')} unit="kN" places={0} onchange={(point) => onset({ point })} {onrest} testid="field-point" />
  {:else}
    <Field label={tc('moment')} value={s.moment} {...limits('moment')} unit="kN·m" onchange={(moment) => onset({ moment })} {onrest} testid="field-moment">
      {#snippet about()}{tc('about.section')}{/snippet}
    </Field>
    <Field label={tc('shear')} value={s.shear} {...limits('shear')} unit="kN" onchange={(shear) => onset({ shear })} {onrest} testid="field-shear" />
    <Choice label={tc('pulls')} value={s.up ? 'above' : 'below'} options={(['below', 'above'] as const).map((id) => ({ id, label: tc(id) }))} onchange={(v) => choose({ up: v === 'above' })} testid="rc-pulls" />
  {/if}
</div>
<div class="group">
  <h2>{tc('section')}</h2>
  <Field label={tc('width')} {...size('b')} testid="field-b" />
  <Field label={tc('depth')} {...size('h')} testid="field-h" />
</div>
<div class="group">
  <h2>{tc('bars')}</h2>
  <Choice label={tc('bars')} hideLabel value={own ? 'own' : 'auto'} options={(['auto', 'own'] as const).map((id) => ({ id, label: tc(`bars.${id}`) }))} onchange={(v) => choose(v === 'own' ? seed() : { bottom: null, top: null, stirrups: null })} testid="rc-bars" />
  {#if own}
    {#each ['bottom', 'top'] as const as face (face)}
      {@const g = s[face] ?? first(face)}
      <div class="pick" role="group" aria-label={tc(face === 'bottom' ? 'below' : 'above')}>
        <span>{tc(face === 'bottom' ? 'below' : 'above')}</span>
        <select aria-label={tc('count')} value={g.count} onchange={(e) => choose({ [face]: { ...g, count: Number(e.currentTarget.value) } })} data-testid={`rc-${face}-count`}>{#each counts as n}<option value={n}>{n}</option>{/each}</select>
        <select aria-label={tc('diameter')} value={g.dia} onchange={(e) => choose({ [face]: { ...g, dia: Number(e.currentTarget.value) } })} data-testid={`rc-${face}-dia`}>{#each bars as dia}<option value={dia}>Ø{fixed(dia, 1)}</option>{/each}</select>
      </div>
    {/each}
    {@const st = s.stirrups ?? seed().stirrups}
    <div class="pick" role="group" aria-label={tc('stirrups')}>
      <span>{tc('stirrups')}</span>
      <select aria-label={tc('diameter')} value={st.dia} onchange={(e) => choose({ stirrups: { ...st, dia: Number(e.currentTarget.value) } })} data-testid="rc-stirrup-dia">{#each RC[s.code].ties as dia}<option value={dia}>Ø{fixed(dia, 1)}</option>{/each}</select>
      <select aria-label={tc('spacing')} value={st.spacing} onchange={(e) => choose({ stirrups: { ...st, spacing: Number(e.currentTarget.value) } })} data-testid="rc-stirrup-spacing">{#each SPACINGS as v}<option value={v}>{fixed(v * 100, 1)} cm</option>{/each}</select>
    </div>
  {/if}
</div>
<MaterialControls {s} {m} {onset} {onrest} />

<style>
  .pick { display: grid; grid-template-columns: minmax(0, 1fr) 5rem 6.5rem; align-items: center; gap: .5rem; font-size: .9375rem; }
</style>
