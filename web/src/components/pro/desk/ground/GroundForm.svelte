<script lang="ts">
  /**
   * What a ground study states, section by section: each opens on demand and says in its heading
   * what it holds. Every change is written to the study at once.
   */
  import { t, tp } from '../../../../lib/i18n';
  import { GROUND_THEORIES, newLayer, type ExcavationProp, type FootingLoad, type GroundLayer, type GroundStudy } from '../../../../lib/ground/study';

  let { study, onchange, canRefresh = false, onrefresh }: {
    study: GroundStudy;
    onchange: (patch: Partial<GroundStudy>) => void;
    /** The study comes from a footing of the model whose forces can be read again. */
    canRefresh?: boolean;
    onrefresh?: () => void;
  } = $props();

  const num = (e: Event) => Number((e.currentTarget as HTMLInputElement).value);
  const set = (key: string) => (e: Event) => { const v = num(e); if (Number.isFinite(v)) onchange({ [key]: v } as Partial<GroundStudy>); };
  const layer = (index: number, patch: Partial<GroundLayer>) => onchange({ layers: study.layers.map((l, k) => (k === index ? { ...l, ...patch } : l)) });
  const layerNum = (index: number, key: keyof GroundLayer, scale = 1) => (e: Event) => { const v = num(e); if (Number.isFinite(v)) layer(index, { [key]: v * scale } as Partial<GroundLayer>); };
  const layerOptional = (index: number, key: 'saturatedUnitWeight' | 'k0') => (e: Event) => { const raw = (e.currentTarget as HTMLInputElement).value; layer(index, { [key]: raw === '' ? null : Number(raw) } as Partial<GroundLayer>); };
  const addLayer = () => onchange({ layers: [...study.layers, newLayer(Math.max(0, ...study.layers.map((l) => l.id)) + 1, tp('ground.layer.default', { n: study.layers.length + 1 }))] });
  const removeLayer = (index: number) => onchange({ layers: study.layers.filter((_, k) => k !== index) });
  const frictional = (l: GroundLayer) => l.theory === 'mohrCoulomb' || l.theory === 'druckerPrager';
  const layerSummary = (l: GroundLayer) => `${l.thickness} m · ${t(`ground.theory.${l.theory}.short`)}${frictional(l) ? ` · φ ${l.friction}°` : l.theory === 'undrainedClay' ? ` · su ${l.cohesion} kPa` : ''}`;

  function writeLoads(next: FootingLoad[]) { if (study.kind === 'footing') onchange({ loads: next }); }
  function writeProps(next: ExcavationProp[]) { if (study.kind === 'excavation') onchange({ props: next }); }
  const waterSummary = $derived(study.waterDepth === null ? t('ground.water.none') : tp('ground.water.at', { depth: study.waterDepth }));
</script>

<div class="gf" data-testid="ground-form">
  <label class="gf-name">{t('ground.form.name')}
    <input type="text" value={study.name} onchange={(e) => onchange({ name: (e.currentTarget as HTMLInputElement).value })} data-testid="ground-name" />
  </label>

  <details open>
    <summary>{t(`ground.kind.${study.kind}`)} <span>{study.kind === 'footing' ? `${study.width} m · ${t(`ground.shape.${study.shape}`)}` : study.kind === 'excavation' ? `${study.levels[study.levels.length - 1] ?? 0} m` : `${study.height} m · ${study.run} m`}</span></summary>
    <div class="gf-grid">
      {#if study.kind === 'footing'}
        <label>{t('ground.footing.shape')}
          <select value={study.shape} onchange={(e) => onchange({ shape: (e.currentTarget as HTMLSelectElement).value as 'strip' | 'circular' })} data-testid="ground-shape">
            <option value="strip">{t('ground.shape.strip')}</option>
            <option value="circular">{t('ground.shape.circular')}</option>
          </select>
        </label>
        <label>{study.shape === 'strip' ? t('ground.footing.width') : t('ground.footing.diameter')} <input type="number" step="0.1" min="0" value={study.width} onchange={set('width')} data-testid="ground-width" /></label>
        {#if study.shape === 'strip'}<label>{t('ground.footing.length')} <input type="number" step="0.1" min="0" value={study.length} onchange={set('length')} /></label>{/if}
        <label>{t('ground.footing.depth')} <input type="number" step="0.1" min="0" value={study.depth} onchange={set('depth')} data-testid="ground-depth" /></label>
        <label>{t('ground.footing.thickness')} <input type="number" step="0.05" min="0" value={study.thickness} onchange={set('thickness')} /></label>
        <label>{t('ground.footing.column')} <input type="number" step="0.05" min="0" value={study.columnWidth} onchange={set('columnWidth')} /></label>
      {:else if study.kind === 'excavation'}
        <label>{t('ground.excavation.halfWidth')} <input type="number" step="0.5" min="0" value={study.halfWidth} onchange={set('halfWidth')} /></label>
        <label>{t('ground.excavation.levels')}
          <input type="text" value={study.levels.join('; ')} onchange={(e) => onchange({ levels: (e.currentTarget as HTMLInputElement).value.split(/[;\s]+/).map(Number).filter((v) => Number.isFinite(v) && v > 0) })} data-testid="ground-levels" />
        </label>
        <label>{t('ground.excavation.wallLength')} <input type="number" step="0.5" min="0" value={study.wallLength} onchange={set('wallLength')} /></label>
        <label>{t('ground.excavation.wallThickness')} <input type="number" step="0.05" min="0" value={study.wallThickness} onchange={set('wallThickness')} /></label>
        <label>{t('ground.excavation.wallModulus')} <input type="number" step="1" min="0" value={study.wallModulus / 1e6} onchange={(e) => onchange({ wallModulus: num(e) * 1e6 })} /></label>
      {:else}
        <label>{t('ground.slope.height')} <input type="number" step="0.5" min="0" value={study.height} onchange={set('height')} data-testid="ground-height" /></label>
        <label>{t('ground.slope.run')} <input type="number" step="0.5" min="0" value={study.run} onchange={set('run')} /></label>
        <label>{t('ground.slope.crest')} <input type="number" step="1" min="0" value={study.crest} onchange={set('crest')} /></label>
        <label>{t('ground.slope.toe')} <input type="number" step="1" min="0" value={study.toe} onchange={set('toe')} /></label>
        <label>{t('ground.slope.below')} <input type="number" step="1" min="0" value={study.below} onchange={set('below')} /></label>
      {/if}
    </div>
  </details>

  <details>
    <summary>{t('ground.form.layers')} <span>{study.layers.length}</span></summary>
    <p class="gf-note">{t('ground.layer.note')}</p>
    {#each study.layers as l, k (l.id)}
      <details class="gf-layer" data-testid="ground-layer">
        <summary>{l.name || tp('ground.layer.default', { n: k + 1 })} <span>{layerSummary(l)}</span></summary>
        <div class="gf-grid">
          <label>{t('ground.layer.name')} <input type="text" value={l.name} onchange={(e) => layer(k, { name: (e.currentTarget as HTMLInputElement).value })} /></label>
          <label>{t('ground.layer.thickness')} <input type="number" step="0.5" min="0" value={l.thickness} onchange={layerNum(k, 'thickness')} /></label>
          <label class="gf-wide">{t('ground.layer.theory')}
            <select value={l.theory} onchange={(e) => layer(k, { theory: (e.currentTarget as HTMLSelectElement).value as GroundLayer['theory'] })} data-testid="ground-theory">
              {#each GROUND_THEORIES as theory}<option value={theory}>{t(`ground.theory.${theory}`)}</option>{/each}
            </select>
          </label>
          <label>{t('ground.layer.e')} <input type="number" step="1" min="0" value={l.e / 1000} onchange={layerNum(k, 'e', 1000)} /></label>
          <label>{t('ground.layer.nu')} <input type="number" step="0.01" min="0" max="0.499" value={l.nu} onchange={layerNum(k, 'nu')} /></label>
          {#if l.theory !== 'elastic'}
            <label>{l.theory === 'undrainedClay' ? t('ground.layer.su') : t('ground.layer.cohesion')} <input type="number" step="1" min="0" value={l.cohesion} onchange={layerNum(k, 'cohesion')} data-testid="ground-cohesion" /></label>
          {/if}
          {#if frictional(l)}
            <label>{t('ground.layer.friction')} <input type="number" step="1" min="0" max="60" value={l.friction} onchange={layerNum(k, 'friction')} data-testid="ground-friction" /></label>
            <label>{t('ground.layer.dilation')} <input type="number" step="1" min="0" max="60" value={l.dilation} onchange={layerNum(k, 'dilation')} /></label>
          {/if}
          <label>{t('ground.layer.unitWeight')} <input type="number" step="0.5" min="0" value={l.unitWeight} onchange={layerNum(k, 'unitWeight')} /></label>
          <label>{t('ground.layer.saturated')} <input type="number" step="0.5" min="0" value={l.saturatedUnitWeight ?? ''} onchange={layerOptional(k, 'saturatedUnitWeight')} /></label>
          <label>{t('ground.layer.k0')} <input type="number" step="0.05" min="0" value={l.k0 ?? ''} placeholder={t('ground.layer.k0Auto')} onchange={layerOptional(k, 'k0')} /></label>
          {#if l.theory !== 'undrainedClay'}
            <label class="gf-check gf-wide"><input type="checkbox" checked={l.undrained} onchange={(e) => layer(k, { undrained: (e.currentTarget as HTMLInputElement).checked })} /> {t('ground.layer.undrained')}</label>
          {/if}
        </div>
        {#if study.layers.length > 1}<button class="gf-btn" onclick={() => removeLayer(k)}>{t('ground.layer.remove')}</button>{/if}
      </details>
    {/each}
    <button class="gf-btn" onclick={addLayer} data-testid="ground-add-layer">{t('ground.layer.add')}</button>
  </details>

  <details>
    <summary>{t('ground.form.water')} <span>{waterSummary}</span></summary>
    <div class="gf-grid">
      <label class="gf-check gf-wide"><input type="checkbox" checked={study.waterDepth !== null} onchange={(e) => onchange({ waterDepth: (e.currentTarget as HTMLInputElement).checked ? 2 : null })} data-testid="ground-water-on" /> {t('ground.water.has')}</label>
      {#if study.waterDepth !== null}
        <label>{t('ground.water.depth')} <input type="number" step="0.5" min="0" value={study.waterDepth} onchange={set('waterDepth')} data-testid="ground-water-depth" /></label>
        {#if study.kind === 'slope'}<label>{t('ground.water.toeDepth')} <input type="number" step="0.5" min="0" value={study.toeWaterDepth} onchange={set('toeWaterDepth')} /></label>{/if}
        {#if study.kind === 'excavation'}<label class="gf-check gf-wide"><input type="checkbox" checked={study.dewater} onchange={(e) => onchange({ dewater: (e.currentTarget as HTMLInputElement).checked })} /> {t('ground.water.dewater')}</label>{/if}
      {/if}
    </div>
  </details>

  {#if study.kind === 'footing'}
    <details open>
      <summary>{t('ground.form.loads')} <span>{study.loads.length}</span></summary>
      <p class="gf-note">{study.shape === 'strip' ? t('ground.load.noteStrip') : t('ground.load.noteRound')}</p>
      <table>
        <thead><tr><th>{t('ground.load.name')}</th><th>N (kN)</th>{#if study.shape === 'strip'}<th>H (kN)</th><th>M (kN·m)</th>{/if}<th></th></tr></thead>
        <tbody>
          {#each study.loads as load, k}
            <tr>
              <td><input type="text" value={load.name} onchange={(e) => writeLoads(study.loads.map((l, i) => (i === k ? { ...l, name: (e.currentTarget as HTMLInputElement).value } : l)))} /></td>
              <td><input type="number" step="10" value={load.n} onchange={(e) => writeLoads(study.loads.map((l, i) => (i === k ? { ...l, n: num(e) } : l)))} data-testid="ground-load-n" /></td>
              {#if study.shape === 'strip'}
                <td><input type="number" step="5" value={load.h} onchange={(e) => writeLoads(study.loads.map((l, i) => (i === k ? { ...l, h: num(e) } : l)))} /></td>
                <td><input type="number" step="5" value={load.m} onchange={(e) => writeLoads(study.loads.map((l, i) => (i === k ? { ...l, m: num(e) } : l)))} /></td>
              {/if}
              <td><button class="gf-x" onclick={() => writeLoads(study.loads.filter((_, i) => i !== k))} aria-label={t('ground.load.remove')}>×</button></td>
            </tr>
          {/each}
        </tbody>
      </table>
      <div class="gf-row">
        <button class="gf-btn" onclick={() => writeLoads([...study.loads, { name: tp('ground.load.default', { n: study.loads.length + 1 }), n: 100, h: 0, m: 0 }])}>{t('ground.load.add')}</button>
        {#if canRefresh}<button class="gf-btn" onclick={() => onrefresh?.()} data-testid="ground-refresh">{t('ground.load.refresh')}</button>{/if}
      </div>
      <label class="gf-check"><input type="checkbox" checked={study.findLimit} onchange={(e) => onchange({ findLimit: (e.currentTarget as HTMLInputElement).checked })} /> {t('ground.load.findLimit')}</label>
    </details>
  {:else}
    <details>
      <summary>{t('ground.form.surcharge')} <span>{study.surcharge} kPa</span></summary>
      <div class="gf-grid">
        <label>{t('ground.surcharge.value')} <input type="number" step="5" min="0" value={study.surcharge} onchange={set('surcharge')} /></label>
        <label>{t('ground.surcharge.from')} <input type="number" step="0.5" min="0" value={study.surchargeFrom} onchange={set('surchargeFrom')} /></label>
        <label>{t('ground.surcharge.width')} <input type="number" step="0.5" min="0" value={study.surchargeWidth} onchange={set('surchargeWidth')} /></label>
      </div>
    </details>
  {/if}

  {#if study.kind === 'excavation'}
    <details>
      <summary>{t('ground.form.props')} <span>{study.props.length}</span></summary>
      {#each study.props as p, k}
        <div class="gf-grid gf-prop">
          <label>{t('ground.prop.kind')}
            <select value={p.kind} onchange={(e) => writeProps(study.props.map((o, i) => (i === k ? { ...o, kind: (e.currentTarget as HTMLSelectElement).value as ExcavationProp['kind'], ...(o.length > 0 ? {} : { length: 8, angle: 15 }) } : o)))}>
              <option value="prop">{t('ground.prop.prop')}</option>
              <option value="anchor">{t('ground.prop.anchor')}</option>
            </select>
          </label>
          <label>{t('ground.prop.depth')} <input type="number" step="0.5" min="0" value={p.depth} onchange={(e) => writeProps(study.props.map((o, i) => (i === k ? { ...o, depth: num(e) } : o)))} /></label>
          <label>{t('ground.prop.stiffness')} <input type="number" step="100" min="0" value={p.stiffness / 1000} onchange={(e) => writeProps(study.props.map((o, i) => (i === k ? { ...o, stiffness: num(e) * 1000 } : o)))} /></label>
          <label>{t('ground.prop.spacing')} <input type="number" step="0.5" min="0" value={p.spacing} onchange={(e) => writeProps(study.props.map((o, i) => (i === k ? { ...o, spacing: num(e) } : o)))} /></label>
          <label>{t('ground.prop.prestress')} <input type="number" step="10" min="0" value={p.prestress} onchange={(e) => writeProps(study.props.map((o, i) => (i === k ? { ...o, prestress: num(e) } : o)))} /></label>
          {#if p.kind === 'anchor'}
            <label>{t('ground.prop.angle')} <input type="number" step="5" value={p.angle} onchange={(e) => writeProps(study.props.map((o, i) => (i === k ? { ...o, angle: num(e) } : o)))} /></label>
            <label>{t('ground.prop.length')} <input type="number" step="0.5" min="0" value={p.length} onchange={(e) => writeProps(study.props.map((o, i) => (i === k ? { ...o, length: num(e) } : o)))} /></label>
          {/if}
          <button class="gf-btn" onclick={() => writeProps(study.props.filter((_, i) => i !== k))}>{t('ground.prop.remove')}</button>
        </div>
      {/each}
      <button class="gf-btn" onclick={() => writeProps([...study.props, { kind: 'prop', depth: 1, stiffness: 2e6, spacing: 3, prestress: 0, angle: 0, length: 0 }])}>{t('ground.prop.add')}</button>
    </details>
  {/if}

  <details>
    <summary>{t('ground.form.mesh')} <span>{t(`ground.mesh.${study.mesh}`)}</span></summary>
    <div class="gf-row" role="radiogroup" aria-label={t('ground.form.mesh')}>
      {#each ['coarse', 'medium', 'fine'] as const as quality}
        <button class="gf-btn" class:on={study.mesh === quality} role="radio" aria-checked={study.mesh === quality} onclick={() => onchange({ mesh: quality })} data-testid="ground-mesh-{quality}">{t(`ground.mesh.${quality}`)}</button>
      {/each}
    </div>
    <p class="gf-note">{t('ground.mesh.note')}</p>
  </details>
</div>

<style>
  .gf { display: grid; gap: 6px; font-size: 0.72rem; color: var(--st-text); }
  .gf-name { display: grid; gap: 2px; color: var(--st-text-2); }
  details { border: 1px solid var(--st-hair); border-radius: 4px; padding: 4px 6px; }
  summary { cursor: pointer; font-weight: 600; display: flex; justify-content: space-between; gap: 8px; }
  summary span { font-weight: 400; color: var(--st-text-2); font-variant-numeric: tabular-nums; }
  .gf-layer { margin: 4px 0; }
  .gf-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 8px; margin: 6px 0; }
  .gf-grid label { display: grid; gap: 2px; color: var(--st-text-2); }
  .gf-wide { grid-column: 1 / -1; }
  .gf-check { display: flex !important; align-items: center; gap: 4px; color: var(--st-text-2); }
  .gf-prop { border-top: 1px solid var(--st-hair); padding-top: 4px; }
  .gf-note { margin: 4px 0; color: var(--st-text-3); }
  .gf-row { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0; }
  input[type='number'], input[type='text'], select { font: inherit; width: 100%; box-sizing: border-box; padding: 2px 4px; border: 1px solid var(--st-hair-strong); border-radius: 3px; background: var(--st-surface); color: var(--st-text); }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-weight: 500; color: var(--st-text-2); padding: 2px; }
  td { padding: 1px 2px; }
  .gf-btn { font: inherit; font-size: 0.7rem; padding: 2px 8px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-3); color: var(--st-text); cursor: pointer; }
  .gf-btn.on { border-color: var(--st-accent); }
  .gf-x { border: 0; background: none; color: var(--st-text-2); cursor: pointer; font-size: 0.9rem; }
  button:focus-visible, input:focus-visible, select:focus-visible, summary:focus-visible { outline: 2px solid var(--st-value); outline-offset: 1px; }
</style>
