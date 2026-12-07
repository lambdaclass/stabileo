/** The name a stage of a ground analysis is shown by, from what its study calls things. */
import type { GroundStudy } from './study';

export function stageLabel(study: GroundStudy, id: string, t: (key: string) => string): string {
  const [, kind, index] = /^([a-z]+(?:-long)?)-?(\d+)?$/.exec(id) ?? [];
  const key = `ground.stage.${kind ?? id}`;
  const label = t(key);
  const name = label === key ? id : label;
  if (index === undefined) return name;
  if (study.kind === 'footing') return `${name} · ${study.loads[Number(index)]?.name ?? index}`;
  if (study.kind === 'excavation' && (kind === 'dig' || kind === 'props')) return `${name} ${study.levels[Number(index)] ?? ''} m`;
  return `${name} ${Number(index) + 1}`;
}
