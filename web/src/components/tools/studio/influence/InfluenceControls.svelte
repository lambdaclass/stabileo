<script lang="ts">
  import type { Section } from '../kit/catalog';
  import Choice from '../kit/Choice.svelte';
  import Field from '../kit/Field.svelte';
  import { tb, ti } from '../kit/i18n';
  import SteelControls from '../kit/SteelControls.svelte';
  import { EFFECTS, LIMITS, MAX_SUPPORTS, VEHICLES, stretch, type InfluenceState } from './state';

  let { s, section, sections, onset, onrest }: { s: InfluenceState; section: Section | null; sections: readonly Section[]; onset: (patch: Partial<InfluenceState>) => void; onrest: () => void } = $props();
  const limits = (key: keyof typeof LIMITS) => ({ min: LIMITS[key][0], max: LIMITS[key][1], step: LIMITS[key][2] });
  const pick = (patch: Partial<InfluenceState>) => { onset(patch); onrest(); };
  const base = { axle: 8.6, pair: 3, truck: 8.6 };
</script>

<div class="group">
  <Choice label={ti('watch')} value={s.effect} options={EFFECTS.map(id => ({ id, label: ti(`effect.${id}`) }))} onchange={effect => pick({ effect })} testid="influence-effect" />
  {#if s.effect === 'reaction'}<Choice label={ti('support')} value={String(s.support)} options={s.supports.map((_, k) => ({ id: String(k), label: String(k + 1) }))} onchange={v => pick({ support: Number(v) })} testid="influence-support" />
  {:else}<Field label={ti('at')} value={s.at} min={0} max={s.length} step={s.length / 200} unit="m" onchange={at => onset({ at })} {onrest} testid="field-at" />{/if}
</div>
<div class="group">
  <Choice label={ti('vehicle')} value={s.vehicle} options={VEHICLES.map(id => ({ id, label: ti(`vehicle.${id}`) }))} onchange={vehicle => pick({ vehicle, base: base[vehicle] })} testid="influence-vehicle" />
  <Field label={ti('axle')} value={s.axle} {...limits('axle')} unit="kN" onchange={axle => onset({ axle })} {onrest} testid="field-axle">{#snippet about()}{ti('about.axle')}{/snippet}</Field>
  {#if s.vehicle !== 'axle'}<Field label={ti('base')} value={s.base} {...limits('base')} unit="m" onchange={v => onset({ base: v })} {onrest} testid="field-base" />{/if}
  <Field label={ti('lane')} value={s.lane} {...limits('lane')} unit="kN/m" onchange={lane => onset({ lane })} {onrest} testid="field-lane">{#snippet about()}{ti('about.lane')}{/snippet}</Field>
</div>
<div class="group">
  <h2>{tb('beam')}</h2>
  <Field label={tb('length')} value={s.length} {...limits('length')} unit="m" onchange={length => onset(stretch(s, length))} {onrest} testid="field-length" />
  <Choice label={tb('supports')} value={String(s.supports.length)} options={Array.from({ length: MAX_SUPPORTS - 1 }, (_, i) => ({ id: String(i + 2), label: String(i + 2) }))} onchange={v => pick({ supports: Array.from({ length: Number(v) }, (_, i) => s.length * i / (Number(v) - 1)) })} testid="influence-supports" />
</div>
<div class="group"><SteelControls title={tb('profile')} about={ti('about.profile')} form="beam" code={s.code} name={s.section} {section} {sections} {onset} {onrest} /></div>
