<script lang="ts">
  import Choice from '../kit/Choice.svelte';
  import Field from '../kit/Field.svelte';
  import Info from '../kit/Info.svelte';
  import { CODES, CODE_NAMES, STEEL, shortName, type CodeId, type Section } from '../kit/catalog';
  import { tk, tb } from '../kit/i18n';
  import type { Goal } from './sweep';
  import { LIMITS, MAX_POINTS, MAX_SUPPORTS, stretch, type BeamState, type End } from './state';

  let { s, sections, section, goal, moving, onset, onrest, ongoal }: {
    s: BeamState; sections: readonly Section[]; section: Section | null; goal: Goal; moving: boolean;
    onset: (patch: Partial<BeamState>) => void; onrest: () => void; ongoal: (g: Goal) => void;
  } = $props();
  const limits = (key: keyof typeof LIMITS) => ({ min: LIMITS[key][0], max: LIMITS[key][1], step: LIMITS[key][2] });
  const bays = $derived([0, ...s.supports, s.length].slice(1).map((to, i) => ({ i, size: to - [0, ...s.supports][i] })).filter(b => b.size > 1e-9));
  const named = (i: number) => (i === 0 || i === s.supports.length ? tb('overhang') : tb('span', { n: i }));
  function count(n: number) { onset({ supports: Array.from({ length: n }, (_, i) => s.length * i / (n - 1)), on: Array.from({ length: n + 1 }, () => true) }); onrest(); }
  function add() {
    const used = s.points.map(p => p.x), spot = [0.5, 0.25, 0.75, 0.125].map(f => f * s.length).find(x => used.every(u => Math.abs(u - x) > 0.02 * s.length)) ?? 0.4 * s.length;
    onset({ points: [...s.points, { x: spot, p: 20 }] }); onrest();
  }
  const end = (side: 'left' | 'right') => ({ label: tb(side), value: s[side], options: (['simple', 'fixed'] as const).map(id => ({ id, label: tb(id) })), onchange: (v: End) => { onset({ [side]: v }); onrest(); } });
</script>

<div class="group">
  <h2>{tb('beam')}</h2>
  <Field label={tb('length')} value={s.length} {...limits('length')} unit="m" onchange={length => onset(stretch(s, length))} {onrest} testid="field-length" />
  {#if !moving}
    <Choice label={tb('supports')} value={String(s.supports.length)} options={Array.from({ length: MAX_SUPPORTS - 1 }, (_, i) => ({ id: String(i + 2), label: String(i + 2) }))} onchange={v => count(Number(v))} testid="beam-supports" />
  {/if}
  <Choice {...end('left')} inline testid="beam-left" /><Choice {...end('right')} inline testid="beam-right" />
  <Choice label={tb('goal')} value={goal} options={(['moment', 'deflection'] as const).map(id => ({ id, label: tb(`goal.${id}`) }))} onchange={ongoal} testid="beam-goal" />
</div>
<div class="group">
  <h2>{tb('loads')}</h2>
  <Field label={tb('dead')} value={s.dead} {...limits('load')} unit="kN/m" onchange={dead => onset({ dead })} {onrest} testid="field-dead">{#snippet about()}{tb('about.dead')}{/snippet}</Field>
  <Field label={tb('live')} value={s.live} {...limits('load')} unit="kN/m" onchange={live => onset({ live })} {onrest} testid="field-live" />
  {#if s.live > 0}
    <fieldset><legend>{tb('live.where')}</legend>
      {#each bays as b (b.i)}<label class="tick"><input type="checkbox" checked={s.on[b.i]} onchange={e => { onset({ on: s.on.map((v, j) => (j === b.i ? e.currentTarget.checked : v)) }); onrest(); }} />{named(b.i)}</label>{/each}
    </fieldset>
  {/if}
  {#each s.points as p, i}
    <div class="point"><Field label={tb('pointName', { n: i + 1 })} value={p.p} {...limits('point')} unit="kN" onchange={v => onset({ points: s.points.map((q, j) => (j === i ? { ...q, p: v } : q)) })} {onrest} testid={`field-point-${i}`} />
      <button type="button" class="act" aria-label={tb('remove', { n: i + 1 })} onclick={() => { onset({ points: s.points.filter((_, j) => j !== i) }); onrest(); }}>✕</button></div>
  {/each}
  {#if s.points.length < MAX_POINTS}<button type="button" class="act" onclick={add} data-testid="beam-add-point">+ {tb('addPoint')}</button>{/if}
</div>
<div class="group">
  <h2>{tb('profile')} <Info label={tb('profile')}>{tb('about.profile')}</Info></h2>
  <select aria-label={tb('profile')} value={s.section} onchange={e => { onset({ section: e.currentTarget.value }); onrest(); }} data-testid="beam-section">
    <option value="">{tk('studio.auto')}{!s.section && section ? `: ${shortName(section)}` : ''}</option>
    {#each sections as c (c.name)}<option value={c.name}>{shortName(c)}</option>{/each}
  </select>
  <label class="line">{tk('studio.code')}
    <select value={s.code} onchange={e => { onset({ code: e.currentTarget.value as CodeId, section: '' }); onrest(); }} data-testid="studio-code">{#each CODES as code (code)}<option value={code}>{CODE_NAMES[code]} · {STEEL[code].beam.grade}</option>{/each}</select>
  </label>
</div>

<style>
  h2 { display: flex; align-items: center; gap: .4rem; }
  fieldset { border: 0; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 0 .9rem; }
  legend { padding: 0; font-size: .9375rem; }
  .point { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .5rem; align-items: center; }
</style>
