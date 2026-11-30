# Mapping · P2 sample 2 · Recursive expansion · sample 3

[E16 · Name the subsystems before expanding them](../E16.md) · [Experiment overview](../README.md)

P3 · Second expansion · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/663c2bac-f684-4d26-a87d-62af81a0352b.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Mapping · P3 sample 3

```
Mapping: browser workspace ownership
|
`-- App (src/app/App.tsx)
    |-- Client services (src/app/services.ts)
    |   |-- DefaultCanvasHistoryService -> shared across workspace sessions
    |   `-- WorkspaceStorage
    |       |-- RecordStorage: buffered record state / batches
    |       `-- Storage worker -> /api/mapping/workspace/records
    |-- MappingPocPage: service context provider
    |   `-- MappingWorkspacePage (src/features/mapping/MappingPage.tsx)
    |       |-- CanvasWorkspace: owns draft registry and session lifetimes
    |       |   |-- CanvasDraft per document -> owns CanvasSession (see sessions)
    |       |   `-- onPersist -> WorkspacePersistence; controllers -> page commands
    |       |-- Transfer coordination
    |       |   |-- Pending selection, busy guard and transaction records
    |       |   `-- Copy/move and linked undo/redo -> BOTH document controllers
    |       |-- Mounted document surfaces (see surfaces)
    |       |   |-- MappingEditorCanvas -> borrows draft.session, never owns it
    |       |   `-- SourceWindowPanel -> same session; sibling of editor canvas
    |       |-- Explorer, submenu, FloatingPane / WindowPanel tool surfaces
    |       |   |-- ProjectionLayoutPanel -> commitProjectionLayout(expectedVersion)
    |       |   `-- Change previews / DiffTree / saved views / generated canvases
    |       |-- DiagramSearchService + symbol search -> focusBox / navigation
    |       |-- PromptComposerCoordinator
    |       |   |-- Drafts, references, exact retries and polling timers
    |       |   `-- DiagramEditClient -> agent service; revision receivers -> controller
    |       |-- useAgentCanvasBridge: register / poll / execute / reply / unregister
    |       |   `-- Received commands -> workspace controllers; publish selection
    |       |-- AgentChatPanel -> agent chat and isolated generation
    |       |-- SourcePaneViewState: pane scroll state and captured cameras
    |       |-- WorkspacePersistence
    |       |   |-- Per-session cursors, known drafts and subscriptions
    |       |   |-- onPersist + view changes -> history deltas / metadata / view records
    |       |   `-- Deduplicated batches + active ID + transfers -> RecordStorage
    |       `-- Save / reload / publish coordination -> MappingDiagramService
    `-- EvalsPage: alternative /evals surface -> evaluation services
```

```
[Mapping: browser workspace ownership]
```

```
CanvasWorkspace: registry and session lifetimes
src/features/mapping/workspace/{canvasWorkspace,canvasSession}.ts
|
|-- Draft store: Record<documentId, CanvasDraft>
|   `-- CanvasDraft
|       |-- Metadata: name, revision, repository, viewport, visibility, busy
|       |-- Saved baseline: savedName / savedScene / savedEdges
|       `-- CanvasSession (one per draft; survives surface unmount)
|           |-- Saved baseline + cached scene/edge hashes
|           |   `-- updateBaseline(captured save) -> dirty status
|           |-- Read-only store facades over private Zustand stores
|           |   |-- document: MappingGridDocument
|           |   |-- presentation: display + diagramViews
|           |   |-- selection and controls
|           |   |-- geometry: endpointBounds / cell / version
|           |   `-- status: sceneDirty / isDirty / canUndo / canRedo
|           |-- cursorCopy: CanvasCursorCopy pending pasted content
|           |-- MappingDocumentController (semantics in domain diagram)
|           |   |-- Snapshot + editing-context handle + optional editor driver
|           |   |-- Commands -> validate / reconcile / shared history service
|           |   `-- subscribe() -> session publishes changed store slices
|           |-- Commit listeners
|           |   `-- Changed canvasRevisionId -> onCommit -> workspace.onPersist
|           `-- dispose(): clear cursor copy, unsubscribe, clear listeners
|-- Controller index: document ID -> session.controller (borrowed reference)
|-- Subscription registry: per-session commit / status / document listeners
|   |-- Commits -> changes version + persistence listeners
|   |-- Status -> dirty-scene index
|   `-- Document changes -> refresh draft entry for explorer/search
|-- Read-only changes and dirtyScenes stores
|-- Persistence listener set: onPersist(ids) -> external adapter
|-- Injected CanvasHistoryService reference (not owned per workspace)
|   `-- Passed to each session/controller -> isolated editing contexts
`-- Lifecycle commands
    |-- setDrafts(): seeds create sessions; metadata updates refresh baselines
    |   |-- Removed/replaced sessions -> unsubscribe, remove index, dispose
    |   `-- New sessions -> index + subscriptions; notify persistence
    |-- copyDocument(): fork source history; clear selection/running requests
    |   `-- setDrafts() -> new draft/session sharing immutable revisions
    `-- dispose(): unsubscribe registry, clear listeners, dispose sessions
```

```
[CanvasWorkspace: registry and sessio]
```

```
Mounted document surface: borrowed session, local renderer lifetime
src/features/mapping/MappingPage.tsx + tldraw/ + canvas/
|
|-- MappingEditorCanvas (session supplied by CanvasDraft)
|   |-- Tldraw / Editor: live geometry, camera and native undo
|   |   |-- MappingShapeUtil: diagram / floating / side-panel / edge shapes
|   |   |   `-- Reads CanvasRuntime models; reports renderer-local measurements
|   |   `-- ApplicationOverlay: camera transform for supplied React children
|   |       `-- MappingPocSelectionCanvas
|   |           |-- CanvasSelectionLayer / CanvasSelectionActions
|   |           |-- SelectionEffectsLayer / CursorCopyOverlay
|   |           |-- Node / subtree / clipboard / highlight -> session.controller
|   |           |-- Selection prompts + local conversations -> selection/local-chat APIs
|   |           `-- Transfer + undo callbacks -> workspace page coordination
|   |-- MappingEditorRuntime (adapter; borrows editor and controller)
|   |   |-- Projection cache, checkpoint ID, pending flags and subscriptions
|   |   |-- Attached controller driver: settle / undo
|   |   |-- settle(): native moves/pane geometry -> commitEditorGesture()
|   |   |-- Native checkpoint restoration -> controller.restoreEditorCheckpoint()
|   |   `-- dispose(): settle; detach driver and subscriptions
|   |-- CanvasRuntime (borrows session and controller)
|   |   |-- SelectionToolBridge: gestures and native/application ownership
|   |   |-- Per-ID reactive models: grids / floats / panels / edges
|   |   |   `-- Controller subscription -> project + structurally share models
|   |   |-- LocalAnchorStore
|   |   |   `-- Endpoint atoms: layout-keyed local measurements, not domain state
|   |   |-- NativeRoutingStore
|   |   |   |-- Obstacle owners / measurements + ConnectionRouter + settled routes
|   |   |   `-- Worker: in-flight job + newest pending job; reject stale results
|   |   `-- Focus / interaction / catalog atoms; application action callbacks
|   |-- ConnectionFocus + select/pan/undo/escape/fit controls
|   `-- Camera tick -> captureViewCamera + page SourcePaneViewState callback
|-- SourceWindowPanel (sibling of MappingEditorCanvas; borrows same session)
|   |-- Reads document / presentation / controls to choose visible source pane
|   |-- WindowPanel
|   |   `-- SessionCodePanel or SourceCodePane -> bound source / definitions
|   `-- Pane edits/close -> session.controller.updateCanvas()
`-- Mount policy: visited drafts stay mounted, inactive surfaces are hidden
    `-- Unmount releases renderer resources, NOT the workspace-owned session
```

```
[Mounted document surface: borrowed s]
```

```
Controller semantics and shared history (domain/)
|
|-- MappingDocumentController (mapping/workspace/mappingDocumentController.ts)
|   |-- ControllerSnapshot: resolved document + canvas state (see domain-state)
|   |-- CanvasEditingContext handle + injected history service reference
|   |   `-- openContext() -> shared service; handle is not persisted
|   |-- Local machinery
|   |   |-- Pending node correspondence, display-node cache and listeners
|   |   `-- Layout configuration, captured view camera and optional editor driver
|   |-- Semantic command boundary
|   |   |-- applyUpdate / transact -> settle driver; check expectedVersion
|   |   |   `-- Diagram edits, mappings, edges, highlights, alternatives and reviews
|   |   |-- commitEditorGesture / commitProjectionLayout -> updateSnapshot
|   |   `-- updateSnapshot(document, canvas, record)
|   |       |-- Reconcile selection, connections, jumps, views and geometry
|   |       |-- If recorded -> historyService.append(context, document, canvas)
|   |       `-- Publish snapshot -> subscribers; transient updates need not append
|   |-- undo / restoreEditorCheckpoint
|   |   |-- undo -> attached driver, otherwise historyService.navigate(context)
|   |   `-- Restore checkpoint -> navigate archived history, then publish
|   |-- prepareTransfer / prepareTransferNavigation
|   |   `-- -> shared service; linked undo/redo requires workspace coordination
|   `-- persistenceChanges(since) -> history service's incremental records
|
|-- DefaultCanvasHistoryService (core/diagrams/canvasHistoryService.ts)
|   `-- WeakMap<CanvasEditingContext, CanvasHistory> (see domain-history)
|       `-- Owns history per object handle, not per persisted document identity
|
`-- Runtime revision registry (core/diagrams/internal/revisionRegistry.ts)
    |-- Shared immutable revisions; NOT owned by controller or history service
    |-- Revision records, identity signatures and deferred-validation IDs
    `-- diagramRevisionStore.ts -> register/read; history -> restore/assert/read
```

```
[Controller semantics and shared hist]
```

```
Backend composition and external workspace collaborators
createBackend (src/server/app/bootstrap.ts): wires services, ports and stores
|
|-- MappingWorkspaceService: project-scoped loadRecords / applyBatch / import/export
|   `-- Injected MappingWorkspaceStore
|       `-- WorkspaceRecordStore: durable workspace records, separate from publication
|-- MappingDiagramService: initialize / save / publishCheckpoint / delete
|   `-- -> shared DiagramStore: project catalogs + DiagramPersistence / revisions
|-- ProjectSourceService: files / source / definitions
|   |-- Resolve DiagramSourceContext binding -> CorpusAccess reads
|   `-- -> optional ProjectLanguageService for definition lookup
|-- FileCompactionService
|   |-- Injected runtime + FileCompactionStore; owns active tasks
|   `-- Workflow validates compacted source -> CoreApplication / project catalog
|
|-- AgentDiagrammingSessionService
|   |-- Attachments, request receipts, execution runs and ChatCanvasBindings
|   |-- CanvasReadAliases; injected shared CanvasApiProjection
|   |-- Optional DiagramEditService + DiagramBatchService
|   |   `-- Generate/apply revision proposals -> CanvasSessionPort
|   |-- Validated tools -> shared GenerationCanvasBridge or ChangeSessionService
|   `-- Execution -> QuickJsAgentRuntime; context resolution -> AgentContextService
|-- AgentContextService -> shared AgentContextLibrary / stored source snapshots
|-- GenerationCanvasBridge (shared CanvasSessionPort, NOT owned by AgentChatService)
|   |-- Isolated generation contexts
|   |   |-- MappingDocumentController per context -> domain history
|   |   `-- Mutation receipts, serial queue and persistence callback
|   `-- Wrapped CanvasSessionBridge: dispatch / poll / reply -> browser bridge
|-- LiveCanvasService: availability/context -> bridge; selection updates -> clients
|-- AgentChatService
|   |-- Injected Codex connection, FileChatStore, ChatDiagramTools and MCP binding
|   |-- -> shared agent service / context library / GenerationCanvasBridge
|   `-- Isolated candidates use domain commands without changing browser selection
|-- SelectionService + LocalChatService
|   `-- Captured ASCII / selection / source evidence -> Pi or Codex runtime adapters
|
|-- ChangeSessionService
|   |-- Own history service and serialization queues; injected change-session store
|   |-- Stored baseline/proposed documents, pinned Git context, DiffTree, receipts
|   |-- Proposal operations -> headless MappingDocumentController (not live drafts)
|   `-- accept(): proposal version + live baseline check -> catalog.acceptCanvasChanges
|-- DiffSessionWorkflowService
|   |-- Injected runtime + run store; captured Git hunks and canvases
|   `-- -> agent service + ChangeSessionService proposals
|-- PushIntegrationService -> Git push source + DiffSessionWorkflowService
|
|-- CompareSessionService: pinned comparisons -> workspace + GeneratedCanvasCatalog
|-- ComparisonGenerationService: persisted comparison runs -> CompareSessionService
|-- EvalRunService: prepared inputs, generation cells, running tasks and results
|   |-- Assigned LayoutTemplateService + ReferenceGenerationService
|   |-- Assigned JudgementService + ExperimentService
|   `-- -> compare/workspace/context/prompt services; roll-up and result stores
|-- EvalPromptService -> EvalReferenceService
|-- GeneratedCanvasCatalog: reusable outputs; snapshot callback -> EvalRunService
`-- dispose(): stop tasks, bridges and optional language services
```

```
[Backend composition and external wor]
```

```
ControllerSnapshot: resolved working state
mapping/workspace/{mappingDocumentController,mappingGrid,mappingWorkspace}.ts
|
|-- Identity and status: contextId, canvasRevisionId, version, canUndo / canRedo
|-- Geometry: optional cell size and endpointBounds
|-- document: MappingGridDocument
|   |-- scene: LineGridScene
|   |   |-- root: GridBox composition tree
|   |   |   |-- Container: children, position, collapse and collision layout
|   |   |   `-- Diagram instance: position / size / collapse + contentId reference
|   |   `-- contents: contentId -> immutable Diagram values
|   |       |-- Local ID, stable diagramId, revisionId / revision, highlights, jumps
|   |       |-- DiagramContent
|   |       |   |-- ASCII, hash and content revision identity
|   |       |   `-- Structure: pinned parser; tree roots/nodes or graph derivation
|   |       `-- DiagramSourceContext
|   |           |-- Optional binding: source, repository identity, corpus, profile
|   |           |-- Content hash, mappings and captured source evidence
|   |           `-- diagramSource().forSelection(rect) -> mappings/evidence/ranges
|   |-- Edges, canvas jumps and sections
|   `-- Presentations, agent contexts, alternatives, revision selections / reviews
|-- canvas: MappingCanvasState
|   |-- SelectionState: ordered membership items
|   |   `-- Whole diagram OR captured region: ASCII, IDs, bounds, revision reference
|   |-- DisplayState: rootIds + pane nodes linked by childIds
|   |   |-- Shared geometry: position, bounds, coordinate space, expansion, policy
|   |   |-- SelectionRegion: captured panel context, not membership authority
|   |   |-- ProjectedPane: call-tree / compaction / source-code / code-panel content
|   |   |-- ConversationPane: thread, draft, presentation and canvas anchor
|   |   `-- DetailPane: title, ASCII and section ID
|   |-- Controls: active box/thread, selection menu focus and per-surface state
|   `-- Diagram views, optional viewport and projection layout
`-- Representation boundary
    |-- -> history.append separates composition, revision bindings and view
    `-- <- history.document resolves checkpoint bindings to immutable diagrams
```

```
[ControllerSnapshot: resolved working]
```

```
DefaultCanvasHistoryService: editing-context storage
core/diagrams/{canvasHistoryService,canvasHistory,canvasCheckpointRecords}.ts
|
`-- contexts: WeakMap keyed by runtime CanvasEditingContext object
    `-- CanvasHistory per handle
        |-- CanvasHistoryRecord
        |   |-- Context ID, baseline/head IDs, past/future navigation stacks
        |   |-- snapshots: checkpoint ID -> StoredCanvasSnapshot
        |   |   |-- CanvasDocument: composition, edges, sections and annotations
        |   |   |-- diagramBindings: content ID -> immutable revision ID
        |   |   |-- view: separately restored MappingCanvasState for these controllers
        |   |   `-- Parent/transaction IDs, node origins and legacy unresolved anchors
        |   |-- diagramRevisions: retained revision table + optional ancestry boundary
        |   `-- canvasViews: named recordings and generation candidates, outside undo
        |-- DiagramRevisionEditor
        |   `-- Retained revision table + current-head binding resolver -> resolve/merge
        |-- Validated-checkpoint set, incremental change log and checkpoint encoder
        |-- append(document, view)
        |   |-- Validate scene, edges, jumps, contexts and presentation settings
        |   |-- -> shared registry: assert issued revisions; retain dependencies
        |   `-- Separate composition/bindings/view; update head and change log
        |-- document(checkpointId)
        |   `-- Resolve bindings -> working document; validate checkpoint on demand
        |-- navigate / reset
        |   `-- Navigate restores head; reset appends baseline; service guards transfers
        |-- fork(view) / adopt(record)
        |   `-- Fork: new context/navigation; adopt: proposed head as one new checkpoint
        |-- Saved-view and generation operations
        |   `-- Pin checkpoints and candidate histories within canvasViews
        `-- persistenceChanges(since)
            |-- Header + changed checkpoints/revisions + encoded storage records
            `-- -> controller -> WorkspacePersistence (durability is external)
```

```
[DefaultCanvasHistoryService: editing]
```
