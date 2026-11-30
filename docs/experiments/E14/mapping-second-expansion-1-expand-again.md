# Mapping · Phase 2 sample 2 · Recursive expansion · sample 1

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 3 · Second expansion · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/c1ba63a8-74b9-4533-b95b-daa72ec5c78b.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Mapping · P3 sample 1

```
Mapping application - lifetimes and semantic ownership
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
        |   |       |   `-- geometry (bounds, cell, version) / status (dirty, undo)
        |   |       |-- Saved baseline + cached scene/edge keys
        |   |       |   `-- updateBaseline(acknowledged save); sceneDirty = scene only
        |   |       |-- Commit listeners -> workspace.onPersist(ids)
        |   |       `-- MappingDocumentController
        |   |           |-- CanvasEditingContext handle -> shared history service
        |   |           |-- ControllerSnapshot -> [snapshot]
        |   |           |   `-- document: MappingGridDocument / canvas: MappingCanvasState
        |   |           |-- Command facade + publication -> [commands]
        |   |           |   `-- applyUpdate / transact / updateCanvas / undo
        |   |           `-- Optional editor driver (attached reference, not editor ownership)
        |   `-- setDrafts(): create sessions; replacement/removal unsubscribes + disposes
        |
        |-- MappingEditorCanvas (mounted per rendered draft; not session-owned)
        |   |-- tldraw Editor: live geometry, camera, native undo navigation
        |   `-- MappingEditorRuntime (holds editor/controller references)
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
        |-- Storage reference: injected App service; page-owned fallback if absent
        `-- Startup: representations + storage.load() -> reconcile -> setDrafts()
```

```
[Mapping application - lifetimes and ]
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

```
ControllerSnapshot - resolved state held by each controller
|
|-- Checkpoint identity: contextId / canvasRevisionId
|-- Runtime metadata: version / canUndo / canRedo / endpointBounds / cell
|-- document: MappingGridDocument -> [snapshot-document]
|   |-- scene: recursive composition + shared immutable Diagram values
|   |-- edges / jumps / sections
|   `-- alternatives / diagramPresentations / diagramContexts / revision selections and reviews
|
`-- canvas: MappingCanvasState -> [snapshot-canvas]
    |-- selection: ordered membership, independent of pane ownership
    |-- controls: focus and per-selection action surfaces
    |-- viewport / projectionLayout: optional checkpoint settings
    |-- display: separate floating-pane ownership tree
    |   `-- -> document.edges supplies derived arrows, not pane children
    `-- diagramViews: presentation state keyed by grid:<boxId>
        `-- -> presentationScene(document), then resolveDiagramView(scene, views)
```

```
[ControllerSnapshot - resolved state ]
```

```
MappingDocumentController - command and publication internals
|
|-- Held coordination state (beside ControllerSnapshot)
|   |-- context: CanvasEditingContext + reference to historyService -> [archive]
|   |-- pendingNodeIds: correspondence across staged edits
|   |-- listeners / nodeCache / layout measurements / captured viewCamera
|   `-- editorDriver?: settle / undo callbacks -> mounted MappingEditorRuntime
|
|-- Semantic command entry points
|   |-- applyUpdate(expectedVersion, operations); transact delegates here
|   |   |-- -> editorDriver.settle(); clear pending node correspondence
|   |   `-- applyOperations(): reject stale version; clone document + canvas
|   |       |-- Stage edits / layout / connections / variants / contexts
|   |       |-- -> stored revision APIs for exact immutable Diagram values
|   |       `-- Validate scene and selections; -> updateSnapshot(record=true)
|   |-- commitEditorGesture(operations, canvas)
|   |   `-- Same staging path, or record canvas-only gesture as one checkpoint
|   |-- commitDocument / commitProjectionLayout / select
|   |   `-- -> settle attached editor; publish recorded semantic state
|   `-- updateCanvas(value, record=false)
|       `-- Default: transient, no append or version increment; record=true is supported
|
|-- updateSnapshot(next, record, increment=true)
|   |-- Sync selection presentation; prune deleted instance membership
|   |-- Recorded document changes: reconcile edges/jumps; validate connections
|   |-- Normalize diagramViews; resolve floating/conversation geometry
|   |-- If record: -> historyService.append(context, document, canvas, node IDs)
|   |-- Resolve stored revision values; replace snapshot / invalidate changed bounds
|   `-- -> listeners synchronously (session stores and mounted editor runtime)
|       `-- Session detects changed canvasRevisionId -> workspace.onPersist(ids)
|
|-- Navigation (restores archived state, does not append an edit)
|   |-- undo(redo): -> attached editor driver; otherwise historyService.navigate()
|   `-- restoreEditorCheckpoint(id): navigate history to native checkpoint
|       `-- -> updateSnapshot(record=false); linked transfers require workspace undo
|
`-- History access through the context handle (archive is NOT controller-owned)
    |-- persistenceChanges(cursor) -> historyService.persistenceChanges()
    |-- forkHistory / prepareTransfer / prepareTransferNavigation
    `-- Named views / generation / exportHistory -> shared history service
```

```
[MappingDocumentController - command ]
```

```
MappingGridDocument - document branch of ControllerSnapshot
|
|-- scene: LineGridScene
|   |-- root: GridBox (recursive composition)
|   |   |-- Common: id / position / minimumSize / collapsed / collapsedContentId
|   |   |-- Container variant
|   |   |   |-- children[]: GridBox (contained instances or containers)
|   |   |   `-- layout: collisionPolicy = push-right / gap
|   |   `-- Diagram-instance variant: contentId -> scene.contents
|   |       `-- collapsedContentId, when used, also resolves through scene.contents
|   `-- contents[contentId]: shared immutable Diagram values, not instance-owned copies
|       |-- id: local content key / diagramId: stable service identity
|       |-- revisionId: exact stored revision / revision: sequence
|       |-- content: DiagramContent (immutable)
|       |   |-- revisionId: content identity / ascii / asciiSha256
|       |   `-- structure: discriminated union
|       |       |-- Diagram: parserVersion optional; absence pins legacy derivation
|       |       `-- Tree: parserVersion / rootIds / nodes[id]
|       |           |-- id / label / anchor line and columns / optional multiline spans
|       |           `-- parentId / childIds / foldRanges
|       |-- sourceContext
|       |   |-- Optional binding: sourceId / repositoryIdentity / corpus / domainProfileId
|       |   |-- contentHash / mappings[] / evidence[id].sourceRanges[]
|       |   `-- -> diagramSource() joins mappings to evidence and source ranges
|       `-- Optional highlights / diagram-local jumps
|
|-- edges: DiagramConnection[] -> derived canvas arrows, not DisplayState nodes
|-- jumps: optional CanvasJump[] / sections: per-content section lists
|-- alternatives: optional DiagramAlternatives (schemaVersion = 1)
|   |-- items[id]: DiagramAlternative
|   |   |-- diagramId / presentationId / name / optional parentAlternativeId and reviewId
|   |   `-- parts[]: target scope / source revision and scope / baseRevisionId
|   |-- selected[presentationId]: alternative IDs
|   `-- panels[id]: DiagramSidePanel (not FloatingPane)
|       |-- attachment: diagramPresentationId / nodeRef
|       `-- alternativeId / partIndex / flow-or-overlay / regular-or-diff / side
|-- diagramPresentations: optional settings by content key
|-- diagramContexts: optional DiagramAgentContext records
|   |-- diagramId / compiledFromRevisionId / sourceFingerprint
|   `-- Stored backingRecordId + contentHash OR inline AgentContext snapshot
|-- revisionSelections: optional presentation choices
|   `-- contentId / ownerNodeId / contextRevisionId / revisionId / optional base and source owner
`-- revisionReviews: optional review records
    `-- Base/head revision IDs / revisionIds / decisions / optional applied-review checkpoint
```

```
[MappingGridDocument - document branc]
```

```
MappingCanvasState - canvas branch of ControllerSnapshot
|
|-- selection: SelectionState
|   `-- items[]: ordered SelectionItem membership, NOT pane ownership
|       |-- id / displayNodeId; absent region means whole diagram instance
|       `-- Optional captured region
|           |-- sourceContentId / sourceRevisionId / sourceAscii
|           |   `-- Capture uses Diagram.content.revisionId, not Diagram.revisionId
|           |-- rect: presentation envelope, not inferred membership after capture
|           `-- contentNodeIds: canonical membership / selectedIds: mapped annotations
|-- controls: MappingControls (separate from display tree)
|   |-- activeBoxId / selectionFocusId / activeThreadId
|   `-- surfaces[key]: SelectionSurfaceState
|       |-- actionsOpen / presentation / projectionChoice
|       |-- promptOperation / promptOpen / promptText / promptPhase
|       `-- askOpen / askText / askVerbosity / statusMessage
|-- viewport: optional CanvasTransform / projectionLayout: optional layout settings
|-- display: DisplayState
|   |-- rootIds: root pane IDs
|   `-- nodes[id]: FloatingPane
|       |-- Shared DisplayNodeBase
|       |   |-- childIds: nested pane ownership
|       |   |-- position / bounds / coordinateSpace: canvas or viewport
|       |   |-- expansion / optional expandedGeometry
|       |   `-- geometryPolicy: automatic-or-manual placement / content-or-fixed sizing
|       `-- Pane variant
|           |-- SelectionRegion: captured context, NOT selection membership
|           |   `-- sourceBoxId / content identity / ASCII / rect / node IDs / displayMode
|           |-- ProjectedPane
|           |   |-- title / projectionId / source and target revision IDs / activeChildId
|           |   `-- content: discriminated union
|           |       |-- call-tree: result / coverage
|           |       |-- compaction: files[]
|           |       |-- source-code: files / current file / range / saved scroll
|           |       `-- code-panel: selectionId / panel / saved scroll
|           |-- ConversationPane: thread / presentation / canvasAnchor / draft
|           `-- DetailPane: title / ASCII / optional sectionId
`-- diagramViews[grid:<boxId>]: optional per-instance DiagramViewState
    |-- contentRevisionId / collapsedContentNodeIds / optional collapsedNodeRefs
    |-- Optional display: regular or diff / baseRevisionId
    `-- -> presentationScene(document) then resolveDiagramView(scene, views)
        |-- Uses document revision choices and alternative panels for reserved bounds
        `-- Visible rows map to raw source lines; immutable source ASCII stays unchanged
```

```
[MappingCanvasState - canvas branch o]
```
