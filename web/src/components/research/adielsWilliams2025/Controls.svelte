<script lang="ts">
  import { num } from '../shell/format';
  import type { Params } from './model';
  import type { aw } from './i18n';

  let { params = $bindable(), onchange, t }: { params: Params; onchange: (fresh: boolean) => void; t: ReturnType<typeof aw> } = $props();
  const FRESH = new Set<keyof Params>(['seed', 'stepSize', 'masts', 'ringRadius', 'openings']);

  type Slider = { key: keyof Params; label: string; min: number; max: number; step: number; dp: number };
  const sliders = $derived.by((): Slider[] => {
    const k = params.kind;
    const s: Slider[] = [];
    if (k === 'principal' || k === 'asymptotic') {
      s.push({ key: 'a', label: t.a, min: 200, max: k === 'rhombi' ? 600 : 900, step: 10, dp: 0 }, { key: 'b', label: t.b, min: 100, max: k === 'rhombi' ? 400 : 600, step: 10, dp: 0 });
      s.push({ key: 'topHeight', label: t.top, min: -400, max: 400, step: 10, dp: 0 }, { key: 'sideHeight', label: t.side, min: -400, max: 400, step: 10, dp: 0 });
    }
    if (k === 'principal' || k === 'asymptotic' || k === 'cable-net') s.push({ key: 'edgeTension', label: t.edgeTension, min: k === 'cable-net' ? 0.05 : 0.5, max: k === 'cable-net' ? 2 : k === 'rhombi' ? 8 : 20, step: k === 'cable-net' ? 0.05 : 0.5, dp: 2 });
    if (k === 'rhombi') s.push({ key: 'rhombusCos', label: t.rhombus, min: 0, max: 0.6, step: 0.05, dp: 2 });
    if (k === 'cable-net') s.push({ key: 'masts', label: t.masts, min: 1, max: 3, step: 1, dp: 0 }, { key: 'mastHeight', label: t.mastHeight, min: 0, max: 900, step: 10, dp: 0 }, { key: 'ringRadius', label: t.ring, min: 0.03, max: 0.15, step: 0.01, dp: 2 });
    if (k === 'hanging-shell') s.push({ key: 'b', label: t.b, min: 200, max: 500, step: 10, dp: 0 }, { key: 'weight', label: t.weight, min: 0, max: 0.8, step: 0.02, dp: 2 }, { key: 'compression', label: t.compression, min: 0, max: 0.36, step: 0.02, dp: 2 }, { key: 'openings', label: t.openings, min: 2, max: 4, step: 2, dp: 0 });
    s.push({ key: 'stepSize', label: t.density, min: 1, max: k === 'rhombi' ? 3 : 4, step: 1, dp: 0 });
    if (params.randomStart) s.push({ key: 'seed', label: t.seed, min: 1, max: 99, step: 1, dp: 0 });
    return s;
  });
</script>

<fieldset class="params">
  <legend>{t.params}</legend>
  {#each sliders as s (s.key)}
    <label class="param">
      <span>{s.label} <strong>{num(params[s.key] as number, { dp: s.dp })}</strong></span>
      <input type="range" min={s.min} max={s.max} step={s.step} value={params[s.key] as number}
        oninput={(e) => { (params as Record<string, unknown>)[s.key] = Number((e.currentTarget as HTMLInputElement).value); onchange(FRESH.has(s.key)); }} />
    </label>
  {/each}
  <label class="check"><input type="checkbox" bind:checked={params.randomStart} onchange={() => onchange(true)} /> {t.randomStart}</label>
</fieldset>

<style>
  .params { border: 1px solid var(--hair); border-radius: 0.4rem; padding: 0.5rem 0.75rem; margin: 0.75rem 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 0.25rem 1rem; }
  legend { font-weight: 600; padding: 0 0.25rem; }
  .param { display: flex; flex-direction: column; font-size: 0.85rem; }
  .param input { width: 100%; min-height: 44px; margin: 0; }
  .check { display: flex; align-items: center; gap: 0.5rem; min-height: 44px; font-size: 0.85rem; }
  .check input { width: 22px; height: 22px; }
</style>
