import { t, tp } from '../../i18n';
import { te } from '../../i18n/engine-text';
import type { EditDone } from './changes/apply';
import type { EntityKind } from './changes/sweep';

const KIND: Readonly<Record<EntityKind, string>> = {
  member: 'interop.diff.kind.member', node: 'interop.diff.kind.node', shell: 'interop.diff.kind.shell', section: 'data.sections', material: 'data.materials',
  support: 'interop.diff.kind.support', load: 'interop.diff.kind.loads', loadCase: 'interop.diff.kind.case', combination: 'interop.diff.kind.combination',
  link: 'ai.edit.links', footing: 'fdn.title', soil: 'detailing.note.ground', group: 'groups.title',
};

/** What an edit did, kind by kind, and what it could not keep as it was: "Barras +36 −312 · Secciones +1". */
export function editSummary({ counts, notes }: EditDone): string {
  const order = Object.keys(KIND);
  const line = [...counts].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
    .map((c) => [t(KIND[c.kind]), c.added && `+${c.added}`, c.changed && `~${c.changed}`, c.removed && `−${c.removed}`].filter(Boolean).join(' ')).join(' · ');
  const said = [
    notes.fixedBases && tp('ai.edit.fixedBases', { n: notes.fixedBases }),
    notes.movedNodes && tp('ai.edit.movedNodes', { n: notes.movedNodes }),
    notes.lostLoads && tp('ai.edit.lostLoads', { n: notes.lostLoads }),
    notes.ties && tp('ai.edit.ties', { n: notes.ties }),
    notes.tapered && tp('ai.edit.tapered', { n: notes.tapered }),
    notes.plates && t('ai.edit.plates'),
    ...notes.crane.map((m) => te(m)),
    notes.uncombined.length && tp('ai.edit.uncombined', { list: notes.uncombined.join(', ') }),
  ].filter((x): x is string => !!x);
  return [line || t('ai.edit.projectOnly'), ...said].map((x) => x.replace(/[.。]$/, '')).join('. ');
}
