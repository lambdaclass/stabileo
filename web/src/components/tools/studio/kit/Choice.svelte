<script lang="ts" generics="T extends string">
  let { label, value, options, onchange, hideLabel = false, inline = false, testid }: {
    label: string; value: T; options: readonly { id: T; label: string; title?: string }[]; onchange: (v: T) => void; hideLabel?: boolean; /** The label beside its options. */ inline?: boolean; testid?: string;
  } = $props();
  const uid = $props.id();
</script>

<fieldset class="choice" class:inline data-testid={testid}>
  <legend class:hidden={hideLabel}>{label}</legend>
  <div class="options">
    {#each options as option (option.id)}
      <label title={option.title} class:on={option.id === value}>
        <input type="radio" name={uid} value={option.id} checked={option.id === value} onchange={() => onchange(option.id)} />
        <span>{option.label}</span>
      </label>
    {/each}
  </div>
</fieldset>

<style>
  .choice { border: 0; padding: 0; margin: 0; min-width: 0; }
  legend { padding: 0; margin: 0 0 .35rem; font-size: .9375rem; color: var(--fg); }
  .inline { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
  .inline legend { float: left; margin: 0; }
  .hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .options { display: flex; flex-wrap: wrap; gap: .3rem; }
  label { position: relative; display: inline-flex; align-items: center; justify-content: center; min-height: 36px; padding: .25rem .7rem; border: 1px solid var(--hair); border-radius: 4px; background: var(--card); color: var(--fg-2); font-size: .875rem; line-height: 1.2; text-align: center; cursor: pointer; }
  label:hover { color: var(--fg); }
  label.on { color: var(--fg); border-color: var(--lp-accent); background: color-mix(in srgb, var(--lp-accent) 14%, var(--card)); }
  label:focus-within { outline: 2px solid var(--st-focus, #6fb0ea); outline-offset: 1px; }
  input { position: absolute; inset: 0; opacity: 0; margin: 0; cursor: pointer; }
  @media (any-pointer: coarse) { label { min-height: 44px; } }
</style>
