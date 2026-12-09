<script lang="ts">
  /**
   * The operations of a joint beyond its connections, as cards: a stiffener across a member, a
   * doubler on a web, an opening in a plate, a plate of its own on any wall, a trim of a plate along
   * a line. Each says what it is
   * laid on and where, in mm from the node along the member or from the corner of the plate, and can
   * be placed with a click in the view; hovering one shows its plates in the view; the one the joint
   * cannot lay says why.
   */
  import { t } from '../../../lib/i18n';
  import NumberField from './NumberField.svelte';
  import Segmented from './Segmented.svelte';
  import { cornerTrim, defaultOperation, operationPart, takes, type Operation, type OperationKind } from '../../../lib/joint-study/operations';
  import type { JointStudy } from '../../../lib/joint-study/study';
  import { partLabel } from '../../../lib/connection/fe/labels';
  import type { FePlateInput } from '../../../lib/connection/fe/types';
  import { wallsOf } from '../../../lib/connection/fe/layout-kit';

  let { study, plates, problem = null, placing = null, anchored = false, onchange, onfocus, onplace }: {
    study: JointStudy;
    /** The plates of the connections as laid, for an opening to go in. */
    plates: readonly FePlateInput[];
    /** The operation the joint cannot lay, and why. */
    problem?: { operation: number; message: string } | null;
    onchange: (operations: Operation[]) => void;
    onfocus: (parts: ((id: string) => boolean) | null) => void;
    /** The operation waiting for a click in the view, null for none. */
    placing?: number | null;
    /** Whether the trim being placed has its first point and waits for the second. */
    anchored?: boolean;
    /** Wait for a click in the view to place the operation; null to stop waiting. */
    onplace?: (id: number | null) => void;
  } = $props();

  const operations = $derived(study.operations ?? []);
  const fit = (kind: 'stiffener' | 'doubler') => study.members.filter((m) => takes(kind, m.section));
  const name = (id: number) => study.members.find((m) => m.id === id)?.name;
  const holed = $derived(plates.filter((p) => !p.id.startsWith('stiffener') && !p.id.startsWith('doubler') && !/^plate\d+$/.test(p.id)));
  /** The plates a trim with this id can cut: every one laid before it, the connections' and those of the operations above it. */
  const trimmable = (id: number) => plates.filter((p) => { const laid = /^(?:stiffener|doubler|plate)(\d+)/.exec(p.id); return !laid || Number(laid[1]) < id; });
  const sectioned = $derived(study.members.filter((m) => m.section));
  const wallsOfMember = (id: number) => { const s = study.members.find((m) => m.id === id)?.section; return s ? wallsOf(s) : []; };
  const wallName = (w: string) => (/^facet\d+$/.test(w) ? w.replace('facet', `${t('jointStudy.operation.facet')} `) : t(`jointFe.wall.${w}`));
  const kindLabel = (kind: OperationKind) => t(kind === 'plate' ? 'jointStudy.operation.freePlate' : `jointStudy.operation.${kind}`);
  const plateName = (id: string) => partLabel(id, t, name);

  function add(kind: OperationKind) {
    const id = Math.max(0, ...operations.map((o) => o.id)) + 1;
    const member = kind === 'plate' ? sectioned[0]?.id ?? 0 : fit(kind === 'opening' || kind === 'trim' ? 'stiffener' : kind)[0]?.id ?? study.members[0]?.id ?? 0;
    const plate = holed[0];
    const target = kind === 'trim' ? trimmable(id)[0] : plate;
    const op = defaultOperation(kind, id, member, kind === 'plate' ? wallsOfMember(member)[0] ?? '' : target?.id ?? '');
    if (op.kind === 'trim' && target) Object.assign(op, cornerTrim(target.outline) ?? {});
    if (op.kind === 'opening' && plate) {
      const xs = plate.outline.map((p) => p[0]), ys = plate.outline.map((p) => p[1]);
      op.at = [Math.round(500 * (Math.min(...xs) + Math.max(...xs))), Math.round(500 * (Math.min(...ys) + Math.max(...ys)))];
    }
    onchange([...operations, op]);
  }
  const patch = (op: Operation, change: Partial<Operation>) => onchange(operations.map((o) => (o.id === op.id ? ({ ...o, ...change } as Operation) : o)));
  const remove = (op: Operation) => { onfocus(null); if (placing === op.id) onplace?.(null); onchange(operations.filter((o) => o.id !== op.id)); };
  const focusOf = (op: Operation) => (id: string) => (op.kind === 'opening' || op.kind === 'trim' ? id === op.part : id.startsWith(operationPart(op)));
  const LAYS = $derived([{ value: 'along', label: t('jointStudy.operation.lay.along') }, { value: 'across', label: t('jointStudy.operation.lay.across') }, { value: 'flat', label: t('jointStudy.operation.lay.flat') }]);
  const SIDES = $derived([{ value: 'both', label: t('jointStudy.operation.sides.both') }, { value: 'positive', label: '+y' }, { value: 'negative', label: '−y' }]);
</script>

<div class="op" data-testid="joint-operations">
  <p class="op-dim">{t('jointStudy.operations.hint')}</p>
  {#each operations as op (op.id)}
    <div class="op-card" class:placing={placing === op.id} data-kind={op.kind} data-testid="joint-operation" role="group" aria-label={kindLabel(op.kind)}
      onmouseenter={() => onfocus(focusOf(op))} onmouseleave={() => onfocus(null)} onfocusin={() => onfocus(focusOf(op))} onfocusout={() => onfocus(null)}>
      <div class="op-head">
        <strong>{kindLabel(op.kind)} {op.id}</strong>
        {#if onplace}
          <button type="button" class="op-place" aria-pressed={placing === op.id} onclick={() => onplace(placing === op.id ? null : op.id)} title={t('jointStudy.operation.place.hint')} data-anchored={placing === op.id && anchored ? 'true' : undefined} data-testid="joint-operation-place">⌖ {placing === op.id ? t(op.kind === 'trim' ? (anchored ? 'jointStudy.operation.trim.second' : 'jointStudy.operation.trim.first') : 'jointStudy.operation.placing') : t('jointStudy.operation.place')}</button>
        {/if}
        <button type="button" class="op-x" onclick={() => remove(op)} aria-label={t('jointStudy.operation.remove')} data-testid="joint-operation-remove">×</button>
      </div>
      {#if op.kind === 'plate'}
        <div class="op-row">
          <label class="op-field">{t('jointStudy.operation.member')}
            <select value={op.member} onchange={(e) => { const member = Number(e.currentTarget.value); patch(op, { member, wall: wallsOfMember(member)[0] ?? '' }); }} data-testid="joint-operation-member">
              {#each sectioned as m (m.id)}<option value={m.id}>{m.name}</option>{/each}
            </select>
          </label>
          <label class="op-field">{t('jointStudy.operation.wall')}
            <select value={op.wall} onchange={(e) => patch(op, { wall: e.currentTarget.value })} data-testid="joint-operation-wall">
              {#each wallsOfMember(op.member) as w (w)}<option value={w}>{wallName(w)}</option>{/each}
            </select>
          </label>
        </div>
        <Segmented value={op.lay} options={LAYS} onchange={(v) => patch(op, { lay: v as 'flat' | 'along' | 'across' })} testid="joint-operation-lay" />
        <div class="op-row">
          <NumberField label={t('jointStudy.operation.at')} value={op.at} min={-1e6} onchange={(v) => v !== null && patch(op, { at: v })} testid="joint-operation-at" title={t('jointStudy.operation.at.hint')} />
          <NumberField label={t('jointStudy.operation.across')} value={op.across} min={-1e6} onchange={(v) => v !== null && patch(op, { across: v })} testid="joint-operation-across" title={t('jointStudy.operation.across.hint')} />
          <Segmented value={String(op.side)} options={[{ value: '1', label: '+' }, { value: '-1', label: '−' }]} onchange={(v) => patch(op, { side: v === '-1' ? -1 : 1 })} testid="joint-operation-side" />
        </div>
        <div class="op-row">
          <NumberField label={t('jointStudy.operation.width')} value={op.width} onchange={(v) => v && patch(op, { width: v })} testid="joint-operation-w" />
          <NumberField label={op.lay === 'flat' ? t('jointStudy.operation.height') : t('jointStudy.operation.standing')} value={op.height} onchange={(v) => v && patch(op, { height: v })} testid="joint-operation-h" />
          <NumberField label="t" value={op.thickness} onchange={(v) => v && patch(op, { thickness: v })} testid="joint-operation-t" />
          <NumberField label={t('jointStudy.operation.weld')} value={op.weld} auto={0} placeholder={t('jointStudy.operation.weld.auto')} onchange={(v) => patch(op, { weld: v !== null && v > 0 ? v : null })} testid="joint-operation-weld" />
        </div>
      {:else if op.kind === 'trim'}
        <label class="op-field">{t('jointStudy.operation.plate')}
          <select value={op.part} onchange={(e) => { const part = e.currentTarget.value, p = plates.find((x) => x.id === part); patch(op, { part, ...(p ? cornerTrim(p.outline) ?? {} : {}) }); }} data-testid="joint-operation-plate">
            {#if !trimmable(op.id).some((p) => p.id === op.part)}<option value={op.part}>{op.part}</option>{/if}
            {#each trimmable(op.id) as p (p.id)}<option value={p.id}>{plateName(p.id)}</option>{/each}
          </select>
        </label>
        <div class="op-row">
          <NumberField label="x₁" value={op.from[0]} min={-1e6} onchange={(v) => v !== null && patch(op, { from: [v, op.from[1]] })} testid="joint-operation-x1" />
          <NumberField label="y₁" value={op.from[1]} min={-1e6} onchange={(v) => v !== null && patch(op, { from: [op.from[0], v] })} testid="joint-operation-y1" />
          <NumberField label="x₂" value={op.to[0]} min={-1e6} onchange={(v) => v !== null && patch(op, { to: [v, op.to[1]] })} testid="joint-operation-x2" />
          <NumberField label="y₂" value={op.to[1]} min={-1e6} onchange={(v) => v !== null && patch(op, { to: [op.to[0], v] })} testid="joint-operation-y2" />
        </div>
        <div class="op-row">
          <button type="button" class="op-flip" onclick={() => patch(op, { keep: op.keep === 1 ? -1 : 1 })} data-testid="joint-operation-flip">⇄ {t('jointStudy.operation.trim.flip')}</button>
        </div>
        <p class="op-dim">{t('jointStudy.operation.trim.hint')}</p>
      {:else if op.kind === 'opening'}
        <label class="op-field">{t('jointStudy.operation.plate')}
          <select value={op.part} onchange={(e) => patch(op, { part: e.currentTarget.value })} data-testid="joint-operation-plate">
            {#if !holed.some((p) => p.id === op.part)}<option value={op.part}>{op.part}</option>{/if}
            {#each holed as p (p.id)}<option value={p.id}>{plateName(p.id)}</option>{/each}
          </select>
        </label>
        <Segmented value={op.shape} options={[{ value: 'circle', label: t('jointStudy.operation.circle') }, { value: 'rectangle', label: t('jointStudy.operation.rectangle') }]} onchange={(v) => patch(op, { shape: v as 'circle' | 'rectangle' })} testid="joint-operation-shape" />
        <div class="op-row">
          <NumberField label="x" value={op.at[0]} min={-1e6} onchange={(v) => v !== null && patch(op, { at: [v, op.at[1]] })} testid="joint-operation-x" />
          <NumberField label="y" value={op.at[1]} min={-1e6} onchange={(v) => v !== null && patch(op, { at: [op.at[0], v] })} testid="joint-operation-y" />
          <NumberField label={op.shape === 'circle' ? 'Ø' : t('jointStudy.operation.width')} value={op.size[0]} onchange={(v) => v && patch(op, { size: [v, op.shape === 'circle' ? v : op.size[1]] })} testid="joint-operation-w" />
          {#if op.shape === 'rectangle'}<NumberField label={t('jointStudy.operation.height')} value={op.size[1]} onchange={(v) => v && patch(op, { size: [op.size[0], v] })} testid="joint-operation-h" />{/if}
        </div>
        <p class="op-dim">{t('jointStudy.operation.opening.hint')}</p>
      {:else}
        <label class="op-field">{t('jointStudy.operation.member')}
          <select value={op.member} onchange={(e) => patch(op, { member: Number(e.currentTarget.value) })} data-testid="joint-operation-member">
            {#each fit(op.kind) as m (m.id)}<option value={m.id}>{m.name}</option>{/each}
          </select>
        </label>
        <div class="op-row">
          <NumberField label={t('jointStudy.operation.at')} value={op.at} min={-1e6} onchange={(v) => v !== null && patch(op, { at: v })} testid="joint-operation-at" title={t('jointStudy.operation.at.hint')} />
          {#if op.kind === 'doubler'}<NumberField label={t('jointStudy.operation.length')} value={op.length} onchange={(v) => v && patch(op, { length: v })} testid="joint-operation-length" />{/if}
          <NumberField label="t" value={op.thickness} onchange={(v) => v && patch(op, { thickness: v })} testid="joint-operation-t" />
        </div>
        <div class="op-row">
          {#if study.members.find((m) => m.id === op.member)?.section?.shape === 'i'}
            <Segmented value={op.sides} options={SIDES} onchange={(v) => patch(op, { sides: v as 'both' | 'positive' | 'negative' })} testid="joint-operation-sides" />
          {/if}
          {#if op.kind === 'stiffener'}
            <NumberField label={t('jointStudy.operation.chamfer')} value={op.chamfer} onchange={(v) => v !== null && patch(op, { chamfer: Math.max(0, v) })} testid="joint-operation-chamfer" auto={0} />
            <NumberField label={t('jointStudy.operation.weld')} value={op.weld} auto={0} placeholder={t('jointStudy.operation.weld.auto')} onchange={(v) => patch(op, { weld: v !== null && v > 0 ? v : null })} testid="joint-operation-weld" />
          {:else}
            <NumberField label={t('jointStudy.operation.weld')} value={op.weld} onchange={(v) => v && patch(op, { weld: v })} testid="joint-operation-weld" />
          {/if}
        </div>
      {/if}
      {#if problem?.operation === op.id}<p class="op-bad" data-testid="joint-operation-problem">{problem.message}</p>{/if}
    </div>
  {/each}
  <div class="op-add">
    <button type="button" onclick={() => add('stiffener')} disabled={!fit('stiffener').length} data-testid="joint-add-stiffener">+ {t('jointStudy.operation.stiffener')}</button>
    <button type="button" onclick={() => add('doubler')} disabled={!fit('doubler').length} data-testid="joint-add-doubler">+ {t('jointStudy.operation.doubler')}</button>
    <button type="button" onclick={() => add('opening')} disabled={!holed.length} data-testid="joint-add-opening">+ {t('jointStudy.operation.opening')}</button>
    <button type="button" onclick={() => add('plate')} disabled={!sectioned.length} data-testid="joint-add-plate">+ {t('jointStudy.operation.freePlate')}</button>
    <button type="button" onclick={() => add('trim')} disabled={!plates.length} data-testid="joint-add-trim">+ {t('jointStudy.operation.trim')}</button>
  </div>
</div>

<style>
  .op { display: flex; flex-direction: column; gap: 6px; }
  .op-dim { margin: 0; color: var(--st-text-3); font-size: 0.68rem; line-height: 1.4; }
  .op-bad { margin: 0; color: var(--st-danger); font-size: 0.7rem; }
  .op-card { border: 1px solid var(--st-hair-strong); border-radius: 6px; padding: 6px 8px; display: flex; flex-direction: column; gap: 6px; background: var(--st-surface); }
  .op-card:hover, .op-card:focus-within, .op-card.placing { border-color: var(--st-accent); }
  .op-place { font: inherit; font-size: 0.68rem; margin-left: auto; margin-right: 6px; padding: 1px 7px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: none; color: var(--st-text-2); cursor: pointer; }
  .op-place[aria-pressed='true'] { border-color: var(--st-accent); color: var(--st-text); }
  .op-flip { font: inherit; font-size: 0.7rem; padding: 2px 8px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: none; color: var(--st-text-2); cursor: pointer; }
  .op-flip:hover { border-color: var(--st-accent); color: var(--st-text); }
  .op-head { display: flex; justify-content: space-between; align-items: center; font-size: 0.74rem; }
  .op-x { font: inherit; border: 0; background: none; color: var(--st-text-3); cursor: pointer; font-size: 1rem; line-height: 1; }
  .op-x:hover { color: var(--st-danger); }
  .op-row { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }
  .op-field { display: flex; align-items: center; gap: 6px; font-size: 0.72rem; color: var(--st-text-2); }
  .op-field select { font: inherit; font-size: 0.72rem; }
  .op-add { display: flex; flex-wrap: wrap; gap: 6px; }
  .op-add button { font: inherit; font-size: 0.72rem; padding: 3px 9px; border: 1px dashed var(--st-hair-strong); border-radius: 4px; background: none; color: var(--st-text-2); cursor: pointer; }
  .op-add button:hover:not(:disabled) { border-color: var(--st-accent); color: var(--st-text); }
  .op-add button:disabled { opacity: 0.5; cursor: default; }
</style>
