<script lang="ts">
  /**
   * The typologies of one kind of element as drawn chips: a small cross-section of each, so the
   * choice is read off the drawing and not off a list of names. The drawings are schematic and
   * share one stroke: slab and ground in grey, the element itself in the accent colour.
   */
  import { t } from '../../../lib/i18n';
  import { TYPOLOGIES } from '../../../lib/model/physical';
  import { typologySection, type SectionDims } from '../../../lib/model/building/typology-section';

  let { kind, value = $bindable(), disabled = false, testid, exclude = [], dims }: {
    kind: 'column' | 'beam' | 'brace' | 'slab' | 'wall'; value: string; disabled?: boolean; testid?: string;
    /** Typologies placed by a tool of their own (the ramp), left out of this choice. */
    exclude?: string[];
    /** The sizes the next one is drawn with: the card then draws its section to scale. */
    dims?: SectionDims;
  } = $props();

  const list = $derived((TYPOLOGIES[kind] ?? []).filter((ty) => !exclude.includes(ty)));
  const scaled = $derived(dims && value ? typologySection(kind, value, dims) : null);
</script>

{#snippet shape(ty: string)}
        {#if kind === 'beam'}
          {#if ty === 'foundation'}<line class="gnd" x1="2" y1="10" x2="38" y2="10" />{#each [4, 9, 31, 36] as x}<line class="gnd" x1={x} y1="10" x2={x - 3} y2="14" />{/each}<rect class="el" x="13" y="10" width="14" height="14" />
          {:else if ty === 'tie'}<line class="gnd" x1="2" y1="17" x2="38" y2="17" /><rect class="el" x="16" y="9" width="8" height="8" />
          {:else if ty === 'boundary'}<rect class="ctx" x="2" y="10" width="36" height="5" /><line class="el-d" x1="20" y1="4" x2="20" y2="21" />
          {:else if ty === 'strap'}<line class="gnd" x1="2" y1="22" x2="38" y2="22" /><rect class="ctx" x="2" y="16" width="9" height="6" /><rect class="ctx" x="29" y="16" width="9" height="6" /><rect class="el" x="6" y="12" width="28" height="5" />
          {:else}
            {#if ty === 'edge'}<rect class="ctx" x="2" y="10" width="32" height="5" />{:else}<rect class="ctx" x="2" y="10" width="36" height="5" />{/if}
            {#if ty === 'dropped'}<rect class="el" x="14" y="10" width="12" height="15" />
            {:else if ty === 'flat'}<rect class="el" x="9" y="10" width="22" height="5" />
            {:else if ty === 'inverted'}<rect class="el" x="14" y="2" width="12" height="13" />
            {:else if ty === 'below'}<rect class="el" x="14" y="15" width="12" height="10" />
            {:else if ty === 'edge'}<rect class="el" x="24" y="10" width="10" height="15" />
            {:else if ty === 'postTensioned'}<rect class="el" x="14" y="10" width="12" height="15" /><path class="ctx-l" d="M15 13Q20 27 25 13" />
            {:else if ty === 'steel'}<path class="el" d="M14 15.8h12M14 25h12M20 15.8v9.2" />
            {:else}<rect class="el" x="14" y="15" width="12" height="10" /><path class="ctx-l" d="M17 16v8M20 16v8M23 16v8" />{/if}
            <path class="lvl" d="M36 10h3M37.5 10l-1.5 -2.5h3z" />
          {/if}
        {:else if kind === 'column'}
          {#if ty === 'concrete'}<rect class="el" x="11" y="5" width="18" height="18" />{#each [[14, 8], [26, 8], [14, 20], [26, 20]] as [x, y]}<circle class="bar" cx={x} cy={y} r="1.4" />{/each}
          {:else if ty === 'steel'}<path class="el" d="M11 5h18M11 23h18M20 5v18" />
          {:else if ty === 'composite'}<rect class="ctx" x="9" y="3" width="22" height="22" /><path class="el" d="M13 7h14M13 21h14M20 7v14" />
          {:else}<rect class="el" x="11" y="5" width="18" height="18" /><circle class="ctx-l" cx="20" cy="14" r="3" /><circle class="ctx-l" cx="20" cy="14" r="6" />{/if}
        {:else if kind === 'slab'}
          {#if ty === 'solid'}<rect class="el" x="2" y="10" width="36" height="8" />
          {:else if ty === 'joist'}<rect class="ctx" x="2" y="10" width="36" height="10" />{#each [7, 19, 31] as x}<rect class="el" x={x - 1.5} y="10" width="3" height="10" />{/each}<rect class="el" x="2" y="8" width="36" height="2" />
          {:else if ty === 'waffle'}{#each [6, 15, 24] as x}<rect class="el" x={x - 1.5} y="10" width="3" height="10" />{/each}<rect class="el" x="30" y="8" width="8" height="12" /><rect class="ctx" x="32" y="20" width="4" height="7" /><rect class="el" x="2" y="8" width="36" height="2" />
          {:else if ty === 'hollowCore'}<rect class="el" x="2" y="8" width="36" height="12" />{#each [8, 16, 24, 32] as x}<circle class="ctx" cx={x} cy="14" r="3" />{/each}
          {:else if ty === 'composite'}<path class="el-f" d="M2 8H38V14L35 14L32 19H26L23 14H17L14 19H8L5 14H2Z" /><path class="stl" d="M2 14H5L8 19H14L17 14H23L26 19H32L35 14H38" />
          {:else if ty === 'postTensioned'}<rect class="el" x="2" y="8" width="36" height="12" /><path class="ctx-l" d="M3 11Q20 26 37 11" />
          {:else if ty === 'onGrade'}<rect class="el" x="2" y="8" width="36" height="7" /><line class="gnd" x1="2" y1="15" x2="38" y2="15" />{#each [6, 14, 22, 30] as x}<line class="gnd" x1={x} y1="15" x2={x - 4} y2="21" />{/each}
          {:else if ty === 'pending'}<rect class="ctx" x="2" y="9" width="36" height="9" stroke-dasharray="2 2" /><text class="tp-q" x="20" y="16.5">?</text>
          {:else}<path class="el" d="M2 24L38 8v5L2 27z" /><line class="gnd" x1="2" y1="27" x2="38" y2="27" />{/if}
        {:else if kind === 'wall'}
          {#if ty === 'concrete'}<rect class="el" x="14" y="2" width="12" height="24" /><path class="ctx-l" d="M17 4v20M23 4v20" />
          {:else if ty === 'masonry'}<rect class="el" x="12" y="2" width="16" height="24" />{#each [8, 14, 20] as y}<line class="ctx-l" x1="12" y1={y} x2="28" y2={y} />{/each}
          {:else}<rect class="el" x="16" y="2" width="9" height="24" /><line class="gnd" x1="2" y1="10" x2="16" y2="10" />{#each [4, 9, 14] as x}<line class="gnd" x1={x} y1="10" x2={x - 3} y2="14" />{/each}{/if}
        {:else}
          <rect class="ctx" x="4" y="3" width="32" height="22" /><path class="el" d="M4 25L36 3{ty === 'steel' ? 'M4 3L36 25' : ''}" />
        {/if}
{/snippet}

<div class="tp" role="radiogroup" aria-label={t('physical.typology')} data-testid={testid}>
  {#each list as ty (ty)}
    <button type="button" class="tp-chip" class:on={value === ty} role="radio" aria-checked={value === ty}
      {disabled} onclick={() => (value = ty)} title={t(`physical.typ.${ty}`)} data-testid={testid ? `${testid}-${ty}` : undefined}>
      <svg viewBox="0 0 40 28" aria-hidden="true">
        {@render shape(ty)}
      </svg>
      <span>{t(`physical.typ.${ty}`)}</span>
    </button>
  {/each}
</div>
{#if value && (TYPOLOGIES[kind] ?? []).includes(value) && kind !== 'brace'}
  <!-- The chosen typology, drawn larger, with what it is and how it meets the slab and the columns. -->
  <div class="tp-card" data-testid={testid ? `${testid}-card` : undefined}>
    {#if scaled}
      <svg viewBox="0 0 96 60" aria-hidden="true" class="tp-scaled" data-testid={testid ? `${testid}-section` : undefined}>
        {#each scaled.items as it, i (i)}
          {#if it.kind === 'rect'}<rect class={it.cls} x={it.x} y={it.y} width={it.w} height={it.h} />
          {:else if it.kind === 'circle'}<circle class={it.cls} cx={it.cx} cy={it.cy} r={it.r} />
          {:else}<path class={it.cls} d={it.d} />{/if}
        {/each}
        <text class="tp-dim" x="48" y="57">{scaled.label}</text>
      </svg>
    {:else}
      <svg viewBox="0 0 40 28" aria-hidden="true">{@render shape(value)}</svg>
    {/if}
    <p><strong>{t(`physical.typ.${value}`)}</strong> · {t(`physical.desc.${kind}.${value}`)}</p>
  </div>
{/if}

<style>
  .tp { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0; }
  .tp-chip { display: flex; flex-direction: column; align-items: center; gap: 1px; width: 4.4rem; padding: 3px 2px;
    background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: 4px; cursor: pointer; color: var(--st-text-2); }
  .tp-chip.on { border-color: var(--st-accent); color: var(--st-text); background: var(--st-surface-3); }
  .tp-chip:disabled { opacity: 0.5; cursor: default; }
  .tp-chip span { font-size: 0.6rem; line-height: 1.1; text-align: center; }
  .tp-chip svg { width: 40px; height: 28px; }
  .tp-chip svg :global(.el) { fill: color-mix(in srgb, var(--st-accent) 25%, transparent); stroke: var(--st-accent); stroke-width: 1.3; }
  .tp-chip svg :global(path.el) { fill: none; stroke-width: 2; }
  .tp-chip svg :global(.ctx) { fill: var(--st-surface-3); stroke: var(--st-text-3); stroke-width: 0.8; }
  .tp-chip svg :global(.tp-q) { font-size: 8px; fill: var(--st-warn, var(--st-accent)); text-anchor: middle; font-weight: 700; }
  .tp-chip svg :global(.el-d) { stroke: var(--st-accent); stroke-width: 1.6; stroke-dasharray: 2 2; }
  .tp-chip svg :global(.ctx-l) { fill: none; stroke: var(--st-text-3); stroke-width: 0.7; }
  .tp-chip svg :global(.gnd) { stroke: var(--st-text-3); stroke-width: 0.9; }
  .tp-chip svg :global(.lvl), .tp-card svg :global(.lvl) { fill: var(--st-text-3); stroke: var(--st-text-3); stroke-width: 0.6; }
  .tp-chip svg :global(.bar), .tp-card svg :global(.bar) { fill: var(--st-text); }
  .tp-chip svg :global(.el-f), .tp-card svg :global(.el-f) { fill: color-mix(in srgb, var(--st-accent) 25%, transparent); stroke: var(--st-accent); stroke-width: 1; }
  .tp-chip svg :global(.stl), .tp-card svg :global(.stl) { fill: none; stroke: var(--st-info); stroke-width: 1.2; }
  .tp-card { display: flex; gap: 8px; align-items: flex-start; margin: 2px 0 6px; padding: 6px; border: 1px solid var(--st-hair); border-radius: 4px; background: var(--st-surface-2); }
  .tp-card svg { width: 96px; height: 67px; flex: none; }
  .tp-card p { margin: 0; font-size: 0.68rem; line-height: 1.4; color: var(--st-text-2); min-width: 0; }
  .tp-card strong { color: var(--st-text); font-weight: 600; }
  .tp-card svg :global(.el) { fill: color-mix(in srgb, var(--st-accent) 25%, transparent); stroke: var(--st-accent); stroke-width: 1; }
  .tp-card svg :global(path.el) { fill: none; stroke-width: 1.6; }
  .tp-card svg :global(.ctx) { fill: var(--st-surface-3); stroke: var(--st-text-3); stroke-width: 0.6; }
  .tp-card svg :global(.ctx-l) { fill: none; stroke: var(--st-text-3); stroke-width: 0.5; }
  .tp-card svg :global(.gnd) { stroke: var(--st-text-3); stroke-width: 0.7; }
  .tp-card svg.tp-scaled :global(.el) { stroke-width: 0.8; }
  .tp-card svg.tp-scaled :global(path.el) { fill: color-mix(in srgb, var(--st-accent) 25%, transparent); stroke-width: 0.8; }
  .tp-card svg.tp-scaled :global(.ctx) { fill: color-mix(in srgb, var(--st-text-3) 30%, transparent); stroke-width: 0.5; }
  .tp-card svg.tp-scaled :global(path.ctx-l), .tp-card svg.tp-scaled :global(path.gnd) { fill: none; }
  .tp-card svg.tp-scaled :global(.stl) { fill: none; stroke: var(--st-info); stroke-width: 1; }
  .tp-card svg :global(.tp-dim) { font-size: 7px; fill: var(--st-text-2); text-anchor: middle; font-family: var(--st-mono); }
</style>
