import { expect, it, vi } from 'vitest';
import { MappingDocumentController, type DiagramOperation } from '../../../mapping/workspace/mappingDocumentController';
import { initialCanvasState } from '../../../mapping/workspace/mappingWorkspace';
import { singleDiagramScene } from '../projectDiagramCanvas';
import { revisionFixture } from '../../../../tests/support/diagramRevisions';
import { validateCanvasHistory } from '../canvasHistory';
import type { CanvasViewCommand } from '../canvasView';
import { CanvasViewReceiver } from '../../../../src/features/mapping/canvas-views/canvasViewReceiver';
import { workspaceRecords, recordsWorkspace, validateRecordUpdate } from '../../../mapping/workspace/workspaceRecords';
import { serializeWorkspace, deserializeWorkspace } from '../../../mapping/workspace/mappingWorkspaceCodec';

function fixture() {
  const document = { scene: singleDiagramScene('Original'), edges: [], sections: {} };
  const controller = new MappingDocumentController(document, initialCanvasState());
  const command = (input: CanvasViewCommand) => controller.canvasView(controller.getSnapshot().version, input);
  const edit = (...operations: DiagramOperation[]) => controller.applyUpdate(controller.getSnapshot().version, operations);
  return { controller, document, command, edit };
}

it('records edits and undo/redo in order, pins intermediate revisions, and restores the final state in one undo step', () => {
  const { controller: c, command, edit } = fixture();
  const start = command({ operation: 'start', name: 'Overview' }).recording!;
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'One' });
  const one = c.getSnapshot().canvasRevisionId;
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Two' });
  const two = c.getSnapshot().canvasRevisionId;
  c.undo(); c.undo(true); c.undo();
  const saved = command({ operation: 'stop' }).saved[start.id];
  expect(saved.checkpointIds).toEqual([start.startCheckpointId, one, two, one, two, one]);
  expect(saved.finalCheckpointId).toBe(one);
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Later' });
  const before = c.getSnapshot(), past = c.exportHistory().past.length;
  command({ operation: 'apply', viewId: saved.id });
  expect(c.getSnapshot().document.scene.contents.overview.content.ascii).toBe('One');
  expect(c.exportHistory().past).toHaveLength(past + 1);
  expect(c.exportHistory().snapshots[two]).toBeDefined();
  c.undo(); expect(c.getSnapshot().document).toEqual(before.document);
  expect(c.canvasViews().saved[saved.id]).toEqual(saved);
  c.undo(true); expect(c.getSnapshot().document.scene.contents.overview.content.ascii).toBe('One');
  validateCanvasHistory(c.exportHistory());
});

it('freezes diagram and variant revisions together with composition and camera while retaining multiple views', () => {
  const { controller: c, command, edit } = fixture(), diagrams = revisionFixture();
  c.captureViewCamera({ scale: 2, offset: { x: 100, y: 200 } });
  const a = command({ operation: 'start', name: 'A' }).recording!.id;
  const base = c.getSnapshot().document.scene.contents.overview;
  diagrams.importRevision(c.exportRevisions([base.revisionId])[0]);
  const generated = diagrams.revise(base.revisionId, { kind: 'replace', input: { ascii: 'Alternative', structureKind: 'diagram' } });
  const variant = { id: 'alternative', name: 'Alternative', diagramId: base.diagramId, contentId: base.id, ownerNodeId: 'root',
    baseRevisionId: base.revisionId, headRevisionId: generated.revision.id, revisionIds: [generated.revision.id], prompt: '', decisions: {} };
  edit({ method: 'move', nodeId: 'grid:overview', position: { column: 10, row: 5 } },
    { method: 'variant-store', nodeId: 'grid:overview', expectedRevisionId: base.revisionId, variants: [{ variant, revision: generated.revision }] });
  command({ operation: 'stop' });
  const expected = c.getSnapshot();
  const b = command({ operation: 'start', name: 'B' }).recording!.id;
  edit({ method: 'variant-review', variantId: variant.id, remove: true }, { method: 'replace', nodeId: 'grid:overview', ascii: 'B' });
  command({ operation: 'stop' });
  command({ operation: 'apply', viewId: a });
  expect(c.getSnapshot().document).toEqual(expected.document);
  expect(c.getSnapshot().canvas.viewport).toEqual({ scale: 2, offset: { x: 100, y: 200 } });
  expect(c.canvasViews().saved[b]).toBeDefined();
  command({ operation: 'apply', viewId: b });
  expect(c.getSnapshot().document.scene.contents.overview.content.ascii).toBe('B');
});

it('persists a recording and saved views through records, export/import and current-only export', () => {
  const { controller: c, command, edit, document } = fixture();
  const a = command({ operation: 'start', name: 'Saved' }).recording!.id;
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Saved content' });
  command({ operation: 'stop' });
  command({ operation: 'start', name: 'In progress' });
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Progress' });
  const state = c.getSnapshot();
  const workspace = { schemaVersion: 3 as const, projectId: 'project', documents: [{ representationId: 'draft-a', name: 'Test', revisionId: '',
    savedName: '', savedScene: JSON.stringify(document.scene), document: state.document, canvas: state.canvas, history: c.exportHistory(true) }] };
  const records = workspaceRecords(workspace);
  validateRecordUpdate(records, Object.keys(records), 'project');
  const loaded = deserializeWorkspace(serializeWorkspace(recordsWorkspace(records)!)).documents[0];
  const restored = new MappingDocumentController(loaded.document, loaded.canvas, 0, undefined, undefined, loaded.history);
  expect(restored.canvasViews().recording?.name).toBe('In progress');
  restored.canvasView(0, { operation: 'stop' });
  restored.canvasView(restored.getSnapshot().version, { operation: 'apply', viewId: a });
  expect(restored.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Saved content');
  expect(Object.keys(restored.canvasViews().saved)).toHaveLength(2);
  const bad = c.exportHistory(); delete bad.snapshots[bad.canvasViews!.saved[a].finalCheckpointId!];
  expect(() => validateCanvasHistory(bad)).toThrow();
});

it('rejects stale requests and invalid transitions; cancelling keeps edits and deleting keeps the current canvas', () => {
  const { controller: c, command, edit } = fixture();
  expect(() => command({ operation: 'stop' })).toThrow('No CanvasView');
  expect(() => command({ operation: 'start' })).toThrow('name');
  const a = command({ operation: 'start', name: 'A' }).recording!.id;
  expect(() => c.canvasView(0, { operation: 'stop' })).toThrow('VERSION_CONFLICT');
  expect(() => command({ operation: 'start', name: 'Another' })).toThrow('already recording');
  command({ operation: 'stop' });
  command({ operation: 'start', name: 'Cancelled' });
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Keep me' });
  expect(() => command({ operation: 'apply', viewId: a })).toThrow('Stop recording');
  command({ operation: 'cancel' });
  command({ operation: 'delete', viewId: a });
  expect(c.canvasViews()).toEqual({ saved: {} });
  expect(c.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Keep me');
});

it('retries failed persistence without starting or applying twice and rejects changed request IDs', async () => {
  const { controller: c } = fixture(), receiver = new CanvasViewReceiver();
  const persist = vi.fn().mockRejectedValueOnce(Error('Disk full')).mockResolvedValue(undefined);
  const request = { operation: 'start', name: 'A', requestId: 'request', expectedVersion: 0 };
  await expect(receiver.apply('doc', request, c, persist)).rejects.toThrow('PERSISTENCE_PENDING');
  const version = c.getSnapshot().version, recording = c.canvasViews().recording;
  await receiver.apply('doc', request, c, persist);
  expect(c.getSnapshot().version).toBe(version); expect(c.canvasViews().recording).toEqual(recording);
  await expect(receiver.apply('doc', { ...request, name: 'B' }, c, persist)).rejects.toThrow('REQUEST_ID_CONFLICT');
});

it('saves successive checkpoints and forks children from the saved endpoint while preserving unfinished edits', () => {
  const { controller: c, command, edit } = fixture();
  const a = command({ operation: 'create', name: 'A' }).activeViewId!;
  const first = c.canvasViews().saved[a].finalCheckpointId!;
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Saved A' });
  expect(c.canvasViews().dirty).toBe(true);
  command({ operation: 'save' });
  const base = c.canvasViews().saved[a];
  expect(base.checkpointIds).toEqual([first, base.finalCheckpointId]);
  expect(c.canvasViews().dirty).toBe(false);
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Unfinished A' });
  const fork = command({ operation: 'fork', viewId: a, name: 'A.1' });
  const child = fork.activeViewId!;
  expect(fork.saved[child]).toMatchObject({ parentViewId: a, forkCheckpointId: base.finalCheckpointId });
  expect(c.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Saved A');
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Unfinished child' });
  command({ operation: 'open', viewId: child }); // Opening the active view must not revert it.
  expect(c.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Unfinished child');
  command({ operation: 'open', viewId: a });
  expect(c.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Unfinished A');
  expect(() => command({ operation: 'save', viewId: child })).toThrow('Open');
  command({ operation: 'open', viewId: child });
  expect(c.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Unfinished child');
  command({ operation: 'save' });
  expect(c.canvasViews().saved[a]).toEqual(base);
  expect(c.exportHistory().snapshots[first]).toBeDefined();
  validateCanvasHistory(c.exportHistory());
});

it('creates alternatives from one pinned parent, keeps only the chosen group, and retains ancestry across reload', () => {
  const { controller: c, command, edit, document } = fixture();
  const a = command({ operation: 'create', name: 'A' }).activeViewId!;
  const base = c.canvasViews().saved[a].finalCheckpointId!;
  const group = command({ operation: 'alternatives', viewId: a, names: ['A.1', 'A.2', 'A.3'] });
  const candidates = Object.values(group.saved).filter(view => view.parentViewId === a);
  expect(candidates).toHaveLength(3);
  expect(new Set(candidates.map(view => view.alternativeGroupId)).size).toBe(1);
  expect(candidates.every(view => view.forkCheckpointId === base)).toBe(true);
  expect(group.activeViewId).toBe(a);
  const unrelated = command({ operation: 'fork', viewId: a, name: 'Unrelated' }).activeViewId!;
  command({ operation: 'open', viewId: candidates[1].id });
  const descendant = command({ operation: 'fork', viewId: candidates[1].id, name: 'Nested' }).activeViewId!;
  command({ operation: 'open', viewId: candidates[0].id });
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Chosen edits' });
  command({ operation: 'open', viewId: candidates[2].id });
  expect(c.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Original');
  command({ operation: 'keep', viewId: candidates[0].id });
  expect(c.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Chosen edits');
  const kept = c.canvasViews();
  expect(kept.dirty).toBe(false);
  expect(kept.saved[unrelated].archivedAt).toBeUndefined();
  expect(kept.saved[a].finalCheckpointId).toBe(base);
  for (const id of [candidates[1].id, candidates[2].id, descendant]) expect(kept.saved[id].archivedAt).toBeDefined();
  expect(() => command({ operation: 'open', viewId: candidates[1].id })).toThrow('archived');
  const state = c.getSnapshot();
  const workspace = { schemaVersion: 3 as const, projectId: 'project', documents: [{ representationId: 'draft-a', name: 'Test', revisionId: '',
    savedName: '', savedScene: JSON.stringify(document.scene), document: state.document, canvas: state.canvas, history: c.exportHistory(true) }] };
  const records = workspaceRecords(workspace);
  validateRecordUpdate(records, Object.keys(records), 'project');
  const loaded = deserializeWorkspace(serializeWorkspace(recordsWorkspace(records)!)).documents[0];
  const restored = new MappingDocumentController(loaded.document, loaded.canvas, 0, undefined, undefined, loaded.history);
  expect(restored.canvasViews()).toEqual(kept);
  restored.canvasView(0, { operation: 'discard', viewId: a });
  expect(restored.canvasViews().activeViewId).toBeUndefined();
  expect(Object.values(restored.canvasViews().saved).every(view => view.archivedAt)).toBe(true);
  validateCanvasHistory(restored.exportHistory());
});

it('validates ancestry and rejects malformed or stale group requests without changing history', () => {
  const { controller: c, command } = fixture();
  const a = command({ operation: 'create', name: 'A' }).activeViewId!;
  const before = c.exportHistory();
  expect(() => command({ operation: 'alternatives', viewId: a, names: ['same', 'same'] })).toThrow();
  expect(() => command({ operation: 'fork', viewId: a })).toThrow('name');
  expect(() => c.canvasView(0, { operation: 'alternatives', viewId: a, names: ['A.1'] })).toThrow('VERSION_CONFLICT');
  expect(c.exportHistory()).toEqual(before);
  const child = command({ operation: 'fork', viewId: a, name: 'Child' }).activeViewId!;
  const bad = c.exportHistory(); bad.canvasViews!.saved[a].parentViewId = child;
  expect(() => validateCanvasHistory(bad)).toThrow('ancestry');
  expect(() => command({ operation: 'delete', viewId: a })).toThrow('discard');
});

it('retries alternative creation after persistence failure without duplicating the group', async () => {
  const { controller: c, command } = fixture(), receiver = new CanvasViewReceiver();
  const a = command({ operation: 'create', name: 'A' }).activeViewId!;
  const request = { operation: 'alternatives', viewId: a, names: ['A.1', 'A.2', 'A.3'], requestId: 'alternatives', expectedVersion: c.getSnapshot().version };
  const persist = vi.fn().mockRejectedValueOnce(Error('disk full')).mockResolvedValue(undefined);
  await expect(receiver.apply('doc', request, c, persist)).rejects.toThrow('PERSISTENCE_PENDING');
  const after = c.canvasViews();
  await receiver.apply('doc', request, c, persist);
  expect(c.canvasViews()).toEqual(after);
  expect(Object.keys(after.saved)).toHaveLength(4);
});

it('replays a pinned generation after its parent view is gone without changing the live canvas or resurrecting the parent', () => {
  const { controller: c, edit } = fixture(), pinned = c.exportHistory(true);
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Edited later' });
  const before = c.getSnapshot().canvasRevisionId;
  const candidates = [{ id: 'replayed-view', name: 'Replay', generation: { runId: 'run', chatId: 'child', parentChatId: 'parent',
    triggerPrompt: 'Trigger', taskPrompt: 'Shared', prompt: 'Candidate', model: 'inherited', effort: 'high', status: 'queued' as const, startedAt: new Date().toISOString() } }];
  expect(() => c.startGeneration(c.getSnapshot().version, 'deleted-parent', candidates)).toThrow('Saved parent view is unavailable');
  const result = c.startGeneration(c.getSnapshot().version, 'deleted-parent', candidates, pinned);
  expect(result.headId).toBe(pinned.headId);
  expect(c.getSnapshot().canvasRevisionId).toBe(before);
  expect(c.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Edited later');
  expect(c.canvasViews().saved['replayed-view']).toMatchObject({ forkCheckpointId: pinned.headId, finalCheckpointId: pinned.headId });
  expect(c.canvasViews().saved['replayed-view'].parentViewId).toBeUndefined();
  expect(c.canvasViews().saved['deleted-parent']).toBeUndefined();
  validateCanvasHistory(c.exportHistory());
});

it('saves the checkpoint from a chat edit after further edits and refuses actions on another view', () => {
  const { controller, command, edit } = fixture();
  const viewId = command({ operation: 'create', name: 'Main' }).activeViewId;
  const { contextId, canvasRevisionId: before } = controller.getSnapshot();
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'From chat' });
  const after = controller.getSnapshot().canvasRevisionId;
  const receipt = { contextId, viewId, before, after, label: 'Edit diagram' };
  controller.actOnCanvasEdit(receipt, 'undo');
  expect(controller.getSnapshot().canvasRevisionId).toBe(before);
  controller.actOnCanvasEdit(receipt, 'restore');
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Later edit' });
  controller.actOnCanvasEdit(receipt, 'save');
  const child = controller.canvasViews().activeViewId!;
  expect(controller.canvasViews().saved[child].parentViewId).toBe(viewId);
  expect(controller.canvasViewComparison(child).proposed.document.scene.contents.overview.content.ascii).toBe('From chat');
  controller.actOnCanvasEdit(receipt, 'undo');
  expect(controller.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Original');
  command({ operation: 'open', viewId });
  expect(controller.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Later edit');
  expect(() => controller.actOnCanvasEdit(receipt, 'restore')).toThrow('Open Edit diagram');
  const other = command({ operation: 'fork', viewId, name: 'Other' }).activeViewId;
  expect(() => controller.actOnCanvasEdit(receipt, 'save')).toThrow('Open the canvas view');
  expect(controller.canvasViews().activeViewId).toBe(other);
});

it('saves an edit from an unnamed canvas once without moving its live history', () => {
  const { controller, edit } = fixture();
  const { contextId, canvasRevisionId: before } = controller.getSnapshot();
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Working copy' });
  const after = controller.getSnapshot().canvasRevisionId;
  const receipt = { contextId, before, after, label: 'Edit diagram' };
  controller.actOnCanvasEdit(receipt, 'save');
  controller.actOnCanvasEdit(receipt, 'save');
  expect(Object.values(controller.canvasViews().saved)).toEqual([expect.objectContaining({ startCheckpointId: before, finalCheckpointId: after })]);
  expect(controller.getSnapshot().canvasRevisionId).toBe(after);
});

it('undoes and restores an edit after switching away and reopening its originating view', () => {
  const { controller, command, edit } = fixture();
  const viewId = command({ operation: 'create', name: 'Diagram' }).activeViewId;
  const { contextId, canvasRevisionId: before } = controller.getSnapshot();
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Agent edit' });
  const receipt = { contextId, before, after: controller.getSnapshot().canvasRevisionId, viewId, label: 'Edit diagram' };
  command({ operation: 'create', name: 'Other' });
  command({ operation: 'open', viewId });
  expect(controller.getSnapshot().canvasRevisionId).not.toBe(receipt.after);
  controller.actOnCanvasEdit(receipt, 'undo');
  expect(controller.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Original');
  expect(controller.atCanvasCheckpoint(receipt.before)).toBe(true);
  controller.actOnCanvasEdit(receipt, 'restore');
  expect(controller.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Agent edit');
});

it('restores the base and child working copies independently after the first AgentChat save and reload', () => {
  const { controller: c, command, edit } = fixture();
  const { contextId, canvasRevisionId: before } = c.getSnapshot();
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Collapsed' });
  const receipt = { contextId, before, after: c.getSnapshot().canvasRevisionId, label: 'Collapsed view' };
  c.actOnCanvasEdit(receipt, 'save');
  const child = c.canvasViews().activeViewId!;
  command({ operation: 'open-base' });
  expect(c.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Original');
  expect(() => c.actOnCanvasEdit(receipt, 'undo')).toThrow('Open Collapsed view');
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Base working copy' });
  command({ operation: 'open', viewId: child });
  c.actOnCanvasEdit(receipt, 'undo');
  const restored = new MappingDocumentController(c.getSnapshot().document, c.getSnapshot().canvas, 0, undefined, undefined, c.exportHistory(true));
  restored.actOnCanvasEdit(receipt, 'restore');
  expect(restored.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Collapsed');
  restored.canvasView(restored.getSnapshot().version, { operation: 'open-base' });
  expect(restored.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Base working copy');
});

it('recovers the base of an existing named view from its retained starting checkpoint', () => {
  const { controller: c, command, edit } = fixture();
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Before the first view' });
  command({ operation: 'create', name: 'First' });
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Named layout' });
  command({ operation: 'save' });
  const legacy = c.exportHistory();
  delete legacy.canvasViews!.baseCheckpointId;
  const restored = new MappingDocumentController(c.getSnapshot().document, c.getSnapshot().canvas, 0, undefined, undefined, legacy);
  restored.canvasView(0, { operation: 'open-base' });
  expect(restored.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Before the first view');
});

it('opens a previously saved unnamed chat edit on its child so the old message can undo it', () => {
  const { controller: c, edit } = fixture();
  const { contextId, canvasRevisionId: before } = c.getSnapshot();
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Edited' });
  const receipt = { contextId, before, after: c.getSnapshot().canvasRevisionId, label: 'Agent edit' };
  c.actOnCanvasEdit(receipt, 'save');
  const legacy = c.exportHistory();
  delete legacy.canvasViews!.baseCheckpointId;
  delete legacy.canvasViews!.activeViewId;
  const restored = new MappingDocumentController(c.getSnapshot().document, c.getSnapshot().canvas, 0, undefined, undefined, legacy);
  expect(restored.canvasViews().activeViewId).toBe(Object.keys(legacy.canvasViews!.saved)[0]);
  restored.actOnCanvasEdit(receipt, 'undo');
  expect(restored.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Original');
  restored.actOnCanvasEdit(receipt, 'restore');
  restored.canvasView(restored.getSnapshot().version, { operation: 'open-base' });
  expect(restored.getSnapshot().document.scene.contents.overview.content.ascii).toBe('Original');
});

it('keeps checkpoint provenance independent of the lineage tracking preference', () => {
  const { controller, command, edit } = fixture();
  const sourceA = { repositoryId: 'repo', commit: 'a'.repeat(40) };
  const sourceB = { repositoryId: 'repo', commit: 'b'.repeat(40) };
  const ref = 'refs/heads/main';
  const baseline = controller.getSnapshot().canvasRevisionId;
  expect(controller.canvasViews().source).toBeUndefined();
  expect(() => command({ operation: 'bind-source', source: { ...sourceA, commit: 'HEAD' }, ref })).toThrow();
  command({ operation: 'bind-source', source: sourceA, ref });
  expect(controller.exportHistory().snapshots[baseline].source).toBeUndefined();
  expect(controller.exportHistory(true).canvasViews?.baseTracking).toEqual({ repositoryId: 'repo', ref });
  edit({ method: 'replace', nodeId: 'grid:overview', ascii: 'Based on A' });
  const first = command({ operation: 'create', name: 'First' }).activeViewId!;
  expect(controller.canvasViewComparison(first).proposed.source).toEqual(sourceA);
  expect(() => command({ operation: 'bind-source', source: sourceB, ref })).toThrow('Open Base');
  const before = controller.getSnapshot().canvasRevisionId;
  command({ operation: 'set-tracking', viewId: first, tracking: 'follow-base' });
  expect(controller.getSnapshot().canvasRevisionId).toBe(before);
  const fork = command({ operation: 'fork', viewId: first, name: 'Nested' }).activeViewId!;
  expect(controller.canvasViews().saved[fork].tracking).toBe('pinned');
  command({ operation: 'open-base' });
  command({ operation: 'bind-source', source: sourceB, ref });
  expect(controller.canvasViews().source).toEqual(sourceB);
  const restored = new MappingDocumentController(controller.getSnapshot().document, controller.getSnapshot().canvas,
    0, undefined, undefined, controller.exportHistory());
  const open = (viewId: string) => restored.canvasView(restored.getSnapshot().version, { operation: 'open', viewId });
  expect(open(first)).toMatchObject({ source: sourceA, saved: { [first]: { tracking: 'follow-base' } } });
  expect(open(fork).source).toEqual(sourceA);
  const copy = restored.forkHistory();
  expect(copy.snapshots[copy.headId].source).toEqual(sourceA);
  expect(copy.canvasViews?.baseTracking).toBeUndefined();
  expect(copy.canvasViews?.saved[first].tracking).toBe('pinned');
  command({ operation: 'unbind-source' });
  expect(controller.canvasViews().baseTracking).toBeUndefined();
  expect(controller.canvasViews().source).toEqual(sourceB);
  command({ operation: 'open', viewId: fork });
  expect(() => command({ operation: 'set-tracking', viewId: fork, tracking: 'follow-base' })).toThrow('Bind Base');
  validateCanvasHistory(controller.exportHistory());
});

it('rejects a moved branch tip and retries the same saved binding after a persistence failure', async () => {
  const { controller } = fixture(), receiver = new CanvasViewReceiver();
  const source = { repositoryId: 'repo', commit: 'a'.repeat(40) }, ref = 'refs/heads/main';
  let tip = 'b'.repeat(40);
  const fetch = vi.fn(async () => Response.json([{ ref, commit: tip, current: true }]));
  vi.stubGlobal('fetch', fetch);
  try {
    const request = { operation: 'bind-source', expectedVersion: controller.getSnapshot().version, requestId: 'bind', source, ref };
    const persist = vi.fn(async () => {});
    await expect(receiver.apply('doc', request, controller, persist)).rejects.toThrow('branch tip changed');
    expect(controller.canvasViews().source).toBeUndefined();
    tip = source.commit;
    persist.mockRejectedValueOnce(Error('disk unavailable'));
    await expect(receiver.apply('doc', request, controller, persist)).rejects.toThrow('PERSISTENCE_PENDING');
    const checkpoint = controller.getSnapshot().canvasRevisionId;
    tip = 'b'.repeat(40);
    await receiver.apply('doc', request, controller, persist);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(controller.getSnapshot().canvasRevisionId).toBe(checkpoint);
    expect(controller.canvasViews().source).toEqual(source);
  } finally { vi.unstubAllGlobals(); }
});
