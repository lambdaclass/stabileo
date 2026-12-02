<script lang="ts">
  import { modelStore, uiStore } from '../lib/store';
  import { t } from '../lib/i18n';
  import { unitQ } from '../lib/store/display-units.svelte';
  import { toDisplay, fromDisplay, type Quantity } from '../lib/utils/units';

  let inputName = $state<HTMLInputElement | null>(null);

  const matId = $derived(uiStore.editingMaterialId);
  const mat = $derived(matId !== null ? modelStore.materials.get(matId) ?? null : null);

  let localName = $state('');
  let localE = $state('');
  let localNu = $state('');
  let localRho = $state('');
  let localFy = $state('');

  /*
   * E, ρ and fy are shown in the chosen unit system; the model keeps MPa and
   * kN/m³. What each field showed when it opened is kept, so a value left
   * untouched keeps its exact SI number instead of the one rounded on screen.
   */
  let shownE = '';
  let shownRho = '';
  let shownFy = '';
  const show = (v: number, q: Quantity) => String(+toDisplay(v, q, uiStore.unitSystem).toPrecision(6));
  function toSI(text: string | number, shown: string, exact: number | undefined, q: Quantity): number {
    if (String(text) === shown && exact != null) return exact;
    const n = parseFloat(String(text));
    return Number.isFinite(n) ? fromDisplay(n, q, uiStore.unitSystem) : NaN;
  }

  $effect(() => {
    if (mat) {
      localName = mat.name;
      localE = shownE = show(mat.e, 'stress');
      localNu = String(mat.nu);
      localRho = shownRho = show(mat.rho, 'density');
      localFy = shownFy = mat.fy != null ? show(mat.fy, 'stress') : '';
      setTimeout(() => inputName?.select(), 0);
    }
  });

  function confirm() {
    if (!mat || matId === null) return;
    const e = toSI(localE, shownE, mat.e, 'stress');
    const nu = parseFloat(localNu);
    const rho = toSI(localRho, shownRho, mat.rho, 'density');
    if (isNaN(e) || isNaN(nu) || isNaN(rho)) return;
    const fy = toSI(localFy, shownFy, mat.fy, 'stress');
    modelStore.updateMaterial(matId, { name: localName, e, nu, rho, fy: isNaN(fy) ? undefined : fy });
    close();
  }

  function close() {
    uiStore.editingMaterialId = null;
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      confirm();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
    e.stopPropagation();
  }
</script>

{#if mat}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="backdrop" onclick={close}></div>
  <div class="editor">
    <div class="title">{t('matEdit.title').replace('{id}', String(matId))}</div>
    <div class="field">
      <span>{t('matEdit.name')}</span>
      <input
        bind:this={inputName}
        type="text"
        bind:value={localName}
        onkeydown={handleKeydown}
      />
    </div>
    <div class="field">
      <span>E ({unitQ('stress')}):</span>
      <input
        type="number"
        step="1000"
        bind:value={localE}
        onkeydown={handleKeydown}
      />
    </div>
    <div class="field">
      <span>ν:</span>
      <input
        type="number"
        step="0.01"
        bind:value={localNu}
        onkeydown={handleKeydown}
      />
    </div>
    <div class="field">
      <span>ρ ({unitQ('density')}):</span>
      <input
        type="number"
        step="0.1"
        bind:value={localRho}
        onkeydown={handleKeydown}
      />
    </div>
    <div class="field">
      <span>fy ({unitQ('stress')}):</span>
      <input
        type="number"
        step="10"
        bind:value={localFy}
        onkeydown={handleKeydown}
        placeholder={t('matEdit.optional')}
      />
    </div>
    <div class="buttons">
      <button class="btn-ok" onclick={confirm}>OK</button>
      <button class="btn-cancel" onclick={close}>{t('matEdit.cancel')}</button>
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 99;
    background: rgba(0, 0, 0, 0.3);
  }

  .editor {
    position: fixed;
    z-index: 100;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: 6px;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
    min-width: 240px;
  }

  .title {
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--st-value);
    margin-bottom: 0.25rem;
  }

  .field {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.8rem;
    color: var(--st-text-2);
  }

  .field span {
    min-width: 80px;
  }

  .field input {
    flex: 1;
    padding: 0.3rem 0.4rem;
    background: var(--st-surface-3);
    border: 1px solid var(--st-hair-strong);
    border-radius: 4px;
    color: var(--st-text);
    font-size: 0.8rem;
  }

  .buttons {
    display: flex;
    gap: 0.5rem;
    justify-content: flex-end;
    margin-top: 0.25rem;
  }

  .btn-ok, .btn-cancel {
    padding: 0.25rem 0.6rem;
    border: none;
    border-radius: 4px;
    font-size: 0.75rem;
    cursor: pointer;
  }

  .btn-ok {
    background: var(--st-accent-fill);
    color: var(--st-text-on-accent);
  }
  .btn-ok:hover { background: var(--st-accent-fill-hover); }

  .btn-cancel {
    background: var(--st-surface-3);
    color: var(--st-text-2);
  }
  .btn-cancel:hover { background: color-mix(in srgb, var(--st-text) 10%, var(--st-surface-3)); }
</style>
