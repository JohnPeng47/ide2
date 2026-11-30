# Mapping · Mapping · Astra/high · sample 2

[E12 · Try the discovery prompt across repositories](../E12.md) · [Experiment overview](../README.md)

Phase 2 · Repository discovery · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/641693cf-fc8b-43c8-ab5d-bc9b08dd22c7.json) · Cell `0b3af2dd-ba89-4032-936a-40070a3e167e:1:alternative`

Pinned prompt **Core discovery · checkout directory** (v4).

## Mapping core · Astra 1

```
Revisioned mapping canvas workspace -- diagrams, source context and edits share one checkpoint model
|
|-- [M/O] CanvasWorkspace -> CanvasSession: live document ownership
|   |-- App -> MappingPocPage -> MappingWorkspacePage
|   |   `-- Default application entry; injects canvasHistory, diagramGenerator, codeRepo and workspaceStorage
|   |       `-- Sources: src/app/App.tsx; src/app/services.ts; src/features/mapping/MappingPage.tsx
|   |-- CanvasWorkspace.drafts[documentId] = metadata + CanvasSession
|   |   |-- controllers: Map<documentId, MappingDocumentController> exposes command targets
|   |   |-- setDrafts() creates sessions; replacement/removal unsubscribes and disposes old sessions
|   |   `-- onCommit -> onPersist(documentIds); dirtyScenes tracks unsaved scene changes
|   |       `-- Source: src/features/mapping/workspace/canvasWorkspace.ts
|   `-- CanvasSession exposes readable Zustand stores, not their setters
|       |-- document / presentation / selection / controls / geometry / status
|       |-- MappingDocumentController subscriptions publish completed semantic changes
|       |-- savedScene + savedEdges + savedName -> isDirty; updateBaseline() acknowledges captured saves
|       `-- dispose() clears cursor-copy state and subscriptions
|           `-- Source: src/features/mapping/workspace/canvasSession.ts
|
|-- [M/O] CanvasHistoryService: canonical content and checkpoint ownership
|   |-- DefaultCanvasHistoryService.contexts: WeakMap<CanvasEditingContext, CanvasHistory>
|   |   |-- openContext / append / navigate / resolve / persistenceChanges / forkContext / adopt
|   |   `-- Runtime handles isolate viewers; controllers coordinate edits without owning storage internals
|   |       `-- Source: domain/core/diagrams/canvasHistoryService.ts
|   |-- CanvasHistoryRecord
|   |   |-- headId / baselineId / past[] / future[] -> checkpoint navigation
|   |   |-- snapshots[checkpointId]: StoredCanvasSnapshot
|   |   |   |-- document: CanvasDocument -> scene composition, connections, presentation and review state
|   |   |   |-- diagramBindings[contentId] -> exact DiagramRevision ID
|   |   |   `-- view + nodeOrigins + optional transactionId -> restoration and identity continuity
|   |   |-- diagramRevisions[revisionId] -> retained content revisions
|   |   `-- canvasViews -> named recordings and generated candidates, outside ordinary undo restoration
|   |       `-- Source: domain/core/diagrams/canvasHistory.ts
|   |-- [D] checkpoint composition + revision bindings -> resolved MappingGridDocument
|   |   |-- scene.root: nested GridBox instances; scene.contents: resolved diagrams
|   |   `-- edges / diagramPresentations / alternatives / revisionSelections / revisionReviews
|   |       `-- Sources: domain/mapping/workspace/mappingGrid.ts; domain/core/diagrams/projectDiagramCanvas.ts
|   `-- Diagram separates reusable content from canvas placement
|       |-- diagramId / revisionId / id -> stable identity, revision identity and local content key
|       |-- content -> ASCII plus parsed structure
|       |-- sourceContext -> binding, contentHash, mappings and evidence
|       `-- createStoredDiagram / reviseStoredDiagram / getDiagramRevision retain and resolve revisions
|           `-- Sources: domain/core/diagrams/diagram.ts; domain/core/diagrams/diagramRevisionStore.ts
|
|-- [C] MappingDocumentController: one semantic mutation boundary
|   |-- applyUpdate(expectedVersion, DiagramOperation[]) / transact(...)
|   |   |-- Settle pending editor gesture, then reject stale expectedVersion
|   |   |-- Stage operations on cloned document/canvas state
|   |   |-- diagram-create / patchDiagram / diagram-revision-apply / variant-store
|   |   |-- move / collapse / duplicate-instance / delete-diagrams / edge-create
|   |   `-- updateSnapshot -> reconcile connections, normalize views, validate, append history, notify
|   |-- select / updateCanvas / commitDocument / commitProjectionLayout
|   |   `-- Recorded changes advance checkpoints; transient updates need not advance history
|   |-- undo / reset / canvasView / prepareTransfer
|   |   `-- Transfer-linked navigation requires workspace coordination across canvases
|   |-- Source: domain/mapping/workspace/mappingDocumentController.ts
|   `-- [O/C] MappingEditorCanvas -> MappingEditorRuntime bridges tldraw to semantic state
|       |-- tldraw Editor owns live geometry, camera and native undo navigation
|       |-- projectMappingShapes(controller snapshot) -> native shapes and selection
|       |-- settle() -> commitEditorGesture(moves, canvas): one gesture, one semantic checkpoint
|       |-- document.meta.mappingCheckpoint -> restoreEditorCheckpoint() during native undo/redo
|       |-- Pointer/camera frames do not publish application document state
|       `-- dispose() settles outstanding work and detaches editor/controller listeners
|           `-- Sources: src/features/mapping/tldraw/MappingEditorCanvas.tsx; MappingEditorRuntime.ts
|
|-- [D/M] Selection and source exploration derive from the same diagrams
|   |-- MappingCanvasState separates interaction concerns
|   |   |-- selection: SelectionState.items[] owns ordered membership
|   |   |-- controls owns focus, active thread and action-surface state
|   |   `-- display: DisplayState owns floating panes; diagramViews owns view-specific choices
|   |       `-- Source: domain/mapping/workspace/mappingWorkspace.ts
|   |-- regionSelectionItem(diagram, boxId, rect)
|   |   |-- Captures source ASCII/revision and explicit contentNodeIds once
|   |   `-- selectionContentNodes() rejects stale content instead of reinterpreting the rectangle
|   |       `-- Source: domain/mapping/selection/selectionState.ts
|   |-- diagramSource(diagram).entries() / forSelection(rect)
|   |   `-- DiagramElementMapping.entityId + sourceRangeIndex -> evidence entry + repository range
|   |       `-- Sources: domain/core/diagrams/diagram.ts; domain/mapping/workspace/mappingDocument.ts
|   `-- DisplayState.rootIds + nodes[id].childIds -> pane ownership tree
|       |-- SelectionRegion / ProjectedPane / ConversationPane / DetailPane
|       |-- removeDisplayNode() removes descendants; document.edges remains the sole edge store
|       |-- SourceCodePane -> codeRepo.readFile() / definitions() for source navigation
|       `-- SourcePaneViewState retains live scrolling/camera separately from semantic edits
|           `-- Sources: domain/mapping/workspace/displayModel.ts; src/features/mapping/source-pane/SourceCodePane.tsx
|
|-- [C/O] AI and agent operations return through the existing canvas controller
|   |-- PromptComposerCoordinator owns drafts, fixed targets, exact requests and polling timers
|   |   |-- client.capture() -> sessionId + expectedVersion + baseRevisionId
|   |   `-- submit() pins references and requestId; backend owns revision installation
|   |       `-- Sources: src/features/mapping/prompt-composer/promptComposerCoordinator.ts; diagramEditClient.ts
|   |-- DiagramEditService owns generation runs and request deduplication
|   |   |-- [D] captured canvas + pinned target/reference revisions + prompt template + AgentContext
|   |   |   `-- DiagramGenerator -> generated revision, variants or new diagrams
|   |   |-- Canvas version and base revision checks reject stale generation targets
|   |   `-- applying -> completed, conflict, failed or awaiting-acknowledgement
|   |       `-- Retry after uncertain application reuses the run rather than rerunning generation
|   |           `-- Source: application/mapping/agent/diagramEditService.ts
|   |-- CanvasSessionBridge.dispatch() -> queued CanvasCommand -> useAgentCanvasBridge polling
|   |   |-- MappingPage handler resolves documentId -> workspace.controllers -> command execution
|   |   |-- reply() resolves pending backend requests; timeout leaves mutation outcome uncertain
|   |   `-- Browser cleanup aborts polling and unregisters its ephemeral canvas instance
|   |       `-- Sources: infrastructure/mapping/agent/canvasSessionBridge.ts; src/features/mapping/agent/useAgentCanvasBridge.ts
|   `-- DiagramRevisionReceiver.apply() / batch()
|       |-- Build DiagramOperation[] -> controller.applyUpdate(expectedVersion, operations)
|       |-- Retain requestId + payload signature + result before persistence flush
|       `-- Failed flush -> PERSISTENCE_PENDING; identical retry flushes without applying twice
|           `-- Source: src/features/mapping/agent/diagramRevisionReceiver.ts
|
`-- [O/C] Workspace persistence and explicit publication are separate save boundaries
    |-- WorkspacePersistence subscribes to CanvasWorkspace.onPersist and SourcePaneViewState
    |   |-- Per-session cursor -> controller.persistenceChanges(cursor), not whole-workspace snapshots
    |   |-- metadata / baseline / history / revisions / checkpoints / view records / workspace index
    |   `-- Removed documents delete their record prefix; dispose() detaches subscriptions
    |       `-- Source: src/features/mapping/workspace/workspacePersistence.ts
    |-- RecordStorage -> WorkspaceStorage worker -> /api/mapping/workspace/records
    |   |-- Coalesce changes by key; retain one in-flight batch with requestId + expectedRevision
    |   |-- flush() waits for acknowledgement; ambiguous failures retry the same batch
    |   `-- WorkspaceStorage.dispose() terminates its worker and rejects pending requests
    |       `-- Sources: src/features/mapping/workspace/recordStorage.ts; workspaceStorage.ts
    |-- WorkspaceRecordStore.apply(projectId, batch)
    |   |-- Serialize writes; check receipt and expectedRevision; validate record relationships
    |   |-- Reject changed immutable revisions/items and changed checkpoint semantics
    |   `-- Write content-addressed blobs -> atomically replace manifest containing references and receipt
    |       `-- Source: infrastructure/mapping/persistence/workspace/workspaceRecordStore.ts
    `-- MappingPage.save(): publish a captured canvas checkpoint to the project catalog
        |-- persistence.sync(documentId) -> storage.flush() -> verify captured version
        |-- publishMappingCheckpoint(checkpointId, expectedVersion, expectedRevisionId)
        `-- Update representation ID and saved baseline only from the acknowledged capture
            `-- Editing-history autosave does not by itself clear unpublished diagram changes
                `-- Source: src/features/mapping/MappingPage.tsx
```

```
[Revisioned mapping canvas workspace ]
```
