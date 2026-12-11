<script lang="ts">
  /**
   * The members that meet at the joint: their names, profiles and roles, where each points and
   * whether it brings a moment. A member taken from the model keeps the direction it has there; one
   * placed by hand is pointed by its angles. Members are added and removed freely: the study is
   * the joint as it is to be detailed, not the model.
   */
  import { t, tp } from '../../../lib/i18n';
  import { searchProfiles } from '../../../lib/data/steel-profiles';
  import { profileSection, sectionLabel } from '../../../lib/joint-study/sections';
  import { directionOf, placedAxes, type JointStudy, type StudyMember } from '../../../lib/joint-study/study';
  import { placedMember } from '../../../lib/joint-study/scratch';
  import { copable, sameRun, type JointCope } from '../../../lib/connection/fe/layout-kit';
  import { settleChords } from '../../../lib/joint-study/propose';
  import NumberField from './NumberField.svelte';
  import { heldBy } from '../../../lib/joint-study/connections';
  import { makeText } from '../../../lib/joint-study/report/describe';

  let { study, onchange, onfocus }: { study: JointStudy; onchange: (patch: Partial<JointStudy>) => void; onfocus: (member: number | null) => void } = $props();

  let query = $state('');
  const options = $derived(searchProfiles(query).slice(0, 60));
  const deg = (v: number) => `${Math.round(v)}°`;
  const made = (m: StudyMember) => makeText(m.section, (key, params) => (params ? tp(key, params) : t(key)), (v, digits) => v.toLocaleString(undefined, { maximumFractionDigits: digits }));

  function update(id: number, patch: Partial<StudyMember>) {
    onchange({ members: study.members.map((m) => (m.id === id ? { ...m, ...patch } : m)) });
  }
  /** The length of the same profile in line with `m` on the other side of the joint, when there is one. */
  const twinOf = (m: StudyMember) => study.members.find((o) => o !== m && sameRun({ ...o, alone: false }, { ...m, alone: false }));
  function continuity(m: StudyMember, twin: StudyMember, on: boolean) {
    const members = study.members.map((x) => (x.id === m.id || x.id === twin.id ? { ...x, alone: on ? undefined : true } : x));
    onchange({ members, connections: settleChords(study.connections, members) });
  }
  function profile(m: StudyMember, name: string) {
    const section = profileSection(name);
    update(m.id, { profile: name, section });
  }
  function place(m: StudyMember, key: 'azimuth' | 'elevation' | 'roll', value: number) {
    const placed = { ...(m.placed ?? { ...directionOf(m), roll: 0 }), [key]: value };
    update(m.id, { placed, axes: placedAxes(placed), end: 'start' });
  }
  const copeOf = (m: StudyMember, side: JointCope['side']) => m.copes?.find((c) => c.side === side);
  function cope(m: StudyMember, side: JointCope['side'], next: JointCope | null) {
    const others = (m.copes ?? []).filter((c) => c.side !== side);
    const copes = next ? [...others, next] : others;
    update(m.id, { copes: copes.length ? copes : undefined });
  }
  /** A cope an engineer would start from: past the flange and its root, back far enough to clear a flange of the same width. */
  function defaultCope(m: StudyMember, side: JointCope['side']): JointCope {
    const s = m.section!, tf = 'tf' in s ? s.tf : 0.01;
    return { side, length: Math.round((s.b * 1000) / 2 + 25), depth: Math.max(20, Math.round(tf * 1000 + 15)) };
  }
  function add() {
    const id = Math.max(0, ...study.members.map((m) => m.id)) + 1;
    const m = placedMember(id, tp('jointStudy.member.default', { n: study.members.length + 1 }), 'beam', 'IPE 300', { azimuth: 0, elevation: 0, roll: 0 });
    onchange({ members: [...study.members, m] });
  }
  function remove(m: StudyMember) {
    onchange({
      members: study.members.filter((x) => x.id !== m.id),
      connections: study.connections
        .map((c) => (c.kind === 'trussNode' ? { ...c, members: c.members.filter((x) => x.id !== m.id), member: c.members.find((x) => x.id !== m.id)?.id ?? c.member } : c))
        .filter((c) => !heldBy(c).includes(m.id) && !(c.kind === 'trussNode' && c.members.length === 0) && (c.kind === 'basePlate' || c.to !== m.id)),
      cases: study.cases.map((c) => { const { [m.id]: _, ...rest } = c.forces; return { ...c, forces: rest }; }),
    });
  }
</script>

<datalist id="joint-profiles">
  {#each options as p (p.name)}<option value={p.name}></option>{/each}
</datalist>

<ul class="me" data-testid="joint-members">
  {#each study.members as m (m.id)}
    {@const dir = m.placed ?? { ...directionOf(m), roll: 0 }}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <li onmouseenter={() => onfocus(m.id)} onmouseleave={() => onfocus(null)} data-testid="joint-member" data-member={m.id}>
      <div class="me-top">
        <input class="me-name" value={m.name} onchange={(e) => update(m.id, { name: e.currentTarget.value || m.name })} aria-label={t('jointStudy.member.name')} data-testid="joint-member-name" />
        <select value={m.kind} onchange={(e) => update(m.id, { kind: e.currentTarget.value as StudyMember['kind'] })} aria-label={t('jointStudy.member.role')} data-testid="joint-member-role">
          {#each ['column', 'beam', 'brace'] as const as k (k)}<option value={k}>{t(`jointStudy.role.${k}`)}</option>{/each}
        </select>
        <button type="button" class="me-x" onclick={() => remove(m)} title={tp('jointStudy.member.remove', { name: m.name })} aria-label={tp('jointStudy.member.remove', { name: m.name })} data-testid="joint-member-remove">×</button>
      </div>
      <div class="me-row">
        <label class="me-profile">{t('jointStudy.member.profile')}
          <input list="joint-profiles" value={m.profile ?? ''} placeholder={sectionLabel(m.section)} oninput={(e) => (query = e.currentTarget.value)} onchange={(e) => profile(m, e.currentTarget.value.trim())} data-testid="joint-member-profile" />
        </label>
        <label class="me-check" title={t('jointStudy.member.pinned.hint')}><input type="checkbox" checked={!!m.pinned} onchange={(e) => update(m.id, { pinned: e.currentTarget.checked || undefined })} data-testid="joint-member-pinned" /> {t('jointStudy.member.pinned')}</label>
        {#if twinOf(m)}
          {@const twin = twinOf(m)!}
          <label class="me-check" title={t('jointStudy.member.continuous.hint')}><input type="checkbox" checked={!m.alone && !twin.alone} onchange={(e) => continuity(m, twin, e.currentTarget.checked)} data-testid="joint-member-continuous" /> {tp('jointStudy.member.continuous', { name: twin.name })}</label>
        {/if}
      </div>
      {#if !m.section}<p class="me-bad" data-testid="joint-member-unsupported">{t('jointStudy.member.unsupported')}</p>{:else}<p class="me-dim me-make" data-make={m.section.make ?? 'unknown'} data-testid="joint-member-make">{made(m)}</p>{/if}
      {#if copable(m.section)}
        <div class="me-row" data-testid="joint-member-copes">
          {#each ['top', 'bottom'] as const as side (side)}
            {@const c = copeOf(m, side)}
            <label class="me-check" title={t('jointStudy.member.cope.hint')}><input type="checkbox" checked={!!c} onchange={(e) => cope(m, side, e.currentTarget.checked ? defaultCope(m, side) : null)} data-testid="joint-member-cope-{side}" /> {t(`jointStudy.member.cope.${side}`)}</label>
            {#if c}
              <NumberField label={t('jointStudy.member.cope.length')} value={c.length} onchange={(v) => v && cope(m, side, { ...c, length: v })} testid="joint-member-cope-{side}-length" />
              <NumberField label={t('jointStudy.member.cope.depth')} value={c.depth} onchange={(v) => v && cope(m, side, { ...c, depth: v })} testid="joint-member-cope-{side}-depth" />
            {/if}
          {/each}
        </div>
      {/if}
      <div class="me-row me-dir">
        {#if m.placed || !study.source}
          {#each ['azimuth', 'elevation', 'roll'] as const as k (k)}
            <label title={t(`jointStudy.dir.${k}.hint`)}>{t(`jointStudy.dir.${k}`)}
              <input type="number" step="5" value={Math.round(dir[k] * 10) / 10} onchange={(e) => { const v = Number(e.currentTarget.value); if (Number.isFinite(v)) place(m, k, v); }} data-testid="joint-member-{k}" /><small>°</small>
            </label>
          {/each}
        {:else}
          <span class="me-dim">{tp('jointStudy.dir.fromModel', { azimuth: deg(dir.azimuth), elevation: deg(dir.elevation) })}</span>
          <button type="button" class="me-link" onclick={() => place(m, 'roll', 0)} data-testid="joint-member-free">{t('jointStudy.dir.free')}</button>
        {/if}
      </div>
    </li>
  {/each}
</ul>
<button type="button" class="me-add" onclick={add} data-testid="joint-member-add">+ {t('jointStudy.member.add')}</button>

<style>
  .me { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  li { display: flex; flex-direction: column; gap: 5px; padding: 8px; border: 1px solid var(--st-hair); border-radius: 6px; background: var(--st-surface-2); }
  li:hover { border-color: var(--st-accent); }
  .me-top, .me-row { display: flex; align-items: center; gap: 6px 10px; flex-wrap: wrap; }
  .me-name { flex: 1; min-width: 6rem; font-weight: 600; }
  .me-profile { display: inline-flex; align-items: center; gap: 4px; flex: 1; min-width: 10rem; color: var(--st-text-2); font-size: 0.72rem; }
  .me-profile input { flex: 1; min-width: 0; }
  .me-check, .me-dir label { display: inline-flex; align-items: center; gap: 4px; color: var(--st-text-2); font-size: 0.72rem; }
  .me-dir input { width: 3.6rem; }
  .me-dim { color: var(--st-text-3); font-size: 0.7rem; }
  .me-make { margin: 0; line-height: 1.35; }
  .me-link { font: inherit; font-size: 0.7rem; padding: 0; border: 0; background: none; color: var(--st-text-2); text-decoration: underline; cursor: pointer; }
  .me-bad { margin: 0; color: var(--st-warn); font-size: 0.7rem; }
  .me-x { border: 0; background: none; color: var(--st-text-3); cursor: pointer; font-size: 1rem; padding: 0 4px; }
  .me-x:hover { color: var(--st-danger); }
  .me-add { align-self: flex-start; margin-top: 6px; font: inherit; font-size: 0.74rem; padding: 3px 10px; border: 1px dashed var(--st-hair-strong); border-radius: 4px; background: none; color: var(--st-text); cursor: pointer; }
  .me-add:hover { border-color: var(--st-accent); }
  small { color: var(--st-text-3); }
  input, select { font: inherit; font-size: 0.74rem; padding: 2px 4px; border: 1px solid var(--st-hair-strong); border-radius: 3px; background: var(--st-surface); color: var(--st-text); }
  input:focus-visible, select:focus-visible, button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
</style>
