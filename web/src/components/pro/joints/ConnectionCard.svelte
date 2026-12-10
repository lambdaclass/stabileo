<script lang="ts">
  /**
   * One connection of a joint: which member it holds and what carries it, the kind of connection,
   * and for each seam whether it is bolted or welded and how. Hovering or focusing the card shows
   * its parts in the drawing.
   */
  import { t, tp } from '../../../lib/i18n';
  import { CONNECTION_KINDS, DEFAULT_PEDESTAL, defaultConnection, heldBy, singleBolt, type Connection, type ConnectionKind } from '../../../lib/joint-study/connections';
  import type { JointStudy } from '../../../lib/joint-study/study';
  import { fitConnection } from '../../../lib/joint-study/propose';
  import { searchProfiles } from '../../../lib/data/steel-profiles';
  import { endPlateLayout } from '../../../lib/connection/typology/end-plate';
  import { shearTabLayout } from '../../../lib/connection/typology/shear-tab';
  import { basePlateLayout } from '../../../lib/connection/typology/base';
  import { sized } from '../../../lib/connection/fe/layout-kit';
  import WeldField from './WeldField.svelte';
  import FasteningField from './FasteningField.svelte';
  import NumberField from './NumberField.svelte';
  import Segmented from './Segmented.svelte';

  let { study, connection: c, onchange, onremove, onfocus, problem = null }: {
    study: JointStudy;
    connection: Connection;
    onchange: (next: Connection) => void;
    onremove: () => void;
    onfocus: (on: boolean) => void;
    /** Why this connection cannot be laid out, when that is so. */
    problem?: string | null;
  } = $props();

  const member = $derived(study.members.find((m) => m.id === c.member));
  const others = $derived(study.members.filter((m) => m.id !== c.member));
  const free = $derived(c.kind === 'trussNode' ? study.members.filter((m) => m.id !== c.to && !study.connections.some((x) => heldBy(x).includes(m.id))) : []);
  const CLEAT_ANGLES = searchProfiles('', 'L').map((p) => p.name);
  const nameOf = (id: number) => study.members.find((m) => m.id === id)?.name ?? `#${id}`;
  const to = $derived(c.kind === 'basePlate' ? null : c.to);
  const kinds = $derived(member && (member.kind === 'brace' || member.section?.shape === 'angle' || member.section?.shape === 'flat') ? ['gusset', ...CONNECTION_KINDS.filter((k) => k !== 'gusset')] as ConnectionKind[] : [...CONNECTION_KINDS]);
  const s = $derived(member?.section ? sized(member.section) : null);
  const autoLength = $derived(s && member?.section && (member.section.shape === 'i' || member.section.shape === 'channel') ? Math.floor(((s.d - 2 * s.tf) - 20) / 10) * 10 : null);

  function kind(next: ConnectionKind) {
    const target = next === 'basePlate' ? null : to ?? others[0]?.id ?? null;
    const fresh = defaultConnection(next, c.id, c.member, target);
    onchange(fitConnection('plateT' in fresh && 'plateT' in c ? { ...fresh, plateT: c.plateT } as Connection : fresh, study.members));
  }
  const set = <K extends Connection>(patch: Partial<K>) => onchange({ ...c, ...patch } as Connection);
  /** Whether any seam of a connection is bolted, anchors aside. */
  const boltsIn = (x: Connection) => x.kind !== 'basePlate' && Object.values(x).some((v) => (v as { by?: string } | null)?.by === 'bolts' || (Array.isArray(v) && v.some((w) => (w as { join?: { by?: string } }).join?.by === 'bolts')));
  const auto = $derived.by(() => {
    if (!s) return null;
    if (c.kind === 'endPlate') {
      const b = c.join.by === 'bolts' ? c.join : { d: 20, rows: 3 };
      const l = endPlateLayout(s, { boltD: b.d, rows: b.rows });
      return { width: l.bp, height: l.hp, gauge: l.g };
    }
    if (c.kind === 'finPlate') {
      const b = c.join.by === 'bolts' ? c.join : { d: 20, rows: 3 };
      return { height: shearTabLayout({ boltD: b.d, rows: b.rows }).h };
    }
    if (c.kind === 'basePlate') {
      const l = basePlateLayout(s, { anchors: c.anchors });
      return { length: l.N, width: l.B };
    }
    return null;
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<article class="cc" class:bad={!!problem} onmouseenter={() => onfocus(true)} onmouseleave={() => onfocus(false)} onfocusin={() => onfocus(true)} onfocusout={() => onfocus(false)} data-testid="joint-connection" data-member={c.member} data-kind={c.kind}>
  <header>
    <strong title={member?.profile ?? ''}>{member?.name ?? `#${c.member}`}{#if member?.profile}<small class="cc-profile">{member.profile}</small>{/if}</strong>
    <span class="cc-arrow">→</span>
    {#if c.kind === 'basePlate'}
      <span class="cc-to">{t('jointStudy.concrete')}</span>
    {:else}
      <select class="cc-to" value={c.to} onchange={(e) => set({ to: Number(e.currentTarget.value) })} aria-label={t('jointStudy.joinedTo')} data-testid="joint-connection-to">
        {#each others as o (o.id)}<option value={o.id}>{o.name}{o.profile ? ` · ${o.profile}` : ''}</option>{/each}
      </select>
    {/if}
    <button type="button" class="cc-x" onclick={onremove} title={t('jointStudy.connection.remove')} aria-label={tp('jointStudy.connection.removeOf', { name: member?.name ?? '' })} data-testid="joint-connection-remove">×</button>
  </header>

  <label class="cc-kind">{t('jointStudy.connection.kind')}
    <select value={c.kind} onchange={(e) => kind(e.currentTarget.value as ConnectionKind)} data-testid="joint-connection-kind">
      {#each kinds as k (k)}<option value={k}>{t(`jointStudy.kind.${k}`)}</option>{/each}
    </select>
  </label>
  <p class="cc-desc">{t(`jointStudy.kind.${c.kind}.desc`)}</p>

  {#if c.kind === 'endPlate'}
    <div class="cc-row">
      <NumberField label={t('jointStudy.plate.t')} value={c.plateT} onchange={(v) => v && set({ plateT: v })} testid="joint-plate-t" />
      <NumberField label={t('jointStudy.plate.width')} value={c.width} auto={auto?.width ?? null} onchange={(v) => set({ width: v })} testid="joint-plate-width" />
      <NumberField label={t('jointStudy.plate.height')} value={c.height} auto={auto?.height ?? null} onchange={(v) => set({ height: v })} testid="joint-plate-height" />
      {#if c.join.by === 'bolts'}<NumberField label={t('jointStudy.bolt.gauge')} value={c.gauge} auto={auto?.gauge ?? null} onchange={(v) => set({ gauge: v })} testid="joint-plate-gauge" />{/if}
    </div>
    <div class="cc-row">
      <span class="cc-inline">{t('jointStudy.extension')}</span>
      <Segmented value={c.extension ?? 'both'} options={(['both', 'top', 'bottom', 'none'] as const).map((v) => ({ value: v, label: t(`jointStudy.extension.${v}`) }))} onchange={(v) => set({ extension: v as 'both' })} testid="joint-extension" />
    </div>
    <div class="cc-row">
      <label class="cc-check"><input type="checkbox" checked={!!c.haunch} onchange={(e) => set({ haunch: e.currentTarget.checked ? { depth: Math.round((s?.d ?? 300) / 2), length: Math.round((s?.d ?? 300) * 1.5) } : null })} data-testid="joint-haunch" /> {t('jointStudy.haunch')}</label>
      {#if c.haunch}
        {@const h = c.haunch}
        <NumberField label={t('jointStudy.haunch.depth')} value={h.depth} onchange={(v) => v && set({ haunch: { ...h, depth: v } })} testid="joint-haunch-depth" />
        <NumberField label={t('jointStudy.plate.length')} value={h.length} onchange={(v) => v && set({ haunch: { ...h, length: v } })} testid="joint-haunch-length" />
      {/if}
    </div>
    <FasteningField label={tp('jointStudy.seam.plateTo', { name: nameOf(c.to) })} value={c.join} onchange={(join) => set({ join })} testid="joint-seam-join" rowsLabel={t('jointStudy.bolt.rowsTension')} />
    <WeldField label={tp('jointStudy.seam.flangesTo', { name: member?.name ?? '' })} value={c.flangeWeld} onchange={(flangeWeld) => set({ flangeWeld })} testid="joint-seam-flanges" />
    <WeldField label={tp('jointStudy.seam.webTo', { name: member?.name ?? '' })} value={c.webWeld} onchange={(webWeld) => set({ webWeld })} testid="joint-seam-web" />
    <label class="cc-check"><input type="checkbox" checked={c.stiffeners} onchange={(e) => set({ stiffeners: e.currentTarget.checked })} data-testid="joint-stiffeners" /> {tp('jointStudy.stiffeners', { name: nameOf(c.to) })}</label>
  {:else if c.kind === 'welded'}
    <WeldField label={tp('jointStudy.seam.flangesTo', { name: member?.name ?? '' })} value={c.flangeWeld} onchange={(flangeWeld) => set({ flangeWeld })} testid="joint-seam-flanges" />
    <WeldField label={tp('jointStudy.seam.webTo', { name: member?.name ?? '' })} value={c.webWeld} onchange={(webWeld) => set({ webWeld })} testid="joint-seam-web" />
    <label class="cc-check"><input type="checkbox" checked={c.stiffeners} onchange={(e) => set({ stiffeners: e.currentTarget.checked })} data-testid="joint-stiffeners" /> {tp('jointStudy.stiffeners', { name: nameOf(c.to) })}</label>
  {:else if c.kind === 'finPlate'}
    <div class="cc-row">
      <NumberField label={t('jointStudy.plate.t')} value={c.plateT} onchange={(v) => v && set({ plateT: v })} testid="joint-plate-t" />
      <NumberField label={t('jointStudy.plate.height')} value={c.height} auto={auto?.height ?? null} onchange={(v) => set({ height: v })} testid="joint-plate-height" />
    </div>
    <WeldField label={tp('jointStudy.seam.plateWeldedTo', { name: nameOf(c.to) })} value={c.supportWeld} onchange={(supportWeld) => set({ supportWeld })} testid="joint-seam-support" />
    <FasteningField label={tp('jointStudy.seam.memberTo', { name: member?.name ?? '' })} value={c.join} onchange={(join) => set({ join })} testid="joint-seam-join" rowsLabel={t('jointStudy.bolt.count')} />
  {:else if c.kind === 'splice'}
    <NumberField label={t('jointStudy.plate.t')} value={c.plateT} onchange={(v) => v && set({ plateT: v })} testid="joint-plate-t" />
    <FasteningField label={t('jointStudy.seam.covers')} value={c.flanges} onchange={(flanges) => set({ flanges })} testid="joint-seam-flanges" rowsLabel={t('jointStudy.bolt.rowsSide')} />
    <FasteningField label={t('jointStudy.seam.webPlates')} value={c.web} onchange={(web) => set({ web })} testid="joint-seam-web" rowsLabel={t('jointStudy.bolt.rowsSide')} />
  {:else if c.kind === 'gusset'}
    <NumberField label={t('jointStudy.plate.t')} value={c.plateT} onchange={(v) => v && set({ plateT: v })} testid="joint-plate-t" />
    <WeldField label={tp('jointStudy.seam.gussetTo', { name: nameOf(c.to) })} value={c.supportWeld} onchange={(supportWeld) => set({ supportWeld })} testid="joint-seam-support" />
    <FasteningField label={tp('jointStudy.seam.memberTo', { name: member?.name ?? '' })} value={c.join} onchange={(join) => set({ join })} testid="joint-seam-join" rowsLabel={t('jointStudy.bolt.count')} />
  {:else if c.kind === 'trussNode'}
    <NumberField label={t('jointStudy.plate.t')} value={c.plateT} onchange={(v) => v && set({ plateT: v })} testid="joint-plate-t" />
    {#if ['i', 'box'].includes(study.members.find((m) => m.id === c.to)?.section?.shape ?? '')}
      <WeldField label={tp('jointStudy.seam.gussetTo', { name: nameOf(c.to) })} value={c.carrierWeld} onchange={(carrierWeld) => set({ carrierWeld })} testid="joint-seam-support" />
    {:else}
      <FasteningField label={tp('jointStudy.seam.carrier', { name: nameOf(c.to) })} value={c.carrierJoin} onchange={(carrierJoin) => set({ carrierJoin })} testid="joint-seam-carrier" rowsLabel={t('jointStudy.bolt.count')} />
    {/if}
    {#each c.members as w (w.id)}
      <div class="cc-web" data-testid="joint-truss-member" data-member={w.id}>
        <FasteningField label={tp('jointStudy.seam.memberTo', { name: nameOf(w.id) })} value={w.join} onchange={(join) => set({ members: c.members.map((x) => (x.id === w.id ? { ...x, join } : x)) })} testid="joint-truss-join" rowsLabel={t('jointStudy.bolt.count')} />
        {#if c.members.length > 1}<button type="button" class="cc-x" onclick={() => set({ members: c.members.filter((x) => x.id !== w.id), member: c.members.find((x) => x.id !== w.id)!.id })} aria-label={tp('jointStudy.member.remove', { name: nameOf(w.id) })}>×</button>{/if}
      </div>
    {/each}
    {#if free.length}
      <label class="cc-kind">{t('jointStudy.truss.add')}
        <select value="" onchange={(e) => { const id = Number(e.currentTarget.value); e.currentTarget.value = ''; if (id) set({ members: [...c.members, { id, join: c.members[0]!.join }] }); }} data-testid="joint-truss-add">
          <option value=""></option>
          {#each free as m (m.id)}<option value={m.id}>{m.name}</option>{/each}
        </select>
      </label>
    {/if}
  {:else if c.kind === 'cleat'}
    <div class="cc-row">
      <label class="cc-inline">{t('jointStudy.cleat.angle')}
        <input class="cc-angle" list="joint-cleat-angles" value={c.angle} onchange={(e) => { const v = e.currentTarget.value.trim(); if (v) set({ angle: v }); }} data-testid="joint-cleat-angle" />
      </label>
      <datalist id="joint-cleat-angles">{#each CLEAT_ANGLES as a (a)}<option value={a}></option>{/each}</datalist>
      <NumberField label={t('jointStudy.plate.length')} value={c.length} auto={autoLength} onchange={(v) => set({ length: v })} testid="joint-cleat-length" />
      <label class="cc-check"><input type="checkbox" checked={c.double} onchange={(e) => set({ double: e.currentTarget.checked })} data-testid="joint-cleat-double" /> {t('jointStudy.cleat.double')}</label>
    </div>
    <FasteningField label={tp('jointStudy.seam.legsToSupport', { name: nameOf(c.to) })} value={c.supportJoin} onchange={(supportJoin) => set({ supportJoin })} testid="joint-seam-support" rowsLabel={t('jointStudy.bolt.count')} />
    <FasteningField label={tp('jointStudy.seam.legsToWeb', { name: member?.name ?? '' })} value={c.memberJoin} onchange={(memberJoin) => set({ memberJoin })} testid="joint-seam-join" rowsLabel={t('jointStudy.bolt.count')} />
  {:else if c.kind === 'seat'}
    <div class="cc-row">
      <label class="cc-inline">{t('jointStudy.cleat.angle')}
        <input class="cc-angle" list="joint-cleat-angles" value={c.angle} onchange={(e) => { const v = e.currentTarget.value.trim(); if (v) set({ angle: v }); }} data-testid="joint-seat-angle" />
      </label>
      <datalist id="joint-cleat-angles">{#each CLEAT_ANGLES as a (a)}<option value={a}></option>{/each}</datalist>
      <NumberField label={t('jointStudy.plate.length')} value={c.length} auto={null} onchange={(v) => set({ length: v })} testid="joint-seat-length" />
    </div>
    <FasteningField label={tp('jointStudy.seam.legsToSupport', { name: nameOf(c.to) })} value={c.supportJoin} onchange={(supportJoin) => set({ supportJoin })} testid="joint-seam-support" rowsLabel={t('jointStudy.bolt.count')} />
    <FasteningField label={tp('jointStudy.seam.legsToWeb', { name: member?.name ?? '' })} value={c.memberJoin} onchange={(memberJoin) => set({ memberJoin })} testid="joint-seam-join" rowsLabel={t('jointStudy.bolt.count')} />
  {:else if c.kind === 'lap'}
    <FasteningField label={tp('jointStudy.seam.memberTo', { name: member?.name ?? '' })} value={c.join} onchange={(join) => set({ join })} testid="joint-seam-join" rowsLabel={t('jointStudy.bolt.count')} />
  {:else if c.kind === 'basePlate'}
    <div class="cc-row">
      <NumberField label={t('jointStudy.plate.t')} value={c.plateT} onchange={(v) => v && set({ plateT: v })} testid="joint-plate-t" />
      <NumberField label={t('jointStudy.plate.length')} value={c.length} auto={auto?.length ?? null} onchange={(v) => set({ length: v })} testid="joint-plate-length" />
      <NumberField label={t('jointStudy.plate.width')} value={c.width} auto={auto?.width ?? null} onchange={(v) => set({ width: v })} testid="joint-plate-width" />
    </div>
    <div class="cc-row">
      <label class="cc-inline">{t('jointStudy.anchors')}
        <select value={c.anchors} onchange={(e) => set({ anchors: Number(e.currentTarget.value) })} data-testid="joint-anchors">
          {#each [4, 6, 8] as n (n)}<option value={n}>{n}</option>{/each}
        </select>
      </label>
      <NumberField label="Ø" value={c.anchorD} onchange={(v) => v && set({ anchorD: v })} testid="joint-anchor-d" />
      <NumberField label="f'c" value={c.concreteFc} unit="MPa" onchange={(v) => v && set({ concreteFc: v })} testid="joint-concrete" />
    </div>
    <WeldField label={tp('jointStudy.seam.flangesTo', { name: member?.name ?? '' })} value={c.flangeWeld} onchange={(flangeWeld) => set({ flangeWeld })} testid="joint-seam-flanges" />
    <WeldField label={tp('jointStudy.seam.webTo', { name: member?.name ?? '' })} value={c.webWeld} onchange={(webWeld) => set({ webWeld })} testid="joint-seam-web" />
    <div class="cc-row">
      <span class="cc-inline">{t('jointStudy.ribs')}</span>
      <Segmented value={c.ribs?.layout ?? 'none'} options={(['none', 'web', 'cross'] as const).map((v) => ({ value: v, label: t(`jointStudy.ribs.${v}`) }))} onchange={(v) => set({ ribs: v === 'none' ? null : { layout: v as 'web', t: c.ribs?.t ?? 10, height: c.ribs?.height ?? 150 } })} testid="joint-ribs" />
    </div>
    {#if c.ribs}
      {@const r = c.ribs}
      <div class="cc-row">
        <NumberField label={t('jointStudy.plate.t')} value={r.t} onchange={(v) => v && set({ ribs: { ...r, t: v } })} testid="joint-rib-t" />
        <NumberField label={t('jointStudy.haunch.depth')} value={r.height} onchange={(v) => v && set({ ribs: { ...r, height: v } })} testid="joint-rib-height" />
      </div>
    {/if}
    <div class="cc-row">
      <span class="cc-inline">{t('jointStudy.concrete')}</span>
      <Segmented value={c.block ? 'block' : 'bed'} options={(['bed', 'block'] as const).map((v) => ({ value: v, label: t(`jointStudy.concrete.${v}`) }))} onchange={(v) => set({ block: v === 'block' ? { margin: c.block?.margin ?? 150, depth: c.block?.depth ?? 600 } : null })} testid="joint-concrete-model" />
    </div>
    {#if c.block}
      {@const b = c.block}
      <p class="cc-note">{t('jointStudy.concrete.blockNote')}</p>
      <div class="cc-row">
        <NumberField label={t('jointStudy.concrete.margin')} value={b.margin} unit="mm" onchange={(v) => v !== null && v >= 0 && set({ block: { ...b, margin: v } })} testid="joint-block-margin" />
        <NumberField label={t('jointStudy.concrete.depth')} value={b.depth} unit="mm" onchange={(v) => v && set({ block: { ...b, depth: v } })} testid="joint-block-depth" />
      </div>
    {:else}
      {@const p = c.pedestal === undefined ? DEFAULT_PEDESTAL : c.pedestal}
      <p class="cc-note">{t('jointStudy.pedestal.note')}</p>
      <div class="cc-row">
        <label class="cc-check"><input type="checkbox" checked={!!p} onchange={(e) => set({ pedestal: e.currentTarget.checked ? { ...DEFAULT_PEDESTAL } : null })} data-testid="joint-pedestal" /> {t('jointStudy.pedestal')}</label>
        {#if p}
          <NumberField label={t('jointStudy.concrete.margin')} value={p.margin} unit="mm" onchange={(v) => v !== null && v >= 0 && set({ pedestal: { ...p, margin: v } })} testid="joint-pedestal-margin" />
          <NumberField label={t('jointStudy.concrete.depth')} value={p.depth} unit="mm" onchange={(v) => v && set({ pedestal: { ...p, depth: v } })} testid="joint-pedestal-depth" />
        {/if}
      </div>
    {/if}
    <label class="cc-check" title={t('jointStudy.postInstalled.hint')}><input type="checkbox" checked={!!c.postInstalled} onchange={(e) => set({ postInstalled: e.currentTarget.checked || undefined })} data-testid="joint-post-installed" /> {t('jointStudy.postInstalled')}</label>
    <div class="cc-row">
      <span class="cc-inline" title={t('jointStudy.anchorInteraction.hint')}>{t('jointStudy.anchorInteraction')}</span>
      <Segmented value={c.interaction ?? 'exponential'} options={(['exponential', 'linear'] as const).map((v) => ({ value: v, label: t(`jointStudy.anchorInteraction.${v}`) }))} onchange={(v) => set({ interaction: v === 'linear' ? 'linear' : undefined })} testid="joint-anchor-interaction" />
    </div>
    <label class="cc-check" title={t('jointStudy.cracked.hint')}><input type="checkbox" checked={(c.pedestal ?? DEFAULT_PEDESTAL).cracked} onchange={(e) => set({ pedestal: { ...(c.pedestal ?? DEFAULT_PEDESTAL), cracked: e.currentTarget.checked } })} data-testid="joint-cracked" /> {t('jointStudy.cracked')}</label>
    <div class="cc-row">
      <span class="cc-inline" title={t('jointStudy.baseShear.hint')}>{t('jointStudy.baseShear')}</span>
      <Segmented value={(c.pedestal ?? DEFAULT_PEDESTAL).shear ?? 'friction'} options={(['friction', 'anchors'] as const).map((v) => ({ value: v, label: t(`jointStudy.baseShear.${v}`) }))} onchange={(v) => set({ pedestal: { ...(c.pedestal ?? DEFAULT_PEDESTAL), shear: v as 'friction' | 'anchors' } })} testid="joint-base-shear" />
    </div>
  {/if}
  {#if boltsIn(c)}
    <label class="cc-kind" title={t('jointStudy.slip.hint')}>{t('jointStudy.slip')}
      <select value={c.slip ?? ''} onchange={(e) => set({ slip: (e.currentTarget.value || null) as 'A' | 'B' | null })} data-testid="joint-slip">
        <option value="">{t('jointStudy.slip.no')}</option>
        <option value="A">{t('jointStudy.slip.A')}</option>
        <option value="B">{t('jointStudy.slip.B')}</option>
      </select>
    </label>
  {/if}
  {#if singleBolt(c)}<p class="cc-warn" data-testid="joint-one-bolt">{t('jointStudy.oneBolt')}</p>{/if}
  {#if problem}<p class="cc-problem" role="alert" data-testid="joint-connection-problem">{problem}</p>{/if}
</article>

<style>
  .cc-profile { margin-left: 6px; font-weight: 400; font-size: 0.68rem; color: var(--st-text-3); }
  .cc { display: flex; flex-direction: column; gap: 8px; padding: 10px; border: 1px solid var(--st-hair-strong); border-radius: 6px; background: var(--st-surface-2); }
  .cc:hover, .cc:focus-within { border-color: var(--st-accent); }
  .cc.bad { border-color: var(--st-danger); }
  header { display: flex; align-items: center; gap: 6px; font-size: 0.8rem; }
  .cc-warn { margin: 0; font-size: 0.72rem; line-height: 1.35; color: var(--st-warn); }
  .cc-note { margin: 0; font-size: 0.72rem; line-height: 1.35; color: var(--st-text-3); }
  .cc-arrow { color: var(--st-text-3); }
  .cc-to { flex: 1; min-width: 0; color: var(--st-text-2); }
  .cc-x { border: 0; background: none; color: var(--st-text-3); cursor: pointer; font-size: 1rem; padding: 0 4px; }
  .cc-x:hover { color: var(--st-danger); }
  .cc-kind, .cc-inline { display: flex; align-items: center; gap: 6px; color: var(--st-text-2); font-size: 0.72rem; }
  .cc-kind select { flex: 1; }
  .cc-desc { margin: -4px 0 0; color: var(--st-text-3); font-size: 0.68rem; line-height: 1.4; }
  .cc-row { display: flex; flex-wrap: wrap; gap: 6px 12px; }
  .cc-angle { width: 7rem; font: inherit; font-size: 0.74rem; padding: 2px 4px; border: 1px solid var(--st-hair-strong); border-radius: 3px; background: var(--st-surface); color: var(--st-text); }
  .cc-web { display: flex; align-items: flex-start; gap: 6px; padding-top: 6px; border-top: 1px dashed var(--st-hair); }
  .cc-web > :global(:first-child) { flex: 1; }
  .cc-check { display: flex; align-items: center; gap: 6px; color: var(--st-text-2); font-size: 0.72rem; }
  .cc-problem { margin: 0; color: var(--st-red-text); font-size: 0.72rem; line-height: 1.4; }
  select { font: inherit; padding: 2px 4px; border: 1px solid var(--st-hair-strong); border-radius: 3px; background: var(--st-surface); color: var(--st-text); }
  select:focus-visible, input:focus-visible, button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
</style>
