import { canvasEditViewId } from '../../core/diagrams/canvasView';
import { diagramFolds } from '../../core/diagrams/diagramFolds';
import { projectCanvas } from '../projections/canvasProjection';
import type { ProjectionType } from '../projections/projectionType';
import { projectSidePanels, choosePanelSide } from './diagramSidePanelLayout';
import { emptyDiagramAlternatives, type DiagramAlternative } from '../../core/presentation/diagramAlternative';
import { applyAlternativeOperation, selectLegacyRevision, alternativeSelections, type AlternativeOperation } from './diagramAlternatives';
import { retainDiagramRevision } from '../../core/diagrams/diagramRevisionStore';
import { presentationHighlights, diagramPresentationSettingsSchema, type DiagramPresentationSettings } from '../../core/presentation/diagramPresentation';
import { getDiagramRevision, reviseStoredDiagram, createStoredDiagram } from '../../core/diagrams/diagramRevisionStore';
import { revisionSelectionKey, validateRevisionSelections, resolveRevisionLines } from '../../core/diagrams/diagramRevisionSelection';
import { diagramContentNodes } from '../../core/diagrams/diagramContentNodes';
import { applyRevisionReview, validateRevisionReview, revisionChanges, revisionScope, type DiagramRevisionReview, type RevisionDecision } from '../../core/diagrams/diagramRevisionReview';
import { highlightColorSchema, highlightTargetsSchema, highlightNodeIds, sameHighlightTargets } from '../../core/diagrams/diagramHighlight';
import { syncSelectionPresentation } from '../selection/selectionPresentation';
import { importLegacySelection } from '../selection/importLegacySelection';
import { updateSelection } from '../selection/canvasSelection';
import type { SelectionCommand } from '../selection/selectionState';
import { receiveDiagramRevision } from '../../core/diagrams/diagramRevisionTransfer';
import type { DiagramRevision } from '../../core/diagrams/diagramRevisionEditor';
import { diagramContextSourceFingerprint, validateDiagramAgentContext, type DiagramAgentContext } from '../../core/diagrams/diagramAgentContext';
import { DefaultCanvasHistoryService, type CanvasHistoryService, type CanvasEditingContext } from '../../core/diagrams/canvasHistoryService';
import { equalEndpointBounds, type EndpointBounds } from './endpointGeometry';
import type { CanvasHistoryRecord } from './canvasHistory';
import type { DiagramEdit } from '../../core/diagrams/diagramRevision';
import { connectionBox, type DiagramAnchor } from '../../core/diagrams/diagramConnection';
import { activeDiagramJumps, rebaseDiagramJumps, type DiagramJump } from '../../core/diagrams/diagramJump';
import { presentationScene, resolveDiagramView, normalizeDiagramViews, resolveDiagramContent, projectDiagramContent } from './diagramViewState';
import { layoutFloatingSelections } from './floatingBoxLayout';
import { layoutConversationPane } from '../chat/conversationPaneLayout';
import { emptyCanvasDocument } from '../../core/diagrams/canvasTransfer';
import { flattenGrid, resolveScene, type GridBox, type LineGridScene } from '../../core/diagrams/lineGrid';
import { DeferredGridResize, resizeGridScene } from '../../core/diagrams/relativeGridLayout';
import { validateCanvasPlacement } from '../../core/diagrams/projectDiagramCanvas';
import { layoutScene, updateGridBox, type GridPoint } from '../../core/diagrams/lineGrid';
import type { DiagramElementMapping } from '../../core/records/domain';
import { type DiagramSourceBinding } from '../../core/diagrams/diagram';
import type { ProjectRepresentationEvidenceRecord } from '../../core/representations/projectCatalog';
import { insertGridDiagram, type MappingGridDocument } from './mappingGrid';
import { canvasDisplayNodes, findBox } from './canvasDisplayNode';
import { removeDisplayNode, setExpansion, updateDisplayGeometry } from './displayModel';
import type { MappingCanvasState } from './mappingWorkspace';
import { diagramConnectionSchema, reconcileConnections, validateConnectionAnchor, validateConnections, type DiagramConnection } from '../../core/diagrams/diagramConnection';

export interface ControllerSnapshot { contextId: string; canvasRevisionId: string; endpointBounds?: EndpointBounds; document: MappingGridDocument; canvas: MappingCanvasState; version: number; canUndo: boolean; canRedo: boolean; cell?: { width: number; height: number } }
export type DiagramOperation = AlternativeOperation

  | { method: 'diagram-context-set'; nodeId: string; expectedRevisionId: string; context: DiagramAgentContext }
  | { method: 'diagram-context-delete'; nodeId: string; expectedRevisionId: string }
  | { method: 'revision-select'; nodeId: string; ownerNodeId: string; contextRevisionId: string | null; revisionId: string | null; baseRevisionId?: string }
  | { method: 'variant-select'; nodeId: string; ownerNodeId: string; contextVariantId: string | null; variantId: string | null }
  | { method: 'variant-store'; selectFirst?: boolean; nodeId: string; expectedRevisionId: string; variants: { variant: DiagramRevisionReview; revision: DiagramRevision; alternative?: DiagramAlternative; selectAlternative?: boolean }[] }
  | { method: 'variant-review'; variantId: string; decisions?: Record<string, RevisionDecision>; name?: string; remove?: boolean; apply?: boolean; nodeId?: string }
  | { method: 'setPresentation'; nodeId: string; settings: DiagramPresentationSettings }
  | { method: 'highlight'; nodeId: string; contentNodeId?: string; contentNodeIds?: string[]; color?: string; highlightId: string }
  | { method: 'removeHighlights'; nodeId: string; highlightIds?: string[] }
  | { method: 'duplicate-instance'; sourceNodeId: string; id: string; position: GridPoint }
  | { method: 'delete-diagrams'; nodeIds: string[] }
  | { method: 'diagram-revision-apply'; nodeId: string; expectedRevisionId: string; revision: DiagramRevision }
  | { method: 'setSourceMappings'; nodeId: string; expectedContentHash: string; mappings: DiagramElementMapping[]; evidence: Record<string, ProjectRepresentationEvidenceRecord>; source?: DiagramSourceBinding }
  | { method: 'patchDiagram'; nodeId: string; start: number; end: number; patch: string; mappings?: DiagramElementMapping[] }
  | { method: 'setJumps'; nodeId: string; jumps: DiagramJump[] }
  | { method: 'edge-create'; edge: DiagramConnection }
  | { method: 'edge-update'; edge: DiagramConnection }
  | { method: 'edge-remove'; edgeId: string }
  | { method: 'diagram-insert'; id: string; revisionId: string; parentId?: string; position?: GridPoint; minimumSize?: { columns: number; rows: number } }
  | { method: 'diagram-create'; id: string; ascii: string; structureKind?: 'diagram' | 'tree'; source?: DiagramSourceBinding; parentId?: string; position?: GridPoint; minimumSize?: { columns: number; rows: number }; mappings?: DiagramElementMapping[]; evidence?: Record<string, ProjectRepresentationEvidenceRecord> }
  | { method: 'replace'; nodeId: string; ascii: string; structureKind?: 'diagram' | 'tree'; source?: DiagramSourceBinding; mappings?: DiagramElementMapping[]; evidence?: Record<string, ProjectRepresentationEvidenceRecord> }
  | { method: 'move'; nodeId: string; position: GridPoint | { x: number; y: number } }
  | { method: 'collapse'; nodeId: string; contentNodeId?: string; collapsed: boolean }
  | { method: 'group'; nodeId: string; id: string }
  | { method: 'remove'; nodeId: string };
type State = Pick<ControllerSnapshot, 'document' | 'canvas'>;
const defaultHistoryService = new DefaultCanvasHistoryService();

export class MappingDocumentController {
  /** Installed only by a mounted live canvas. Headless proposals retain domain history. */
  private editorDriver?: { settle(): void; undo(redo: boolean): void };
  attachEditorDriver(driver: { settle(): void; undo(redo: boolean): void }) {
    if (this.editorDriver) throw new Error('A canvas already has a live editor');
    this.editorDriver = driver;
    return () => { if (this.editorDriver === driver) this.editorDriver = undefined; };
  }
  /** Native history restores an archived semantic checkpoint, without creating an edit. */
  restoreEditorCheckpoint(checkpointId: string) {
    const history = this.editorHistory();
    const redo = history.future.includes(checkpointId);
    if (checkpointId !== history.headId && !(redo ? history.future : history.past).includes(checkpointId))
      throw new Error('Unknown editor checkpoint');
    while (this.historyService.state(this.context).checkpointId !== checkpointId) {
      if (!this.historyService.navigate(this.context, redo)) throw new Error('Cannot restore editor checkpoint');
    }
    this.updateSnapshot({ document: this.historyService.document(this.context), canvas: this.historyService.state(this.context).view as MappingCanvasState }, false);
  }
  private readonly context: CanvasEditingContext;
  private pendingNodeIds = new Map<string, string>();
  private listeners = new Set<() => void>();
  private snapshot: ControllerSnapshot;
  private nodeCache?: { snapshot: ControllerSnapshot; nodes: ReturnType<typeof canvasDisplayNodes> };
  configureEndpointBounds(bounds: EndpointBounds) {
    if (Object.values(bounds).some(rect => ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)
      || rect.width <= 0 || rect.height <= 0)) throw new Error('Invalid endpoint measurement');
    if (equalEndpointBounds(this.snapshot.endpointBounds, bounds)) return;
    this.snapshot = { ...this.snapshot, endpointBounds: structuredClone(bounds) };
    this.listeners.forEach(listener => listener());
  }
  private layout?: { cell: { width: number; height: number }; viewport: { width: number; height: number } };
  configureLayout(cell: { width: number; height: number }, viewport: { width: number; height: number }) {
    this.layout = { cell, viewport };
    this.updateSnapshot(this.resolveFloatingGeometry(this.snapshot), false, false);
    if (this.snapshot.cell?.width !== cell.width || this.snapshot.cell?.height !== cell.height) {
      this.snapshot = { ...this.snapshot, cell, endpointBounds: this.snapshot.endpointBounds ? {} : undefined };
      this.listeners.forEach(listener => listener());
    }
  }
  private resolveFloatingGeometry(state: State): State {
    if (!this.layout) return state;
    let display = state.canvas.display;
    if (display.rootIds.some(id => display.nodes[id]?.kind === 'selection')) {
      const scene = presentationScene(state.document);
      display = layoutFloatingSelections(display, flattenGrid(resolveDiagramView(scene, state.canvas.diagramViews)), scene, this.layout.cell, state.canvas.diagramViews);
    }
    for (const node of Object.values(display.nodes)) if (node.kind === 'conversation') display = layoutConversationPane(display, node, this.layout.viewport);
    return display === state.canvas.display ? state : { ...state, canvas: { ...state.canvas, display } };
  }
  constructor(document: MappingGridDocument, canvas: MappingCanvasState, version = 0, cell?: ControllerSnapshot['cell'], endpointBounds?: EndpointBounds, history?: CanvasHistoryRecord, private readonly historyService: CanvasHistoryService = defaultHistoryService) {
    canvas = syncSelectionPresentation(importLegacySelection(canvas, document.scene));
    const normalized = history && structuredClone(history);
    if (normalized) for (const snapshot of Object.values(normalized.snapshots)) {
      if (!snapshot.view || typeof snapshot.view !== 'object' || !('display' in snapshot.view)) snapshot.view = structuredClone(canvas);
    }
    this.context = this.historyService.openContext(document, canvas, normalized);
    const historyState = this.historyService.state(this.context);
    this.snapshot = { contextId: this.context.contextId, canvasRevisionId: historyState.checkpointId, document: this.historyService.document(this.context), canvas, version, canUndo: historyState.canUndo, canRedo: historyState.canRedo, cell, endpointBounds };
  }
  getSnapshot = () => this.snapshot;
  prepareTransfer(input: import('../../core/diagrams/canvasTransfer').TransferInput, destination?: MappingDocumentController) {
    return this.historyService.prepareTransfer(this.context, input, destination?.context);
  }
  transferBoundary(transaction: import('../../core/diagrams/canvasTransfer').CanvasTransfer, canvasId: string, redo = false) {
    return this.historyService.transferBoundary(this.context, transaction, canvasId, redo);
  }
  prepareTransferNavigation(destination: MappingDocumentController, transaction: import('../../core/diagrams/canvasTransfer').CanvasTransfer, redo = false) {
    return this.historyService.prepareTransferNavigation(this.context, destination.context, transaction, redo);
  }
  /** Canonical persistence boundary. Legacy document snapshots are read projections. */
  persistenceChanges(since?: number, persisted?: import('../../core/diagrams/canvasCheckpointRecords').CheckpointLookup) { return this.historyService.persistenceChanges(this.context, since, persisted); }
  retireTransactions(ids: ReadonlySet<string>) { this.historyService.retireTransactions(this.context, ids); }
  /** Exact pinned revisions only; never traverse or clone the undo archive. */
  exportRevisions(ids: readonly string[], allowMissing = false) { return [...new Set(ids)].flatMap(id => {
    try { return [structuredClone(getDiagramRevision(id))]; }
    catch (error) { if (allowMissing && error instanceof Error && error.message.startsWith('Unknown diagram revision:')) return []; throw error; }
  }); }
  exportHistory(currentOnly = false) { return this.historyService.exportContext(this.context, currentOnly); }
  /** Navigation metadata only: mounting/undo must not clone the content archive. */
  editorHistory(): import('../../core/diagrams/canvasHistory').CanvasHistoryNavigation {
    if (this.historyService.navigation) return this.historyService.navigation(this.context);
    const record = this.exportHistory();
    return { headId: record.headId, past: record.past, future: record.future,
      undoTransactionId: record.snapshots[record.headId]?.transactionId,
      redoTransactionId: record.snapshots[record.future.at(-1)!]?.transactionId };
  }
  forkHistory(view = this.snapshot.canvas) { return this.historyService.forkContext(this.context, view); }
  startGeneration(expectedVersion: number, parentId: string, candidates: { id: string; name: string; generation: import('../../core/diagrams/canvasGeneration').CanvasGeneration }[], pinned?: CanvasHistoryRecord) {
    this.settlePendingGesture();
    if (this.snapshot.version !== expectedVersion) throw Error('VERSION_CONFLICT: read the canvas again');
    const history = this.historyService.startGeneration(this.context, parentId, candidates, pinned);
    this.updateSnapshot({ document: this.snapshot.document, canvas: this.snapshot.canvas }, false);
    return history;
  }
  updateGeneration(viewId: string, generation: import('../../core/diagrams/canvasGeneration').CanvasGeneration, history?: CanvasHistoryRecord) {
    this.historyService.updateGeneration(this.context, viewId, generation, history);
    this.updateSnapshot({ document: this.snapshot.document, canvas: this.snapshot.canvas }, false);
  }
  atCanvasCheckpoint(id: string) { return this.historyService.atCheckpoint(this.context, id); }
  private deferredResize?: DeferredGridResize;
  stageChatEdit() {
    const state = this.snapshot;
    const stage = new MappingDocumentController(state.document, state.canvas, state.version, state.cell, state.endpointBounds,
      this.exportHistory(true), this.historyService);
    stage.layout = this.layout;
    stage.deferredResize = new DeferredGridResize();
    return stage;
  }
  finishChatLayout(base: LineGridScene) {
    if (!this.deferredResize?.resized) return;
    const { document, canvas } = this.snapshot;
    const scene = this.deferredResize.finish(base, document.scene);
    if (scene !== document.scene) this.updateSnapshot({ document: { ...document, scene }, canvas }, true);
    this.deferredResize = undefined;
  }
  commitChatEdit(stage: MappingDocumentController, base: Pick<ControllerSnapshot, 'contextId' | 'canvasRevisionId' | 'version'>, viewId: string | undefined, changed: boolean, includeViews: boolean) {
    this.settlePendingGesture();
    if (this.context.contextId !== base.contextId || this.snapshot.version !== base.version
      || this.snapshot.canvasRevisionId !== base.canvasRevisionId || this.canvasViews().activeViewId !== viewId)
      throw Error('The canvas view changed during this response. The agent’s edits were discarded.');
    this.historyService.commitStaged(this.context, stage.context, changed, includeViews);
    this.updateSnapshot({ document: this.historyService.document(this.context), canvas: this.historyService.state(this.context).view as MappingCanvasState }, false);
  }
  actOnCanvasEdit(edit: import('../../core/diagrams/canvasView').CanvasViewEdit, action: 'save' | 'undo' | 'restore') {
    if (this.context.contextId !== edit.contextId) throw Error('Open the canvas where this edit was made.');
    this.settlePendingGesture();
    const views = this.canvasViews();
    if (action === 'save') {
      this.historyService.saveEditView(this.context, edit.before, edit.after, edit.viewId, edit.label, this.snapshot.canvas);
      const state = this.historyService.state(this.context);
      if (state.checkpointId === this.snapshot.canvasRevisionId)
        this.updateSnapshot({ document: this.snapshot.document, canvas: { ...this.snapshot.canvas } }, false);
      else this.updateSnapshot({ document: this.historyService.document(this.context), canvas: state.view as MappingCanvasState }, false);
      return;
    }
    const child = views.saved[canvasEditViewId(edit.after)];
    if (child?.archivedAt) throw Error('This saved view has been discarded.');
    const target = child?.id ?? edit.viewId;
    if (views.activeViewId !== target) throw Error(`Open ${target ? views.saved[target]?.name ?? 'the edit view' : 'Base view'} to ${action} this edit.`);
    const nav = this.editorHistory(), restore = action === 'restore';
    const from = restore ? edit.before : edit.after, to = restore ? edit.after : edit.before;
    if (nav.headId === from && (restore ? nav.future : nav.past).at(-1) === to) {
      this.undo(restore);
      return;
    }
    if (!this.atCanvasCheckpoint(from)) throw Error('The canvas has other changes. Return to this edit in canvas history first.');
    this.historyService.restoreCheckpoint(this.context, to, this.snapshot.canvas);
    this.updateSnapshot({ document: this.historyService.document(this.context), canvas: this.historyService.state(this.context).view as MappingCanvasState }, false);
  }
  canvasViews() { return this.historyService.canvasViews(this.context); }
  canvasViewComparison(viewId: string) { return this.historyService.canvasViewComparison(this.context, viewId); }
  readCanvasView(viewId: string, projectionType: ProjectionType) {
    const view = this.canvasViews().saved[viewId];
    if (!view?.finalCheckpointId) throw Error('Unknown saved CanvasView');
    const checkpointId = view.finalCheckpointId;
    const document = this.historyService.document(this.context, checkpointId);
    return { version: this.snapshot.version, viewId, checkpointId, projectionType, canvas: projectCanvas(document, projectionType) };
  }
  settlePendingGesture() { this.editorDriver?.settle(); }
  private viewCamera?: import('../../core/diagrams/diagramCanvas').CanvasTransform;
  captureViewCamera(viewport: import('../../core/diagrams/diagramCanvas').CanvasTransform) { this.viewCamera = viewport; }
  canvasView(expectedVersion: number, input: import('../../core/diagrams/canvasView').CanvasViewCommand) {
    if (input.operation === 'list' || input.operation === 'read')
      return { version: this.snapshot.version, ...this.historyService.canvasView(this.context, input) };
    this.editorDriver?.settle();
    if (expectedVersion !== this.snapshot.version) throw Error('VERSION_CONFLICT: read the canvas again');
    const result = this.historyService.canvasView(this.context, input,
      this.viewCamera ? { ...this.snapshot.canvas, viewport: this.viewCamera } : this.snapshot.canvas);
    this.updateSnapshot({ document: this.historyService.document(this.context), canvas: this.historyService.state(this.context).view as MappingCanvasState }, false);
    return { version: this.snapshot.version, ...result };
  }
  resolveDiagram(diagramId: string) { return this.historyService.resolve(this.context, diagramId); }
  getCanvasSnapshot() { return this.historyService.state(this.context).document; }
  private prepareDiagramEdit(document: MappingGridDocument, diagramId: string, edit: DiagramEdit) {
    // MCP batches see preceding staged operations without advancing the live head.
    return reviseStoredDiagram(document.scene.contents[diagramId].revisionId, edit);
  }
  private trackNodes(ids: ReadonlyMap<string, string>) {
    for (const [original, current] of this.pendingNodeIds) if (ids.has(current)) this.pendingNodeIds.set(original, ids.get(current)!);
    for (const [before, after] of ids) if (!this.pendingNodeIds.has(before)) this.pendingNodeIds.set(before, after);
  }
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  nodes() {
    if (this.nodeCache?.snapshot !== this.snapshot) this.nodeCache = { snapshot: this.snapshot,
      nodes: canvasDisplayNodes(this.snapshot.document, this.snapshot.canvas, this.snapshot.version, this.snapshot.cell, this.snapshot.endpointBounds) };
    return structuredClone(this.nodeCache.nodes);
  }
  private updateSnapshot(next: State, record: boolean, increment = true) {
    if (record && this.viewCamera) next = { ...next, canvas: { ...next.canvas, viewport: this.viewCamera } };
    else if (increment && next.canvas.viewport) this.viewCamera = next.canvas.viewport;
    next = { ...next, canvas: syncSelectionPresentation(importLegacySelection(next.canvas, next.document.scene)) };
    if (next.document.scene !== this.snapshot.document.scene || next.canvas.selection !== this.snapshot.canvas.selection
      || next.canvas.controls.selectionFocusId !== this.snapshot.canvas.controls.selectionFocusId) {
      // Deleted instances disappear from membership; captured regions remain available as stale snapshots.
      const boxes = new Map<string, string>();
      const visit = (box: typeof next.document.scene.root) => {
        if (box.kind === 'container') box.children.forEach(visit); else boxes.set(`grid:${box.id}`, box.contentId);
      };
      visit(next.document.scene.root);
      const items = next.canvas.selection.items.filter(item => item.region || boxes.has(item.displayNodeId));
      const focus = items.find(item => item.id === next.canvas.controls.selectionFocusId);
      const validFocus = focus?.region && boxes.get(focus.displayNodeId) === focus.region.sourceContentId
        && next.document.scene.contents[focus.region.sourceContentId]?.content.ascii === focus.region.sourceAscii;
      if (items.length !== next.canvas.selection.items.length || next.canvas.controls.selectionFocusId && !validFocus)
        next = { ...next, canvas: { ...next.canvas, selection: { items },
          controls: { ...next.canvas.controls, selectionFocusId: validFocus ? next.canvas.controls.selectionFocusId : null } } };
    }

    if (next.document === this.snapshot.document && next.canvas === this.snapshot.canvas) return;
    if (next.document !== this.snapshot.document && next.document.scene !== this.snapshot.document.scene && record) {
      next = { ...next, document: { ...next.document, edges: reconcileConnections(this.snapshot.document.scene, next.document.scene, next.document.edges ?? []),
        ...(next.document.jumps ? { jumps: next.document.jumps.flatMap(jump => {
          const owner = connectionBox(next.document.scene, jump.sourceDisplayNodeId);
          if (owner?.kind !== 'diagram') return [];
          const previous = connectionBox(this.snapshot.document.scene, jump.sourceDisplayNodeId);
          const before = previous?.kind === 'diagram' && this.snapshot.document.scene.contents[previous.contentId];
          return [before ? { ...jump, ...rebaseDiagramJumps(before.content, next.document.scene.contents[owner.contentId].content, [jump])[0] } : jump];
        }) } : {}) } };
    }
    if (next.document !== this.snapshot.document && record) validateConnections(next.document.scene, next.document.edges);
    const diagramViews = normalizeDiagramViews(next.document.scene, next.canvas.diagramViews);
    if (diagramViews !== next.canvas.diagramViews) next = { ...next, canvas: { ...next.canvas, diagramViews } };
    next = this.resolveFloatingGeometry(next);
    if (next.document === this.snapshot.document && next.canvas === this.snapshot.canvas) return;
    if (record) this.historyService.append(this.context, next.document, next.canvas, this.pendingNodeIds);
    const geometryChanged = next.document.scene !== this.snapshot.document.scene || next.canvas.diagramViews !== this.snapshot.canvas.diagramViews;
    const endpointBounds = geometryChanged && this.snapshot.endpointBounds ? {} : this.snapshot.endpointBounds;
    // Transient selection/layout updates do not advance history. Reading state
    // clones the checkpoint's document and view, which can be large.
    const historyState = record || increment ? this.historyService.state(this.context) : {
      checkpointId: this.snapshot.canvasRevisionId, canUndo: this.snapshot.canUndo, canRedo: this.snapshot.canRedo
    };
    if (next.document !== this.snapshot.document) next = { ...next, document: { ...next.document,
      scene: { ...next.document.scene, contents: Object.freeze(Object.fromEntries(Object.entries(next.document.scene.contents)
        .map(([id, diagram]) => [id, getDiagramRevision(diagram.revisionId).diagram]))) } } };
    this.snapshot = { ...next, contextId: this.context.contextId, canvasRevisionId: historyState.checkpointId, endpointBounds, cell: this.snapshot.cell, version: this.snapshot.version + Number(increment), canUndo: historyState.canUndo, canRedo: historyState.canRedo };
    this.listeners.forEach(listener => listener());
  }
  updateCanvas(value: MappingCanvasState | ((current: MappingCanvasState) => MappingCanvasState), record = false) {
    if (record) this.editorDriver?.settle();
    const next = typeof value === 'function' ? value(this.snapshot.canvas) : value;
    this.updateSnapshot({ document: this.snapshot.document, canvas: next }, record, record);
  }
  select(command: SelectionCommand) { this.updateCanvas(state => updateSelection(state, command), true); }
  commitDocument(document: MappingGridDocument) {
    this.editorDriver?.settle();
    document = { ...document, scene: resizeGridScene(this.snapshot.document.scene, document.scene) };
    validateCanvasPlacement(document.scene);
    this.updateSnapshot({ document, canvas: this.snapshot.canvas }, true);
  }
  /** Publish layout and its settings together, guarding asynchronous layout jobs against newer edits. */
  commitProjectionLayout(expectedVersion: number, document: MappingGridDocument, projectionLayout: NonNullable<MappingCanvasState['projectionLayout']>) {
    this.editorDriver?.settle();
    if (this.snapshot.version !== expectedVersion) throw Error('Canvas changed while arranging. Adjust a setting to try again.');
    validateCanvasPlacement(document.scene);
    this.updateSnapshot({ document, canvas: { ...this.snapshot.canvas, projectionLayout } }, true);
  }
  undo(redo = false) {
    if (this.editorDriver) { this.editorDriver.undo(redo); return; }
    if (!this.historyService.navigate(this.context, redo)) return;
    this.updateSnapshot({ document: this.historyService.document(this.context), canvas: this.historyService.state(this.context).view as MappingCanvasState }, false);
  }
  reset() {
    this.historyService.reset(this.context);
    this.updateSnapshot({ document: this.historyService.document(this.context), canvas: this.historyService.state(this.context).view as MappingCanvasState }, false);
  }
  /** One shared command path. transact is retained as the MCP batch adapter. */
  applyUpdate(expectedVersion: number, operations: DiagramOperation[]) {
    this.editorDriver?.settle();
    this.pendingNodeIds.clear();
    try { return { ...this.applyOperations(expectedVersion, operations), nodes: this.nodes() }; }
    finally { this.pendingNodeIds.clear(); }
  }
  transact(expectedVersion: number, operations: DiagramOperation[]) { return this.applyUpdate(expectedVersion, operations); }
  /** One native gesture, including selection/layout consequences, is one saved checkpoint. */
  commitEditorGesture(operations: DiagramOperation[], canvas: MappingCanvasState) {
    if (!operations.length) { this.updateSnapshot({ document: this.snapshot.document, canvas }, true); return; }
    return this.applyOperations(this.snapshot.version, operations, canvas);
  }
  private applyOperations(expectedVersion: number, operations: DiagramOperation[], editorCanvas?: MappingCanvasState) {
    if (expectedVersion !== this.snapshot.version) throw new Error('VERSION_CONFLICT: read the canvas again');
    if (!Array.isArray(operations) || !operations.length || operations.length > (editorCanvas ? 10000 : 100)) throw new Error('Expected 1–100 operations');
    const deferredResize = this.deferredResize?.copy();
    const resizedScene = (before: LineGridScene, next: LineGridScene, changedId: string) =>
      deferredResize ? deferredResize.place(next, changedId) : resizeGridScene(before, next);
    const highlightIds: Record<string, string> = {};
    let { document, canvas } = structuredClone(this.snapshot);
    if (editorCanvas) canvas = structuredClone(editorCanvas);
    const safeId = (id: string) => { if (typeof id !== 'string' || !/^[a-zA-Z0-9_.:-]{1,180}$/.test(id) || ['__proto__','constructor','prototype'].includes(id)) throw new Error('Invalid node ID'); };
    for (const op of operations) {
      if (op.method === 'alternative-promote' || op.method === 'alternative-select' || op.method === 'alternative-remove' || op.method === 'side-panel') {
        const before = op.method === 'side-panel' ? resolveDiagramView(presentationScene({ ...document }), canvas.diagramViews) : undefined;
        const existing = op.method === 'side-panel' && document.alternatives?.panels[`panel:${op.alternativeId}:${op.partIndex}`];
        applyAlternativeOperation(document, op);
        if (op.method === 'side-panel' && !op.close && !op.side && (!existing || op.autoPlace)) {
          const panels = projectSidePanels(document, before!, canvas.diagramViews), panel = panels.find(p => p.panel.id === `panel:${op.alternativeId}:${op.partIndex}`);
          const boxes = flattenGrid(before!), owner = boxes.find(b => `grid:${b.box.id}` === op.nodeId);
          if (panel && owner) {
            const obstacles = [...boxes.filter(b => b.contentId && b !== owner).map(b => b.bounds), ...panels.filter(p => p !== panel).map(p => p.bounds),
              ...Object.values(canvas.display.nodes).filter(n => n.coordinateSpace === 'canvas').map(n => ({ column: n.position.x / (this.snapshot.cell?.width ?? 8.4), row: n.position.y / (this.snapshot.cell?.height ?? 18), columns: n.bounds.width / (this.snapshot.cell?.width ?? 8.4), rows: n.bounds.height / (this.snapshot.cell?.height ?? 18) }))];
            const connectors = document.edges.flatMap(edge => {
              const a = boxes.find(b => `grid:${b.box.id}` === edge.source.displayNodeId), b = boxes.find(b => `grid:${b.box.id}` === edge.target.displayNodeId);
              return a && b ? [{ from: a.bounds, to: b.bounds }] : [];
            });
            document.alternatives!.panels[panel.panel.id].side = choosePanelSide(owner.bounds, panel.bounds, panel.bounds.row, obstacles, connectors);
          }
        }
      } else if (op.method === 'diagram-context-set') {
        const box = findBox(document.scene.root, this.gridId(op.nodeId));
        if (box?.kind !== 'diagram') throw Error('Expected diagram GridBox');
        const diagram = document.scene.contents[box.contentId];
        if (diagram.revisionId !== op.expectedRevisionId) throw Error('VERSION_CONFLICT: diagram changed during context compilation');
        validateDiagramAgentContext(op.context);
        if (op.context.diagramId !== diagram.diagramId || op.context.compiledFromRevisionId !== diagram.revisionId
          || op.context.sourceFingerprint !== diagramContextSourceFingerprint(diagram)) throw Error('DIAGRAM_CONTEXT_MISMATCH');
        document.diagramContexts = { ...document.diagramContexts, [diagram.diagramId]: structuredClone(op.context) };
      } else if (op.method === 'diagram-context-delete') {
        const box = findBox(document.scene.root, this.gridId(op.nodeId));
        if (box?.kind !== 'diagram') throw Error('Expected diagram GridBox');
        const diagram = document.scene.contents[box.contentId];
        if (diagram.revisionId !== op.expectedRevisionId) throw Error('VERSION_CONFLICT: diagram changed during context removal');
        document.diagramContexts = { ...document.diagramContexts };
        delete document.diagramContexts[diagram.diagramId];
      } else if (op.method === 'revision-select' || op.method === 'variant-select') {
        const box = findBox(document.scene.root, this.gridId(op.nodeId));
        if (box?.kind !== 'diagram') throw Error('Expected diagram GridBox');
        const review = op.method === 'variant-select' && op.variantId ? document.revisionReviews?.[op.variantId] : undefined;
        if (op.method === 'variant-select' && op.variantId && !review) throw Error('Revision review not found');
        if (op.method === 'variant-select' && review && (review.ownerNodeId !== op.ownerNodeId || (review.contextVariantId ?? null) !== op.contextVariantId)) throw Error('Invalid branch selection');
        const contextRevisionId = op.method === 'revision-select' ? op.contextRevisionId
          : op.contextVariantId ? document.revisionReviews?.[op.contextVariantId]?.headRevisionId : null;
        if (contextRevisionId === undefined) throw Error('Revision selection context not found');
        const revisionId = op.method === 'revision-select' ? op.revisionId : review?.headRevisionId;
        if (revisionId) revisionScope(getDiagramRevision(contextRevisionId ?? document.scene.contents[box.contentId].revisionId), op.ownerNodeId);
        const key = revisionSelectionKey(box.contentId, op.ownerNodeId, contextRevisionId);
        document.revisionSelections = { ...document.revisionSelections };
        if (revisionId) document.revisionSelections[key] = { contentId: box.contentId, ownerNodeId: op.ownerNodeId,
          contextRevisionId, revisionId, baseRevisionId: op.method === 'revision-select' ? op.baseRevisionId : review?.baseRevisionId };
        else delete document.revisionSelections[key];
        validateRevisionSelections(document, getDiagramRevision);
        selectLegacyRevision(document, op.nodeId, box.contentId, op.ownerNodeId, contextRevisionId, revisionId,
          (op.method === 'revision-select' ? op.baseRevisionId : review?.baseRevisionId) ?? contextRevisionId ?? document.scene.contents[box.contentId].revisionId, review?.id);
      } else if (op.method === 'variant-store') {
        const box = findBox(document.scene.root, this.gridId(op.nodeId));
        if (box?.kind !== 'diagram') throw Error('Expected diagram GridBox');
        const current = document.scene.contents[box.contentId];
        if (current.revisionId !== op.expectedRevisionId) throw Error('VERSION_CONFLICT: diagram changed during generation');
        if (!op.variants.length || op.variants.length > 4) throw Error('Generate 1–4 variants');
        document.alternatives ??= emptyDiagramAlternatives();
        document.revisionReviews = { ...document.revisionReviews };
        for (const { variant, revision, alternative, selectAlternative } of op.variants) {
          const previous = document.revisionReviews[variant.id];
          if (variant.contentId !== current.id || variant.diagramId !== current.diagramId || variant.headRevisionId !== revision.id) throw Error('Variant belongs to another diagram');
          if (previous && (previous.baseRevisionId !== variant.baseRevisionId || previous.ownerNodeId !== variant.ownerNodeId || previous.contextVariantId !== variant.contextVariantId)) throw Error('Variant owner is immutable');
          const base = previous?.headRevisionId ?? (Object.values(document.revisionReviews).some(v => v.contentId === current.id && v.headRevisionId === variant.baseRevisionId) ? variant.baseRevisionId : current.revisionId);
          if (!previous && variant.baseRevisionId !== base) throw Error('Invalid variant base');
          receiveDiagramRevision(base, revision);
          validateRevisionReview(variant, id => getDiagramRevision(id));
          document.revisionReviews[variant.id] = structuredClone(variant);
          if (alternative) applyAlternativeOperation(document, { method: 'alternative-promote', nodeId: op.nodeId,
            alternativeId: alternative.id, name: alternative.name, parts: alternative.parts, parentAlternativeId: alternative.parentAlternativeId,
            reviewId: variant.id, select: selectAlternative });
        }
        if (op.selectFirst) {
          const first = op.variants[0].variant;
          selectLegacyRevision(document, op.nodeId, box.contentId, first.ownerNodeId, first.contextVariantId ? document.revisionReviews[first.contextVariantId].headRevisionId : null, first.headRevisionId, first.baseRevisionId, first.id);
          const variant = op.variants[0].variant, contextRevisionId = variant.contextVariantId ? document.revisionReviews[variant.contextVariantId]?.headRevisionId ?? null : null;
          const key = revisionSelectionKey(variant.contentId, variant.ownerNodeId, contextRevisionId);
          document.revisionSelections = { ...document.revisionSelections, [key]: { contentId: variant.contentId,
            ownerNodeId: variant.ownerNodeId, contextRevisionId, revisionId: variant.headRevisionId, baseRevisionId: variant.baseRevisionId } };
        }
      } else if (op.method === 'variant-review') {
        const previous = document.revisionReviews?.[op.variantId];
        if (!previous) throw Error('Variant not found');
        if (op.nodeId) {
          const box = findBox(document.scene.root, this.gridId(op.nodeId));
          if (box?.kind !== 'diagram' || box.contentId !== previous.contentId) throw Error('Variant belongs to another diagram');
        }
        const variant = structuredClone(previous);
        if (op.name !== undefined) variant.name = op.name.trim();
        if (op.decisions) {
          const changes = revisionChanges(getDiagramRevision(variant.baseRevisionId), getDiagramRevision(variant.headRevisionId), variant.ownerNodeId);
          for (const [id, decision] of Object.entries(op.decisions)) {
            if (!changes.some(c => c.id === id) || !['accept', 'reject'].includes(decision)) throw Error('Invalid review decision');
            variant.decisions[id] = decision;
          }
        }
        validateRevisionReview(variant, id => getDiagramRevision(id));
        if (op.apply) {
          const box = op.nodeId && findBox(document.scene.root, this.gridId(op.nodeId));
          if (!box || box.kind !== 'diagram' || box.contentId !== variant.contentId) throw Error('Select a placement of this variant’s diagram');
          const before = document.scene.contents[box.contentId];
          const prepared = retainDiagramRevision(applyRevisionReview(variant, getDiagramRevision(before.revisionId), getDiagramRevision));
          this.trackNodes(prepared.nodeIds);
          const scene = resizedScene(document.scene, { ...document.scene, contents: { ...document.scene.contents, [before.id]: prepared.diagram } }, box.id);
          document = { ...document, scene, edges: reconcileConnections(document.scene, scene, document.edges, prepared.nodeIds) };
          for (const [id, view] of Object.entries(canvas.diagramViews ?? {})) {
            const owner = connectionBox(scene, id);
            if (owner?.kind === 'diagram' && owner.contentId === before.id && view.contentRevisionId === before.content.revisionId)
              canvas.diagramViews![id] = { contentRevisionId: prepared.diagram.content.revisionId,
                collapsedContentNodeIds: view.collapsedContentNodeIds.flatMap(id => prepared.nodeIds.has(id) ? [prepared.nodeIds.get(id)!] : []) };
          }
          variant.appliedRevisionId = prepared.revision.id;
          variant.appliedReview = { headRevisionId: variant.headRevisionId, decisions: { ...variant.decisions } };
        }
        document.revisionReviews = { ...document.revisionReviews, [variant.id]: variant };
        if (op.remove) {
          if (Object.values(document.revisionReviews).some(v => v.contextVariantId === variant.id)) throw Error('Remove nested variants first');
          delete document.revisionReviews[variant.id];
        }
      } else if (op.method === 'delete-diagrams') {
        if (!op.nodeIds.length) throw new Error('Select one or more diagrams to delete');
        const selected = new Set(op.nodeIds);
        for (const id of selected) {
          if (findBox(document.scene.root, this.gridId(id))?.kind !== 'diagram') throw new Error('Deletion requires whole diagrams');
        }
        const prune = (box: GridBox): GridBox => box.kind === 'container'
          ? { ...box, children: box.children.filter(child => !selected.has(`grid:${child.id}`)).map(prune) } : box;
        const root = selected.has(`grid:${document.scene.root.id}`) ? emptyCanvasDocument().scene.root : prune(document.scene.root);
        const used = new Set<string>();
        const visit = (box: GridBox) => {
          if (box.collapsedContentId) used.add(box.collapsedContentId);
          if (box.kind === 'diagram') used.add(box.contentId); else box.children.forEach(visit);
        };
        visit(root);
        document = { ...document, scene: { root,
          contents: Object.fromEntries(Object.entries(document.scene.contents).filter(([id]) => used.has(id))) },
          sections: Object.fromEntries(Object.entries(document.sections).filter(([id]) => used.has(id))) };
        for (const node of Object.values(canvas.display.nodes)) {
          if (node.kind === 'selection' && selected.has(`grid:${node.sourceBoxId}`)) canvas.display = removeDisplayNode(canvas.display, node.id);
        }
        canvas = updateSelection(canvas, { type: 'replace', items: canvas.selection.items.filter(item => !selected.has(item.displayNodeId)) });
        canvas.controls = { ...canvas.controls,
          surfaces: Object.fromEntries(Object.entries(canvas.controls.surfaces).filter(([id]) => id === 'draft' || canvas.display.nodes[id] || canvas.selection.items.some(item => item.id === id))),
          activeThreadId: canvas.controls.activeThreadId && canvas.display.nodes[canvas.controls.activeThreadId] ? canvas.controls.activeThreadId : null };
      } else if (op.method === 'patchDiagram') {
        const box = findBox(document.scene.root, this.gridId(op.nodeId));
        if (box?.kind !== 'diagram') throw new Error('Expected diagram GridBox');
        const before = document.scene.contents[box.contentId];
        const { diagram, nodeIds, lineAfter: mapLine } = this.prepareDiagramEdit(document, before.id, { kind: 'patch', start: op.start, end: op.end, patch: op.patch, mappings: op.mappings });
        const lineAfter = mapLine!;
        this.trackNodes(nodeIds);
        const reanchor = <T extends DiagramAnchor>(anchor: T): T => {
          const owner = connectionBox(document.scene, anchor.displayNodeId);
          if (anchor.kind !== 'content-node' || owner?.kind !== 'diagram' || owner.contentId !== before.id
            || anchor.revisionId !== before.content.revisionId || !nodeIds.has(anchor.contentNodeId)) return anchor;
          return { ...anchor, revisionId: diagram.content.revisionId, contentNodeId: nodeIds.get(anchor.contentNodeId)! };
        };
        const edges = document.edges.map(edge => ({ ...edge, source: reanchor(edge.source), target: reanchor(edge.target) }));
        const jumps = document.jumps?.map(jump => {
          const owner = connectionBox(document.scene, jump.sourceDisplayNodeId), line = lineAfter(jump.source.line);
          if (owner?.kind !== 'diagram' || owner.contentId !== before.id || line === undefined || !activeDiagramJumps(before.content, [jump]).length) return jump;
          const nodeId = jump.source.contentNodeId ? nodeIds.get(jump.source.contentNodeId) : undefined;
          if (jump.source.contentNodeId && !nodeId) return jump;
          return { ...jump, source: { ...jump.source, line, revisionId: diagram.content.revisionId, contentHash: diagram.content.asciiSha256, contentNodeId: nodeId } };
        });
        for (const [id, view] of Object.entries(canvas.diagramViews ?? {})) {
          const owner = connectionBox(document.scene, id);
          if (owner?.kind === 'diagram' && owner.contentId === before.id && view.contentRevisionId === before.content.revisionId) {
            canvas.diagramViews![id] = { contentRevisionId: diagram.content.revisionId,
              collapsedContentNodeIds: view.collapsedContentNodeIds.flatMap(id => nodeIds.has(id) ? [nodeIds.get(id)!] : []) };
          }
        }
        const sections = (document.sections[before.id] ?? []).flatMap(section => {
          const startLine = lineAfter(section.startLine), endLine = lineAfter(section.endLine);
          return startLine === undefined || endLine === undefined ? [] : [{ ...section, startLine, endLine }];
        });
        document = { ...document, edges, ...(jumps ? { jumps } : {}), sections: { ...document.sections, [before.id]: sections },
          scene: resizedScene(document.scene, { ...document.scene, contents: { ...document.scene.contents, [before.id]: diagram } }, box.id) };
      } else if (op.method === 'setPresentation') {
        const box = findBox(document.scene.root, this.gridId(op.nodeId));
        if (box?.kind !== 'diagram') throw Error('Expected diagram');
        const settings = diagramPresentationSettingsSchema.parse(op.settings), diagram = document.scene.contents[box.contentId];
        const revision = getDiagramRevision(diagram.revisionId), nodes = new Set(Object.keys(revision.nodeRefs));
        if (settings.highlights) for (const highlight of settings.highlights) {
          if (highlightNodeIds(highlight).some(id => !nodes.has(id))) throw Error('STALE_CONTENT_NODE: read current anchors');
          if (highlight.textRange) {
            const range = highlight.textRange, lines = diagram.content.ascii.split('\n');
            if (highlightNodeIds(highlight).length || highlight.revisionId !== diagram.revisionId
              || range.endLine < range.startLine || range.endLine > lines.length
              || range.startColumn > (lines[range.startLine - 1]?.length ?? 0) || range.endColumn > lines[range.endLine - 1].length
              || range.startLine === range.endLine && range.endColumn < range.startColumn) throw Error('Invalid revision-pinned text highlight');
          } else highlight.nodeRefs = highlightNodeIds(highlight).map(id => revision.nodeRefs[id]);
        }
        document.diagramPresentations = { ...document.diagramPresentations, [box.contentId]: { ...document.diagramPresentations?.[box.contentId], ...settings } };
      } else if (op.method === 'highlight' || op.method === 'removeHighlights') {
        const box = findBox(document.scene.root, this.gridId(op.nodeId));
        if (box?.kind !== 'diagram') throw new Error('Highlights require a diagram GridBox');
        const diagram = document.scene.contents[box.contentId];
        let highlights = [...presentationHighlights(diagram, document.diagramPresentations?.[box.contentId], getDiagramRevision(diagram.revisionId).nodeRefs)];
        if (op.method === 'highlight') {
          const targets = highlightTargetsSchema.parse(op);
          const currentIds = new Set(diagramContentNodes(diagram.content).map(node => node.id));
          if (highlightNodeIds(targets).some(id => !currentIds.has(id))) throw new Error('STALE_CONTENT_NODE: read current anchors');
          const existing = highlights.find(item => !item.textRange && sameHighlightTargets(item, targets));
          const highlight = { id: existing?.id ?? op.highlightId, color: highlightColorSchema.parse(op.color ?? 'yellow'),
            ...targets, ...(highlightNodeIds(targets).length ? { nodeRefs: highlightNodeIds(targets).map(id => getDiagramRevision(diagram.revisionId).nodeRefs[id]) } : {}) };
          highlightIds[op.highlightId] = highlight.id;
          highlights = [...highlights.filter(item => item.id !== highlight.id), highlight];
        } else {
          if (op.highlightIds?.some(id => !highlights.some(item => item.id === id))) throw new Error('Unknown highlight ID');
          highlights = op.highlightIds ? highlights.filter(item => !op.highlightIds!.includes(item.id)) : [];
        }
        document.diagramPresentations = { ...document.diagramPresentations, [box.contentId]: {
          ...document.diagramPresentations?.[box.contentId], highlights
        } };
      } else if (op.method === 'setJumps' || op.method === 'setSourceMappings') {
        const box = findBox(document.scene.root, this.gridId(op.nodeId));
        if (box?.kind !== 'diagram') throw new Error('Expected diagram GridBox');
        const diagram = document.scene.contents[box.contentId];
        const prepared = this.prepareDiagramEdit(document, diagram.id, op.method === 'setJumps' ? { kind: 'jumps', jumps: op.jumps }
          : { kind: 'source-mappings', expectedContentHash: op.expectedContentHash, mappings: op.mappings, evidence: op.evidence, source: op.source });
        this.trackNodes(prepared.nodeIds);
        document = { ...document, scene: { ...document.scene, contents: { ...document.scene.contents, [box.contentId]: prepared.diagram } } };
      } else if (op.method === 'edge-create' || op.method === 'edge-update') {
        const edge = diagramConnectionSchema.parse(op.edge);
        const previous = document.edges.find(item => item.id === edge.id);
        if (op.method === 'edge-create' ? !!previous : !previous) throw new Error(op.method === 'edge-create' ? 'Connection ID already exists' : 'Unknown connection');
        for (const end of ['source', 'target'] as const) {
          const unchanged = previous && JSON.stringify(previous[end]) === JSON.stringify(edge[end]);
          validateConnectionAnchor(document.scene, edge[end], !!unchanged);
        }
        document = { ...document, edges: previous ? document.edges.map(item => item.id === edge.id ? edge : item) : [...document.edges, edge] };
        if (document.edges.length > 2000) throw new Error('Too many connections');
      } else if (op.method === 'edge-remove') {
        if (!document.edges.some(edge => edge.id === op.edgeId)) throw new Error('Unknown connection');
        document = { ...document, edges: document.edges.filter(edge => edge.id !== op.edgeId) };
      } else if (op.method === 'collapse' && op.contentNodeId !== undefined) {
        if (typeof op.collapsed !== 'boolean') throw new Error('collapsed must be boolean');
        const box = findBox(document.scene.root, this.gridId(op.nodeId));
        if (box?.kind !== 'diagram') throw new Error('Subtree collapse requires a diagram DisplayNode');
        const content = resolveDiagramContent(document.scene.contents[box.contentId]);
        const base = getDiagramRevision(document.scene.contents[box.contentId].revisionId);
        const source = resolveRevisionLines(base, alternativeSelections(document, op.nodeId, box.contentId, base), getDiagramRevision).find(line =>
          diagramContentNodes(line.revision.diagram.content).some(node => node.id === op.contentNodeId && node.line === line.sourceLine));
        const target = source && diagramContentNodes(source.revision.diagram.content).find(node => node.id === op.contentNodeId);
        if (!target) throw new Error('STALE_CONTENT_NODE');
        if (!target.childIds.length) throw new Error('Content node has no children');
        if (!diagramFolds(source!.revision.diagram.content).has(target.id)) throw Error('This branch cannot be folded into whole rows');
        const old = canvas.diagramViews?.[op.nodeId];
        const ids = new Set(old?.contentRevisionId === content.revisionId ? old.collapsedContentNodeIds : []);
        const refs = new Set(old?.collapsedNodeRefs ?? []), ref = source!.revision.nodeRefs[target.id];
        if (op.collapsed) refs.add(ref); else refs.delete(ref);
        const baseId = Object.entries(base.nodeRefs).find(([, value]) => value === ref)?.[0];
        if (baseId) { if (op.collapsed) ids.add(baseId); else ids.delete(baseId); }
        canvas.diagramViews = { ...canvas.diagramViews, [op.nodeId]: { ...old, contentRevisionId: content.revisionId, collapsedContentNodeIds: [...ids],
          ...(Object.values(document.revisionSelections ?? {}).some(selection => selection.contentId === box.contentId) || old?.collapsedNodeRefs ? { collapsedNodeRefs: [...refs] } : {}) } };
        const focused = canvas.selection.items.find(item => item.id === canvas.controls.selectionFocusId);
        if (focused?.region && focused.displayNodeId === op.nodeId
          && !projectDiagramContent(content, canvas.diagramViews[op.nodeId]).selectionRect(focused.region.rect))
          canvas.controls = { ...canvas.controls, selectionFocusId: null };
      } else if (op.method === 'diagram-revision-apply') {
        const box = findBox(document.scene.root, this.gridId(op.nodeId));
        if (box?.kind !== 'diagram') throw Error('Expected diagram GridBox');
        const before = document.scene.contents[box.contentId];
        if (before.revisionId !== op.expectedRevisionId) throw Error('VERSION_CONFLICT: diagram changed during generation');
        const prepared = receiveDiagramRevision(op.expectedRevisionId, op.revision);
        this.trackNodes(prepared.nodeIds);
        const scene = resizedScene(document.scene, { ...document.scene, contents: { ...document.scene.contents, [before.id]: prepared.diagram } }, box.id);
        document = { ...document, scene, edges: reconcileConnections(document.scene, scene, document.edges, prepared.nodeIds) };
        for (const [id, view] of Object.entries(canvas.diagramViews ?? {})) {
          const owner = connectionBox(scene, id);
          if (owner?.kind === 'diagram' && owner.contentId === before.id && view.contentRevisionId === before.content.revisionId)
            canvas.diagramViews![id] = { contentRevisionId: prepared.diagram.content.revisionId,
              collapsedContentNodeIds: view.collapsedContentNodeIds.flatMap(id => prepared.nodeIds.has(id) ? [prepared.nodeIds.get(id)!] : []) };
        }
      } else if (op.method === 'duplicate-instance') {
        safeId(op.id);
        const source = findBox(document.scene.root, this.gridId(op.sourceNodeId));
        const boxes = flattenGrid(resolveScene(document.scene));
        const parent = boxes.find(box => box.children.some(child => child.box.id === source?.id));
        if (source?.kind !== 'diagram' || !parent || findBox(document.scene.root, op.id)) throw new Error('Cannot duplicate this diagram instance');
        const copy = { ...source, id: op.id, position: { column: op.position.column - parent.origin.column, row: op.position.row - parent.origin.row } };
        document = { ...document, scene: layoutScene(updateGridBox(document.scene, parent.box.id,
          box => box.kind === 'container' ? { ...box, children: [...box.children, copy] } : box), op.id) };
        const view = canvas.diagramViews?.[op.sourceNodeId];
        if (view) canvas.diagramViews = { ...canvas.diagramViews, [`grid:${op.id}`]: view };
      } else if (op.method === 'diagram-insert') {
        safeId(op.id);
        if (findBox(document.scene.root, op.id) || Object.hasOwn(document.scene.contents, op.id) || Object.hasOwn(document.scene.contents, `${op.id}-summary`)) throw new Error('Node ID already exists');
        const diagram = getDiagramRevision(op.revisionId).diagram;
        if (diagram.id !== op.id) throw new Error('Diagram revision belongs to another diagram');
        document = insertGridDiagram(document, op.parentId ? this.gridId(op.parentId) : document.scene.root.id, { id: op.id, kind: 'diagram', contentId: op.id, collapsed: false, minimumSize: op.minimumSize, position: op.position ?? { column: 0, row: 0 } }, diagram);
      } else if (op.method === 'diagram-create' || op.method === 'replace') {
        const ascii = op.ascii?.replace(/\r\n?/g, '\n');
        const mappings = op.mappings ?? [];

        if (op.method === 'diagram-create') {
          safeId(op.id);
          if (findBox(document.scene.root, op.id) || Object.hasOwn(document.scene.contents, op.id) || Object.hasOwn(document.scene.contents, `${op.id}-summary`)) throw new Error('Node ID already exists');
          const parentId = op.parentId ? this.gridId(op.parentId) : document.scene.root.id;
          document = insertGridDiagram(document, parentId, { id: op.id, kind: 'diagram', contentId: op.id, collapsed: false, minimumSize: op.minimumSize, position: op.position ?? { column: 0, row: 0 } }, createStoredDiagram({ id: op.id, ascii, revision: 0, structureKind: op.structureKind, mappings, source: op.source, evidence: op.evidence }).diagram);
        } else {
          const id = this.gridId(op.nodeId), box = findBox(document.scene.root, id);
          if (box?.kind !== 'diagram') throw new Error('Expected diagram GridBox');
          const old = document.scene.contents[box.contentId];
          const prepared = this.prepareDiagramEdit(document, old.id, { kind: 'replace', input: { ascii, mappings,
            structureKind: op.structureKind ?? old.content.structure.kind, source: op.source ?? old.sourceContext.binding,
            evidence: op.evidence ?? old.sourceContext.evidence } });
          const replacement = prepared.diagram;
          this.trackNodes(prepared.nodeIds);
          const scene = resizedScene(document.scene, { ...document.scene, contents: { ...document.scene.contents, [old.id]: replacement } }, id);
          document = { ...document, scene, edges: reconcileConnections(document.scene, scene, document.edges) };
        }
      } else if (op.nodeId?.startsWith('floating:edge:')) {
        const edgeId = op.nodeId.slice('floating:edge:'.length);
        if (op.method !== 'remove') throw new Error('Arrows follow their anchors; use edges.update to reattach');
        if (!document.edges.some(edge => edge.id === edgeId)) throw new Error('Unknown connection');
        document = { ...document, edges: document.edges.filter(edge => edge.id !== edgeId) };
      } else if (op.nodeId?.startsWith('grid:')) {
        const id = this.gridId(op.nodeId), box = findBox(document.scene.root, id);
        if (!box || id === document.scene.root.id && !(editorCanvas && op.method === 'move' && box.kind === 'diagram')) throw new Error('Unknown or protected GridBox');
        if (op.method === 'move') {
          if (!('column' in op.position) || !('row' in op.position)) throw new Error('GridBoxes require cell coordinates');
          // Moving a box only needs its grid geometry, never routed connections.
          const absolute = canvasDisplayNodes({ ...document, edges: [] }, canvas, 0).find(node => node.id === op.nodeId)!;
          if (absolute.layout !== 'grid') throw new Error('Expected GridBox');
          const position = { column: op.position.column - (absolute.geometry.bounds.column - box.position.column), row: op.position.row - (absolute.geometry.bounds.row - box.position.row) };
          deferredResize?.moved(id);
          const scene = updateGridBox(document.scene, id, item => ({ ...item, position }));
          document = { ...document, scene: editorCanvas ? scene : layoutScene(scene, id) };
        } else if (op.method === 'collapse') {
          if (typeof op.collapsed !== 'boolean') throw new Error('collapsed must be boolean');
          document = { ...document, scene: resizedScene(document.scene, updateGridBox(document.scene, id, item => ({ ...item, collapsed: op.collapsed })), id) };
        } else if (op.method === 'group') {
          safeId(op.id);
          const summaryId = `${op.id}-summary`;
          if (findBox(document.scene.root, op.id) || Object.hasOwn(document.scene.contents, summaryId)) throw new Error('Node ID already exists');
          const summary = createStoredDiagram({ id: summaryId, revision: 0, ascii: '[Diagram group]' }).diagram;
          const scene = updateGridBox({ ...document.scene, contents: { ...document.scene.contents, [summaryId]: summary } }, id, box => ({
            id: op.id, kind: 'container', position: box.position, collapsed: false, collapsedContentId: summaryId,
            children: [{ ...box, position: { column: 0, row: 0 } }], layout: { collisionPolicy: 'push-right', gap: 3 }
          }));
          document = { ...document, scene: layoutScene(scene, op.id) };
        } else if (op.method === 'remove') {
          const prune = (node: typeof box): typeof box => node.kind === 'container' ? { ...node, children: node.children.filter(child => child.id !== id).map(prune) } : node;
          const scene = { ...document.scene, root: prune(document.scene.root) };
          document = { ...document, scene, edges: reconcileConnections(document.scene, scene, document.edges) };
        } else throw new Error('Unsupported GridBox operation');
      } else {
        const id = op.nodeId?.startsWith('floating:') ? op.nodeId.slice(9) : '';
        const node = canvas.display.nodes[id];
        if (!node) throw new Error('Unknown FloatingBox');
        if (op.method === 'move') {
          if (!('x' in op.position) || !('y' in op.position) || !Number.isFinite(op.position.x) || !Number.isFinite(op.position.y)) throw new Error('FloatingBoxes require finite pixel coordinates');
          canvas.display = updateDisplayGeometry(canvas.display, id, { position: op.position });
          canvas.display.nodes[id] = { ...canvas.display.nodes[id], geometryPolicy: { ...node.geometryPolicy, placement: 'manual' } };
        } else if (op.method === 'collapse') {
          if (typeof op.collapsed !== 'boolean') throw new Error('collapsed must be boolean');
          canvas.display = setExpansion(canvas.display, id, op.collapsed ? 'collapsed' : 'expanded');
        } else if (op.method === 'remove') {
          canvas.display = removeDisplayNode(canvas.display, id);
          canvas = updateSelection(canvas, { type: 'remove', id });
          const controls = canvas.controls;
          canvas.controls = { ...controls, surfaces: Object.fromEntries(Object.entries(controls.surfaces).filter(([key]) => key === 'draft' || canvas.display.nodes[key])),

            activeThreadId: controls.activeThreadId && canvas.display.nodes[controls.activeThreadId] ? controls.activeThreadId : null };
        } else throw new Error('Unsupported FloatingBox operation');
      }
    }
    if (editorCanvas && operations.some(op => op.method === 'move' && op.nodeId.startsWith('grid:')))
      document = { ...document, scene: layoutScene(document.scene, document.scene.root.id) };
    if (document.diagramContexts) {
      const live = new Set<string>();
      const visit = (box: GridBox): void => {
        if (box.kind === 'diagram') {
          const diagram = document.scene.contents[box.contentId];
          if (diagram) live.add(diagram.diagramId);
        } else box.children.forEach(visit);
      };
      visit(document.scene.root);
      document.diagramContexts = Object.fromEntries(Object.entries(document.diagramContexts).filter(([id]) => live.has(id)));
    }
    if (document.alternatives) {
      const state = document.alternatives;
      for (const item of Object.values(state.items)) if (!findBox(document.scene.root, item.presentationId.slice(5))) delete state.items[item.id];
      for (const owner of Object.keys(state.selected)) state.selected[owner] = state.selected[owner].filter(id => !!state.items[id]);
      for (const panel of Object.values(state.panels)) if (!state.items[panel.alternativeId]) delete state.panels[panel.id];
    }
    validateCanvasPlacement(document.scene);
    if (operations.some(op => op.method === 'remove') && !flattenGrid(resolveScene(document.scene)).some(node => node.contentId))
      throw Error('Canvas must contain a visible diagram; use a transfer to move the last diagram');
    const active = findBox(document.scene.root, canvas.controls.activeBoxId);
    if (!active) {
      const first = canvasDisplayNodes({ ...document, edges: [] }, canvas, 0).find(node => node.layout === 'grid' && node.kind === 'diagram');
      canvas.controls.activeBoxId = first?.layout === 'grid' ? first.boxId : document.scene.root.id;
    }
    this.updateSnapshot({ document, canvas }, true);
    this.deferredResize = deferredResize;
    // Native gestures consume the snapshot; only API callers need the routed node registry.
    return { version: this.snapshot.version, ...(Object.keys(highlightIds).length ? { highlightIds } : {}) };
  }
  private gridId(id: string) { if (!id.startsWith('grid:')) throw new Error('Expected GridBox ID'); return id.slice(5); }
}
