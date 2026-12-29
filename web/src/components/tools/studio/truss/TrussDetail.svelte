<script lang="ts">
  import { CODE_NAMES, combinationName, shortName } from '../kit/catalog';
  import { force, metres, percent } from '../kit/units';
  import type { Assessment } from './assess';
  import { ts } from '../kit/i18n';

  let { a }: { a: Assessment } = $props();
  let open = $state(false);
</script>

<details bind:open>
  <summary>{ts('detail')}</summary>
  {#if open}
    <div>
      <div class="table-scroll">
        <table>
          <thead><tr><th>{ts('bar')}</th><th>{ts('tubes')}</th><th>{ts('length')}</th><th>{ts('force')} <small>({a.factors.map(combinationName).join('; ')})</small></th><th>{ts('use')}</th></tr></thead>
          <tbody>
            {#each a.bars as b, k}
              {@const bar = a.geometry.bars[k]}
              <tr class:bad={b.ratio > 1}><td>{bar.a + 1}–{bar.b + 1} · {ts(`group.${bar.group}`)}</td><td>{shortName(a.sizes[bar.group])}</td><td>{metres(b.length)}</td><td>{force(b.n)}</td><td>{percent(b.ratio)}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p>{ts('reactions')} (D + L): {a.reactions.map(r => force(r.fz)).join(' · ')}</p>
    </div>
  {/if}
</details>
<details>
  <summary>{ts('method')}</summary>
  <div><p>{ts('method.text', { code: CODE_NAMES[a.code], steel: a.steel.grade })}</p></div>
</details>

<style>
  .bad td { color: var(--st-danger); }
</style>
