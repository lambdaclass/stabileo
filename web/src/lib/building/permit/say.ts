import type { Building } from '../building';
import type { Subject } from './rules';

type Tr = (key: string, p?: Record<string, string | number>) => string;
const OWN = new Set(['project', 'basement', 'balcony', 'court', 'dwelling']);

export function subjectName(s: Subject, b: Building, tr: Tr): string {
  const level = b.levels.find((l) => l.id === s.levelId)?.name ?? '', kind = tr(OWN.has(s.kind) ? `bim.permit.subject.${s.kind}` : `bim.kind.${s.kind}`);
  if (s.kind === 'project') return kind;
  if (s.kind === 'storey' || s.kind === 'basement' || s.kind === 'balcony') return s.kind === 'storey' ? level : `${kind}, ${level}`;
  return [s.kind === 'room' ? s.name || kind : [kind, s.name].filter(Boolean).join(' '), level].filter(Boolean).join(', ');
}
