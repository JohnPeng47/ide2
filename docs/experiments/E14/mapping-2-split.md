# Mapping · core → canvas seed · Vertical restructure · sample 2

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 1 · Core diagram → canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/17c2b655-84ad-473d-9fa1-f4f3bed299ab.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v1).

## Restructure core component into canvas v1 · sample 1

```
App - revisioned mapping workspace
|
|-- Shared MappingServices (created once; supplied through context)
|   |-- canvasHistory -> isolated archives behind shared service
|   |-- workspaceStorage -> browser record storage and worker
|   `-- diagramGenerator / codeRepo -> generation and repository access
|
|-- MappingPocPage / MappingServicesContext.Provider
|   `-- MappingWorkspacePage
|       |-- Startup: load project representations + storage.load()
|       |   `-- Restore/reconcile drafts -> workspace.setDrafts()
|       |-- CanvasWorkspace
|       |   |-- drafts[documentId]: CanvasDraft
|       |   |   |-- DraftMetadata: name, repository, saved baseline, viewport
|       |   |   `-- CanvasSession
|       |   |       |-- CanvasCursorCopy
|       |   |       |-- Read-only observable stores
|       |   |       |   `-- document / presentation / selection / controls / geometry / status
|       |   |       |-- Saved baseline -> isDirty / sceneDirty; save acknowledgement updates it
|       |   |       |-- MappingDocumentController: semantic command boundary
|       |   |       |   |-- ControllerSnapshot: document + canvas + version/checkpoint
|       |   |       |   |-- Context handle -> shared canvasHistory.openContext()
|       |   |       |   |-- applyUpdate(expectedVersion, operations) / transact()
|       |   |       |   |   |-- -> attached driver settles pending native gesture
|       |   |       |   |   `-- Check version; stage operations on cloned document/canvas
|       |   |       |   |-- updateSnapshot(next, record)
|       |   |       |   |   |-- Reconcile edges/jumps; normalize views/selection; resolve geometry
|       |   |       |   |   |-- If recorded -> canvasHistory.append(context, document, canvas)
|       |   |       |   |   `-- Publish synchronously -> session stores
|       |   |       |   |-- updateCanvas(record=false): transient state, no checkpoint
|       |   |       |   |-- undo(): attached editor, otherwise history.navigate()
|       |   |       |   `-- persistenceChanges(cursor) -> history delta
|       |   |       `-- onCommit(): checkpoint ID changed
|       |   |           `-- -> workspace.onPersist([documentId]) -> persistence adapter
|       |   |-- controllers Map: references to session-owned controllers
|       |   `-- Replace/remove draft: unsubscribe and session.dispose()
|       |-- WorkspacePersistence -> observes workspace and personal view state
|       |-- SourcePaneViewState: personal display/camera state
|       |-- PromptComposerCoordinator / DiagramRevisionReceiver / agent bridge
|       `-- MappingEditorCanvas (mounted per rendered draft; receives session)
|           |-- Tldraw Editor: live shapes, geometry, camera and native undo
|           |-- CanvasRuntime: session-facing interaction helpers
|           `-- MappingEditorRuntime: holds editor/controller references
|               |-- Attach one driver -> controller; subscribe to snapshots
|               |-- publish(): projectMappingShapes -> shapes/selection/checkpoint metadata
|               |-- settle(): native changes -> controller.commitEditorGesture()
|               |-- Native checkpoint navigation -> controller.restoreEditorCheckpoint()
|               `-- dispose(): settle outstanding gesture; remove listeners and driver
|
`-- /evals: separate consumer of the shared services
```

```
[App - revisioned mapping workspace]
```

```
ControllerSnapshot - semantic document and personal canvas state
|
|-- document: MappingGridDocument
|   |-- scene: LineGridScene
|   |   |-- root: GridBox
|   |   |   |-- Containers own child boxes
|   |   |   `-- Positioned diagram instances reference contentId
|   |   `-- contents[contentId]: Diagram (shared by instance references)
|   |       |-- diagramId / revisionId: identity / exact version
|   |       |-- content: DiagramContent
|   |       |   `-- Validated ASCII, hash, parser version, structure/node IDs
|   |       `-- sourceContext
|   |           |-- binding + contentHash + mappings + evidence
|   |           `-- mapping.entityId + sourceRangeIndex -> evidence source range
|   |-- edges / jumps / sections: connections, navigation and section metadata
|   `-- alternatives / diagramPresentations / revisionSelections / revisionReviews
|       `-- diagramContexts also belong to the document, not the editor
|
|-- canvas: MappingCanvasState
|   |-- selection.items / controls: membership and interaction surfaces
|   |-- display: DisplayState containing projection panes and conversations
|   |-- diagramViews: per-instance folding and revision-scoped presentation
|   `-- viewport / projectionLayout
|
`-- Derived reads (not additional owned document state)
    |-- diagramSource(diagram).forSelection() / entries() / search()
    |   `-- Read-only joins -> repository evidence for diagram regions
    `-- presentationScene(document) -> resolveDiagramView(scene, diagramViews)
        `-- projectDiagramContent(): visible rows <-> stored source lines
            `-- Folding does not rewrite stored ASCII
```

```
[ControllerSnapshot - semantic docume]
```

```
Semantic archive and durable records (distinct owners)
|
|-- DefaultCanvasHistoryService (App service)
|   `-- contexts: WeakMap<CanvasEditingContext, CanvasHistory>
|       `-- CanvasHistory (isolated per open context)
|           |-- CanvasHistoryRecord
|           |   |-- headId / baselineId / past[] / future[]
|           |   |-- snapshots[id]: StoredCanvasSnapshot
|           |   |   |-- document: CanvasDocument, composition without contents
|           |   |   |-- diagramBindings: content IDs -> exact revision IDs
|           |   |   `-- view + nodeOrigins + optional transactionId
|           |   |-- diagramRevisions: retained exact versions
|           |   `-- canvasViews: named recordings outside undo-restored state
|           |-- document(): composition + bindings + revisions -> resolved document
|           |-- append / navigate / forkContext / adopt (service entry points)
|           `-- Cross-canvas transfers: linked boundaries require workspace undo
|
|-- Diagram revision registry (module-level, not controller-owned)
|   `-- createStoredDiagram / reviseStoredDiagram -> retain; resolve revisions by ID
|
|-- WorkspacePersistence (page-owned adapter)
|   |-- Subscriptions: workspace.onPersist(ids) + SourcePaneViewState
|   |-- Per-session cursors -> controller.persistenceChanges(cursor)
|   `-- Delta + metadata + baseline + personal view -> RecordStorage.batch()
|       `-- Share content-addressed items; do not resend unchanged history
|
|-- WorkspaceStorage (App service)
|   |-- RecordStorage: cache, pending-key map, one in-flight batch
|   |   `-- requestId + expectedRevision: stable retry identity and concurrency check
|   |-- Worker: encode batch -> POST /api/mapping/workspace/records
|   `-- flush(): await acknowledgement; dispose() alone does not guarantee a flush
|
`-- WorkspaceRecordStore (server-side persistence)
    |-- apply(): serialize writes; verify retry receipt and expected revision
    |-- Validate records; revisions/items and checkpoint semantics are immutable
    |   `-- Checkpoint encoding and transfer links may change under validation
    `-- Write content-addressed JSON -> atomically replace manifest
        `-- Manifest publishes references, workspace revision and retry receipt
```

```
[Semantic archive and durable records]
```

```
Agent-assisted editing - external producer, same mutation boundary
|
|-- Page-owned PromptComposerCoordinator
|   |-- Entries, drafts, captured requests and polling timers
|   |-- submit() -> client.capture(): pinned canvas version + base revision
|   |-- client.start() / status() / cancel(); retry retains the exact request
|   `-- Lifetime independent of selection, panel visibility and undo
|
|-- DiagramEditService (application service, not owned by the composer)
|   |-- Runs + request-ID deduplication
|   |-- Captured canvas + pinned references + AgentContext -> diagram generation
|   `-- DiagramEditCanvasPort: command transport to the live canvas
|       |-- apply(): edits use captured version + baseRevisionId
|       `-- create(): read latest version for placement; retry version conflicts
|
`-- Page-owned live command endpoint
    |-- useAgentCanvasBridge
    |   |-- Register ephemeral canvas; poll commands -> page handler -> replies
    |   `-- Cleanup aborts polling and unregisters the canvas instance
    `-- DiagramRevisionReceiver
        |-- apply()/batch() -> controller.applyUpdate(expectedVersion, operations)
        |   `-- Revision edits also check expected base revision
        |-- Retain receipt before persistence: retry must not edit twice
        `-- Page callback: persistence.sync([id]) + storage.flush()
            |-- Acknowledge only after persistence completes
            `-- Failed flush -> PERSISTENCE_PENDING; retry same request
```

```
[Agent-assisted editing - external pr]
```
