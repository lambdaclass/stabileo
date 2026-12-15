<script lang="ts">
  /** Step 4, the strands of the deck's precast girders, every girder alike unless one is changed on its own (Specifications › Prestressed). */
  import StrandsEditor from './StrandsEditor.svelte';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { girderDims } from '../../../lib/bridge/spec';
</script>

<StrandsEditor dims={girderDims(bridgeUi.draft.deck)} prestress={bridgeUi.draft.prestress} span={bridgeUi.draft.spans[0] ?? 30} edit={(fn) => bridgeUi.edit((s) => fn(s.prestress))} />
