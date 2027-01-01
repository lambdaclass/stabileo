<script lang="ts">
  import { supportIsLocal } from '../../lib/model/support-3d';
  import { planeLettersShown, senseText } from '../../lib/axes/user-names';
  import { modelStore, uiStore, resultsStore } from '../../lib/store';
  import { t } from '../../lib/i18n';
  import type { SupportType } from '../../lib/store/model.svelte.ts';
  import UnitInput from '../UnitInput.svelte';
  import { XYZ, modelIndexOfUser, planeGlobalAngle, planeSpring, twoD } from '../../lib/axes/display';

  let { supId, sup }: { supId: number; sup: any } = $props();

  function changeSupportType(id: number, val: string) {
    modelStore.updateSupport(id, { type: val as SupportType });
  }

  const setField = (field: string) => (si: number) => { modelStore.updateSupport(supId, { [field]: si } as any); };

  function updateSpringField(id: number, field: string, val: string) {
    if (field === 'isGlobal') {
      modelStore.updateSupport(id, { isGlobal: val === '1' || val === 'true' } as any);
      return;
    }
    const num = parseFloat(val);
    if (isNaN(num)) return;
    modelStore.updateSupport(id, { [field]: num } as any);
  }

  function removeSupport(id: number) {
    modelStore.removeSupport(id);
  }

  function toggleDofRestraint(id: number, s: any, dof: 'tx' | 'ty' | 'tz' | 'rx' | 'ry' | 'rz') {
    const current = s.dofRestraints ?? { tx: true, ty: true, tz: true, rx: true, ry: true, rz: true };
    const updated = { ...current, [dof]: !current[dof] };
    // Determine new type based on DOF config
    const allFixed = updated.tx && updated.ty && updated.tz && updated.rx && updated.ry && updated.rz;
    const onlyTrans = updated.tx && updated.ty && updated.tz && !updated.rx && !updated.ry && !updated.rz;
    const noneFixed = !updated.tx && !updated.ty && !updated.tz && !updated.rx && !updated.ry && !updated.rz;
    const type = allFixed ? 'fixed3d' : onlyTrans ? 'pinned3d' : noneFixed ? 'spring3d' : 'custom3d';
    modelStore.updateSupport(id, {
      dofRestraints: updated, type, dofFrame: s.dofFrame, dofLocalElementId: s.dofLocalElementId,
    });
    resultsStore.clear();
    resultsStore.clear3D();
  }
</script>

<h4>{t('prop.support')}</h4>
{#if uiStore.is3DWorkspace}
  <!-- 3D per-DOF editing -->
  {@const dofs = sup.dofRestraints ?? { tx: true, ty: true, tz: true, rx: true, ry: true, rz: true }}
  {@const ix = (i: number) => (supportIsLocal(sup) ? XYZ[i] : XYZ[modelIndexOfUser(i)])}
  <div class="property-row" style="flex-wrap:wrap;gap:4px;">
    {#each ['t', 'r'] as kind (kind)}
      {#each XYZ as a, i (a)}
        <label style="font-size:0.7rem;display:inline-flex;align-items:center;gap:2px;cursor:pointer;">
          <input type="checkbox" checked={dofs[`${kind}${ix(i)}`]} onchange={() => toggleDofRestraint(supId, sup, `${kind as 't' | 'r'}${ix(i)}`)} /> {kind === 't' ? 'F' : 'M'}{a}
        </label>
      {/each}
    {/each}
  </div>
  <!-- Spring stiffnesses for unchecked DOFs -->
  {#each XYZ as a, i (a)}
    {#if !dofs[`t${ix(i)}`]}
      <div class="property-row"><span>k{a}:</span><UnitInput value={sup[`k${ix(i)}`] ?? 0} qty="springK" inputClass="prop-input" onchange={setField(`k${ix(i)}`)} testid="sup-k{a}" /></div>
    {/if}
  {/each}
  {#each XYZ as a, i (a)}
    {#if !dofs[`r${ix(i)}`]}
      <div class="property-row"><span>kr{a}:</span><UnitInput value={sup[`kr${ix(i)}`] ?? 0} qty="springKr" inputClass="prop-input" onchange={setField(`kr${ix(i)}`)} testid="sup-kr{a}" /></div>
    {/if}
  {/each}
{:else}
  <!-- 2D support editing -->
  <div class="property-row">
    <span>{t('prop.type')}:</span>
    <select value={sup.type === 'rollerX' || sup.type === 'rollerY' || sup.type === 'rollerZ' ? 'roller' : sup.type}
      onchange={(e) => {
        const val = e.currentTarget.value;
        if (val === 'roller') {
          changeSupportType(supId, 'rollerX');
        } else {
          changeSupportType(supId, val);
        }
      }}>
      <option value="fixed">{t('table.fixed')}</option>
      <option value="pinned">{t('table.pinned')}</option>
      <option value="roller">{t('prop.roller')}</option>
      <option value="spring">{t('table.spring')}</option>
    </select>
  </div>
  {#if sup.type === 'rollerX' || sup.type === 'rollerY' || sup.type === 'rollerZ'}
    <div class="property-row">
      <span>{t('prop.direction')}:</span>
      <button class="btn-small" class:active={sup.type === 'rollerX'} onclick={() => changeSupportType(supId, 'rollerX')}
      >{sup.isGlobal !== false ? twoD.horizontal : 'i'}</button>
      <button class="btn-small" class:active={sup.type === 'rollerY' || sup.type === 'rollerZ'} onclick={() => changeSupportType(supId, 'rollerZ')}
      >{sup.isGlobal !== false ? twoD.vertical : 'j'}</button>
    </div>
    <div class="property-row">
      <span>{t('prop.axes')}:</span>
      <button class="btn-small" class:active={sup.isGlobal !== false} onclick={() => updateSpringField(supId, 'isGlobal', '1')}
      >Gl</button>
      <button class="btn-small" class:active={sup.isGlobal === false} onclick={() => updateSpringField(supId, 'isGlobal', '0')}
      >{t('prop.localAxesShort')}</button>
    </div>
    <div class="property-row" title={t('prop.imposedDispRollerTitle')}>
      <span>di:</span>
      <UnitInput value={sup.dx ?? 0} qty="displacement" inputClass="prop-input" onchange={setField('dx')} testid="sup-dx" />
    </div>
    <div class="property-row">
      <span>α:</span>
      <input type="number" step="5" value={sup.isGlobal === false ? sup.angle ?? 0 : planeGlobalAngle(sup.angle ?? 0) + 0} class="prop-input" onchange={(e) => updateSpringField(supId, 'angle', sup.isGlobal === false ? e.currentTarget.value : String(planeGlobalAngle(parseFloat(e.currentTarget.value))))} />
      <span>°</span>
    </div>
  {:else if sup.type === 'spring'}
    <div class="property-row">
      <span>{planeSpring(0, sup.isGlobal !== false)}:</span>
      <UnitInput value={sup.kx ?? 0} qty="springK" inputClass="prop-input" onchange={setField('kx')} testid="sup-kx" />
    </div>
    <div class="property-row">
      <span>{planeSpring(1, sup.isGlobal !== false)}:</span>
      <UnitInput value={sup.ky ?? 0} qty="springK" inputClass="prop-input" onchange={setField('ky')} testid="sup-ky" />
    </div>
    <div class="property-row">
      <span>kr{sup.isGlobal !== false ? twoD.normal.toLowerCase() : ''}:</span>
      <UnitInput value={sup.kz ?? 0} qty="springKr" inputClass="prop-input" onchange={setField('kz')} testid="sup-kz" />
    </div>
    <div class="property-row">
      <span>{t('prop.axes')}:</span>
      <button class="btn-small" class:active={sup.isGlobal !== false} onclick={() => updateSpringField(supId, 'isGlobal', '1')}
        title={planeLettersShown(t('prop.globalAxesTitle'))}>Gl</button>
      <button class="btn-small" class:active={sup.isGlobal === false} onclick={() => updateSpringField(supId, 'isGlobal', '0')}
        title={t('prop.localAxesTitle')}>{t('prop.localAxesShort')}</button>
    </div>
    <div class="property-row">
      <span>α:</span>
      <input type="number" step="5" value={sup.isGlobal === false ? sup.angle ?? 0 : planeGlobalAngle(sup.angle ?? 0) + 0} class="prop-input" onchange={(e) => updateSpringField(supId, 'angle', sup.isGlobal === false ? e.currentTarget.value : String(planeGlobalAngle(parseFloat(e.currentTarget.value))))} />
      <span>°</span>
    </div>
  {:else}
    <h4>{t('prop.imposedDisp')}</h4>
    {#if sup.type === 'fixed' || sup.type === 'pinned'}
      <div class="property-row" title={senseText(t, t('prop.imposedDxTitle'), twoD.x(1))}>
        <span>d{twoD.horizontal.toLowerCase()}:</span>
        <UnitInput value={twoD.x(sup.dx ?? 0)} qty="displacement" inputClass="prop-input" onchange={(v) => setField('dx')(twoD.fromX(v))} testid="sup-dx" />
      </div>
      <div class="property-row" title={senseText(t, t('prop.imposedDyTitle'), twoD.z(1))}>
        <span>d{twoD.vertical.toLowerCase()}:</span>
        <UnitInput value={twoD.z(sup.dz ?? sup.dy ?? 0)} qty="displacement" inputClass="prop-input" onchange={(v) => setField('dz')(twoD.fromZ(v))} testid="sup-dz" />
      </div>
    {/if}
    {#if sup.type === 'fixed'}
      <div class="property-row" title={senseText(t, t('prop.imposedDrzTitle'), twoD.rot(1))}>
        <span>dθ{twoD.normal.toLowerCase()}:</span>
        <input type="number" step="0.001" value={twoD.rot(sup.dry ?? sup.drz ?? 0)} class="prop-input" onchange={(e) => updateSpringField(supId, 'dry', String(twoD.fromRot(parseFloat(e.currentTarget.value))))} />
        <span>rad</span>
      </div>
    {/if}
    <div class="property-row" title={t('prop.visualAngleTitle')}>
      <span>α:</span>
      <input type="number" step="5" value={sup.isGlobal === false ? sup.angle ?? 0 : planeGlobalAngle(sup.angle ?? 0) + 0} class="prop-input" onchange={(e) => updateSpringField(supId, 'angle', sup.isGlobal === false ? e.currentTarget.value : String(planeGlobalAngle(parseFloat(e.currentTarget.value))))} />
      <span>°</span>
    </div>
  {/if}
{/if}
<button class="btn-small btn-secondary" onclick={() => removeSupport(supId)}>
  {t('prop.removeSupport')}
</button>

<style>
  h4 {
    font-size: 0.7rem;
    color: var(--st-text-2);
    margin-top: 0.5rem;
  }

  .property-row {
    display: flex;
    justify-content: space-between;
    font-size: 0.875rem;
    padding: 0.25rem 0;
  }

  .property-row :global(.prop-input) {
    width: 65px;
    padding: 0.2rem 0.3rem;
    background: var(--st-surface-3);
    border: 1px solid var(--st-hair-strong);
    border-radius: 3px;
    color: var(--st-text);
    font-size: 0.8rem;
  }

  select {
    padding: 0.5rem;
    background: var(--st-surface-3);
    border: 1px solid var(--st-hair-strong);
    border-radius: 4px;
    color: var(--st-text);
    font-size: 0.875rem;
  }

  .btn-small {
    padding: 0.25rem 0.5rem;
    font-size: 0.75rem;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    margin-top: 0.5rem;
  }

  .btn-secondary {
    background: var(--st-surface-3);
    color: var(--st-text-2);
  }

  .btn-secondary:hover {
    background: #1a4a7a;
    color: white;
  }

  input[type="checkbox"] {
    accent-color: #e94560;
  }
</style>
