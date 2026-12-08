<script lang="ts">
  /**
   * The PRO section selector: two divisions, one modal, one contract.
   *
   * ── Why this is not `SectionChanger` remounted ─────────────────────
   *
   * Basic's picker has three divisions — catalogue, shape builder, and an **amorphous**
   * section that is an area and an inertia with no geometry at all. PRO has two, and the
   * missing one is deliberate: a section with no structure cannot be classified, cannot be
   * drawn, cannot be composed and cannot be checked against a clause, so offering it here
   * would be offering a section the rest of PRO has nothing to say about. A test asserts the
   * third division never appears.
   *
   * ── Why it is not `ProfileSelectorPanel` either ────────────────────
   *
   * It CONTAINS it. That panel already does search, family/body/design-code/depth filters,
   * grouping, pinned comparison and full keyboard navigation, and its own header says the
   * `ProfileSource` seam exists "so the general PRO section picker can hand it a different
   * catalogue". This is that picker. Rewriting the browsing would have produced a second
   * catalogue surface that could disagree with the generator's.
   *
   * What this shell adds is what a popover anchored to a row could not have: a centred dialog,
   * a focus trap, focus restored to whatever opened it, a large preview, the composition and
   * rotation controls, and the data sheet.
   *
   * ── Composition and rotation are the same fact everywhere ──────────
   *
   * The result is a `ProfileSpec` — profile, arrangement, gap, rotation — which is exactly
   * what the generator's per-role picker produces and exactly what `Section.composition` plus
   * `Section.rotation` store. One vocabulary, so a back-to-back angle chosen here and one
   * chosen inside a generator are the same object rather than two representations that agree
   * until someone edits one.
   */
  import { untrack } from 'svelte';
  import { t } from '../../../lib/i18n';
  import { parseNumericInput } from '../../../lib/utils/numeric-input';
  import ProfileSelectorPanel from '../generators/ProfileSelectorPanel.svelte';
  import SectionFigure from '../generators/SectionFigure.svelte';
  import SectionDataSheet from './SectionDataSheet.svelte';
  import BuiltSectionPanel from './BuiltSectionPanel.svelte';
  import DrawnSectionEditor from './DrawnSectionEditor.svelte';
  import ProfileTableBrowser from './ProfileTableBrowser.svelte';
  import ProfileDimensioned from './ProfileDimensioned.svelte';
  import type { DrawnSection } from '../../../lib/section/drawn';
  import BattenPanel from './BattenPanel.svelte';
  import { steelProfileSource, type ProfileSource } from '../../../lib/profiles/catalogue';
  import { sectionDataSheet } from '../../../lib/section/data-sheet';
  import { battenPlan } from '../../../lib/section/battens';
  import { drawnUnchanged, type SectionChoice } from '../../../lib/section/section-choice';
  import {
    BUILT_UP_ARRANGEMENTS, isCompound,
    type ProfileSpec, type BuiltUpArrangement,
  } from '../../../lib/section/profile-spec';
  import { availableArrangements, resolveProfile, canCompose } from '../../../lib/engine/generators/profile-resolve';
  import { isClosedArrangement } from '../../../lib/engine/generators/built-up-section';

  interface Props {
    open: boolean;
    /** The spec being edited. The modal never mutates it; it emits a new one. */
    spec: ProfileSpec;
    /**
     * The chosen section.
     *
     * A `SectionChoice`, not a `ProfileSpec`, because the two divisions produce genuinely
     * different things: a catalogue pick has a designation and no parameters, a built section
     * has parameters and no designation. Collapsing them would put the make-up of a section
     * back into a string, which is the defect `Section.composition` was added to close.
     */
    onApply: (choice: SectionChoice) => void;
    onClose: () => void;
    source?: ProfileSource;
    /** Accessible name, e.g. the member role or the section being replaced. */
    label?: string;
    /** A drawn section to reopen: the modal starts in the drawing. */
    drawn?: { name: string; drawn: DrawnSection } | null;
    /** A template section to reopen: the modal starts in the template, with its numbers. */
    built?: { shapeType: string; params: Record<string, number> } | null;
    /**
     * Catalogue picks only. A generator role places copies of a catalogue profile, so a section
     * built or drawn here would have nowhere to go; the division is not offered rather than
     * accepted and dropped.
     */
    catalogueOnly?: boolean;
    /**
     * Catalogue picks and templates, no drawing: a generator member of variable section takes a
     * welded I typed into a template, and its two ends must blend, which a free drawing need not.
     */
    noDrawing?: boolean;
  }
  const { open, spec, onApply, onClose, source = steelProfileSource, label = '', drawn = null, built = null, catalogueOnly = false, noDrawing = false }: Props = $props();

  /** Exactly two. The type is the guarantee, not a convention. */
  type Division = 'standard' | 'build';
  let division = $state<Division>('standard');
  /**
   * The build division builds in one of two ways: typed into a template, or drawn from parts.
   * A way of building, not a third division: both produce a section with an outline.
   */
  let buildMode = $state<'template' | 'draw'>('template');
  /** The catalogue as the searchable list, or as a table of every column. */
  let browseMode = $state<'list' | 'table'>('list');
  let dimsOpen = $state(false);
  $effect.pre(() => {
    if (open && drawn) untrack(() => { division = 'build'; buildMode = 'draw'; });
    else if (open && built) untrack(() => { division = 'build'; buildMode = 'template'; });
  });

  /** Working copy. Applying is an explicit act, so Escape can leave the model untouched. */
  let draft = $state<ProfileSpec>({ ...spec });
  /** Why the last gap entry was refused, or null. Cleared as soon as the field parses. */
  let gapProblem = $state<string | null>(null);

  let dialogEl: HTMLDivElement | undefined = $state();
  let overlayEl: HTMLDivElement | undefined = $state();
  /**
   * Whatever had focus when the modal opened.
   *
   * Restored on close, because a dialog that drops focus to `<body>` leaves a keyboard user
   * at the top of the document with no way back to the control they were on. Basic's pickers
   * do exactly that today; this is the half of "coherent with Basic" that had to be built
   * rather than inherited.
   */
  let returnFocus: HTMLElement | null = null;

  /**
   * Focus, on the OPEN and CLOSE transitions only.
   *
   * Two things had to be fixed here and both were measured rather than reasoned about.
   *
   * **It must not re-run while open.** The first version read `spec` as well, so every applied
   * change re-ran it — and re-running re-captured `returnFocus` from `document.activeElement`,
   * which by then was a control INSIDE the dialog. Closing then restored focus to a node that
   * was being removed, and the browser reset focus to `<body>`. Reading only `open`, with an
   * explicit `wasOpen` latch, is what keeps the capture to the moment the trigger still has it.
   *
   * **It must not restore synchronously.** The teardown is still in progress when the
   * transition fires; focusing the trigger there is undone by the removal that follows. One
   * frame later it sticks.
   */
  /**
   * Focus, captured BEFORE the DOM updates and restored one frame after it.
   *
   * Both halves were wrong at first and both were measured rather than reasoned about.
   *
   * **`$effect.pre`, not `$effect`.** Child effects run before parent effects in Svelte 5, and
   * the dialog's body — `ProfileSelectorPanel` — focuses its own search box on mount. So by the
   * time a plain `$effect` in this component ran, `document.activeElement` was already
   * `profile-search`, INSIDE the dialog. Closing then restored focus to a node being removed and
   * the browser reset it to `<body>`. The instrumented probe read exactly that:
   * `{captured: "profile-search", afterRaf: "BODY"}`. `$effect.pre` runs before the update, so
   * the trigger still holds focus when we look.
   *
   * **One frame later, not synchronously.** The teardown is still in progress when the close
   * transition fires; focusing the trigger there is undone by the removal that follows.
   *
   * The `wasOpen` latch keeps both to the transitions. Without it the capture re-runs while the
   * dialog is open and lands back inside it.
   */
  let wasOpen = false;
  $effect.pre(() => {
    const isOpen = open;
    if (isOpen && !wasOpen) {
      wasOpen = true;
      returnFocus = document.activeElement as HTMLElement | null;
      draft = { ...untrack(() => spec) };
      // A microtask, so the dialog is in the DOM before focus moves into it.
      queueMicrotask(() => {
        /*
         * The search box wins when there is one.
         *
         * `data-autofocus` sits on the division tab, and focusing it stole focus from the
         * catalogue's own search input — which `ProfileSelectorPanel` focuses on mount for the
         * reason its comment gives: the first thing anyone does is type. The panel's effect runs
         * on mount and this microtask runs after it, so the tab won every time.
         *
         * The cost was not only the missing caret. With focus on a tab, ArrowDown walked the tab
         * list instead of the profile list, so the whole keyboard path through the catalogue —
         * type, arrow, Enter — stopped working from the generator rows. Found by auditing the
         * built product, not by a failing unit test: five specs in `profile-selector.spec.ts`
         * had been failing against the new dialog.
         *
         * The tab remains the fallback, which is what the build division needs: it has no search.
         */
        const search = dialogEl?.querySelector<HTMLElement>('[data-testid="profile-search"]');
        (search ?? dialogEl?.querySelector<HTMLElement>('[data-autofocus]'))?.focus();
      });
    } else if (!isOpen && wasOpen) {
      wasOpen = false;
      // Closed by the parent as much as by the dialog's own buttons: a "discard?" left pending
      // would greet the next opening, and the build division would reopen as it was left.
      confirmClose = false;
      buildMounted = false;
      templateDraft = null;
      drawDraft = null;
      const el = returnFocus;
      requestAnimationFrame(() => el?.focus?.());
    }
  });

  const resolved = $derived(resolveProfile(draft.profileName));
  const arrangements = $derived(
    resolved ? availableArrangements(resolved) : (['single'] as readonly BuiltUpArrangement[]),
  );
  /**
   * Arrangements the catalogue refuses for this profile, counted rather than silently dropped.
   *
   * A compound arrangement needs the single profile's centroid, and a properties-only family
   * has none — so the list shortens and the modal says why instead of the option quietly
   * vanishing.
   */
  const refused = $derived(resolved ? BUILT_UP_ARRANGEMENTS.length - arrangements.length : 0);

  const entry = $derived(source.byId(draft.profileName) ?? null);
  /*
   * The centroid comes from the geometry the modal has already resolved.
   *
   * `sectionDataSheet` states a centroid only when it is given one, and this call passed nothing
   * — so every profile, including doubly symmetric ones, rendered «No canonical geometry
   * resolved». That sentence was false wherever `resolved.basis` is `canonicalGeometry`: the app
   * had the geometry, two lines up, and simply was not handing it over.
   */
  const sheet = $derived(entry
    ? sectionDataSheet({
      entry,
      canonical: resolved?.centroid
        ? { yc: resolved.centroid.yM, zc: resolved.centroid.zM }
        : null,
    })
    : null);
  let sheetOpen = $state(false);

  /**
   * What holds the assembly together, per §E.6.
   *
   * Only for a compound arrangement, because a single profile is not a `barra armada` and the
   * clause has nothing to say about it. Note what is NOT passed: a member length. A section is
   * a cross-section and sits on members of any length, so the batten spacing comes back null
   * with the rule named rather than as `L/3` against an assumed length.
   */
  const battens = $derived(battenPlan({ arrangement: draft.arrangement, gapMm: draft.gapMm }));
  let battensOpen = $state(false);

  /**
   * The build division's draft, or null while its form cannot produce a section.
   *
   * Null is what disables Apply. Writing a NaN area onto the model because a thickness box was
   * momentarily empty is the failure this prevents, and it is not hypothetical — a half-typed
   * number input reads as `null`, not as the last good value.
   */
  /*
   * Each build mode keeps its own draft, and both editors stay mounted while the dialog is open:
   * switching Template ↔ Draw used to unmount the drawing and start it again from the starter.
   */
  let templateDraft = $state<SectionChoice | null>(null);
  let drawDraft = $state<SectionChoice | null>(null);
  const builtDraft = $derived(buildMode === 'template' ? templateDraft : drawDraft);
  /*
   * The build editors are mounted the first time the division is shown and then stay, hidden
   * while the catalogue is: they used to sit in the `{:else}` of the division switch, so a look
   * at the catalogue unmounted them and a drawing in progress was gone on the way back, without
   * a prompt. Not mounted before that, so a catalogue pick does not pay for a drawing's analysis.
   */
  let buildMounted = $state(false);
  $effect.pre(() => { if (open && division === 'build') untrack(() => { buildMounted = true; }); });
  /** Closing with something built and not applied asks first; a template or a drawing reopened and left as it was does not. */
  let confirmClose = $state(false);
  const sameParams = (a: Record<string, number>, b: Record<string, number>) =>
    Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k] === v);
  const untouched = $derived(buildMode === 'template'
    ? !!built && builtDraft?.kind === 'built' && builtDraft.shapeType === built.shapeType && sameParams(builtDraft.params, built.params)
    : drawnUnchanged(drawDraft, drawn));
  function requestClose() {
    if (division === 'build' && builtDraft && !untouched && !confirmClose) { confirmClose = true; return; }
    confirmClose = false;
    onClose();
  }

  /**
   * Whether Apply can do anything.
   *
   * For the catalogue division this asks whether the profile RESOLVES, not merely whether a
   * name is present. `toSectionFields` returns null for a name the catalogue does not know —
   * a section with no area would be reported by the canonical resolver as having no known
   * geometry — and a button that silently does nothing is worse than one that is disabled.
   */
  const canApply = $derived(division === 'standard' ? resolved !== null : builtDraft !== null);

  function pick(id: string) {
    const r = resolveProfile(id);
    // A profile change can invalidate the arrangement — an I-beam to a properties-only channel
    // takes the compound options away. Fall back rather than hold a spec nothing can build.
    const keep = r && canCompose(r, draft.arrangement) === null;
    draft = { ...draft, profileName: id, arrangement: keep ? draft.arrangement : 'single' };
  }

  function apply() {
    const choice: SectionChoice | null =
      division === 'standard' ? { kind: 'standard', spec: draft } : builtDraft;
    if (!choice) return;
    onApply(choice);
    confirmClose = false;
    onClose();
  }

  /**
   * The focus trap.
   *
   * Tab cycles inside the dialog, Escape closes. Without the wrap, tabbing off the last
   * control lands on the browser chrome and the modal is still covering the page — which is
   * the failure mode a11y checkers describe and users experience as the page freezing.
   */
  const outside = (e: Event) => open && !(e.target instanceof Node && overlayEl?.contains(e.target));
  function outsideKey(e: KeyboardEvent) {
    if (!outside(e)) return;
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); requestClose(); }
  }
  function outsideClip(e: ClipboardEvent) { if (outside(e)) e.stopPropagation(); }

  function keydown(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); requestClose(); return; }
    // Nothing typed in the dialog reaches the model behind it: Delete, Ctrl+Z, Ctrl+C/V went to
    // the app's own shortcuts and deleted or undid the model's selection.
    e.stopPropagation();
    if (e.key !== 'Tab' || !dialogEl) return;
    const focusable = [...dialogEl.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )].filter((el) => el.offsetParent !== null);
    if (focusable.length === 0) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
</script>

<!--
  Keys pressed with the focus outside the dialog: a click on the drawing's canvas, which takes no
  focus, leaves it on the page body, and from there a key or a paste went past the dialog's own
  handlers straight to the app's shortcuts. Caught on the way down instead, before any of them.
-->
<svelte:window onkeydowncapture={outsideKey} onpastecapture={outsideClip} oncopycapture={outsideClip} oncutcapture={outsideClip} />

{#if open}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div class="overlay" role="presentation" bind:this={overlayEl} onkeydown={keydown} onpaste={(e) => e.stopPropagation()} oncopy={(e) => e.stopPropagation()} oncut={(e) => e.stopPropagation()}>
    <!-- The backdrop is a button so it has a name and is reachable, rather than a div that
         only a mouse can use. -->
    <button class="backdrop" type="button" aria-label={t('section.modal.close')} onclick={requestClose}></button>
    <div
      class="modal"
      bind:this={dialogEl}
      role="dialog"
      aria-modal="true"
      aria-label={label || t('section.modal.title')}
      data-testid="pro-section-modal"
    >
      <header>
        <h2>{t('section.modal.title')}</h2>
        <button type="button" class="close" onclick={requestClose} aria-label={t('section.modal.close')}>✕</button>
      </header>

      <!-- Exactly two divisions. -->
      <div class="divisions" role="tablist" aria-label={t('section.modal.divisions')}>
        <button
          type="button" role="tab" data-autofocus
          aria-selected={division === 'standard'}
          class:active={division === 'standard'}
          data-testid="section-division-standard"
          onclick={() => (division = 'standard')}
        >{t('section.modal.standard')}</button>
        {#if !catalogueOnly}
        <button
          type="button" role="tab"
          aria-selected={division === 'build'}
          class:active={division === 'build'}
          data-testid="section-division-build"
          onclick={() => (division = 'build')}
        >{t('section.modal.build')}</button>
        {/if}
      </div>

      <div class="body">
        <div class="browse">
          {#if division === 'standard'}
            <div class="build-modes" role="radiogroup" aria-label={t('profileTable.view')}>
              <button type="button" role="radio" aria-checked={browseMode === 'list'} class:active={browseMode === 'list'}
                data-testid="browse-mode-list" onclick={() => (browseMode = 'list')}>{t('profileTable.list')}</button>
              <button type="button" role="radio" aria-checked={browseMode === 'table'} class:active={browseMode === 'table'}
                data-testid="browse-mode-table" onclick={() => (browseMode = 'table')}>{t('profileTable.table')}</button>
            </div>
          {/if}
          {#if division === 'standard' && browseMode === 'table'}
            <ProfileTableBrowser {source} selected={draft.profileName} onPick={pick} />
          {:else if division === 'standard'}
            <ProfileSelectorPanel
              selected={draft.profileName}
              label={t('section.modal.standard')}
              {source}
              onPick={pick}
              onClose={() => {}}
            />
          {/if}
          {#if buildMounted && !catalogueOnly}
            <div hidden={division !== 'build'}>
              {#if !noDrawing}
              <div class="build-modes" role="radiogroup" aria-label={t('drawn.buildMode')}>
                <button type="button" role="radio" aria-checked={buildMode === 'template'} class:active={buildMode === 'template'}
                  data-testid="build-mode-template" onclick={() => { buildMode = 'template'; }}>{t('drawn.modeTemplate')}</button>
                <button type="button" role="radio" aria-checked={buildMode === 'draw'} class:active={buildMode === 'draw'}
                  data-testid="build-mode-draw" onclick={() => { buildMode = 'draw'; }}>{t('drawn.modeDraw')}</button>
              </div>
              {/if}
              <div hidden={buildMode !== 'template'}><BuiltSectionPanel initial={built} onDraft={(c) => (templateDraft = c)} /></div>
              {#if !noDrawing}<div hidden={buildMode !== 'draw'}><DrawnSectionEditor initial={drawn} onDraft={(c) => (drawDraft = c)} /></div>{/if}
            </div>
          {/if}
        </div>

        {#if division === 'standard'}
        <aside class="side">
          <!-- The large preview the brief asks for: the composition as it will be built,
               not a thumbnail of one part. -->
          <div class="preview" data-testid="section-preview">
            <SectionFigure
              profileName={draft.profileName}
              arrangement={draft.arrangement}
              gapMm={draft.gapMm}
              tiltDeg={draft.tiltDeg ?? 0}
              rotationDeg={draft.rotationDeg}
              colour={'var(--st-value)'}
              sizePx={140}
            />
          </div>

          <!--
            Composition and rotation belong to the catalogue division only.
            An arrangement places COPIES OF A CATALOGUE PROFILE, and a built section has no
            catalogue part to place — `ARRANGEMENTS` works off a resolved profile's extents.
            Offering the control here would be offering something the emitter must refuse.
          -->
          {#if division === 'standard'}
          <div class="controls">
            <label>
              <span>{t('section.modal.arrangement')}</span>
              <select
                bind:value={draft.arrangement}
                data-testid="section-arrangement"
              >
                {#each arrangements as a (a)}
                  <option value={a}>{t(`generator.arrangement.${a}`)}</option>
                {/each}
              </select>
            </label>

            {#if isCompound(draft)}
              <label>
                <span>{t('section.modal.gap')}</span>
                <!--
                  The composed section's gap, read the same way the connections panel reads the
                  batten gap — and for the same reason.

                  `Math.max(0, Number(value) || 0)` did two silent things here. It turned a
                  negative into 0, which is the reinterpretation this branch set out to remove: a
                  gap of −5 describes no arrangement, and answering «the profiles touch» for it is
                  a wrong answer wearing a right one's clothes. And it turned any unparseable
                  entry into 0 as well, so a typo and a deliberate back-to-back pair — §E.6.1's
                  Group I, a real composition — became indistinguishable.
                -->
                <input
                  type="number" min="0" step="1" data-testid="section-gap"
                  value={draft.gapMm}
                  onchange={(e) => {
                    const r = parseNumericInput(e.currentTarget.value, { min: 0, zero: 'valid' });
                    if (r.kind === 'value') { draft = { ...draft, gapMm: r.value }; gapProblem = null; }
                    else if (r.kind === 'empty') { draft = { ...draft, gapMm: 0 }; gapProblem = null; }
                    else {
                      gapProblem = r.reasonKey;
                      // One-way bound, so the refused text stays on screen unless it is replaced.
                      e.currentTarget.value = String(draft.gapMm);
                    }
                  }}
                />
                <span class="unit">mm</span>
              </label>
              {#if gapProblem}
                <p class="note" role="status" data-testid="section-gap-problem">{t(gapProblem)}</p>
              {/if}
              {#if draft.arrangement === 'ridgeBack'}
                <label>
                  <span>{t('section.modal.tilt')}</span>
                  <input
                    type="number" min="0" max="45" step="0.5" data-testid="section-tilt"
                    value={draft.tiltDeg ?? 0}
                    onchange={(e) => {
                      const r = parseNumericInput(e.currentTarget.value, { min: 0, zero: 'valid' });
                      if (r.kind === 'value' && r.value <= 45) draft = { ...draft, tiltDeg: r.value };
                      else if (r.kind === 'empty') draft = { ...draft, tiltDeg: 0 };
                      else e.currentTarget.value = String(draft.tiltDeg ?? 0);
                    }}
                  />
                  <span class="unit">°</span>
                </label>
                <p class="note">{t('section.modal.tiltNote')}</p>
              {/if}
              {#if isClosedArrangement(draft.arrangement)}
                <p class="note" data-testid="section-closed-note">
                  {t('generator.builtUp.torsion.closedCellNotComputed')}
                </p>
              {/if}
            {/if}

            <label>
              <span>{t('section.modal.rotation')}</span>
              <select
                data-testid="section-rotation"
                value={String(draft.rotationDeg)}
                onchange={(e) => {
                  const v = e.currentTarget.value;
                  draft = { ...draft, rotationDeg: v === 'auto' ? 'auto' : Number(v) };
                }}
              >
                <option value="auto">{t('generator.ui.rotationAuto')}</option>
                <option value="0">0°</option>
                <option value="90">90°</option>
                <option value="180">180°</option>
                <option value="270">270°</option>
              </select>
            </label>

            {#if refused > 0}
              <p class="note" data-testid="section-refused">
                {t('generator.problem.centroidUnknown')
                  .replace('{profile}', draft.profileName)
                  .replace('{family}', resolved?.family ?? '')}
              </p>
            {/if}
          </div>
          {/if}

          {#if division === 'standard' && isCompound(draft)}
            <details bind:open={battensOpen} data-testid="section-battens-toggle">
              <summary>{t('battens.title')}</summary>
              <BattenPanel plan={battens} />
            </details>
          {/if}

          {#if division === 'standard'}
            <details bind:open={dimsOpen} data-testid="section-dims-toggle">
              <summary>{t('profileTable.dimensions')}</summary>
              {#if dimsOpen}<ProfileDimensioned name={draft.profileName} />{/if}
            </details>
          {/if}

          {#if sheet && division === 'standard'}
            <details bind:open={sheetOpen} data-testid="section-sheet-toggle">
              <summary>{t('section.sheet.title')}</summary>
              <SectionDataSheet {sheet} />
            </details>
          {/if}
        </aside>
        {/if}
      </div>

      <footer>
        <span class="current" data-testid="section-current">
          {division === 'standard' ? draft.profileName : (builtDraft && builtDraft.kind !== 'standard' ? builtDraft.name : '—')}
        </span>
        {#if confirmClose}
          <span class="confirm" role="alert" data-testid="section-confirm-close">{t('section.modal.discardAsk')}
            <button type="button" class="ghost" onclick={requestClose} data-testid="section-discard">{t('section.modal.discard')}</button>
            <button type="button" class="ghost" onclick={() => (confirmClose = false)}>{t('section.modal.keepEditing')}</button></span>
        {/if}
        <button type="button" class="ghost" onclick={requestClose}>{t('section.modal.cancel')}</button>
        <button type="button" class="primary" onclick={apply} disabled={!canApply} data-testid="section-apply">
          {t('section.modal.apply')}
        </button>
      </footer>
    </div>
  </div>
{/if}

<style>
  .overlay {
    position: fixed; inset: 0; z-index: 1000;
    display: flex; align-items: center; justify-content: center;
  }
  .backdrop {
    position: absolute; inset: 0; border: none; padding: 0;
    background: rgba(0, 0, 0, 0.55); cursor: pointer;
  }
  .modal {
    position: relative;
    display: flex; flex-direction: column;
    width: min(980px, 94vw);
    /* 1024×700 is one of the two audited sizes: the modal must not exceed it. */
    max-height: min(640px, 92vh);
    background: var(--st-surface); color: var(--st-text);
    border: 1px solid var(--st-hair); border-radius: 6px;
    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.45);
  }
  header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 10px 14px 6px;
  }
  h2 { margin: 0; font-size: 0.9rem; color: var(--st-text); }
  .close { background: none; border: none; color: var(--st-text-3); cursor: pointer; font-size: 1rem; }
  .close:hover { color: var(--st-text); }

  .divisions { display: flex; gap: 4px; padding: 0 14px 8px; }
  .divisions button {
    padding: 5px 12px; font-size: 0.74rem; cursor: pointer;
    background: transparent; color: var(--st-text-2);
    border: 1px solid var(--st-hair); border-radius: 4px;
  }
  .divisions button.active {
    background: var(--st-interactive); border-color: var(--st-interactive); color: var(--st-bg);
  }

  .body { display: flex; gap: 12px; padding: 0 14px; flex: 1; min-height: 0; }
  .build-modes { display: flex; gap: 4px; margin-bottom: 6px; }
  .build-modes button {
    padding: 3px 10px; font-size: 0.7rem; cursor: pointer; background: transparent;
    color: var(--st-text-2); border: 1px solid var(--st-hair); border-radius: 4px;
  }
  .build-modes button.active { border-color: var(--st-interactive); color: var(--st-text); }
  .browse { flex: 1; min-width: 0; overflow: auto; }
  .side {
    width: 260px; flex-shrink: 0; overflow-y: auto;
    display: flex; flex-direction: column; gap: 10px;
  }
  .preview {
    display: flex; align-items: center; justify-content: center;
    padding: 8px; border: 1px solid var(--st-hair); border-radius: 4px;
    background: var(--st-bg);
  }
  .controls { display: flex; flex-direction: column; gap: 6px; }
  label { display: flex; align-items: center; gap: 6px; font-size: 0.72rem; color: var(--st-text-2); }
  label > span:first-child { min-width: 5.5rem; }
  select, input {
    background: var(--st-bg); color: var(--st-text);
    border: 1px solid var(--st-surface-3); border-radius: 3px;
    padding: 3px 5px; font-size: 0.72rem;
  }
  input { width: 5rem; text-align: right; }
  .unit { color: var(--st-text-3); }
  .note { margin: 0; font-size: 0.68rem; color: var(--st-warn); line-height: 1.35; }
  details summary { cursor: pointer; font-size: 0.72rem; color: var(--st-text-2); padding: 4px 0; }

  footer {
    display: flex; align-items: center; gap: 8px;
    padding: 10px 14px; border-top: 1px solid var(--st-hair);
  }
  .current { flex: 1; font-family: var(--st-mono, monospace); font-size: 0.74rem; color: var(--st-text); }
  footer button { padding: 5px 14px; font-size: 0.74rem; border-radius: 4px; cursor: pointer; }
  .confirm { display: inline-flex; align-items: center; gap: 6px; font-size: 0.7rem; color: var(--st-text); }
  .ghost { background: transparent; color: var(--st-text-2); border: 1px solid var(--st-hair); }
  .primary { background: var(--st-interactive); color: var(--st-bg); border: 1px solid var(--st-interactive); }

  /* One focus ring for every control in this dialog. */
  button:focus-visible, input:focus-visible, select:focus-visible, summary:focus-visible {
    outline: 2px solid var(--st-value); outline-offset: 1px;
  }
</style>
