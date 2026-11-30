import { mount } from 'svelte';
import MaterialPresetSelector from '../../src/components/MaterialPresetSelector.svelte';

import { modelStore } from '../../src/lib/store/model.svelte';

const calls = { old: [] as number[], replacement: [] as number[] };
function record(which: keyof typeof calls, id: number) {
  calls[which].push(id);
  const saved = [...modelStore.materials.values()].find(m => m.name === 'Callback specimen' && m.nu === 0.271);
  document.body.dataset.calls = JSON.stringify({ ...calls, saved: saved?.id });
}

const props = $state({
  open: true, initialTab: 'invent' as const, onselect: () => {}, onclose: () => {}, oninvent: (id: number) => record('old', id),
});
mount(MaterialPresetSelector, { target: document.body, props });
document.querySelector('#replace')!.addEventListener('click', () => {
  props.oninvent = id => record('replacement', id);
});
document.querySelector('#toggle')!.addEventListener('click', () => { props.open = !props.open; });
