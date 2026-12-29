/**
 * Project regulations store.
 *
 * Owns the role bindings, the revision vector, and the pending/applied transition that
 * makes "changing a load regulation must not silently relabel existing loads" enforceable
 * rather than aspirational.
 *
 * ── The transition ─────────────────────────────────────────────
 *
 * `choose()` stages a change as PENDING. Nothing downstream moves. The UI can then ask
 * `pendingConsequence()` what applying it would cost, show that to the user, and call
 * either `applyPending()` or `cancelPending()`.
 *
 * A load-affecting role never applies from the Design surface at all: `requestChange()`
 * returns a navigation intent so the Design panel can send the user to Loads, where the
 * before/after preview lives. The Design surface asks; Loads decides.
 *
 * Design-only roles (concrete, steel, …) apply in place, because the forces do not move
 * and there is nothing to preview.
 */

import { modelStore } from './model.svelte';
import { msg, type EngineMessage } from '../codes/message';
import { designFollowingLoads } from '../codes/country-defaults';
import type { DesignCodeId } from '../engine/design/code-adapter';
import { withAllRoles,
  REGULATIONS_SCHEMA_VERSION, bindRole, defaultRegulations, findOption, isLoadAffecting,
  pendingRequiresLoadRegeneration, pendingRoles, regulationStamps, roleUsable,
  validateStack, type ProjectRegulations, type RegulationRole, type RoleBinding,
  type StackProblem, type StoredRegulations, optionLabel,
} from '../codes/roles';
import {
  applyChange, emptyRevisions, freshness, stamp,
  type ChangeKind, type ChangeConsequence, type RevisionStage, type RevisionVector,
  type StageStamp,
} from '../codes/revisions';

/** What the caller should do after `requestChange`. */
export type ChangeRequest =
  /** Applied immediately; nothing to preview. */
  | { kind: 'applied'; consequence: ChangeConsequence }
  /**
   * Staged as pending. The user must review it in Loads, because it changes what the
   * generated loads are and the before/after preview lives there.
   */
  | { kind: 'needsLoadReview'; role: RegulationRole; navigateTo: 'loads' }
  /** Refused, with the reason. */
  | { kind: 'refused'; problems: StackProblem[] };

function createRegulationsStore() {
  /** Set when a load-affecting change is staged, so the UI can show the banner. */
  let reviewRequested = $state<RegulationRole | null>(null);
  /**
   * Bindings displaced by a staged change, so Cancel can put them back.
   *
   * Without this, cancelling cleared the role instead of restoring what was applied
   * before — the user lost a binding by changing their mind, which is worse than the
   * change they cancelled.
   */
  let displaced = $state<Partial<Record<RegulationRole, RoleBinding>>>({});

  /*
   * Read on every use, not held as `$derived`: this store is called from plain code too (an office
   * template applying several roles in a row), where a module-level derived went stale between two
   * calls — the second write was built on the roles as they were before the first, and undid it.
   * Each is a property read; `validation` is a small pass over nine roles.
   */
  const stored = (): StoredRegulations => modelStore.model.regulations
    ?? { version: REGULATIONS_SCHEMA_VERSION, roles: defaultRegulations() };
  // A project saved before a role existed states none for it: filled in as a new project has it.
  const currentRoles = (): ProjectRegulations => withAllRoles(stored().roles);
  const currentRevisions = (): RevisionVector => modelStore.model.revisions ?? emptyRevisions();

  function writeRoles(next: ProjectRegulations, settingsByCode = stored().settingsByCode): void {
    modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles: next, ...(settingsByCode && Object.keys(settingsByCode).length ? { settingsByCode } : {}) };
  }
  function writeRevisions(next: RevisionVector): void {
    modelStore.model.revisions = next;
  }

  type AwaitingReview = Extract<ChangeRequest, { kind: 'needsLoadReview' }>;

  function requestReview(role: RegulationRole): AwaitingReview {
    reviewRequested = role;
    return { kind: 'needsLoadReview', role, navigateTo: 'loads' };
  }

  function applyPending(kind: 'loadRegulation'): ChangeConsequence;
  function applyPending(kind: 'designRegulation'): ChangeConsequence | AwaitingReview;
  function applyPending(kind: 'loadRegulation' | 'designRegulation'): ChangeConsequence | AwaitingReview {
    const next = { ...currentRoles() };
    const pending = pendingRoles(next);
    const loadRole = pending.find(isLoadAffecting);
    if (loadRole && kind !== 'loadRegulation') return requestReview(loadRole);
    const rev = currentRevisions();
    if (kind === 'loadRegulation') {
      const chosen = modelStore.designData;
      for (const [role, id] of Object.entries(designFollowingLoads({ ...next, ...displaced } as ProjectRegulations, next)) as Array<[RegulationRole, string]>) {
        if ((role === 'steel' && chosen?.steelSheets?.code) || (role === 'concrete' && chosen?.rcSheets?.code)) continue;
        next[role] = { ...bindRole(role, id, { jurisdiction: next[role].jurisdiction, adoption: next[role].adoption }), state: 'pending' };
        pending.push(role);
      }
    }
    for (const role of pending) {
      next[role] = { ...next[role], state: 'applied', appliedAtRevision: rev.regulationConfig + 1 };
    }
    writeRoles(next);
    displaced = {};
    const { revisions, consequence } = applyChange(rev, kind);
    writeRevisions(revisions);
    reviewRequested = null;
    return consequence;
  }

  function stageBindings(bindings: Partial<Record<RegulationRole, string | null>>, single?: RegulationRole): ChangeRequest {
    const archive = { ...(stored().settingsByCode ?? {}) };
    const next = { ...currentRoles() };
    const staged = { ...displaced };
    for (const [role, adapterId] of Object.entries(bindings) as Array<[RegulationRole, string | null]>) {
      const previous = next[role];
      if (!single && previous.adapterId === adapterId) continue;
      if (previous.adapterId && previous.settings && Object.keys(previous.settings).length) archive[previous.adapterId] = previous.settings;
      staged[role] ??= previous;
      if (adapterId === null) {
        next[role] = { ...previous, state: 'pending', adapterId: null, nameKey: '', edition: '' };
        continue;
      }
      const opt = findOption(adapterId);
      if (!opt || opt.role !== role) {
        return { kind: 'refused', problems: [{ severity: 'error', roles: [role], key: 'regulations.problem.unknownAdapter', params: { adapter: adapterId } }] };
      }
      const settings = previous.adapterId === adapterId ? previous.settings : archive[adapterId] ?? {};
      next[role] = { ...bindRole(role, adapterId, { jurisdiction: previous.jurisdiction, adoption: previous.adoption, settings }), state: 'pending' };
    }
    const blocking = validateStack(next).problems.filter(p => p.severity === 'error' && (!single || p.roles.includes(single)));
    if (blocking.length) return { kind: 'refused', problems: blocking };
    displaced = staged;
    writeRoles(next, archive);
    if (!single || isLoadAffecting(single)) return requestReview(single ?? 'basis');
    const result = applyPending('designRegulation');
    return result.kind === 'needsLoadReview' ? result : { kind: 'applied', consequence: result };
  }

  return {
    get roles() { return currentRoles(); },
    get revisions() { return currentRevisions(); },
    get validation() { return validateStack(currentRoles()); },
    get stamps() { return regulationStamps(currentRoles()); },
    get pending() { return pendingRoles(currentRoles()); },
    get pendingNeedsLoadRegeneration() { return pendingRequiresLoadRegeneration(currentRoles()); },
    get reviewRequested() { return reviewRequested; },

    binding(role: RegulationRole): RoleBinding { return currentRoles()[role]; },

    /**
     * THE design code for reinforced concrete — the one authoritative answer.
     *
     * ── Why this exists ────────────────────────────────────────────────
     *
     * The concrete design code was being chosen in three places at once. A dropdown beside
     * the Design commands wrote `verificationStore.activeCodeId`, which reached the code
     * check, the candidate search and detailing. Project Regulations bound a `concrete`
     * role, which reached only detailing's EDITION. And a legacy v1 field,
     * `codeSettings.concreteEdition`, silently rewrote the adapter inside `design-run`.
     *
     * They could disagree, and the disagreement was not cosmetic: detailing could take its
     * edition from one source and its adapter from another, so a member could be verified
     * against one edition's clauses and detailed under the other's. The dropdown also
     * offered CIRSOC 201-2005, which the role catalogue correctly marks
     * `UNAVAILABLE_SOURCE` because the official 2005 text is not supplied with this app.
     *
     * Everything that needs a concrete design code now asks here. `null` means the project
     * has not bound a usable one, and the caller must GATE rather than pick a default —
     * silently falling back to CIRSOC is how a project gets verified against rules it never
     * chose.
     */
    concreteDesignCode(): DesignCodeId | null {
      const b = currentRoles().concrete;
      if (!b.adapterId) return null;
      if (!roleUsable(currentRoles(), 'concrete')) return null;
      if (!findOption(b.adapterId)?.tools?.memberDesign) return null;
      return b.adapterId as DesignCodeId;
    },

    /**
     * Why `concreteDesignCode()` is null, as a structured message for the UI.
     *
     * Returns null when nothing is wrong, so a caller can render the reason only when there
     * is one.
     */
    concreteDesignProblem(): EngineMessage | null {
      const b = currentRoles().concrete;
      if (!b.adapterId) return msg('regulations.problem.concreteUnbound');
      const opt = findOption(b.adapterId);
      if (!opt || opt.maturity === 'UNSUPPORTED') {
        return msg('regulations.problem.concreteUnsupported', {
          adapter: b.adapterId, edition: b.edition ?? '',
        });
      }
      if (!roleUsable(currentRoles(), 'concrete')) {
        return msg('regulations.problem.concreteIncomplete', { adapter: b.adapterId });
      }
      if (!opt.tools?.memberDesign) return msg('regulations.problem.concreteSheetsOnly', { name: optionLabel(opt) });
      return null;
    },
    /** Bound, supported AND configured — ready to produce results. */
    usable(role: RegulationRole): boolean { return roleUsable(currentRoles(), role); },
    /**
     * Bound to a supported adapter, regardless of whether its settings are filled in yet.
     *
     * The Loads dialog needs this rather than `usable`: it IS the surface that supplies
     * the wind and seismic settings, so gating its own controls on `configComplete` was
     * circular — the checkbox stayed disabled because the configuration was missing, and
     * the configuration was missing because the checkbox was disabled.
     */
    bound(role: RegulationRole): boolean {
      const b = currentRoles()[role];
      if (!b.adapterId) return false;
      return findOption(b.adapterId)?.maturity !== 'UNSUPPORTED';
    },

    /** Is a stamped output still valid? */
    fresh(s: StageStamp | null | undefined) { return freshness(s, currentRevisions()); },
    /** Stamp an output with the revisions it was produced against. */
    stampFor(stage: RevisionStage): StageStamp { return stamp(stage, currentRevisions()); },

    /**
     * Stage a role change WITHOUT applying it.
     *
     * Returns what the caller must do next. A load-affecting change is never applied from
     * here — the user has to see the before/after in Loads first.
     */
    requestChange(role: RegulationRole, adapterId: string): ChangeRequest {
      return stageBindings({ [role]: adapterId }, role);
    },

    /**
     * Stage several roles at once, as a family of codes is chosen (a role mapped to null is
     * unbound): roles of one family only validate together. Refused whole when the stack would
     * not be valid; otherwise the loads have to be reviewed, as for one role.
     */
    requestStack(bindings: Partial<Record<RegulationRole, string | null>>): ChangeRequest {
      return stageBindings(bindings);
    },

    /** What applying the staged change would cost. */
    pendingConsequence(): ChangeKind | null {
      const p = pendingRoles(currentRoles());
      if (p.length === 0) return null;
      return p.some(isLoadAffecting) ? 'loadRegulation' : 'designRegulation';
    },

    /**
     * Commit every pending binding and invalidate exactly what the change kind says.
     *
     * `kind` is supplied by the caller because only it knows whether the loads were
     * actually regenerated — applying a load-regulation change without regenerating would
     * leave the model's loads inconsistent with its stated regulation.
     */
    applyPending,

    /** Discard staged bindings, restoring exactly what was applied before. */
    cancelPending(): void {
      const next = { ...currentRoles() };
      for (const role of pendingRoles(currentRoles())) {
        const prev = displaced[role];
        next[role] = prev !== undefined
          ? { ...prev }
          : { ...next[role], state: 'unset', adapterId: null, nameKey: '', edition: '' };
      }
      writeRoles(next);
      displaced = {};
      reviewRequested = null;
    },

    /** Update role-specific settings. Marks the binding complete when told to. */
    configureRole(
      role: RegulationRole, settings: Record<string, unknown>, complete: boolean,
    ): void {
      writeRoles({
        ...currentRoles(),
        [role]: { ...currentRoles()[role], settings: { ...currentRoles()[role].settings, ...settings }, configComplete: complete },
      });
    },

    setJurisdiction(role: RegulationRole, jurisdiction: string, adoption: RoleBinding['adoption']): void {
      writeRoles({ ...currentRoles(), [role]: { ...currentRoles()[role], jurisdiction, adoption } });
    },

    /** Apply the same jurisdiction to every bound role — the usual case. */
    setJurisdictionForAll(jurisdiction: string, adoption: RoleBinding['adoption']): void {
      const next = { ...currentRoles() };
      for (const role of Object.keys(next) as RegulationRole[]) {
        if (next[role].adapterId) next[role] = { ...next[role], jurisdiction, adoption };
      }
      writeRoles(next);
    },

    /** Record a non-regulation change and invalidate accordingly. */
    noteChange(kind: ChangeKind): ChangeConsequence {
      const { revisions: bumped, consequence } = applyChange(currentRevisions(), kind);
      writeRevisions(bumped);
      return consequence;
    },

    clearReviewRequest(): void { reviewRequested = null; },
  };
}

export const regulationsStore = createRegulationsStore();
