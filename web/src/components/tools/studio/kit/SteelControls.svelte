<script lang="ts">
  import { CODES, CODE_NAMES, STEEL, shortName, type CodeId, type Form, type Section } from './catalog';
  import { tk } from './i18n';
  import Info from './Info.svelte';

  let { title, about, form, code, name, section, sections, onset, onrest, testid = 'studio-section' }: {
    title: string; about: string; form: Form; code: CodeId;
    /** The section the reader chose, empty while the tool picks it, and the one in use. */
    name: string; section: Section | null; sections: readonly Section[];
    onset: (patch: { code?: CodeId; section?: string }) => void; onrest: () => void; testid?: string;
  } = $props();
</script>

<h2>{title} <Info label={title}>{about}</Info></h2>
<select aria-label={title} value={name} onchange={e => { onset({ section: e.currentTarget.value }); onrest(); }} data-testid={testid}>
  <option value="">{tk('studio.auto')}{!name && section ? `: ${shortName(section)}` : ''}</option>
  {#each sections as c (c.name)}<option value={c.name}>{shortName(c)}</option>{/each}
</select>
<label class="line">{tk('studio.code')}
  <select value={code} onchange={e => { onset({ code: e.currentTarget.value as CodeId, section: '' }); onrest(); }} data-testid="studio-code">{#each CODES as id (id)}<option value={id}>{CODE_NAMES[id]} · {STEEL[id][form].grade}</option>{/each}</select>
</label>

<style>
  h2 { display: flex; align-items: center; gap: .4rem; }
</style>
