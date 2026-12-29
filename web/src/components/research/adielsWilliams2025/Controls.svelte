<script lang="ts">
  import { num } from '../shell/format';
  import type { Params } from './model';
  import type { aw } from './i18n';

  let { params = $bindable(), onchange, t }: { params: Params; onchange: (fresh: boolean) => void; t: ReturnType<typeof aw> } = $props();
  const FRESH = new Set<keyof Params>(['seed', 'stepSize', 'masts', 'ringRadius', 'openings']);

  type Slider = { key: keyof Params; min: number; max: number; step: number; dp: number };
  const sliders = $derived.by((): Slider[] => {
    const k = params.kind;
    const s: Slider[] = [];
    if (k === 'principal' || k === 'asymptotic') {
      s.push({ key: 'a', min: 200, max: 900, step: 10, dp: 0 }, { key: 'b', min: 100, max: 600, step: 10, dp: 0 });
      s.push({ key: 'topHeight', min: -400, max: 400, step: 10, dp: 0 }, { key: 'sideHeight', min: -400, max: 400, step: 10, dp: 0 });
    }
    if (k === 'principal' || k === 'asymptotic') s.push({ key: 'edgeTension', min: 0.5, max: 20, step: 0.5, dp: 1 });
    if (k === 'cable-net') s.push({ key: 'edgeTension', min: 0.05, max: 2, step: 0.05, dp: 2 });
    if (k === 'rhombi') s.push({ key: 'rhombusCos', min: 0, max: 0.6, step: 0.05, dp: 2 });
    if (k === 'cable-net') s.push({ key: 'masts', min: 1, max: 3, step: 1, dp: 0 }, { key: 'mastHeight', min: 0, max: 900, step: 10, dp: 0 }, { key: 'ringRadius', min: 0.03, max: 0.15, step: 0.01, dp: 2 });
    if (k === 'hanging-shell') s.push({ key: 'b', min: 200, max: 500, step: 10, dp: 0 }, { key: 'weight', min: 0, max: 0.8, step: 0.02, dp: 2 }, { key: 'compression', min: 0, max: 0.36, step: 0.02, dp: 2 }, { key: 'openings', min: 2, max: 4, step: 2, dp: 0 });
    s.push({ key: 'stepSize', min: 1, max: k === 'rhombi' ? 3 : 4, step: 1, dp: 0 });
    if (params.randomStart) s.push({ key: 'seed', min: 1, max: 99, step: 1, dp: 0 });
    return s;
  });
  const label = (key: keyof Params) => (t.paramLabels as Record<string, string>)[key] ?? key;
  const help = (key: keyof Params) => (t.paramHelp as Record<string, string>)[key];
</script>

<section class="params">
  <h3>{t.params}</h3>
  <div class="grid">
    {#each sliders as s (s.key)}
      <label class="param">
        <span class="name">{label(s.key)} <strong>{num(params[s.key] as number, { dp: s.dp })}</strong></span>
        <input type="range" min={s.min} max={s.max} step={s.step} value={params[s.key] as number}
          oninput={(e) => { (params as Record<string, unknown>)[s.key] = Number((e.currentTarget as HTMLInputElement).value); onchange(FRESH.has(s.key)); }} />
        {#if help(s.key)}<span class="help">{help(s.key)}</span>{/if}
      </label>
    {/each}
  </div>
  <label class="switch"><input type="checkbox" role="switch" bind:checked={params.randomStart} onchange={() => onchange(true)} /><span class="track" aria-hidden="true"></span>{t.paramLabels.randomStart}</label>
</section>

<style>
  .params { margin: 0.25rem 0 0; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0 0.25rem; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 0.15rem 1.25rem; }
  .param { display: flex; flex-direction: column; font-size: 0.85rem; }
  .name strong { font-variant-numeric: tabular-nums; }
  .param input { width: 100%; min-height: 44px; margin: 0; }
  .help { font-size: 0.75rem; color: var(--fg-2); margin-top: -0.3rem; }
  .switch { position: relative; display: inline-flex; align-items: center; gap: 0.6rem; min-height: 44px; min-width: 44px; padding-right: 0.25rem; font-size: 0.85rem; cursor: pointer; }
  .switch input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
  .track { flex: none; position: relative; width: 36px; height: 20px; border-radius: 10px; background: var(--hair); transition: background 0.15s; }
  .track::after { content: ''; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: var(--bg, #fff); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3); transition: transform 0.15s; }
  .switch input:checked + .track { background: var(--st-accent, currentColor); }
  .switch input:checked + .track::after { transform: translateX(16px); }
  .switch input:focus-visible + .track { outline: 2px solid var(--st-accent, currentColor); outline-offset: 2px; }
</style>
