import { expect, it } from 'vitest';
import map from '../../../../artifacts/experiment-map-2026-11-20/links.json';
import { experimentLabelsById } from './experimentMap';

it('preserves mapped numbers and assigns unused numbers by creation time and ID', () => {
  const mapped = { id: map.experiments.E16.experimentId, name: 'Renamed', createdAt: '2026-11-20' };
  const first = { id: 'a', name: 'First', createdAt: '2026-11-21' };
  const tied = { ...first, id: 'b' };
  const later = { ...first, id: 'c', createdAt: '2026-11-22' };
  const before = experimentLabelsById([tied, mapped, first]);
  const after = experimentLabelsById([later, { ...first, name: 'New title' }, mapped, tied]);
  const reserved = Object.keys(map.experiments);
  const available = Array.from({ length: reserved.length + 3 }, (_, i) => 'E' + String(i + 1).padStart(2, '0'))
    .filter(alias => !reserved.includes(alias));
  expect(after.get(mapped.id)).toEqual({ alias: 'E16', name: 'Renamed' });
  expect([first, tied, later].map(e => after.get(e.id)?.alias)).toEqual(available.slice(0, 3));
  for (const e of [first, tied]) expect(before.get(e.id)?.alias).toBe(after.get(e.id)?.alias);
});
