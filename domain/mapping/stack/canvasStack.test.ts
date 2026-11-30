import { expect, it } from 'vitest';
import { revisionFixture } from '../../../tests/support/diagramRevisions';
import { emptyCanvasDocument } from '../../core/diagrams/canvasTransfer';
import { diagramContentNodes } from '../../core/diagrams/diagramContentNodes';
import type { DiagramJump } from '../../core/diagrams/diagramJump';
import { buildCanvasStack, type StackInput } from './canvasStack';

const fixture = revisionFixture();
/** One canvas with one diagram at (column, row); jumps leave from line 2, columns 5-10, to each target canvas. */
function canvas(id: string, column: number, row: number, targets: string[] = []): StackInput {
  const document = emptyCanvasDocument();
  const diagram = fixture.create({ id: id + '-d', revision: 0, ascii: `${id} root\n|-- Branch\n\`-- Tail`, structureKind: 'tree' }).diagram;
  const content = diagram.content, tail = diagramContentNodes(content).find(node => node.line === 3)!;
  const jumps: DiagramJump[] = targets.map((target, i) => ({ id: 'j' + i,
    source: { revisionId: content.revisionId, contentHash: content.asciiSha256, line: 2, startColumn: 5, endColumn: 10 },
    target: { representationId: target, displayNodeId: `grid:${target}-box`, contentNodeId: tail.id.replace(id + '-d', target + '-d') } }));
  document.scene.contents = { [diagram.id]: { ...diagram, jumps } };
  if (document.scene.root.kind !== 'container') throw Error();
  document.scene.root.children = [{ id: id + '-box', kind: 'diagram', contentId: diagram.id, collapsed: false, position: { column, row } }];
  return { id, name: id.toUpperCase(), document };
}

it('stacks canvases by jump depth from the canvases nothing jumps into', () => {
  const stack = buildCanvasStack([canvas('seed', 4, 2, ['a', 'b']), canvas('a', 0, 0, ['c', 'b']), canvas('b', 0, 0, ['a']), canvas('c', 0, 0), canvas('loose', 0, 0, ['outside'])]);
  expect(Object.fromEntries(stack.canvases.map(c => [c.id, c.level]))).toEqual({ seed: 1, a: 2, b: 2, c: 3, loose: 1 });
  expect(stack.rootIds).toEqual(['seed', 'loose']);
  expect(stack.levels).toBe(3);
  // Jumps to canvases outside the set are dropped; the rest keep their exact source span.
  expect(stack.jumps.map(j => j.source.canvasId + '>' + j.target.canvasId)).toEqual(['seed>a', 'seed>b', 'a>c', 'a>b', 'b>a']);
  expect(stack.jumps[0].source).toMatchObject({ boxId: 'seed-box', line: 2, startColumn: 5, endColumn: 10 });
  expect(stack.jumps[0].target).toMatchObject({ boxId: 'a-box' });
});

it('places diagrams at their resolved grid bounds', () => {
  const [seed] = buildCanvasStack([canvas('seed', 4, 2)]).canvases;
  expect(seed.diagrams).toEqual([expect.objectContaining({ boxId: 'seed-box', column: 4, row: 2, rows: 3, lines: ['seed root', '|-- Branch', '`-- Tail'] })]);
  expect([seed.columns, seed.rows]).toEqual([4 + seed.diagrams[0].columns, 5]);
});

it('starts a new root for a cycle nothing outside it reaches', () => {
  const stack = buildCanvasStack([canvas('x', 0, 0, ['y']), canvas('y', 0, 0, ['x'])]);
  expect(stack.canvases.map(c => c.level)).toEqual([1, 2]);
  expect(stack.rootIds).toEqual(['x']);
});

it('keeps only canvases joined to the focus by jumps', () => {
  const inputs = [canvas('seed', 0, 0, ['a']), canvas('a', 0, 0), canvas('other', 0, 0, ['more']), canvas('more', 0, 0)];
  expect(buildCanvasStack(inputs, 'a').canvases.map(c => c.id)).toEqual(['seed', 'a']);
  expect(buildCanvasStack(inputs).canvases).toHaveLength(4);
});
