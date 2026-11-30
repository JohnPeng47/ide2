import { expect, it } from 'vitest';
import {
  diagramNodeRectVizSources,
  type DiagramNodeMeasurements,
  type DiagramNodeRectVizFile,
} from './diagramNodeRectVizSource';
import { sourceBindingFromLocation } from '../../core/diagrams/diagram';
import type { ChangeTreemapNode } from '../changes/changeTreemap';

it('deduplicates mapped lines and inclusive CPU samples per node and preserves missing and measured zero', () => {
  const binding = sourceBindingFromLocation({
    checkoutRoot: '/repo',
    repositoryIdentity: '/repo',
    gitRevision: 'a'.repeat(40),
  });
  const file: DiagramNodeRectVizFile = {
    key: 'f',
    path: 'f.ts',
    hash: 'hash',
    binding,
    lineCount: 6,
    ranges: [
      { nodeId: 'a', start: 1, end: 3 },
      { nodeId: 'a', start: 2, end: 4 },
      { nodeId: 'b', start: 2, end: 2 },
      { nodeId: 'c', start: 5, end: 5 },
    ],
  };
  const root: ChangeTreemapNode = {
    id: 'root',
    label: 'root',
    kind: 'root',
    added: 0,
    deleted: 0,
    value: 0,
    hunkIds: [],
    children: [],
  };
  const run: DiagramNodeMeasurements = {
    schemaVersion: 1,
    commit: 'a'.repeat(40),
    suite: 'test',
    filters: [],
    exitCode: 0,
    files: { 'f.ts': 'hash' },
    lines: { 'f.ts': { 1: 2, 2: 0, 4: 1, 5: 0 } },
    stacks: [
      {
        self: ['f.ts', 1],
        frames: [
          ['f.ts', 1],
          ['f.ts', 2],
        ],
        ms: 2,
      },
    ],
  };
  const { sources } = diagramNodeRectVizSources(root, [file], [], run);
  const values = (id: string) => sources.map((s) => s.values.get(id));
  expect(values('a')).toEqual([4, 2, (100 * 2) / 3, 2, 2]);
  expect(values('b')).toEqual([1, 0, 0, 0, 2]);
  expect(values('c')).toEqual([1, 0, 0, 0, 0]);
  expect(values('unmapped')).toEqual(Array(5).fill(undefined));
  const stale = diagramNodeRectVizSources(root, [{ ...file, hash: 'different' }], [], run);
  expect(stale.sources.map((s) => s.values.get('a'))).toEqual([4, undefined, undefined, undefined, undefined]);
});
