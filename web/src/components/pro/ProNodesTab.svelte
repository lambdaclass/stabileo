<script lang="ts">
  import { untrack } from 'svelte';
  import { axesStore } from '../../lib/axes/axes.svelte';
  import { reframeDraft } from '../../lib/axes/reframe-draft';
  import { progressiveRows } from '../../lib/utils/progressive-rows.svelte';
  import { parseDecimal } from '../../lib/utils/numeric-input';
  import { modelStore, uiStore } from '../../lib/store';
  import { t, tp, capitalized } from '../../lib/i18n';
  import DrawInModelButton from './DrawInModelButton.svelte';
  import IdsToggle from '../IdsToggle.svelte';
  import WriteInPanelButton from './WriteInPanelButton.svelte';
  import WriteCard from './WriteCard.svelte';
  import { drawState } from '../../lib/store/draw-state.svelte';
  import { axesKey } from '../../lib/axes/display';
  import { nodeMoveArgs3D, nodeShown3D, standingPlane } from '../../lib/axes/node-coords';
  import { findCoincidentNode } from '../../lib/engine/mesh-weld';
  import { addNodeRow } from '../../lib/actions/node-rows';
  import { mergeNodesInto } from '../../lib/model/edit/cleanup';
  import { toDisplay, fromDisplay } from '../../lib/utils/units';
  import { unitQ } from '../../lib/store/display-units.svelte';
  import QuantityInput from './loads/QuantityInput.svelte';

  /*
   * The cells hold text in the display units (`uiStore.unitSystem`): what is typed, pasted or
   * shown is converted at the edge, and the model keeps metres. A row keeps its text until it is
   * committed, so an unsaved row can be typed field by field.
   */
  interface NodeRow {
    id: number | null;  // null = unsaved new row
    x: string;
    y: string;
    z: string;
    name: string;
    required?: [boolean, boolean, boolean];
  }
  /** A coordinate as the cell shows it. */
  const shown = (m: number) => String(+toDisplay(m, 'length', uiStore.unitSystem).toPrecision(12));
  /** A typed coordinate, in metres; null when it does not read. */
  const metres = (s: string): number | null => { const v = parseDecimal(s); return v === null ? null : fromDisplay(v, 'length', uiStore.unitSystem); };

  let rows = $state<NodeRow[]>([]);
  let pasteError = $state<string | null>(null);
  let selectedRowIdx = $state<number | null>(null);

  /*
   * Sync rows from modelStore on mount and whenever a node is added, removed or moved. Unsaved
   * rows (id === null) are kept so Add → type → commit works. The rows used to be rebuilt only
   * when the list of ids changed, so a node moved elsewhere (Transform, a drag, the quick editor,
   * undo) kept its old text here, and leaving one of its cells wrote that old position back.
   */
  let draftFrame = axesStore.frame;
  $effect.pre(() => {
    const frame = axesStore.frame;
    if (frame === draftFrame) return;
    untrack(() => {
      const reframe = reframeDraft(draftFrame, frame);
      rows = rows.map(r => {
        if (r.id !== null) return r;
        const [x, y, z] = reframe.text([r.x, r.y, r.z]);
        return { ...r, x, y, z, required: reframe.flags(r.required ?? [true, true, false]) as [boolean, boolean, boolean] };
      });
      [wX, wY, wZ] = reframe.triple([wX, wY, wZ]);
      draftFrame = frame;
    });
  });
  let synced = '';
  $effect(() => {
    const storeNodes = [...modelStore.nodes.values()];
    const unsavedRows = rows.filter(r => r.id === null);
    const plane = standingPlane();
    const signature = uiStore.unitSystem + '#' + axesKey() + '#' + plane + '#' + storeNodes.map(n => `${n.id}:${n.x}:${n.y}:${n.z ?? 0}:${n.name ?? ''}`).join('|');
    if (signature !== synced) {
      synced = signature;
      rows = [
        ...storeNodes.map(n => {
          const [ux, uy, uz] = nodeShown3D(n, plane);
          return { id: n.id, x: shown(ux), y: shown(uy), z: shown(uz), name: n.name ?? '' };
        }),
        ...unsavedRows,
      ];
    }
  });

  const parseNumber = metres;

  function addEmptyRow() {
    rows = [...rows, { id: null, x: '', y: '', z: '', name: '' }];
    batches.reach(rows.length - 1);
  }

  function commitRow(idx: number) {
    const row = rows[idx];
    if (!row) return;
    const required = row.required ?? [true, true, false];
    const coordinate = (value: string, index: number) => !required[index] && value.trim() === '' ? 0 : parseNumber(value);
    const ux = coordinate(row.x, 0);
    const uy = coordinate(row.y, 1);
    const uz = coordinate(row.z, 2);
    if (ux === null || uy === null || uz === null) return;
    const [x, y, z] = nodeMoveArgs3D([ux, uy, uz]);

    if (row.id === null) {
      // New node — or the one already at these coordinates, whose name stays (`addNodeRow`).
      const realId = addNodeRow(x, y, z, row.name);
      rows[idx] = { ...rows[idx], id: realId };
    } else {
      // Only a real change is written: leaving a cell untouched is not an edit. Compared as the
      // cells show it, so a value that only went through the unit conversion is not a move.
      const id = row.id;
      const n = modelStore.nodes.get(id);
      const was = n ? nodeShown3D(n) : null;
      if (was && row.x === shown(was[0]) && row.y === shown(was[1]) && row.z === shown(was[2])) return;
      if (n && n.x === x && n.y === y && (n.z ?? 0) === z) return;
      // `updateNode` pushes no undo of its own — its callers are expected to — so without the
      // batch this edit could not be undone. Moved onto another node, it becomes that node: left
      // as a twin in the same place it would look joined and analyse as a cut, the defect the
      // welds exist to prevent.
      const onto = findCoincidentNode([...modelStore.nodes.values()].filter((n) => n.id !== id), x, y, z);
      if (onto !== null) {
        modelStore.batch(() => { modelStore.updateNode(id, x, y, z); mergeNodesInto(new Map([[id, onto]])); });
      } else {
        modelStore.batch(() => modelStore.updateNode(id, x, y, z));
      }
    }
  }

  function handleBlur(e: FocusEvent, idx: number) {
    // A new row's blank Z is not an intentional zero while the user is still
    // moving between its fields. Weld only on leaving the row's fields or pressing Enter/Apply.
    // Its fields, not the row: Tab from Z lands on the row's own × button, which has no blur of
    // its own, and a row that waited for focus to leave the whole <tr> was never committed.
    const rowElement = (e.currentTarget as HTMLElement).closest('tr');
    if (rows[idx]?.id === null && e.relatedTarget instanceof HTMLInputElement && rowElement?.contains(e.relatedTarget)) return;
    commitRow(idx);
  }

  function deleteRow(idx: number) {
    const row = rows[idx];
    if (row.id !== null) {
      modelStore.removeNode(row.id);
    }
    rows = rows.filter((_, i) => i !== idx);
  }

  function handleKeydown(e: KeyboardEvent, idx: number) {
    if (e.key === 'Enter') {
      commitRow(idx);
      // If last row, add a new one
      if (idx === rows.length - 1) {
        addEmptyRow();
        // Focus the X input of the new row after a tick
        setTimeout(() => {
          const inputs = document.querySelectorAll('.pro-nodes-table input[data-col="x"]');
          const lastInput = inputs[inputs.length - 1] as HTMLInputElement;
          lastInput?.focus();
        }, 10);
      }
    }
  }

  function handlePaste(e: ClipboardEvent) {
    const text = e.clipboardData?.getData('text');
    if (!text) return;

    // Check if it looks like tabular data (has tabs or multiple lines)
    if (!text.includes('\t') && !text.includes('\n')) return;

    e.preventDefault();
    pasteError = null;

    const lines = text.trim().split('\n').filter(l => l.trim());
    const points: Array<[number, number, number]> = [];
    // Validate before mutating, so an invalid row cannot leave a partial import.
    for (let i = 0; i < lines.length; i++) {
      const parts = lines[i].split('\t').map(s => s.trim());
      if (parts.length < 2) {
        pasteError = t('pro.pasteRowError').replace('{n}', String(i + 1)).replace('{cols}', '2').replace('{names}', 'X, Y');
        return;
      }
      const x = parseNumber(parts[0]);
      const y = parseNumber(parts[1]);
      const z = parts.length < 3 || parts[2] === '' ? 0 : parseNumber(parts[2]);
      if (x === null || y === null || z === null) {
        pasteError = t('pro.pasteInvalidNum').replace('{n}', String(i + 1));
        return;
      }
      points.push(nodeMoveArgs3D([x, y, z]));
    }

    // The effect reads the canonical coordinates of reused nodes, once per id. One undo step,
    // and none when every row is a node already there.
    if (points.length) modelStore.addNodesWelded(points);
  }

  function handleRowClick(idx: number) {
    selectedRowIdx = idx;
    const row = rows[idx];
    if (row.id !== null) {
      uiStore.selectMode = 'nodes';
      uiStore.setSelection(new Set([row.id]), new Set());
    }
  }

  /** A double click on a row frames that node in the model (the Alt+Z of the selection); not on a cell being edited. */
  function handleRowDblClick(idx: number, e: MouseEvent) {
    if ((e.target as HTMLElement).closest('input, select, button, textarea')) return;
    handleRowClick(idx);
    if (rows[idx]?.id !== null) window.dispatchEvent(new CustomEvent('stabileo-zoom-to-selection'));
  }

  /* Rows drawn in batches (`progressive-rows.svelte.ts`); a node selected in the model is drawn first. */
  const batches = progressiveRows(() => rows, undefined, undefined, 300);
  // Listen for node selection from viewport → highlight row
  $effect(() => {
    if (uiStore.selectedNodes.size === 1) {
      const nodeId = [...uiStore.selectedNodes][0];
      const idx = rows.findIndex(r => r.id === nodeId);
      if (idx >= 0) { selectedRowIdx = idx; batches.reach(idx); }
    }
  });

  function commitAll() {
    for (let i = 0; i < rows.length; i++) {
      commitRow(i);
    }
  }

  function clearAll() {
    for (const row of rows) {
      if (row.id !== null) modelStore.removeNode(row.id);
    }
    rows = [];
  }

  const nodeCount = $derived(rows.filter(r => r.id !== null).length);

  // ── Write a node: its three coordinates (empty is 0), Enter, the next one ──
  let wX = $state<number | null>(null), wY = $state<number | null>(null), wZ = $state<number | null>(null);
  let wError = $state<string | null>(null);
  function writeNode() {
    wError = null;
    // Welded, as the table's rows and the paste are: the coordinates of an existing node
    // select it rather than stacking a twin that looks joined and analyses as a cut.
    const [x, y, z] = nodeMoveArgs3D([wX ?? 0, wY ?? 0, wZ ?? 0]);
    const id = modelStore.addNodeWelded(x, y, z);
    uiStore.selectNode(id, false);
    uiStore.toast(t('viewport3d.nodeCreated').replace('{id}', String(id)), 'success');
    wX = null; wY = null; wZ = null;
  }
</script>

<div class="pro-nodes">
  <div class="pro-nodes-header">
    <span class="pro-nodes-count">{t('pro.nNodes').replace('{n}', String(nodeCount))}</span>
    <!--
      ── Two ways to make a node, side by side ─────────────────────────
      "Draw" puts the pointer to work in the MODEL; "Write" opens a card for
      the coordinates. The table's own "+ Node" row did what "Write" does,
      less precisely, so it went; Enter on the last row still adds one.
    -->
    <div class="pro-nodes-actions">
      <IdsToggle kind="nodes" look="panel" />
      <DrawInModelButton tool="node" label={t('pro.oneNode')} icon="node" testid="draw-node" />
      <WriteInPanelButton kind="node" label={t('pro.oneNode')} testid="write-node" />
      <button class="pro-btn pro-btn-sm" onclick={commitAll} title={t('pro.apply')} data-testid="pro-apply-nodes">{t('pro.apply')}</button>
      <button class="pro-btn pro-btn-sm pro-btn-danger" onclick={clearAll} title={t('pro.clear')}>{t('pro.clear')}</button>
    </div>
  </div>

  {#if drawState.writing === 'node'}
    <WriteCard title={capitalized(tp('pro.writeWhat', { what: t('pro.oneNode') }))} submitLabel={capitalized(tp('pro.addWhat', { what: t('pro.oneNode') }))} onsubmit={writeNode} error={wError} testid="write-node-card">
      <label>X <QuantityInput nullable cls="wc-num" bind:value={wX} quantity="length" placeholder="0" testid="write-node-x" /></label>
      <label>Y <QuantityInput nullable cls="wc-num" bind:value={wY} quantity="length" placeholder="0" testid="write-node-y" /></label>
      <label>Z <QuantityInput nullable cls="wc-num" bind:value={wZ} quantity="length" placeholder="0" testid="write-node-z" /></label>
    </WriteCard>
  {/if}

  {#if pasteError}
    <div class="pro-paste-error">{pasteError}</div>
  {/if}

  <!--
    The paste tip is gone. Pasting X, Y, Z from a spreadsheet still works —
    `handlePaste` is untouched — but a permanent line of instruction above a
    table is read once and then occupies the panel forever.
  -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="pro-nodes-table-wrap" onpaste={handlePaste}>
    <table class="pro-nodes-table">
      <thead>
        <tr>
          <th class="col-id">ID</th>
          <th class="col-name">{t('pro.thName')}</th>
          <th class="col-coord">X ({unitQ('length')})</th>
          <th class="col-coord">Y ({unitQ('length')})</th>
          <th class="col-coord">Z ({unitQ('length')})</th>
          <th class="col-actions"></th>
        </tr>
      </thead>
      <tbody>
        {#if batches.before}<tr use:batches.top aria-hidden="true"><td colspan="6"></td></tr>{/if}
        {#each batches.rows as row, at (batches.offset + at)}
          {@const idx = batches.offset + at}
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <tr
            class:selected={selectedRowIdx === idx}
            class:unsaved={row.id === null}
            onclick={() => handleRowClick(idx)}
            ondblclick={(e) => handleRowDblClick(idx, e)}
          >
            <td class="col-id">{row.id ?? '—'}</td>
            <td class="col-name">
              <input
                type="text"
                data-col="name"
                bind:value={row.name}
                placeholder={t('pro.namePlaceholder')}
                onkeydown={(e) => { if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur(); }}
                onblur={() => { if (row.id !== null) modelStore.renameNode(row.id, row.name); }}
                data-testid="node-name-{row.id ?? 'new'}"
              />
            </td>
            <td class="col-coord">
              <input
                type="text"
                data-col="x"
                bind:value={row.x}
                onkeydown={(e) => handleKeydown(e, idx)}
                onblur={(e) => handleBlur(e, idx)}
                placeholder="0"
              />
            </td>
            <td class="col-coord">
              <input
                type="text"
                data-col="y"
                bind:value={row.y}
                onkeydown={(e) => handleKeydown(e, idx)}
                onblur={(e) => handleBlur(e, idx)}
                placeholder="0"
              />
            </td>
            <td class="col-coord">
              <input
                type="text"
                data-col="z"
                bind:value={row.z}
                onkeydown={(e) => handleKeydown(e, idx)}
                onblur={(e) => handleBlur(e, idx)}
                placeholder="0"
              />
            </td>
            <td class="col-actions">
              <button class="pro-delete-btn" onclick={() => deleteRow(idx)} title={t('pro.delete')}>×</button>
            </td>
          </tr>
        {/each}
        {#if batches.after}<tr use:batches.end aria-hidden="true"><td colspan="6"></td></tr>{/if}
        {#if rows.length === 0}
          <tr>
            <td colspan="6" class="pro-empty">{t('pro.emptyNodes')}</td>
          </tr>
        {/if}
      </tbody>
    </table>
    <!-- Adding a ROW belongs to the table, which is where Basic keeps it. -->
  </div>
</div>

<style>
  .pro-nodes {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  .pro-nodes-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 10px;
    border-bottom: 1px solid var(--st-surface-3);
    flex-shrink: 0;
  }

  .pro-nodes-count {
    font-size: 0.82rem;
    color: var(--st-value);
    font-weight: 600;
  }

  .pro-nodes-actions {
    display: flex;
    gap: 6px;
  }

  .pro-btn {
    padding: 5px 12px;
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--st-text-2);
    background: var(--st-surface-3);
    border: 1px solid var(--st-surface-3);
    border-radius: 4px;
    cursor: pointer;
  }

  .pro-btn:hover {
    background: var(--st-surface-3);
    color: var(--st-text);
  }

  .pro-btn-sm {
    padding: 4px 10px;
    font-size: 0.72rem;
  }

  .pro-btn-danger {
    color: var(--st-danger);
    border-color: var(--st-hair-strong);
  }

  .pro-btn-danger:hover {
    background: var(--st-surface-2);
    color: var(--st-danger);
  }

  .pro-paste-error {
    padding: 4px 10px;
    font-size: 0.7rem;
    color: var(--st-danger);
    background: rgba(229, 72, 42, 0.1);
    border-bottom: 1px solid var(--st-hair-strong);
  }

  .pro-paste-hint {
    padding: 6px 12px;
    font-size: 0.72rem;
    color: var(--st-text-3);
    font-style: italic;
    border-bottom: 1px solid var(--st-surface-3);
    flex-shrink: 0;
  }


  .pro-nodes-table-wrap {
    flex: 1;
    overflow-y: auto;
    overflow-x: hidden;
  }

  .pro-nodes-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.75rem;
  }

  .pro-nodes-table thead {
    position: sticky;
    top: 0;
    z-index: 1;
  }

  .pro-nodes-table th {
    padding: 6px 8px;
    text-align: left;
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--st-text-3);
    text-transform: uppercase;
    letter-spacing: 0.03em;
    background: var(--st-surface);
    border-bottom: 1px solid var(--st-surface-3);
  }

  .pro-nodes-table td {
    padding: 3px 4px;
    border-bottom: 1px solid var(--st-surface-2);
  }

  .pro-nodes-table tbody tr {
    cursor: pointer;
    transition: background 0.1s;
  }

  .pro-nodes-table tbody tr:hover {
    background: color-mix(in srgb, var(--st-value) 8%, transparent);
  }

  .pro-nodes-table tr.selected {
    background: color-mix(in srgb, var(--st-value) 18%, transparent);
    box-shadow: inset 3px 0 0 var(--st-value);
  }

  .pro-nodes-table tr.unsaved td {
    opacity: 0.6;
  }

  .col-id {
    width: 36px;
    color: var(--st-text-3);
    font-family: monospace;
    font-size: 0.7rem;
    text-align: center;
  }

  .col-coord {
    width: auto;
  }

  .col-coord input, .col-name input {
    width: 100%;
    padding: 4px 6px;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 3px;
    color: var(--st-text);
    font-size: 0.78rem;
    font-family: monospace;
  }

  .col-name { width: 22%; }
  .col-name input { font-family: inherit; }
  .col-coord input:focus, .col-name input:focus {
    background: var(--st-surface-3);
    border-color: var(--st-surface-3);
    outline: none;
  }

  .col-actions {
    width: 24px;
    text-align: center;
  }

  .pro-delete-btn {
    background: none;
    border:  none;
    color: var(--st-text-3);
    font-size: 1rem;
    cursor: pointer;
    padding: 0 2px;
    line-height: 1;
  }

  .pro-delete-btn:hover {
    color: var(--st-danger);
  }

  .pro-empty {
    text-align: center;
    color: var(--st-text-3);
    font-style: italic;
    padding: 20px 10px !important;
  }
</style>
