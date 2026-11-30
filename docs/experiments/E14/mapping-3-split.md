# Mapping · core → canvas seed · Vertical restructure · sample 3

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 1 · Core diagram → canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/17c2b655-84ad-473d-9fa1-f4f3bed299ab.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:2:alternative`

Pinned prompt **Restructure core component into canvas** (v1).

## Restructure core component into canvas v1 · sample 2

```
Mapping application: ownership spine
|
|-- App
|   |-- MappingServices (created once; supplied through context)
|   |   |-- canvasHistory: DefaultCanvasHistoryService [H]
|   |   |-- workspaceStorage: WorkspaceStorage [P]
|   |   `-- diagramGenerator / codeRepo (shared service references)
|   `-- MappingPocPage / MappingServicesContext.Provider
|       `-- MappingWorkspacePage
|           |-- CanvasWorkspace
|           |   |-- drafts[documentId]: CanvasDraft
|           |   |   |-- DraftMetadata: name, repository, saved baseline, viewport
|           |   |   `-- CanvasSession (created from document + canvas + history)
|           |   |       |-- CanvasCursorCopy
|           |   |       |-- Read-only observable stores
|           |   |       |   |-- document / presentation / selection / controls
|           |   |       |   `-- geometry / status (dirty and undo flags)
|           |   |       |-- Saved baseline + cached scene/edge keys
|           |   |       |   `-- updateBaseline(): use acknowledged save, not later edits
|           |   |       |-- MappingDocumentController
|           |   |       |   |-- ControllerSnapshot
|           |   |       |   |   |-- MappingGridDocument [D]
|           |   |       |   |   `-- MappingCanvasState [D]
|           |   |       |   |-- Context handle -> shared history service [H]
|           |   |       |   |-- applyUpdate() / transact(): semantic operations
|           |   |       |   |   |-- -> attached editor driver.settle()
|           |   |       |   |   |-- Check expectedVersion; stage cloned state
|           |   |       |   |   `-- updateSnapshot(): reconcile + validate + normalize
|           |   |       |   |       |-- -> history.append(context, document, canvas)
|           |   |       |   |       `-- -> synchronous session subscribers
|           |   |       |   |-- updateCanvas(record=false): transient, no checkpoint
|           |   |       |   |-- undo(): driver if mounted; otherwise history.navigate()
|           |   |       |   `-- persistenceChanges(cursor) -> history delta [H,P]
|           |   |       `-- onCommit(): checkpoint ID changed -> workspace notification
|           |   |-- controllers Map: references to session controllers, not extra owners
|           |   |-- setDrafts(): replace/remove -> unsubscribe + session.dispose()
|           |   `-- onPersist(ids) -> WorkspacePersistence [P]
|           |-- MappingEditorCanvas (per mounted document; references its session)
|           |   |-- CanvasRuntime: interaction helpers
|           |   |-- Mounted tldraw Editor: live geometry + native undo
|           |   `-- MappingEditorRuntime (references Editor and controller)
|           |       |-- publish(): snapshot -> shapes, selection, mappingCheckpoint
|           |       |-- settle() -> controller.commitEditorGesture(): one checkpoint
|           |       |-- Native checkpoint change -> controller.restoreEditorCheckpoint()
|           |       `-- dispose(): settle, detach driver and listeners
|           |-- SourcePaneViewState: personal display/camera state [P]
|           |-- WorkspacePersistence: subscribes to workspace and personal view [P]
|           |-- PromptComposerCoordinator: page-lifetime drafts, requests, timers [A]
|           |-- DiagramRevisionReceiver: application receipts [A]
|           |-- useAgentCanvasBridge: command polling -> page handler [A]
|           `-- Startup: catalog + storage.load() -> reconcile -> workspace.setDrafts()
|
`-- /evals (rendered by App): alternate service consumer; not part of workspace

Sources: src/app/{App.tsx,services.ts}; src/features/mapping/MappingPage.tsx
         src/features/mapping/workspace/{canvasWorkspace,canvasSession}.ts
         domain/mapping/workspace/mappingDocumentController.ts
         src/features/mapping/tldraw/{MappingEditorCanvas.tsx,MappingEditorRuntime.ts}
```

```
[Mapping application: ownership spine]
```

```
ControllerSnapshot: document and presentation are separate
|
|-- MappingGridDocument
|   |-- scene: LineGridScene
|   |   |-- root: GridBox
|   |   |   |-- Containers own nested children
|   |   |   `-- Diagram instances: position + contentId -> contents entry
|   |   `-- contents[contentId]: Diagram (immutable revision reference)
|   |       |-- id: local content key; diagramId: stable service identity
|   |       |-- revisionId: exact diagram revision
|   |       |-- content: DiagramContent
|   |       |   |-- ASCII + hash + parser-versioned structure
|   |       |   `-- Tree structure: node IDs, children and fold ranges
|   |       `-- sourceContext
|   |           |-- Optional binding + contentHash + mappings + evidence
|   |           `-- entityId + sourceRangeIndex -> evidence source range
|   |-- edges / jumps / sections
|   `-- alternatives / diagramPresentations / revisionSelections
|       / revisionReviews / diagramContexts: document-owned choices and context
|-- MappingCanvasState
|   |-- selection.items / controls / viewport / projectionLayout
|   |-- display: projection panes and conversations
|   `-- diagramViews: per-instance folding and revision display
`-- Read-only derivations (not additional stored owners)
    |-- diagramSource(): forSelection() / entries() / search() -> evidence joins
    `-- presentationScene() -> resolveDiagramView() -> visible scene
        `-- projectDiagramContent(): visible rows <-> source lines; ASCII unchanged

Sources: domain/mapping/workspace/{mappingGrid,mappingWorkspace,diagramViewState}.ts
         domain/core/diagrams/{lineGrid,diagram,diagramContent}.ts
```

```
[ControllerSnapshot: document and pre]
```

```
Shared semantic history (not owned by an individual controller)
|
`-- DefaultCanvasHistoryService
    |-- contexts: WeakMap<CanvasEditingContext, CanvasHistory>
    |   `-- CanvasHistory (one archive per openContext handle)
    |       `-- CanvasHistoryRecord
    |           |-- headId / baselineId / past[] / future[]
    |           |-- snapshots[id]: StoredCanvasSnapshot
    |           |   |-- document: composition, WITHOUT scene.contents
    |           |   |-- diagramBindings: content keys -> exact revision IDs
    |           |   `-- view + nodeOrigins + optional transactionId
    |           |-- diagramRevisions[id]: retained DiagramRevision records
    |           `-- canvasViews: named recordings outside undo-restored state
    |-- openContext(): isolate viewers; unreachable handles allow collection
    |-- append(context, document, canvas, correspondence): checkpoint archive
    |-- document(): composition + bindings + revisions -> resolved document
    |-- navigate(): restore archived document/view; reject linked transfers
    |-- forkContext() / adopt(): support copied and headless histories
    |-- prepareTransfer() / prepareTransferNavigation()
    |   `-- Linked cross-canvas transactions -> workspace-level undo/redo
    |-- persistenceChanges(context, cursor): incremental history records
    `-- -> diagramRevisionStore: createStoredDiagram() / reviseStoredDiagram()
        `-- Shared internal revisionRegistry; resolve immutable revisions by ID

Sources: domain/core/diagrams/{canvasHistoryService,canvasHistory,diagramRevisionStore}.ts
```

```
[Shared semantic history (not owned b]
```

```
Persistence: page adapter, shared storage, server record store
|
|-- Page-owned WorkspacePersistence
|   |-- Per-session cursors + known drafts + subscriptions
|   |-- workspace.onPersist(ids) / SourcePaneViewState changes -> sync
|   |-- sync(ids) -> controller.persistenceChanges(cursor)
|   |   `-- History delta + metadata + baseline + personal view -> record batch
|   `-- -> storage.records.batch(): deduplicate unchanged content-addressed items
|-- Shared WorkspaceStorage (injected from App by default)
|   |-- records: RecordStorage (created by load())
|   |   |-- Cache + coalesced pending keys + one in-flight batch
|   |   |-- requestId + expectedRevision: retry identity and concurrency guard
|   |   `-- transport.write(batch) -> WorkspaceStorage worker request
|   |-- Worker + request/response correlation map
|   |   `-- workspaceStorage.worker.ts: encode -> POST /api/mapping/workspace/records
|   |-- load(): restore records/workspace -> page reconciles session seeds
|   |-- flush(): await RecordStorage acknowledgement
|   `-- dispose(): terminate worker; NOT a flush guarantee
`-- Server WorkspaceRecordStore (independent persistence boundary)
    |-- apply(): serialized per storage root
    |   |-- Check retry receipt, then expected workspace revision
    |   |-- Validate record updates; revisions/items are immutable
    |   |-- Checkpoint re-encoding may change; semantic content must not
    |   `-- Publish content-addressed JSON -> atomic manifest replacement
    `-- Manifest: record references + workspace revision + durable retry receipt

Sources: src/features/mapping/workspace/{workspacePersistence,recordStorage}.ts
         src/features/mapping/workspace/{workspaceStorage,workspaceStorage.worker}.ts
         infrastructure/mapping/persistence/workspace/workspaceRecordStore.ts
```

```
[Persistence: page adapter, shared st]
```

```
Agent-assisted editing: asynchronous producers, same mutation boundary
|
|-- Browser page: PromptComposerCoordinator
|   |-- Entries, editable drafts, exact captured requests, polling timers
|   |-- submit() -> client.capture(): expectedVersion + baseRevisionId
|   |   `-- client.start() -> backend; status() / cancel(); retry exact request
|   `-- Lifetime independent of selection, panel visibility and undo
|-- Backend: AgentDiagrammingSessionService
|   `-- DiagramEditService
|       |-- Runs + request-ID deduplication + abort controllers
|       |-- Captured canvas + pinned references + AgentContext -> generator
|       |-- Retained generated revision -> install; retry does not regenerate
|       `-- DiagramEditCanvasPort.apply()/create() -> bridge.dispatch()
|-- Browser page: useAgentCanvasBridge
|   |-- Register ephemeral canvas, poll commands, invoke page handler, reply
|   |-- apply-diagram-revision / apply-diagram-batch -> revision receiver
|   `-- Cleanup: abort polling and unregister canvas instance
`-- Browser page: DiagramRevisionReceiver
    |-- Receipts keyed by documentId + requestId; reject changed payload
    |-- apply()/batch() -> controller.applyUpdate(expectedVersion, operations)
    |   `-- Base revision guard; generated revisions/creations become operations
    |-- Retain receipt immediately after mutation, BEFORE persistence
    `-- Persist callback: WorkspacePersistence.sync(ids) + WorkspaceStorage.flush()
        `-- Acknowledge only after success; failed flush -> PERSISTENCE_PENDING

Sources: src/features/mapping/prompt-composer/{promptComposerCoordinator,diagramEditClient}.ts
         application/mapping/agent/{sessionService,diagramEditService}.ts
         src/features/mapping/agent/{useAgentCanvasBridge,diagramRevisionReceiver}.ts
```

```
[Agent-assisted editing: asynchronous]
```
