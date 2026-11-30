import map from '../../../../artifacts/experiment-map-2026-11-20/links.json';
import type { EvalExperiment } from '../../../../domain/mapping/evals/experiment';

const mappedExperiments = new Map(Object.entries(map.experiments).map(([alias, item]) =>
  [item.experimentId, { alias, name: item.name }]));

export function experimentLabelsById(experiments: readonly Pick<EvalExperiment, 'id' | 'name' | 'createdAt'>[]) {
  const labels = new Map(mappedExperiments);
  const reserved = new Set(Object.keys(map.experiments).map(alias => Number(alias.slice(1))));
  // Allocate from the complete project list, independent of sidebar or group order.
  const ordered = [...experiments].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  let next = 1;
  for (const experiment of ordered) {
    let alias = labels.get(experiment.id)?.alias;
    if (!alias) {
      while (reserved.has(next)) next++;
      alias = 'E' + String(next++).padStart(2, '0');
    }
    labels.set(experiment.id, { alias, name: experiment.name });
  }
  return labels;
}
