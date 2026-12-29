<script lang="ts">
  import ToolGlyph from './ToolGlyph.svelte';
  import IdsToggle from '../IdsToggle.svelte';
  import { uiStore } from '../../lib/store';
  import { t } from '../../lib/i18n';
  import UnitInput from '../UnitInput.svelte';
  import { unitQ } from '../../lib/store/display-units.svelte';
  import { planeLevelAxis, type WorkingPlane3D } from '../../lib/geometry/coordinate-system';
  import { userComponent, along, XYZ } from '../../lib/axes/display';
  import { modelDofIndex, planeName, relabelAxes } from '../../lib/axes/user-names';

  const slideText = (key: string) => (uiStore.jointAxis === 'global' ? relabelAxes(t(key)) : t(key));
  const level = $derived(along(XYZ.indexOf(planeLevelAxis(uiStore.workingPlane)) as 0 | 1 | 2));
  const PLANES: Array<{ id: WorkingPlane3D; tip: string }> = [
    { id: 'XY', tip: 'float.nodePlaneXY' }, { id: 'XZ', tip: 'float.nodePlaneXZ' }, { id: 'YZ', tip: 'float.nodePlaneYZ' },
  ];
</script>

<IdsToggle kind="nodes" look="bar" />
<button
  class="ft-opt-btn ft-primary"
  class:active={uiStore.nodeMode === 'create'}
  onclick={() => uiStore.nodeMode = 'create'}
><ToolGlyph name="nodeCreate" />{t('float.nodeCreate')}</button>
<button
  class="ft-opt-btn ft-primary"
  class:active={uiStore.nodeMode === 'hinge'}
  onclick={() => uiStore.nodeMode = 'hinge'}
><ToolGlyph name="joints" />{t('float.nodeJoints')}</button>
<!-- A phone puts the primary choice on a row of its own (see DataTable). -->
<span class="ft-break" aria-hidden="true"></span>

{#if uiStore.nodeMode === 'hinge' && !uiStore.is3DWorkspace}
  <!-- Basic 2D joints: hinge + sliding X/Z + axis mode -->
  <span class="ft-sep">|</span>
  <button class="ft-opt-btn glyph" class:active={uiStore.jointType === 'hinge'}
    onclick={() => uiStore.jointType = 'hinge'} title={t('float.jointHingeHint')}>
    <span class="jg">○</span> {t('float.jointHinge')}
  </button>
  <button class="ft-opt-btn glyph" class:active={uiStore.jointType === 'slideX'}
    onclick={() => uiStore.jointType = 'slideX'} title={slideText('float.jointSlideXHint')}>
    <span class="jg">↔</span> {slideText('float.jointSlideX')}
  </button>
  <button class="ft-opt-btn glyph" class:active={uiStore.jointType === 'slideZ'}
    onclick={() => uiStore.jointType = 'slideZ'} title={slideText('float.jointSlideZHint')}>
    <span class="jg">↕</span> {slideText('float.jointSlideZ')}
  </button>
  {#if uiStore.jointType !== 'hinge'}
    <span class="ft-sep">|</span>
    <span style="font-size:0.65rem;color:#888;">{t('float.jointAxis')}</span>
    <button class="ft-opt-btn" class:active={uiStore.jointAxis === 'global'}
      onclick={() => uiStore.jointAxis = 'global'} title={relabelAxes(t('float.jointAxisGlobalHint'))}>{t('float.jointAxisGlobal')}</button>
    <button class="ft-opt-btn" class:active={uiStore.jointAxis === 'local'}
      onclick={() => uiStore.jointAxis = 'local'} title={t('float.jointAxisLocalHint')}>{t('float.jointAxisLocal')}</button>
  {/if}
{:else if uiStore.nodeMode === 'hinge' && uiStore.is3DWorkspace}
  <!-- Basic 3D joints: six released relative-DOF toggles (internal release, not a support) -->
  <span class="ft-sep">|</span>
  <span style="font-size:0.65rem;color:#888;" title={t('float.joint3dRelease')}>{t('float.joint3dRelease')}</span>
  {#each ['dx', 'dy', 'dz', 'θx', 'θy', 'θz'] as label, i}
    <button class="ft-opt-btn glyph" class:active={uiStore.jointDof3d[modelDofIndex(i)]}
      onclick={() => uiStore.toggleJointDof3d(modelDofIndex(i))} title={t('float.joint3dDofHint')}>{label}</button>
  {/each}
{/if}

{#if uiStore.is3DWorkspace && uiStore.nodeMode === 'create'}
  <!-- Node-creation working plane + level (3D only; not a joint control) -->
  <span class="ft-sep">|</span>
  <span style="font-size:0.65rem;color:#888;">{t('float.nodePlane')}</span>
  {#each PLANES as p (p.id)}
    <button class="ft-opt-btn" class:active={uiStore.workingPlane === p.id} onclick={() => uiStore.workingPlane = p.id} title={relabelAxes(t(p.tip))}>{planeName(p.id)}</button>
  {/each}
  <span class="ft-sep">|</span>
  <label class="ft-input-group" title={t('float.nodeLevelTooltip')}>
    <span>{t('float.nodeLevel').replace('{axis}', level.name)}</span>
    <UnitInput value={userComponent(XYZ.indexOf(planeLevelAxis(uiStore.workingPlane)), uiStore.nodeCreateZ, 'vector')} qty="length" onchange={(v) => (uiStore.nodeCreateZ = userComponent(XYZ.indexOf(planeLevelAxis(uiStore.workingPlane)), v, 'vector'))} unit={false} live />
    <span class="ft-unit">{unitQ('length')}</span>
  </label>
{/if}
<span class="ft-sep">|</span>
{#if uiStore.nodeMode === 'create'}
  <span class="ft-hint">{uiStore.is3DWorkspace ? t('float.nodeClickPlane') : t('float.nodeClickCanvas')}</span>
{:else if uiStore.is3DWorkspace}
  <span class="ft-hint">{t('float.joint3dHint')}</span>
{:else if uiStore.jointType === 'hinge'}
  <span class="ft-hint">{t('float.nodeHingesHint')}</span>
{:else}
  <span class="ft-hint">{t('float.jointSlideHint')}</span>
{/if}

<style>
  /* A row break for the phone's layout (DataTable); nothing on a desktop. */
  .ft-break { display: none; }

  .ft-opt-btn {
    padding: 2px 8px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: 4px;
    color: var(--st-text-2);
    cursor: pointer;
    font-size: 0.7rem;
    transition: all 0.15s;
    white-space: nowrap;
  }

  .ft-opt-btn:hover:not(:disabled) {
    background: var(--st-surface-3);
    color: var(--st-text);
  }

  .ft-opt-btn:disabled {
    opacity: 0.35;
    cursor: not-allowed;
    color: var(--st-text-3);
    background: var(--st-surface-2);
    border-color: var(--st-hair);
  }

  .ft-opt-btn.active {
    background: var(--st-accent-fill);
    border-color: var(--st-danger);
    color: var(--st-text-on-accent);
  }

  .ft-opt-btn.glyph .jg {
    font-weight: 700;
    margin-right: 1px;
  }

  .ft-sep {
    color: var(--st-text-3);
    font-size: 0.8rem;
    margin: 0 2px;
  }

  .ft-input-group {
    display: flex;
    align-items: center;
    gap: 3px;
    font-size: 0.7rem;
    color: var(--st-text-2);
  }

  .ft-input-group :global(input) {
    width: 55px;
    padding: 2px 4px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: 3px;
    color: var(--st-text);
    font-size: 0.7rem;
  }

  .ft-unit {
    font-size: 0.68rem;
    color: var(--st-text-2);
    white-space: nowrap;
  }

  .ft-hint {
    font-size: 0.65rem;
    color: var(--st-text-3);
    font-style: italic;
    margin-left: 4px;
  }

  @media (max-width: 767px) {
    .ft-opt-btn {
      white-space: nowrap;
      font-size: 0.6rem;
      padding: 4px 6px;
    }

    .ft-input-group :global(input) {
      width: 45px;
    }

    .ft-input-group {
      font-size: 0.65rem;
    }

    .ft-unit {
      font-size: 0.68rem;
    }

    .ft-hint {
      font-size: 0.55rem;
    }
  }
</style>
