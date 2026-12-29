import { tp } from '../../i18n';
import type { SystemSpec } from './system-spec';

/** One line for the chat. */
export function systemSpecSummary(spec: SystemSpec): string {
  const systems = spec.systems.map((s) => `${s.id} (${s.kind === 'structure' ? s.structure : s.kind})`).join(', ') || '—';
  return tp('knowledge.systemSummary', { systems, members: spec.members.length, changes: spec.modifications.length });
}
