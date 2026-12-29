<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import type { Change, ChangeKind, ModelDiff } from '../../lib/interop/diff';
  import type { ExchangeModel } from '../../lib/interop/exchange';

  let { diff, incoming, accepted = $bindable(new Set<string>()) }: { diff: ModelDiff; incoming: ExchangeModel; accepted: Set<string> } = $props();

  const KINDS: ChangeKind[] = ['member', 'node', 'support', 'shell', 'case', 'loads', 'combination'];
  const groups = $derived(KINDS.map((kind) => ({ kind, items: diff.changes.filter((c) => c.kind === kind) })).filter((g) => g.items.length));
  let open = $state<Record<string, boolean>>({});

  const members = $derived(new Map(incoming.members.map((m) => [m.id, m])));
  const sections = $derived(new Map(incoming.sections.map((s) => [s.id, s])));
  const nodes = $derived(new Map(incoming.nodes.map((n) => [n.id, n])));
  const cases = $derived(new Map(incoming.loadCases.map((c) => [c.id, c])));
  const combos = $derived(new Map(incoming.combinations.map((c) => [c.id, c])));

  const short = (id: string) => (id.length > 14 ? `…${id.slice(-8)}` : id);
  const at = (x: number, y: number, z: number) => `(${[x, y, z].map((v) => v.toFixed(2)).join('; ')})`;

  function label(c: Change): string {
    const mine = c.stb !== undefined ? ` · ${c.stb}` : '';
    switch (c.kind) {
      case 'member': {
        const m = members.get(c.ext);
        const s = m ? sections.get(m.section) : undefined;
        return `${m?.name ?? short(c.ext)}${mine}${s ? ` · ${s.catalogue ?? s.name}` : ''}`;
      }
      case 'node': case 'support': {
        const n = nodes.get(c.ext);
        return `${short(c.ext)}${mine}${n ? ` ${at(n.x, n.y, n.z)}` : ''}`;
      }
      case 'case': case 'loads': return cases.get(c.ext)?.name ?? short(c.ext);
      case 'combination': return combos.get(c.ext)?.name ?? short(c.ext);
      default: return `${short(c.ext)}${mine}`;
    }
  }

  function fields(c: Change): string {
    return (c.fields ?? []).map((f) => (/^\d+→\d+$/.test(f) ? tp('interop.diff.loadCount', { from: f.split('→')[0]!, to: f.split('→')[1]! }) : t(`interop.diff.field.${f}`))).join(', ');
  }

  function toggle(key: string, on: boolean) {
    const next = new Set(accepted);
    if (on) next.add(key); else next.delete(key);
    accepted = next;
  }

  function toggleGroup(items: Change[], on: boolean) {
    const next = new Set(accepted);
    for (const c of items) { if (on) next.add(c.key); else next.delete(c.key); }
    accepted = next;
  }
</script>

<div class="dl" data-testid="interop-diff">
  {#each groups as g (g.kind)}
    {@const taken = g.items.filter((c) => accepted.has(c.key)).length}
    <section class="dl-group">
      <header>
        <input type="checkbox" checked={taken === g.items.length} indeterminate={taken > 0 && taken < g.items.length}
          onchange={(e) => toggleGroup(g.items, (e.target as HTMLInputElement).checked)} aria-label={t(`interop.diff.kind.${g.kind}`)} data-testid={`interop-diff-all-${g.kind}`} />
        <button type="button" class="dl-head" onclick={() => (open = { ...open, [g.kind]: !open[g.kind] })} aria-expanded={!!open[g.kind]}>
          <strong>{t(`interop.diff.kind.${g.kind}`)}</strong>
          <span>{taken}/{g.items.length}</span>
          <span class="dl-ops">
            {#each ['add', 'change', 'remove'] as op}
              {@const n = g.items.filter((c) => c.op === op).length}
              {#if n}<em class={`op-${op}`}>{n} {t(`interop.diff.op.${op}`)}</em>{/if}
            {/each}
          </span>
        </button>
      </header>
      {#if open[g.kind]}
        <ul>
          {#each g.items.slice(0, 400) as c (c.key)}
            <li>
              <label>
                <input type="checkbox" checked={accepted.has(c.key)} onchange={(e) => toggle(c.key, (e.target as HTMLInputElement).checked)} data-testid={`interop-diff-item-${c.key}`} />
                <em class={`op-${c.op}`}>{t(`interop.diff.op.${c.op}`)}</em>
                <span class="dl-label">{label(c)}</span>
                {#if c.fields?.length}<small>{fields(c)}</small>{/if}
              </label>
            </li>
          {/each}
          {#if g.items.length > 400}<li class="dl-more">+{g.items.length - 400}</li>{/if}
        </ul>
      {/if}
    </section>
  {/each}
</div>

<style>
  .dl { display: flex; flex-direction: column; gap: 4px; max-height: 46vh; overflow: auto; }
  .dl-group { border: 1px solid var(--st-hair); border-radius: var(--st-radius); background: var(--st-surface-2); }
  .dl-group header { display: flex; align-items: center; gap: 6px; padding: 4px 8px; }
  .dl-head { flex: 1; display: flex; align-items: center; gap: 8px; border: 0; background: none; color: var(--st-text); cursor: pointer; padding: 2px 0; text-align: left; font-size: 0.78rem; }
  .dl-head span { color: var(--st-text-3); font-size: 0.72rem; }
  .dl-ops { margin-left: auto; display: flex; gap: 6px; }
  .dl ul { list-style: none; margin: 0; padding: 0 8px 6px 28px; display: flex; flex-direction: column; gap: 2px; }
  .dl li label { display: flex; align-items: baseline; gap: 6px; font-size: 0.74rem; cursor: pointer; }
  .dl-label { color: var(--st-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 260px; }
  .dl small { color: var(--st-text-3); }
  em { font-style: normal; font-size: 0.68rem; padding: 0 4px; border-radius: 3px; }
  .op-add { color: var(--st-ok, var(--st-text-2)); }
  .op-change { color: var(--st-warn, var(--st-text-2)); }
  .op-remove { color: var(--st-text-3); text-decoration: line-through; }
  .dl-more { font-size: 0.72rem; color: var(--st-text-3); }
</style>
