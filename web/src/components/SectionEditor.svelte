<script lang="ts">
  import { modelStore, uiStore } from '../lib/store';
  import { t } from '../lib/i18n';
  import ProfileSelector from './ProfileSelector.svelte';
  import type { SteelProfile } from '../lib/data/steel-profiles';
  import { profileToSectionFull } from '../lib/data/steel-profiles';
  import { unitQ } from '../lib/store/display-units.svelte';
  import { toDisplay, fromDisplay, type Quantity } from '../lib/utils/units';

  let inputName = $state<HTMLInputElement | null>(null);
  let showProfileSelector = $state(false);

  const secId = $derived(uiStore.editingSectionId);
  const sec = $derived(secId !== null ? modelStore.sections.get(secId) ?? null : null);

  let localName = $state('');
  let localA = $state('');
  let localIz = $state('');
  let localB = $state('');
  let localH = $state('');
  let localRotation = $state('0');
  // Extended profile properties (set when selecting from catalog)
  let pendingShape = $state<string | undefined>(undefined);
  let pendingTw = $state<number | undefined>(undefined);
  let pendingTf = $state<number | undefined>(undefined);
  let pendingT = $state<number | undefined>(undefined);

  /*
   * Typed in the section units of the chosen system, as the sections table
   * shows them (cm², cm⁴ and cm in SI and MKS; in², in⁴ and in in Imperial):
   * the model keeps m², m⁴ and m, and asking for 0.000083 m⁴ here while the
   * table next to it said 8333 cm⁴ made the same section read as two. The
   * three units agree with each other, so b·h stays an area in the unit shown.
   */
  type Field = 'a' | 'iz' | 'b' | 'h';
  const QTY: Record<Field, Quantity> = { a: 'sectionArea', iz: 'sectionInertia', b: 'sectionDim', h: 'sectionDim' };
  /*
   * What each field showed and the exact model value behind it: a field left
   * as shown keeps that value, so renaming a section does not round its A or
   * Iz to the six figures the field displays.
   */
  let exact: Partial<Record<Field, { shown: string; value: number }>> = {};
  function show(f: Field, value: number | undefined): string {
    if (value == null) { delete exact[f]; return ''; }
    const shown = String(+toDisplay(value, QTY[f], uiStore.unitSystem).toPrecision(6));
    exact[f] = { shown, value };
    return shown;
  }
  /** The model value of a field: the exact one if untouched, else what was typed. */
  function valueOf(f: Field, text: string | number): number {
    const e = exact[f];
    return e && e.shown === String(text) ? e.value : fromDisplay(parseFloat(String(text)), QTY[f], uiStore.unitSystem);
  }

  $effect(() => {
    if (sec) {
      localName = sec.name;
      localA = show('a', sec.a);
      localIz = show('iz', sec.iz);
      localB = show('b', sec.b ?? undefined);
      localH = show('h', sec.h ?? undefined);
      localRotation = String(sec.rotation ?? 0);
      pendingShape = sec.shape;
      pendingTw = sec.tw;
      pendingTf = sec.tf;
      pendingT = sec.t;
      setTimeout(() => inputName?.select(), 0);
    }
  });

  let autoCalc = $derived(() => {
    const b = parseFloat(localB);
    const h = parseFloat(localH);
    if (!isNaN(b) && !isNaN(h) && b > 0 && h > 0) {
      return { a: b * h, iz: (b * h * h * h) / 12 };
    }
    return null;
  });

  function recalcFromBH() {
    const calc = autoCalc();
    if (calc) {
      localA = String(+calc.a.toPrecision(6));
      localIz = String(+calc.iz.toPrecision(6));
    }
  }

  function confirm() {
    if (!sec || secId === null) return;
    const a = parseFloat(localA);
    const iz = parseFloat(localIz);
    if (isNaN(a) || isNaN(iz)) return;
    const updates: Record<string, any> = { name: localName, a: valueOf('a', localA), iz: valueOf('iz', localIz) };
    const b = parseFloat(localB);
    const h = parseFloat(localH);
    if (!isNaN(b)) updates.b = valueOf('b', localB);
    if (!isNaN(h)) updates.h = valueOf('h', localH);
    if (pendingShape) updates.shape = pendingShape;
    if (pendingTw != null) updates.tw = pendingTw;
    if (pendingTf != null) updates.tf = pendingTf;
    if (pendingT != null) updates.t = pendingT;
    const rot = parseFloat(localRotation);
    if (!isNaN(rot) && rot !== 0) updates.rotation = rot;
    else updates.rotation = undefined;
    modelStore.updateSection(secId, updates);
    close();
  }

  function close() {
    uiStore.editingSectionId = null;
    showProfileSelector = false;
  }

  function handleProfileSelect(profile: SteelProfile, _section: { a: number; iz: number; b: number; h: number }) {
    const full = profileToSectionFull(profile);
    localName = profile.name;
    localA = show('a', full.a);
    localIz = show('iz', full.iz);
    localB = show('b', full.b);
    localH = show('h', full.h);
    // Store extended section properties when confirming
    pendingShape = full.shape;
    pendingTw = full.tw;
    pendingTf = full.tf;
    pendingT = full.t;
    showProfileSelector = false;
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

{#if sec}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="backdrop" onclick={close}></div>
  <div class="editor">
    <div class="title">{t('secEdit.title').replace('{id}', String(secId))}</div>
    <button class="btn-profile" onclick={() => showProfileSelector = true}>
      {t('secEdit.chooseProfile')}
    </button>
    <div class="field">
      <span>{t('secEdit.name')}</span>
      <input
        bind:this={inputName}
        type="text"
        bind:value={localName}
        onkeydown={handleKeydown}
      />
    </div>
    <div class="field">
      <span>A ({unitQ('sectionArea')}):</span>
      <input
        type="number"
        step="any"
        bind:value={localA}
        onkeydown={handleKeydown}
      />
    </div>
    <div class="field">
      <span>Iz ({unitQ('sectionInertia')}):</span>
      <input
        type="number"
        step="any"
        bind:value={localIz}
        onkeydown={handleKeydown}
      />
    </div>
    <div class="separator">{t('secEdit.rectangular')}</div>
    <div class="field">
      <span>b ({unitQ('sectionDim')}):</span>
      <input
        type="number"
        step="0.1"
        bind:value={localB}
        onkeydown={handleKeydown}
        oninput={recalcFromBH}
      />
    </div>
    <div class="field">
      <span>h ({unitQ('sectionDim')}):</span>
      <input
        type="number"
        step="0.1"
        bind:value={localH}
        onkeydown={handleKeydown}
        oninput={recalcFromBH}
      />
    </div>
    <div class="separator">{t('secEdit.profileRotation')}</div>
    <div class="field">
      <span>{t('secEdit.rotation')}</span>
      <input
        type="number"
        step="1"
        min="0"
        max="359"
        bind:value={localRotation}
        onkeydown={handleKeydown}
      />
    </div>
    <div class="buttons">
      <button class="btn-ok" onclick={confirm}>OK</button>
      <button class="btn-cancel" onclick={close}>{t('secEdit.cancel')}</button>
    </div>
  </div>

  <ProfileSelector
    open={showProfileSelector}
    onselect={handleProfileSelect}
    onclose={() => showProfileSelector = false}
  />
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

  .separator {
    font-size: 0.7rem;
    color: var(--st-value);
    text-transform: uppercase;
    letter-spacing: 0.05em;
    border-top: 1px solid var(--st-hair-strong);
    padding-top: 0.4rem;
    margin-top: 0.1rem;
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

  .btn-profile {
    width: 100%;
    padding: 0.35rem;
    background: var(--st-surface-3);
    border: 1px dashed var(--st-hair-strong);
    border-radius: 4px;
    color: var(--st-value);
    font-size: 0.8rem;
    cursor: pointer;
    transition: all 0.15s;
  }

  .btn-profile:hover {
    background: #1a4a7a;
    border-style: solid;
  }
</style>
