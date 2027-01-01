<script lang="ts">
  import { planeLettersShown, senseText } from '../../lib/axes/user-names';
  import ToolGlyph from './ToolGlyph.svelte';
  import { uiStore } from '../../lib/store';
  import { t } from '../../lib/i18n';
  // Stiffnesses and settlements are typed in the chosen unit system and kept in SI.
  import UnitInput from '../UnitInput.svelte';
  import { unitQ } from '../../lib/store/display-units.svelte';
  import { planeSpring, twoD } from '../../lib/axes/display';

  const supportTypes = [
    { id: 'fixed', key: 'float.supportFixedShort', icon: '▣', svg: false },
    { id: 'pinned', key: 'float.supportPinnedShort', icon: '△', svg: false },
    { id: 'roller', key: 'float.supportRoller', icon: '', svg: true },
    { id: 'spring', key: 'float.supportSpring', icon: '⌇', svg: false },
  ] as const;
  const SUP_GLYPH = { fixed: 'supFixed', pinned: 'supPinned', roller: 'supRoller', spring: 'supSpring' } as const;
</script>

{#if uiStore.is3DWorkspace}
  <!-- Per-DOF checkboxes (global frame) -->
  <label class="ft-chk ft-dof" title={t('float.supportRestrainTx')}><input type="checkbox" bind:checked={uiStore.sup3dTx}/> <span>Fx</span></label>
  <label class="ft-chk ft-dof" title={t('float.supportRestrainTy')}><input type="checkbox" bind:checked={uiStore.sup3dTy}/> <span>Fy</span></label>
  <label class="ft-chk ft-dof" title={t('float.supportRestrainTz')}><input type="checkbox" bind:checked={uiStore.sup3dTz}/> <span>Fz</span></label>
  <label class="ft-chk ft-dof" title={t('float.supportRestrainRx')}><input type="checkbox" bind:checked={uiStore.sup3dRx}/> <span>Mx</span></label>
  <label class="ft-chk ft-dof" title={t('float.supportRestrainRy')}><input type="checkbox" bind:checked={uiStore.sup3dRy}/> <span>My</span></label>
  <label class="ft-chk ft-dof" title={t('float.supportRestrainRz')}><input type="checkbox" bind:checked={uiStore.sup3dRz}/> <span>Mz</span></label>
  <!-- The phone's row end after the six restraints (see DataTable). -->
  <span class="ft-row" aria-hidden="true"></span>
  <span class="ft-sep">|</span>
  <!-- Quick presets -->
  <button class="ft-opt-btn ft-primary" onclick={() => uiStore.setSupport3DPreset('fixed')} title={t('float.supportFixed3dTitle')}><span class="ft-sup-ic">▣</span><ToolGlyph name="supFixed" /> {t('float.supportFixedShort')}</button>
  <button class="ft-opt-btn ft-primary" onclick={() => uiStore.setSupport3DPreset('pinned')} title={t('float.supportPinned3dTitle')}><span class="ft-sup-ic">△</span><ToolGlyph name="supPinned" /> {t('float.supportPinnedShort')}</button>
  <span class="ft-break" aria-hidden="true"></span>
  <span class="ft-sep">|</span>
  <!-- Spring stiffnesses for unchecked DOFs -->
  {#if !uiStore.sup3dTx || !uiStore.sup3dTy || !uiStore.sup3dTz || !uiStore.sup3dRx || !uiStore.sup3dRy || !uiStore.sup3dRz}
    {#if !uiStore.sup3dTx}
      <label class="ft-input-group"><span>kx:</span><UnitInput value={uiStore.sup3dKx} qty="springK" onchange={(v) => (uiStore.sup3dKx = v)} unit={false} live /><span class="ft-unit">{unitQ('springK')}</span></label>
    {/if}
    {#if !uiStore.sup3dTy}
      <label class="ft-input-group"><span>ky:</span><UnitInput value={uiStore.sup3dKy} qty="springK" onchange={(v) => (uiStore.sup3dKy = v)} unit={false} live /><span class="ft-unit">{unitQ('springK')}</span></label>
    {/if}
    {#if !uiStore.sup3dTz}
      <label class="ft-input-group"><span>kz:</span><UnitInput value={uiStore.sup3dKz} qty="springK" onchange={(v) => (uiStore.sup3dKz = v)} unit={false} live /><span class="ft-unit">{unitQ('springK')}</span></label>
    {/if}
    {#if !uiStore.sup3dRx}
      <label class="ft-input-group"><span>krx:</span><UnitInput value={uiStore.sup3dKrx} qty="springKr" onchange={(v) => (uiStore.sup3dKrx = v)} unit={false} live /><span class="ft-unit">{unitQ('springKr')}</span></label>
    {/if}
    {#if !uiStore.sup3dRy}
      <label class="ft-input-group"><span>kry:</span><UnitInput value={uiStore.sup3dKry} qty="springKr" onchange={(v) => (uiStore.sup3dKry = v)} unit={false} live /><span class="ft-unit">{unitQ('springKr')}</span></label>
    {/if}
    {#if !uiStore.sup3dRz}
      <label class="ft-input-group"><span>krz:</span><UnitInput value={uiStore.sup3dKrz} qty="springKr" onchange={(v) => (uiStore.sup3dKrz = v)} unit={false} live /><span class="ft-unit">{unitQ('springKr')}</span></label>
    {/if}
  {/if}
  <span class="ft-hint">{t('float.supportHint')}</span>
{:else}
  <!-- 2D support types -->
  {#each supportTypes as st}
    <button
      class="ft-opt-btn ft-sup-btn ft-primary"
      class:active={uiStore.supportType === st.id}
      onclick={() => uiStore.supportType = st.id}
      title={t(st.key)}
    >
      <!-- One box for every glyph, so the drawn roller and the text symbols read the same size. -->
      <span class="ft-sup-ic" aria-hidden="true">
        {#if st.id === 'roller'}
          <svg class="ft-sup-svg" viewBox="0 0 20 20" width="16" height="16">
            <polygon points="10,2 3,12 17,12" fill="none" stroke="currentColor" stroke-width="1.8"/>
            <circle cx="7" cy="16" r="2.5" fill="none" stroke="currentColor" stroke-width="1.5"/>
            <circle cx="13" cy="16" r="2.5" fill="none" stroke="currentColor" stroke-width="1.5"/>
          </svg>
        {:else}
          {st.icon}
        {/if}
      </span>
      <ToolGlyph name={SUP_GLYPH[st.id]} />
      <span class="ft-sup-label">{t(st.key)}</span>
    </button>
  {/each}
  <span class="ft-break" aria-hidden="true"></span>
  {#if uiStore.supportType === 'spring'}
    <span class="ft-sep">|</span>
    <label class="ft-input-group">
      <span>{planeSpring(0, uiStore.supportIsGlobal)}:</span>
      <UnitInput value={uiStore.springKx} qty="springK" onchange={(v) => (uiStore.springKx = v)} unit={false} live /><span class="ft-unit">{unitQ('springK')}</span>
    </label>
    <label class="ft-input-group">
      <span>{planeSpring(1, uiStore.supportIsGlobal)}:</span>
      <UnitInput value={uiStore.springKy} qty="springK" onchange={(v) => (uiStore.springKy = v)} unit={false} live /><span class="ft-unit">{unitQ('springK')}</span>
    </label>
    <label class="ft-input-group">
      <span>kθ:</span>
      <UnitInput value={uiStore.springKz} qty="springKr" onchange={(v) => (uiStore.springKz = v)} unit={false} live /><span class="ft-unit">{unitQ('springKr')}</span>
    </label>
    <span class="ft-sep">|</span>
    <button class="ft-opt-btn ft-coord-btn" class:active={uiStore.supportIsGlobal} onclick={() => uiStore.supportIsGlobal = true}
      title={planeLettersShown(t('float.supportGlobalAxes'))}>Gl</button>
    <button class="ft-opt-btn ft-coord-btn" class:active={!uiStore.supportIsGlobal} onclick={() => uiStore.supportIsGlobal = false}
      title={t('float.supportLocalAxes')}>{t('prop.localAxesShort')}</button>
    <label class="ft-input-group" title={t('float.supportAngle')}>
      <span>α:</span>
      <input type="number" bind:value={uiStore.supportAngle} step="5" />
      <span class="ft-unit">°</span>
    </label>
  {:else if uiStore.supportType === 'roller'}
    <span class="ft-sep">|</span>
    <button class="ft-opt-btn ft-dir-btn" class:active={uiStore.supportDirection === 'x'}
      onclick={() => uiStore.supportDirection = 'x'}
      title={uiStore.supportIsGlobal
        ? planeLettersShown(t('float.rollerRestrictsYGlobal'))
        : t('float.rollerRestrictsJLocal')}
    >{uiStore.supportIsGlobal ? twoD.horizontal : 'i'}</button>
    <button class="ft-opt-btn ft-dir-btn" class:active={uiStore.supportDirection === 'y'}
      onclick={() => uiStore.supportDirection = 'y'}
      title={uiStore.supportIsGlobal
        ? planeLettersShown(t('float.rollerRestrictsXGlobal'))
        : t('float.rollerRestrictsILocal')}
    >{uiStore.supportIsGlobal ? twoD.vertical : 'j'}</button>
    <span class="ft-sep">|</span>
    <button class="ft-opt-btn ft-coord-btn" class:active={uiStore.supportIsGlobal} onclick={() => uiStore.supportIsGlobal = true}
      title={planeLettersShown(t('float.rollerGlobalLabel'))}>Gl</button>
    <button class="ft-opt-btn ft-coord-btn" class:active={!uiStore.supportIsGlobal} onclick={() => uiStore.supportIsGlobal = false}
      title={t('float.rollerLocalLabel')}>{t('prop.localAxesShort')}</button>
    <label class="ft-input-group" title={t('float.prescribedRollerDisp')}>
      <span>di:</span>
      <UnitInput value={uiStore.supportDx} qty="displacement" onchange={(v) => (uiStore.supportDx = v)} unit={false} live /><span class="ft-unit">{unitQ('displacement')}</span>
    </label>
    <label class="ft-input-group" title={t('float.supportAngle')}>
      <span>α:</span>
      <input type="number" bind:value={uiStore.supportAngle} step="5" />
      <span class="ft-unit">°</span>
    </label>
  {:else}
    <span class="ft-sep">|</span>
    {#if uiStore.supportType === 'fixed' || uiStore.supportType === 'pinned'}
      <label class="ft-input-group" title={senseText(t, t('float.prescribedDx'), twoD.x(1))}>
        <span>d{twoD.horizontal.toLowerCase()}:</span>
        <UnitInput value={uiStore.supportDx} qty="displacement" onchange={(v) => (uiStore.supportDx = v)} unit={false} live /><span class="ft-unit">{unitQ('displacement')}</span>
      </label>
      <label class="ft-input-group" title={senseText(t, t('float.prescribedDy'), twoD.z(1))}>
        <span>d{twoD.vertical.toLowerCase()}:</span>
        <UnitInput value={uiStore.supportDy} qty="displacement" onchange={(v) => (uiStore.supportDy = v)} unit={false} live /><span class="ft-unit">{unitQ('displacement')}</span>
      </label>
    {/if}
    {#if uiStore.supportType === 'fixed'}
      <label class="ft-input-group" title={senseText(t, t('float.prescribedDrz'), twoD.rot(1))}>
        <span>dθ{twoD.normal.toLowerCase()}:</span>
        <UnitInput value={uiStore.supportDrz} qty="rotation" onchange={(v) => (uiStore.supportDrz = v)} unit={false} live /><span class="ft-unit">{unitQ('rotation')}</span>
      </label>
    {/if}
    <label class="ft-input-group" title={t('float.supportAngleVisual')}>
      <span>α:</span>
      <input type="number" bind:value={uiStore.supportAngle} step="5" />
      <span class="ft-unit">°</span>
    </label>
  {/if}
{/if}

<style>
  .ft-row { display: none; }

  /* A row break for the phone's layout (DataTable); nothing on a desktop. */
  .ft-break { display: none; }
  .ft-sup-ic { display: inline-flex; align-items: center; justify-content: center; }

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

  .ft-sup-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-height: 22px;
    min-width: 22px;
    line-height: 1;
  }

  .ft-sup-svg {
    vertical-align: middle;
    flex-shrink: 0;
  }

  .ft-chk {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    font-size: 0.68rem;
    color: var(--st-text-2);
    cursor: pointer;
    white-space: nowrap;
  }
  .ft-chk input {
    accent-color: var(--st-accent);
    margin: 0;
    width: 13px;
    height: 13px;
  }
  .ft-chk span {
    font-size: 0.65rem;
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

  .ft-dir-btn {
    min-width: 24px;
    font-size: 0.65rem;
    padding: 2px 4px;
  }

  .ft-coord-btn {
    min-width: 22px;
    font-size: 0.6rem;
    padding: 2px 5px;
    font-weight: 600;
    letter-spacing: 0.02em;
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

    .ft-sup-btn {
      padding: 3px 5px;
      font-size: 0.6rem;
      min-height: 20px;
      min-width: 20px;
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

    .ft-dir-btn {
      padding: 3px 5px;
      font-size: 0.6rem;
    }

    .ft-coord-btn {
      font-size: 0.55rem;
      letter-spacing: 0;
      padding: 2px 3px;
      min-width: 18px;
    }
  }
</style>
