import { expect, it } from 'vitest';
import { CanvasHistory } from '../../core/diagrams/canvasHistory';
import { diagramContentNodes } from '../../core/diagrams/diagramContentNodes';
import { createStoredDiagram } from '../../core/diagrams/diagramRevisionStore';
import { singleDiagramScene } from '../../core/diagrams/projectDiagramCanvas';
import { projectGroupGraph } from './projectGroupGraph';

it('joins both jump formats by canvas and graph node, with distinct forward and return links', () => {
  const first = singleDiagramScene('First'), second = singleDiagramScene('Second');
  const source = (scene: typeof first) => ({
    revisionId: scene.contents.overview.content.revisionId, contentHash: scene.contents.overview.content.asciiSha256,
    line: 1, startColumn: 1, endColumn: 1,
  });
  const target = { representationId: 'b', displayNodeId: 'grid:overview',
    contentNodeId: diagramContentNodes(second.contents.overview.content)[0].id };
  first.contents = { ...first.contents, overview: createStoredDiagram({ id: 'overview', revision: 0, ascii: 'First',
    jumps: [{ id: 'forward', source: source(first), target }] }).diagram };
  const back = { id: 'return', sourceDisplayNodeId: 'grid:overview', source: source(second), target: { representationId: 'a' } };
  const history = (scene: typeof first, jumps: typeof back[] = []) =>
    new CanvasHistory({ scene, edges: [], sections: {}, jumps }, {}).export();
  const out = projectGroupGraph({ id: 'group', name: 'Group' }, [
    { id: 'a', name: 'A', history: history(first) },
    { id: 'b', name: 'B', history: history(second, [back,
      { ...back, id: 'outside', target: { representationId: 'outside' } },
      { ...back, id: 'same', target: { representationId: 'b' } },
      { ...back, id: 'old', source: { ...back.source, revisionId: 'old' } },
    ]) },
  ]);
  expect(out.canvases.map(c => c.graph.nodes)).toEqual([
    [{ id: 'grid:overview', ascii: 'First' }], [{ id: 'grid:overview', ascii: 'Second' }],
  ]);
  expect(out.jumps).toEqual([
    { id: 'forward', source: { canvasId: 'a', node: 'grid:overview', line: 1, startColumn: 1, endColumn: 1 },
      target: { canvasId: 'b', node: 'grid:overview', line: 1, column: 1 } },
    { id: 'return', source: { canvasId: 'b', node: 'grid:overview', line: 1, startColumn: 1, endColumn: 1 },
      target: { canvasId: 'a' } },
  ]);
});
