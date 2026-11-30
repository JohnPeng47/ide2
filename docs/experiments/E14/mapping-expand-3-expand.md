# Mapping · Phase 1 canvas · Recursive expansion · sample 3

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 2 · Expand canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/dec52c07-c782-4ff6-ba8f-90bf53083bfb.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:3:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Restructure core component into canvas v2 · sample 3

```
Mapping application - lifetimes and ownership
|
|-- App services (createMappingServices; shared through context)
|   |-- canvasHistory: DefaultCanvasHistoryService -> [archive]
|   |-- workspaceStorage: WorkspaceStorage -> [archive]
|   `-- diagramGenerator / codeRepo (HTTP service adapters)
|
`-- MappingPocPage / MappingServicesContext.Provider
    `-- MappingWorkspacePage (page lifetime; /evals is a separate consumer)
        |-- CanvasWorkspace
        |   |-- controllers: Map<documentId, controller> (session references)
        |   |-- drafts[documentId]: CanvasDraft
        |   |   |-- DraftMetadata: name, repository, saved baseline, viewport
        |   |   `-- CanvasSession (one per document)
        |   |       |-- CanvasCursorCopy
        |   |       |-- Read-only observable stores
        |   |       |   |-- document / presentation / selection / controls
        |   |       |   `-- geometry (includes version) / status (dirty, undo)
        |   |       |-- Saved baseline + cached scene/edge keys
        |   |       |   `-- updateBaseline(save capture); sceneDirty = scene only
        |   |       |-- MappingDocumentController -> [commands]
        |   |       |   `-- ControllerSnapshot -> [snapshot]
        |   |       `-- Controller subscription + commit listeners
        |   |           |-- Publish all controller changes synchronously to stores
        |   |           `-- Changed checkpoint -> onCommit -> workspace.onPersist(ids)
        |   `-- setDrafts(): create sessions; replacement/removal unsubscribes + disposes
        |
        |-- MappingEditorCanvas (mounted per rendered draft; not session-owned)
        |   |-- tldraw Editor: live geometry, camera, native undo navigation
        |   `-- MappingEditorRuntime (references editor and session.controller)
        |       |-- publish(): snapshot -> mapping-box shapes + checkpoint metadata
        |       |-- settle(): completed gesture -> controller.commitEditorGesture()
        |       |-- Native checkpoint change -> controller.restoreEditorCheckpoint()
        |       `-- dispose(): settle, remove listeners and detach editor driver
        |           (pointer/camera frames do not commit semantic document state)
        |
        |-- SourcePaneViewState: personal camera/pane state -> persistence
        |-- WorkspacePersistence adapter -> [archive]
        |-- PromptComposerCoordinator -> [agents]
        |-- useAgentCanvasBridge + DiagramRevisionReceiver -> [agents]
        |-- storage reference: injected service, or page-owned fallback
        `-- Startup: representations + storage.load() -> reconcile -> setDrafts()
```

```
[Mapping application - lifetimes and ]
```

```
MappingDocumentController - session-owned semantic boundary
|
|-- CanvasEditingContext handle
|   `-- -> shared CanvasHistoryService.openContext(); history is service-owned
|-- ControllerSnapshot reference -> [snapshot]
|-- Pending node-ID correspondence / display-node cache / layout measurements
|-- Listeners: session and mounted runtime subscribe
|-- Optional editorDriver reference (attached by MappingEditorRuntime)
|   `-- settle / undo callbacks; detach on runtime disposal
|
`-- Command surface
    |-- applyUpdate(expectedVersion, operations) / transact
    |   |-- -> editorDriver.settle(); clear pending node-ID correspondence
    |   `-- applyOperations(): reject stale version; clone document and canvas
    |       |-- Stage diagram revisions, layout, edges, variants and other edits
    |       |   `-- -> stored revision APIs; retain exact immutable revisions
    |       `-- -> updateSnapshot(record=true)
    |-- commitEditorGesture(operations, canvas)
    |   `-- Completed native geometry -> same staging/checkpoint path
    |-- updateSnapshot(next, record, increment)
    |   |-- Reconcile/validate links on recorded document edits
    |   |-- Normalize selection/views; resolve floating geometry
    |   |-- If record: -> history.append(context, document, canvas, node IDs)
    |   |-- Resolve contents to exact stored revisions; replace snapshot
    |   `-- -> listeners synchronously; session emits commit only if checkpoint changed
    |-- updateCanvas(value, record=false)
    |   |-- Default: transient; no history append or version increment
    |   `-- record=true: settle and checkpoint (select() uses this path)
    |-- undo(redo)
    |   |-- Mounted: -> editorDriver.undo(redo)
    |   `-- Headless: -> history.navigate(context, redo); publish restored state
    |-- restoreEditorCheckpoint(id)
    |   `-- -> history.navigate to native checkpoint; publish without append
    |-- persistenceChanges(cursor) -> history delta
    `-- Transfer preparation / named canvas views / forkHistory
        `-- -> shared history service; linked transfers need workspace navigation
```

```
[MappingDocumentController - session-]
```

```
ControllerSnapshot - resolved state held by the controller
|
|-- contextId / canvasRevisionId / version / canUndo / canRedo
|-- endpointBounds / cell (geometry metadata)
|-- document: MappingGridDocument
|   |-- scene: LineGridScene
|   |   |-- root: GridBox
|   |   |   |-- id / position / minimumSize / collapsed / collapsedContentId
|   |   |   |-- Container: children: GridBox[] + collision layout
|   |   |   `-- Diagram instance: contentId -> scene.contents[contentId]
|   |   `-- contents[contentId]: immutable Diagram (exact revision)
|   |       |-- id: local key / diagramId: stable identity / revisionId: stored version
|   |       |-- content: ASCII, hash and parsed structure
|   |       |-- sourceContext
|   |       |   |-- Optional binding: source, repository, corpus, domain profile
|   |       |   |-- contentHash / mappings / evidence with source ranges
|   |       |   `-- -> diagramSource() joins region mappings to evidence ranges
|   |       `-- Optional highlights / jumps
|   |-- edges / jumps / sections
|   `-- alternatives / diagramPresentations / diagramContexts
|       revisionSelections / revisionReviews
|
`-- canvas: MappingCanvasState
    |-- selection: SelectionState
    |   `-- items[]: ordered membership, separate from focus and pane ownership
    |       |-- id / displayNodeId (no region = whole instance)
    |       `-- Optional region: captured ASCII, content/revision IDs, rect, node IDs
    |-- controls: MappingControls
    |   |-- activeBoxId / selectionFocusId / activeThreadId
    |   `-- surfaces[id]: prompt, ask, action and presentation control state
    |-- viewport / projectionLayout
    |-- display: DisplayState
    |   |-- rootIds + nodes[id]: FloatingPane; childIds encode pane ownership
    |   `-- Pane variants (each holds geometry, expansion and geometry policy)
    |       |-- SelectionRegion: captured panel context, not selection membership
    |       |-- ProjectedPane: call-tree / compaction / source-code / code-panel
    |       |-- ConversationPane: thread, draft, presentation, canvas anchor
    |       `-- DetailPane: title, ASCII, section
    `-- diagramViews[instanceId]: DiagramViewState
        |-- contentRevisionId / collapsedContentNodeIds / collapsedNodeRefs
        |-- regular or diff display / baseRevisionId
        `-- -> presentationScene(document) -> resolveDiagramView(scene, views)
            |-- Derived bounds and visible-row/raw-line mapping; ASCII unchanged
            `-- -> runtime shape projection (not another persisted scene)
```

```
[ControllerSnapshot - resolved state ]
```

```
Archive and durable records - collaborating owners
|
|-- DefaultCanvasHistoryService (App-shared; not owned by a controller)
|   `-- contexts: WeakMap<CanvasEditingContext, CanvasHistory>
|       `-- CanvasHistory (isolated per handle)
|           |-- CanvasHistoryRecord
|           |   |-- headId / baselineId / past / future
|           |   |-- snapshots[id]: StoredCanvasSnapshot
|           |   |   |-- CanvasDocument: composition without embedded contents
|           |   |   |-- diagramBindings: local content key -> revision ID
|           |   |   `-- view / nodeOrigins / optional linked transactionId
|           |   |-- diagramRevisions: retained exact revision records
|           |   `-- canvasViews: named recordings outside undo-restored state
|           |-- document(): composition + bindings + revisions -> resolved document
|           |-- append / navigate / fork / adopt; persistenceChanges(cursor)
|           `-- Transfer preparation: linked source/destination checkpoints
|               `-- Ordinary undo rejects linked boundaries; use workspace undo
|
|-- diagramRevisionStore (module API; shared, not a session-owned table)
|   |-- createStoredDiagram / reviseStoredDiagram / resolve by revision ID
|   `-- internal revisionRegistry retains revisions
|
|-- WorkspacePersistence (page-owned translation adapter)
|   |-- Per-session cursors / known drafts / subscriptions
|   |-- workspace.onPersist(ids) + SourcePaneViewState changes
|   |   `-- Read: controller.persistenceChanges(cursor) + metadata/baseline/view
|   `-- Record batches -> WorkspaceStorage.records.batch()
|       (share content-addressed items; do not resend unchanged history)
|
|-- WorkspaceStorage (App service; owns transport resources)
|   |-- records: RecordStorage
|   |   |-- Cache + coalesced pending keys + one in-flight batch
|   |   `-- requestId + expectedRevision; retries keep batch identity
|   |-- workspaceStorage.worker: encode records and POST workspace/records
|   |   `-- HTTP: /api/mapping/workspace/records -> WorkspaceRecordStore.apply()
|   `-- flush(): await acknowledgement; dispose() alone is not a flush
|
`-- WorkspaceRecordStore (server-side durable owner)
    |-- Serialized apply(): receipt check before expected workspace revision
    |-- Validate records; reject mutation of immutable revisions/items
    |-- Content-addressed JSON record files
    `-- Atomic manifest replacement publishes references, revision and receipt
```

```
[Archive and durable records - collab]
```

```
Agent-assisted editing - producers outside session ownership
|
|-- Page-owned PromptComposerCoordinator
|   |-- Entries, drafts, exact captured requests, polling timers
|   |-- submit() -> client.capture(): pin version and baseRevisionId
|   |   `-- Call: client.start() -> DiagramEditService.start()
|   `-- status / cancel / retry exact request; independent of selection and undo
|
|-- DiagramEditService (backend application service)
|   |-- runs + request-ID deduplication; abort/pending state
|   |-- Generate from canvas snapshot, pinned references and AgentContext
|   |   `-- Call: DiagramGenerator + stored revision APIs -> exact revisions
|   `-- DiagramEditCanvasPort.snapshot / apply / create
|       `-- Live canvas command transport; no ownership of the controller
|
`-- Page-owned live command ingress
    |-- useAgentCanvasBridge
    |   |-- Register ephemeral canvas; poll commands -> page handler -> replies
    |   `-- Cleanup aborts polling and unregisters this instance
    `-- DiagramRevisionReceiver.apply() / batch()
        |-- Expected canvas version + expected base revision
        |   `-- Call: controller.applyUpdate() (same semantic boundary as UI)
        |-- Retain request receipt before persistence; retries do not edit twice
        `-- Page persistence callback: sync affected document + storage.flush()
            `-- Acknowledge only after flush; failure = PERSISTENCE_PENDING
```

```
[Agent-assisted editing - producers o]
```
