# Mapping · Phase 1 canvas · Recursive expansion · sample 1

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 2 · Expand canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/dec52c07-c782-4ff6-ba8f-90bf53083bfb.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Restructure core component into canvas v2 · sample 1

```
Mapping application - lifetime and ownership spine
|
|-- App services (createMappingServices; shared through context)
|   |-- canvasHistory: DefaultCanvasHistoryService -> [archive]
|   |-- workspaceStorage: WorkspaceStorage -> [archive]
|   `-- diagramGenerator / codeRepo (HTTP service adapters)
|
`-- MappingPocPage / MappingServicesContext.Provider
    `-- MappingWorkspacePage (page lifetime; /evals is a separate consumer)
        |-- CanvasWorkspace
        |   |-- controllers: Map<documentId, controller> (references, not extra owners)
        |   |-- drafts[documentId]: CanvasDraft
        |   |   |-- DraftMetadata: name, repository, saved baseline, viewport
        |   |   `-- CanvasSession (one per document)
        |   |       |-- CanvasCursorCopy
        |   |       |-- Read-only observable stores
        |   |       |   |-- document / presentation / selection / controls
        |   |       |   `-- geometry (bounds, cell, version) / status (dirty, undo/redo)
        |   |       |-- Saved baseline + cached scene/edge keys
        |   |       |   `-- updateBaseline(save acknowledgement); sceneDirty = scene only
        |   |       |-- MappingDocumentController
        |   |       |   |-- ControllerSnapshot: document + canvas -> [state]
        |   |       |   `-- Context handle, command facade, driver reference -> [commands]
        |   |       `-- Controller subscription: synchronous store publication
        |   |           `-- Changed checkpoint -> onCommit -> workspace.onPersist(ids)
        |   `-- setDrafts(): create sessions; replacement/removal unsubscribes + disposes
        |
        |-- MappingEditorCanvas (mounted per rendered draft; not session-owned)
        |   |-- tldraw Editor: live geometry, camera, native undo navigation
        |   `-- MappingEditorRuntime (editor/controller references)
        |       |-- publish(): snapshot -> mapping-box shapes + checkpoint metadata
        |       |-- settle(): completed gesture -> controller.commitEditorGesture()
        |       |-- Native checkpoint change -> controller.restoreEditorCheckpoint()
        |       `-- dispose(): settle, remove listeners, detach editor driver
        |           (pointer/camera frames do not commit semantic document state)
        |
        |-- SourcePaneViewState: personal camera/pane state -> persistence
        |-- WorkspacePersistence adapter -> [archive]
        |-- PromptComposerCoordinator -> [agents]
        |-- useAgentCanvasBridge + DiagramRevisionReceiver -> [agents]
        |-- Storage reference: injected App service, or page-owned fallback
        `-- Startup: representations + storage.load() -> reconcile -> setDrafts()
```

```
[Mapping application - lifetime and o]
```

```
MappingDocumentController - held state and command boundary
|
|-- context: CanvasEditingContext handle
|   `-- -> shared CanvasHistoryService (owns the archive, not this controller)
|-- snapshot: ControllerSnapshot -> [state]
|-- pendingNodeIds / nodeCache / listeners / layout / viewCamera
|-- editorDriver?: attached reference (mounted runtime owns its lifetime)
|   `-- attachEditorDriver(): at most one; detach callback clears reference
|
`-- Command facade
    |-- applyUpdate(expectedVersion, operations); transact delegates here
    |   |-- -> editorDriver.settle() before checking version
    |   |-- Clear pending node correspondence; stage applyOperations()
    |   |   |-- Reject stale version; clone document + canvas
    |   |   |-- Apply edits, revisions, layout, edges, alternatives and reviews
    |   |   `-- -> stored revision APIs for exact immutable diagram revisions
    |   `-- -> updateSnapshot(record=true); return version + derived nodes
    |-- commitEditorGesture(operations, canvas)
    |   `-- Stage native moves and pane geometry as one semantic checkpoint
    |-- updateSnapshot(next, record, increment)
    |   |-- Reconcile links on recorded scene edits; validate changed document links
    |   |-- Normalize views/selection; resolve floating geometry
    |   |-- If recording -> history.append(context, document, canvas, node IDs)
    |   |-- Resolve contents to registered revisions; replace current snapshot
    |   `-- Notify subscribers -> session stores and mounted editor runtime
    |-- updateCanvas(value, record=false)
    |   |-- Default: transient publication; no history append or version increment
    |   `-- record=true: settle driver and record (select() uses this path)
    |-- commitDocument / commitProjectionLayout
    |   `-- Settle driver, validate projection, record via updateSnapshot
    |-- undo(redo=false)
    |   |-- Mounted: -> editorDriver.undo(redo)
    |   `-- Headless: -> history.navigate(); restore without appending
    |-- restoreEditorCheckpoint(checkpointId)
    |   `-- Navigate archive to native checkpoint; publish without appending
    |-- persistenceChanges(cursor)
    |   `-- -> history.persistenceChanges(context, cursor) -> adapter [archive]
    `-- Transfer / fork / canvasView commands
        `-- -> shared history service; linked transfers require workspace undo
```

```
[MappingDocumentController - held sta]
```

```
ControllerSnapshot - resolved document and presentation state
|
|-- contextId / canvasRevisionId / version / canUndo / canRedo
|-- endpointBounds? / cell? (geometry measurements)
|-- document: MappingGridDocument
|   |-- scene: LineGridScene
|   |   |-- root: GridBox (recursive composition)
|   |   |   |-- id / position / minimumSize / collapsed / collapsedContentId
|   |   |   |-- Container: children: GridBox[] + collision layout
|   |   |   `-- Diagram instance: contentId -> scene.contents[contentId]
|   |   `-- contents[contentId]: immutable Diagram
|   |       |-- id: local key; diagramId: stable identity; revisionId: stored version
|   |       |-- content: DiagramContent
|   |       |   |-- revisionId / ascii / asciiSha256
|   |       |   `-- structure: diagram parser marker OR parsed tree
|   |       |       `-- Tree: rootIds / nodes (spans, parent/children, fold ranges)
|   |       |-- sourceContext
|   |       |   |-- binding? / contentHash / mappings / evidence
|   |       |   `-- -> diagramSource(): join mapped regions to evidence ranges
|   |       `-- highlights? / jumps? (diagram-local annotations)
|   |-- edges / jumps / sections (canvas-level composition)
|   |-- alternatives / diagramPresentations / diagramContexts
|   `-- revisionSelections / revisionReviews
|
`-- canvas: MappingCanvasState
    |-- selection: SelectionState
    |   `-- items[]: ordered membership, separate from focus/panes
    |       |-- id / displayNodeId (whole instance when region is absent)
    |       `-- region?: captured ASCII, revision, rectangle, canonical node IDs
    |-- controls / viewport? / projectionLayout?
    |-- display: DisplayState
    |   |-- rootIds (top-level pane references)
    |   `-- nodes[id]: FloatingPane (childIds encode hierarchy)
    |       |-- Geometry, coordinate space, expansion, placement/sizing policy
    |       |-- Selection: captured panel context, not selection membership
    |       |-- Projection: call-tree / compaction / source-code / code-panel content
    |       |-- Conversation: thread / draft / presentation / canvas anchor
    |       `-- Detail: title / ASCII / section
    `-- diagramViews[instance]: DiagramViewState
        |-- Regular/diff choice, base/content revision, collapsed nodes/references
        `-- -> presentationScene(document) -> resolveDiagramView(scene, views)
            `-- Derived bounds/visible rows map to raw lines; stored ASCII unchanged
```

```
[ControllerSnapshot - resolved docume]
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
