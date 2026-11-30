# Mapping · P2 sample 2 · Recursive expansion · sample 1

[E16 · Name the subsystems before expanding them](../E16.md) · [Experiment overview](../README.md)

P3 · Second expansion · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/8a34bcda-240a-4781-a9e4-594f8c7ec2ab.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Mapping · P3 sample 1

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
|-- MappingEditorCanvas (mounted by the page for a visited CanvasDraft)
|   |-- Borrowed draft.session and session.controller; neither disposed here
|   |-- CanvasRuntime: renderer-local state (see canvas-runtime)
|   |   |-- -> supplies models, gestures and actions to shapes and overlays
|   |   `-- connect() -> controller subscription; cleanup unsubscribes
|   |-- Tldraw / Editor: live shapes, camera and native undo
|   |   |-- MappingShapeUtil: diagram / floating / side-panel / edge bodies
|   |   |   `-- Bodies -> CanvasRuntime models; local measurement hooks
|   |   `-- ApplicationOverlay: camera transform for supplied React children
|   |       `-- MappingPocSelectionCanvas
|   |           |-- CanvasSelectionLayer / CanvasSelectionActions
|   |           |-- SelectionEffectsLayer / CursorCopyOverlay
|   |           |-- Node / subtree / clipboard / highlight -> session.controller
|   |           |-- Selection prompts + local conversations -> selection/local-chat APIs
|   |           `-- Transfer + undo callbacks -> workspace page coordination
|   |-- MappingEditorRuntime: editor-bound adapter (see editor-runtime)
|   |   |-- -> attaches settle/undo driver to the borrowed controller
|   |   `-- Borrows CanvasRuntime.gestures.ownership, not a second selection owner
|   |-- ConnectionFocus + select/pan/undo/escape/fit controls
|   |-- Camera tick -> captureViewCamera + page SourcePaneViewState callback
|   `-- Cleanup: dispose editor adapter; clear editor reference and routing worker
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
|   |-- ControllerSnapshot
|   |   |-- MappingGridDocument
|   |   |   |-- LineGridScene
|   |   |   |   |-- Root container tree: positioned diagram/container instances
|   |   |   |   `-- contents: versioned Diagram values referenced by instances
|   |   |   |       |-- Identity/revision + highlights + jumps
|   |   |   |       |-- DiagramContent: ASCII/hash; pinned asciiTree/asciiGraph parsing
|   |   |   |       `-- DiagramSourceContext: binding, hash, mappings, evidence
|   |   |   |           `-- diagramSource().forSelection() -> source ranges
|   |   |   `-- Edges, canvas jumps, presentations, contexts, alternatives/reviews
|   |   `-- MappingCanvasState
|   |       |-- SelectionState: membership (not captured regions or menu focus)
|   |       |-- DisplayState: pane ownership tree, regions and conversations
|   |       `-- Diagram views, controls and optional viewport/projection layout
|   |-- Editing-context handle -> injected CanvasHistoryService
|   |-- Semantic operations: diagrams, mappings, edges, highlights, alternatives
|   |   `-- Version checks + reconciliation -> append history; publish snapshot
|   |-- commitEditorGesture / commitProjectionLayout -> same semantic boundary
|   `-- undo(): live driver if attached; otherwise history.navigate()
|       `-- Transfer navigation requires workspace coordination across contexts
|
|-- DefaultCanvasHistoryService (core/diagrams/canvasHistoryService.ts)
|   |-- WeakMap<CanvasEditingContext, CanvasHistory>
|   |   `-- CanvasHistory per editing handle (not one per document identity)
|   |       |-- CanvasHistoryRecord: head/baseline, past/future, checkpoints
|   |       |   |-- Composition + diagramBindings to immutable revisions
|   |       |   `-- Retained revisions, saved views and generation candidates
|   |       |-- DiagramRevisionEditor: resolve / merge against context bindings
|   |       `-- Checkpoint encoder and incremental change log
|   |-- openContext / append / navigate / forkContext / adopt / prepareTransfer
|   |   `-- Runtime revision reads and restores -> shared revision registry
|   `-- persistenceChanges(since) -> revision/checkpoint records for adapters
|
`-- Runtime revision registry (core/diagrams/internal/revisionRegistry.ts)
    |-- Immutable DiagramRevision records indexed by revision ID
    |-- diagramRevisionStore.ts: create / revise / import / retain API
    `-- Shared runtime identity storage; NOT owned by a controller/history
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
MappingEditorRuntime: native editor / semantic checkpoint adapter
src/features/mapping/tldraw/MappingEditorRuntime.ts
|
`-- MappingEditorRuntime (owned by MappingEditorCanvas's editor effect)
    |-- Borrowed Editor, controller and NativeSelectionOwnership
    |-- Private projection state
    |   |-- projected: node ID -> last projected shape
    |   |-- checkpoint: current canvas revision ID
    |   `-- syncing / settling / navigating / dirty / pendingProjection flags
    |-- Subscription/disposer list
    |   |-- Controller driver registration: settle() and undo(redo)
    |   |-- Controller snapshot listener -> publish relevant changes
    |   |-- Editor document side effect: mappingCheckpoint changed
    |   |   `-- -> controller.restoreEditorCheckpoint(); publish without recording
    |   |-- Editor store listener: shape/selection changes -> dirty flag
    |   `-- Idle editor tick -> settle dirty geometry, then pending projection
    |-- hydrate(): replay checkpoint references into native history
    |   `-- -> controller.editorHistory(); materialize current shapes only
    |-- publish() / writeShapes(): semantic snapshot -> native shape projection
    |   |-- Create/update/delete shapes; order edges and side panels
    |   |-- Selected shapes = application membership + native drag IDs
    |   `-- Store mappingCheckpoint with shape diffs; add history stopping points
    |-- settle(): complete native geometry at the semantic boundary
    |   |-- Compare live shapes against projected cache
    |   |-- Grid moves + supported diagram clones -> move/duplicate operations
    |   |-- Pane positions/sizes -> display geometry and manual/fixed policies
    |   |-- Native selection -> drag IDs only, NOT content membership
    |   `-- -> controller.commitEditorGesture(operations, canvas)
    |-- undo(redo): complete and settle before native history navigation
    |   |-- Transfer transaction boundary -> reject; use workspace coordination
    |   `-- -> Editor.undo/redo -> checkpoint side effect restores domain history
    `-- dispose(): complete + settle; detach driver and observers in reverse order
```

```
[MappingEditorRuntime: native editor ]
```

```
CanvasRuntime: per-surface reactive render models and geometry
src/features/mapping/tldraw/CanvasRuntimeContext.tsx
|
`-- CanvasRuntime (owned by MappingEditorCanvas, NOT by CanvasSession)
    |-- Borrowed session/controller; editor reference held in an atom
    |-- SelectionToolBridge
    |   |-- NativeSelectionOwnership: application/native claim + drag IDs
    |   |-- Pointer suppression/type, move target, cancel/escape callbacks
    |   `-- -> registered for Editor tools; ownership shared with editor adapter
    |-- Reactive read-model collections: Models<T>
    |   |-- Per-ID atoms: grids / floating panes / side panels / edges
    |   |-- publish() structurally shares equal branches; clears absent values
    |   `-- sync(): controller snapshot -> projected models and endpoint identities
    |       |-- Cached display-node registry, previous snapshot and edge IDs
    |       `-- -> routing.sync(); anchors.retain(layout keys)
    |-- LocalAnchorStore
    |   |-- Endpoint identity -> atom of layoutKey + local measured rectangle
    |   |-- -> useLocalAnchors supplies rounded DOM measurements
    |   `-- Layout mismatch invalidates; camera/culling does not erase anchors
    |-- NativeRoutingStore
    |   |-- Obstacle-owner atoms + per-owner layout-keyed measurements
    |   |   `-- World obstacle computations -> borrowed Editor page transforms
    |   |-- ConnectionRouter + settled arrows + completed-result atom
    |   |-- Optional worker and request state
    |   |   |-- One in-flight job; newest pending job; serial ID + geometry key
    |   |   `-- Publish only current result; worker failure -> synchronous fallback
    |   |-- drawAll(): dragging -> previews; idle -> worker or local router
    |   `-- dispose(): terminate worker, clear jobs and completed/settled results
    |-- routedEdges computed model
    |   |-- Edge endpoints -> anchors or estimates + native page transforms
    |   `-- -> routing.drawAll(); consumed by native connection rendering
    |-- Focused edge/node atoms + computed node connections
    |-- Undo/escape availability, interaction, catalog and alternatives atoms
    |-- CanvasActions callbacks installed by MappingPocSelectionCanvas
    |   `-- -> application commands, workspace undo, jump and conversation actions
    `-- Lifecycle: connect() subscribes; setting editor undefined disposes routing
```

```
[CanvasRuntime: per-surface reactive ]
```
