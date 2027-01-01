<script lang="ts">
  import { fmtAt, unitQ } from '../../../lib/store/display-units.svelte';
  /**
   * One role's profile: catalogue pick, arrangement, gap and rotation.
   *
   * Basic on purpose. The arrangement list is filtered by what the chosen profile can
   * actually be built into — `availableArrangements` refuses the compound ones for a profile
   * whose centroid is unknown — so the control cannot offer something the emitter would
   * then reject. The gap only appears for a compound arrangement, because it means nothing
   * for a single profile.
   */
  import { t } from '../../../lib/i18n';
  import ProSectionModal from '../section/ProSectionModal.svelte';
  import { availableArrangements, resolveProfile } from '../../../lib/engine/generators/profile-resolve';
  import { ARRANGEMENTS, isClosedArrangement } from '../../../lib/engine/generators/built-up-section';
  import { ROLE_COLOUR } from '../../../lib/engine/generators/preview-projection';
  import type { ProfileSpec } from '../../../lib/engine/generators/emit';
  import type { MemberRole } from '../../../lib/engine/generators/member-roles';
  import SectionFigure from './SectionFigure.svelte';
  import { builtSectionFields, builtSpec } from '../../../lib/engine/generators/variable-pair';

  interface Props {
    role: MemberRole;
    spec: ProfileSpec;
    onChange: (next: ProfileSpec) => void;
    /** The row's name, when it is not the role's: one end of a member of variable section. */
    label?: string;
    /** Distinguishes two rows of one role. Defaults to the role. */
    key?: string;
    /** Templates too (a welded I), beside the catalogue: the ends of a member of variable section. */
    allowBuilt?: boolean;
  }
  const { role, spec, onChange, label, key = role, allowBuilt = false }: Props = $props();
  const name = $derived(label ?? t(`generator.role.${role}`));
  const builtArea = $derived(spec.built ? builtSectionFields(spec)?.a : undefined);

  /** The popover is per-row: two roles open at once would be two dialogs over one panel. */
  let open = $state(false);

  const resolved = $derived(resolveProfile(spec.profileName));
  const arrangements = $derived(resolved ? availableArrangements(resolved) : (['single'] as const));
  const refusalCount = $derived(
    resolved ? Object.keys(ARRANGEMENTS).length - arrangements.length : 0,
  );
  const compound = $derived(spec.arrangement !== 'single');

</script>

<div class="row" data-testid={`gen-profile-${key}`}>
  <!-- The figure first, because it is what the row is about. -->
  <SectionFigure
    profileName={spec.profileName}
    arrangement={spec.arrangement}
    gapMm={spec.gapMm}
    rotationDeg={spec.rotationDeg}
    colour={ROLE_COLOUR[role]}
    built={spec.built}
  />
  <label class="lbl" for={`prof-${key}`}>{name}</label>

  <!--
    A trigger, not a list.

    The `<select>` this replaces held 100+ options across 15 groups, and finding `HEA 200` in
    it meant opening it and scrolling. The button shows the current choice — which is the fact
    a user reads ninety per cent of the time — and the panel behind it is where searching and
    filtering happen.
  -->
  <div class="pick">
    <!--
      `stopPropagation` is load-bearing, not hygiene.

      This component's state flushes in a microtask, and the browser runs a microtask
      checkpoint after EACH listener of a real (trusted) click — so the panel below can be
      mounted, and its `<svelte:window onclick>` dismissal listener attached, while the click
      that opened it is still bubbling. Without this stop the opening click reaches window,
      the panel reads it as "clicked outside" and closes itself in the same gesture. Synthetic
      `el.click()` dispatches inside a running script, so no checkpoint happens mid-dispatch —
      which is why the bug never showed in unit-level clicks and only real input hit it.
    -->
    <button
      id={`prof-${key}`}
      type="button"
      class="trigger"
      aria-haspopup="dialog"
      aria-expanded={open}
      onclick={(e) => { e.stopPropagation(); open = !open; }}
      data-testid={`gen-profile-trigger-${key}`}
    >
      <span class="tname">{spec.profileName}</span>
      <!--
        The three facts a reader checks before opening anything: which family it is, what it
        weighs, and whether it is one profile or four. `IPE 200` and `HEA 200` are both "200"
        and are not interchangeable.
      -->
      <span class="tmeta" data-testid={`gen-profile-meta-${key}`}>
        {#if spec.built}
          {t('generator.ui.builtSection')} {#if builtArea}· {fmtAt(builtArea, 'area', 1)} {unitQ('area')}{/if}
        {:else}
          {resolved?.family ?? '—'}
          {#if resolved}· {fmtAt(resolved.profile.a, 'area', 1)} {unitQ('area')}{/if}
          {#if compound}· ×{ARRANGEMENTS[spec.arrangement].count}{/if}
        {/if}
      </span>
    </button>

    <!--
      The same modal the sections tab opens, not a second catalogue.

      This row used to hold `ProfileSelectorPanel` in a popover — good browsing, but the
      arrangement, the gap and the rotation lived out here as three separate controls, so the
      row and the modal disagreed about what a section IS. Handing the whole `ProfileSpec` to
      one dialog means composing a back-to-back angle for a generator role and composing one in
      the sections tab are the same act on the same object.
    -->
    <ProSectionModal
      open={open}
      spec={spec.built ? { ...spec, built: undefined } : spec}
      label={name}
      catalogueOnly={!allowBuilt}
      noDrawing={allowBuilt}
      built={spec.built ?? null}
      onApply={(choice) => {
        if (choice.kind === 'standard') onChange(choice.spec);
        else if (choice.kind === 'built' && allowBuilt) onChange(builtSpec(choice.shapeType, choice.params));
      }}
      onClose={() => { open = false; }}
    />
  </div>

  <!--
    Arrangement, gap and rotation are NOT here any more.

    They were three controls in this row and three controls inside the modal, both writing the
    same `ProfileSpec` — so the row could say `doubleBack` while the modal, opened a moment
    later, showed whatever it had last drafted. One source of truth is the modal, and the row
    reports the result: the figure draws the composed section and the meta line says how many
    parts it has.
  -->
</div>

{#if compound && isClosedArrangement(spec.arrangement)}
  <p class="note" data-testid={`gen-closed-${key}`}>
    {t('generator.builtUp.torsion.closedCellNotComputed')}
  </p>
{/if}
{#if refusalCount > 0 && !spec.built}
  <p class="note" data-testid={`gen-refused-${key}`}>
    {t('generator.problem.centroidUnknown')
      .replace('{profile}', spec.profileName)
      .replace('{family}', resolved?.family ?? '')}
  </p>
{/if}

<style>
  .pick { position: relative; }
  .trigger {
    display: flex; flex-direction: column; gap: 1px;
    font-size: 0.68rem;
    padding: 3px 7px; min-width: 9rem; text-align: left; cursor: pointer;
    background: var(--st-surface); color: var(--st-text);
    border: 1px solid var(--st-hair); border-radius: 3px;
  }
  .tname { font-family: var(--st-mono, monospace); }
  .tmeta { font-size: 0.62rem; color: var(--st-text-3); }
  .trigger:focus-visible { outline: 2px solid var(--st-focus, var(--st-accent)); outline-offset: 1px; }

  .row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 4px; }
  .lbl { min-width: 6.5rem; font-size: 0.7rem; color: var(--st-text-2); }
  /* Indented past the figure and the label, so a note lines up under the controls. */
  .note { margin: 0 0 6px calc(6.5rem + 40px); font-size: 0.65rem; color: var(--st-warn); line-height: 1.35; }

  /*
    One focus ring for every control in this panel.

    The metallic surface was written before the `--st-*` system reached it: it carried its own
    palette of seventeen hardcoded hex values and, between the two panels, four `:focus-visible`
    rules for several dozen controls. A keyboard user got whatever the UA happened to draw.
  */
  /*
    One rule, one control. The row is a figure, a label and a trigger now — the selects and the
    number input moved into the modal, so listing them here would be styling elements this file
    no longer renders.
  */
  button:focus-visible {
    outline: 2px solid var(--st-value);
    outline-offset: 1px;
  }
</style>
