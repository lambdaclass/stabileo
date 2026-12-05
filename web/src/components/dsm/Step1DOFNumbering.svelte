<script lang="ts">
  import { axisLetter } from '../../lib/axes/display';
  import FitMath from '../steps/FitMath.svelte';
  import type { DSMStepData } from '../../lib/engine/solver-detailed';
  import { t } from '../../lib/i18n';
  import StepBlocks from '../steps/StepBlocks.svelte';
  import { modelStore, uiStore } from '../../lib/store';
  import { staticClassificationBlocks, dofSketch } from '../../lib/engine/steps/dsm-extras';
  import { dsmGicBlocks } from '../../lib/engine/steps/dsm-kinematics';
  import type { Block } from '../../lib/engine/steps/doc';
  import { axesStore } from '../../lib/axes/axes.svelte';
  import { dsmPlaneSigns } from '../../lib/axes/dsm-frame';

  let { data }: { data: DSMStepData } = $props();

  /*
   * In 2D: the static classification with its formula, and the numbering
   * drawn on the structure (the table below lists the same numbers).
   */
  const extras = $derived.by((): Block[] => {
    if (data.dofNumbering.dofsPerNode > 3) return [];
    const input = modelStore.buildSolverInput(uiStore.includeSelfWeight);
    if (!input) return [];
    return [
      { kind: 'sub', title: { key: 'steps.dsm.classification' }, blocks: staticClassificationBlocks(input) },
      { kind: 'fig', sketch: dofSketch(input, data.dofNumbering.dofs, data.dofNumbering.dofsPerNode, [pl.sx, pl.sz, pl.sr]), caption: { key: 'steps.dsm.dofFigure' } },
      ...dsmGicBlocks(input, data),
    ];
  });

  const { nFree, nTotal, dofsPerNode, dofs } = $derived(data.dofNumbering);
  const nRestr = $derived(nTotal - nFree);

  const is3D = $derived(dofsPerNode > 3);
  // DOF name labels per type
  // The lead-in is prose inside KaTeX, so it comes from the dictionary like any other label.
  const lead = $derived(`\\text{${t('dsm.step1.eachNodeHas').trim()} } `);
  const pl = $derived(dsmPlaneSigns(axesStore.frame));
  const lo = (a: string) => a.toLowerCase();
  const eqFrame2D = $derived(`${lead}u_${lo(pl.h)}, \\; u_${lo(pl.v)}, \\; \\theta_${lo(pl.n)}`);
  const eqTruss2D = $derived(`${lead}u_${lo(pl.h)}, \\; u_${lo(pl.v)}`);
  const spatialAxes = $derived(([0, 1, 2] as const).map(axisLetter));
  const eqTruss3D = $derived(`${lead}${spatialAxes.map(a => `u_${a}`).join(', \\; ')}`);
  const eqFrame3D = $derived(`${eqTruss3D}, \\; ${spatialAxes.map(a => `\\theta_${a}`).join(', \\; ')}`);
  const dofName2D = $derived([`u${lo(pl.h)}`, `u${lo(pl.v)}`, `θ${lo(pl.n)}`]);
  const dofName3D3 = $derived(spatialAxes.map(a => `u${a}`));
  const dofName3D6 = $derived([...dofName3D3, ...spatialAxes.map(a => `θ${a}`)]);
  const dofNames = $derived(is3D ? (dofsPerNode === 6 ? dofName3D6 : dofName3D3) : dofName2D);
</script>

<div class="step">
  <div class="explanation">
    <p>{@html t('dsm.step1.explanation')}</p>
    <p>{@html t('dsm.step1.ordering').replace('{nFree}', String(nFree - 1)).replace('{nFreeStart}', String(nFree)).replace('{nTotal}', String(nTotal - 1))}</p>
  </div>

  <div class="info-row">
    <div class="info-card">
      <span class="info-label">{t('dsm.step1.dofPerNode')}</span>
      <span class="info-value">{dofsPerNode}</span>
    </div>
    <div class="info-card">
      <span class="info-label">{t('dsm.step1.freeDof')}</span>
      <span class="info-value free">{nFree}</span>
    </div>
    <div class="info-card">
      <span class="info-label">{t('dsm.step1.restrainedDof')}</span>
      <span class="info-value restr">{nRestr}</span>
    </div>
    <div class="info-card">
      <span class="info-label">{t('dsm.step1.totalDof')}</span>
      <span class="info-value">{nTotal}</span>
    </div>
  </div>

  {#if is3D}
    {#if dofsPerNode === 6}
      <FitMath tex={eqFrame3D} narrow />
    {:else}
      <FitMath tex={eqTruss3D} narrow />
    {/if}
  {:else}
    {#if dofsPerNode === 3}
      <FitMath tex={eqFrame2D} narrow />
    {:else}
      <FitMath tex={eqTruss2D} narrow />
    {/if}
  {/if}

  {#if extras.length}<div class="extras"><StepBlocks blocks={extras} narrow /></div>{/if}

  <div class="dof-table-scroll">
    <table class="dof-table">
      <thead>
        <tr>
          <th>{t('dsm.step1.nodeHeader')}</th>
          <th>{t('dsm.step1.localDof')}</th>
          <th>{t('dsm.step1.globalIndex')}</th>
          <th>{t('dsm.step8.label')}</th>
          <th>{t('dsm.step1.state')}</th>
        </tr>
      </thead>
      <tbody>
        {#each dofs as dof}
          <tr class:free-row={dof.isFree} class:restr-row={!dof.isFree}>
            <td>{dof.nodeId}</td>
            <td>{dofNames[dof.localDof] ?? `dof${dof.localDof}`}</td>
            <td class="idx">{dof.globalIndex}</td>
            <td class="label-cell">{dof.label}</td>
            <td>
              <span class="badge" class:badge-free={dof.isFree} class:badge-restr={!dof.isFree}>
                {dof.isFree ? t('dsm.step1.free') : t('dsm.step1.restrained')}
              </span>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</div>

<style>
  .step { display: flex; flex-direction: column; gap: 0.6rem; }
  .explanation { font-size: 0.82rem; color: var(--st-text); line-height: 1.45; }
  .explanation p { margin: 0 0 0.3rem; }
  .free { color: var(--st-value); font-weight: 600; }
  .restr { color: var(--st-accent); font-weight: 600; }

  .info-row { display: flex; gap: 0.4rem; flex-wrap: wrap; }
  .info-card {
    background: var(--st-surface-2);
    border: 1px solid var(--st-surface-3);
    border-radius: 4px;
    padding: 0.3rem 0.5rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    flex: 1;
    min-width: 60px;
  }
  .info-label { font-size: 0.55rem; color: var(--st-text-3); }
  .info-value { font-size: 0.9rem; font-weight: 700; color: var(--st-text); }
  .info-value.free { color: var(--st-value); }
  .info-value.restr { color: var(--st-accent); }

  .dof-table-scroll { overflow: auto; max-height: 350px; }
  .dof-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.65rem;
    font-family: 'Courier New', monospace;
  }
  .dof-table th {
    background: var(--st-surface-2);
    color: var(--st-text-3);
    padding: 0.2rem 0.4rem;
    font-weight: 600;
    position: sticky;
    top: 0;
    text-align: left;
    font-size: 0.6rem;
  }
  .dof-table td {
    padding: 0.15rem 0.4rem;
    border-bottom: 1px solid var(--st-surface-2);
  }
  .free-row td { color: var(--st-text-2); }
  .restr-row td { color: var(--st-text-3); }
  .idx { font-weight: 700; }
  .free-row .idx { color: var(--st-value); }
  .restr-row .idx { color: var(--st-accent); }
  .label-cell { color: var(--st-text-2); }

  .badge {
    font-size: 0.55rem;
    padding: 0.1rem 0.3rem;
    border-radius: 3px;
    font-weight: 600;
  }
  .badge-free { background: color-mix(in srgb, var(--st-value) 15%, transparent); color: var(--st-value); }
  .badge-restr { background: rgba(229, 72, 42, 0.15); color: var(--st-accent); }
</style>
