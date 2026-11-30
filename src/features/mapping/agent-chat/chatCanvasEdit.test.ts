import { expect, it, vi } from 'vitest';
import { singleDiagramScene } from '../../../../domain/core/diagrams/projectDiagramCanvas';
import type { CanvasCommand } from '../../../../domain/mapping/agent/contracts';
import { mappingDocumentFromScene } from '../../../../domain/mapping/workspace/mappingDocument';
import { MappingDocumentController, type DiagramOperation } from '../../../../domain/mapping/workspace/mappingDocumentController';
import { initialCanvasState } from '../../../../domain/mapping/workspace/mappingWorkspace';
import { ChatCanvasEditReceiver } from './chatCanvasEdit';

function fixture() {
  const live = new MappingDocumentController(mappingDocumentFromScene(singleDiagramScene('Original')), initialCanvasState());
  const receiver = new ChatCanvasEditReceiver(), persist = vi.fn(async () => {});
  const send = (method: CanvasCommand['method'], payload: unknown, apply: (c: MappingDocumentController) => unknown = () => {}) =>
    receiver.run({ id: crypto.randomUUID(), documentId: 'doc', chatTransactionId: 'response', method, payload },
      live, async c => apply(c), persist);
  const replace = (c: MappingDocumentController, ascii: string) => {
    const operation: DiagramOperation = { method: 'replace', nodeId: 'grid:overview', ascii };
    return c.applyUpdate(c.getSnapshot().version, [operation]);
  };
  const write = (ascii: string) => send('apply', { operations: [{ method: 'replace' }] }, c => replace(c, ascii));
  const content = (c = live) => c.getSnapshot().document.scene.contents.overview.content.ascii;
  const finish = (commit = true) => send('finish-chat-edit', { commit });
  return { live, persist, replace, send, write, content, finish };
}

it('keeps successive edits private until one live checkpoint is committed and persists retry receipts', async () => {
  const f = fixture();
  await f.write('First');
  expect(await f.send('read', {}, f.content)).toBe('First');
  await f.write('Second');
  expect(f.content()).toBe('Original');
  expect(f.persist).not.toHaveBeenCalled();
  f.persist.mockRejectedValueOnce(Error('disk offline'));
  expect(await f.finish()).toMatchObject({ error: expect.stringContaining('disk offline'), edit: { documentId: 'doc' } });
  expect(await f.finish()).toMatchObject({ edit: { documentId: 'doc' } });
  expect(f.live.editorHistory().past).toHaveLength(1);
  expect(f.live.getSnapshot().version).toBe(1);
  expect(f.content()).toBe('Second');
  f.live.undo();
  expect(f.content()).toBe('Original');
  f.live.undo(true);
  expect(f.content()).toBe('Second');
});

it('discards an interrupted response without creating history', async () => {
  const f = fixture();
  await f.write('First');
  await f.write('Second');
  await f.finish(false);
  expect(f.content()).toBe('Original');
  expect(f.live.editorHistory().past).toEqual([]);
  expect(f.persist).not.toHaveBeenCalled();
});

it('preserves unrelated live edits when the response conflicts', async () => {
  const f = fixture();
  await f.write('First');
  f.replace(f.live, 'Manual edit');
  await expect(f.finish()).rejects.toThrow('changed during this response');
  expect(f.content()).toBe('Manual edit');
  expect(f.live.editorHistory().past).toHaveLength(1);
});

it('retains an explicitly saved intermediate CanvasView within a single undo step', async () => {
  const f = fixture();
  await f.write('Intermediate');
  await f.send('canvas-view', { operation: 'create' }, c => c.canvasView(c.getSnapshot().version, { operation: 'create', name: 'Intermediate' }));
  await f.write('Final');
  expect(f.live.canvasViews().saved).toEqual({});
  await f.finish();
  const saved = Object.values(f.live.canvasViews().saved)[0];
  expect(f.live.canvasViewComparison(saved.id).proposed.document.scene.contents.overview.content.ascii).toBe('Intermediate');
  expect(f.content()).toBe('Final');
  expect(f.live.editorHistory().past).toHaveLength(1);
});

it('reflows an immediate resize and commits only the net row and column changes of a chat response', async () => {
  const f = fixture();
  const bounds = () => {
    const n = f.live.nodes().find(n => n.id === 'grid:neighbor');
    if (n?.layout !== 'grid') throw Error('Missing neighbor');
    return n.geometry.bounds;
  };
  f.live.applyUpdate(0, [{ method: 'diagram-create', id: 'neighbor', ascii: 'N', position: { column: 13, row: 4 } }]);
  f.replace(f.live, 'ABCD\n1234');
  expect(bounds()).toMatchObject({ column: 9, row: 5 });
  const before = f.live.editorHistory();
  // Temporary growth exceeds both gaps. It must not push the neighbor right in the final layout.
  await f.write(Array(12).fill('A'.repeat(30)).join('\n'));
  await f.write('ABCDEF\n123456\nABCDEF');
  expect(bounds()).toMatchObject({ column: 9, row: 5 });
  await f.finish();
  expect(bounds()).toMatchObject({ column: 11, row: 6 });
  expect(f.live.editorHistory().past).toHaveLength(before.past.length + 1);
  f.live.undo();
  expect(bounds()).toMatchObject({ column: 9, row: 5 });
  f.live.undo(true);
  expect(bounds()).toMatchObject({ column: 11, row: 6 });
});

it('uses the furthest edge of parallel diagrams and carries the shift through successive rows', async () => {
  const f = fixture();
  const add = (id: string, column: number, row: number, rows: number): DiagramOperation =>
    ({ method: 'diagram-create', id, ascii: Array(rows).fill(id).join('\n'), position: { column, row } });
  const rowOf = (id: string) => {
    const n = f.live.nodes().find(n => n.id === `grid:${id}`);
    if (n?.layout !== 'grid') throw Error('Missing grid diagram');
    return n.geometry.bounds.row;
  };
  f.live.applyUpdate(0, [add('left', 0, 5, 5), add('right', 20, 5, 5), add('below', 0, 12, 2), add('last', 0, 17, 1)]);
  const shrink = (id: string, ascii: string) => f.send('apply', {}, c =>
    c.applyUpdate(c.getSnapshot().version, [{ method: 'replace', nodeId: `grid:${id}`, ascii }]));
  await shrink('right', 'R');
  await shrink('left', 'L\nL');
  await shrink('below', 'B');
  await f.finish();
  expect(rowOf('below')).toBe(9);
  expect(rowOf('last')).toBe(13);
});
