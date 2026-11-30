# Mapping · core tree · P1 · Generate canvas · sample 2

[E16 · Name the subsystems before expanding them](../E16.md) · [Experiment overview](../README.md)

P1 · Generate canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/bd03224a-0c3b-42df-a29d-7e9e2db6d808.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v1).

## Mapping · P1 sample 2

```
Mapping: source-grounded diagram workspace
|
|-- App (src/app/App.tsx)
|   |-- Client services (createMappingServices)
|   |   |-- DefaultCanvasHistoryService: shared across browser controllers
|   |   `-- WorkspaceStorage: injected into the workspace page
|   |-- MappingPocPage: services provider
|   |   `-- MappingWorkspacePage (src/features/mapping/MappingPage.tsx)
|   |       |-- Active document, explorer/tool state and transfer records
|   |       |-- CanvasWorkspace: session lifetime owner
|   |       |   |-- Draft metadata, controller registry, subscriptions, dirty index
|   |       |   |-- setDrafts(): create sessions; dispose replaced/removed sessions
|   |       |   `-- CanvasSession (one per draft)
|   |       |       |-- Read-only document/presentation/selection/control/geometry stores
|   |       |       |-- Saved baseline and dirty/undo status
|   |       |       |-- cursorCopy: pending pasted content
|   |       |       `-- MappingDocumentController: semantic command boundary
|   |       |           |-- ControllerSnapshot: document, canvas state and version
|   |       |           |-- Editing-context handle -> shared history service
|   |       |           |-- Optional editor-driver attachment (not editor ownership)
|   |       |           |-- applyUpdate/select/commitDocument/canvasView/layout commands
|   |       |           |   `-- Validate/reconcile -> history append when recorded
|   |       |           `-- Notify stores; checkpoint change -> session.onCommit
|   |       |-- WorkspacePersistence: subscriptions and per-session delta cursors
|   |       |   `-- workspace.onPersist + view changes -> record batches
|   |       |-- SourcePaneViewState: per-document/pane scroll and cameras
|   |       |-- PromptComposerCoordinator: drafts, references, retries and polling
|   |       |   `-- DiagramEditClient -> backend agent service
|   |       |-- DiagramRevisionReceiver / CanvasViewReceiver: receive results
|   |       |-- useAgentCanvasBridge: register, poll, execute, reply, unregister
|   |       |   `-- Received mutations -> workspace controllers
|   |       |-- Mounted canvas/source/review surfaces
|   |       |   `-- Read session stores; dispatch commands to controllers
|   |       |-- Copy/move and linked undo/redo coordination
|   |       |   `-- Transaction -> source AND destination controllers
|   |       `-- Save/reload/publication coordination
|   |           `-- Publish captured checkpoint -> MappingDiagramService
|   `-- EvalsPage: separate /evals surface
`-- createBackend (src/server/app/bootstrap.ts)
    |-- Agent, chat, change-review and evaluation services
    |-- Workspace records and published-catalog services
    `-- Source access and compaction services
```

```
[Mapping: source-grounded diagram wor]
```

```
Controller state and context-isolated history
|
|-- ControllerSnapshot (held by MappingDocumentController)
|   |-- MappingGridDocument
|   |   |-- LineGridScene
|   |   |   |-- root: nested container/diagram instances
|   |   |   |   `-- contentId -> contents entry (not duplicated diagram ownership)
|   |   |   `-- contents: versioned Diagram values
|   |   |       |-- Stable diagram identity and immutable revision identity
|   |   |       |-- DiagramContent: ASCII, hash and pinned parser structure
|   |   |       |   `-- buildDiagramContent / diagramContentNodes -> selectable nodes
|   |   |       |-- DiagramSourceContext: binding, hash, mappings and evidence
|   |   |       |   `-- diagramSource().forSelection() -> source-range evidence
|   |   |       `-- Highlights and jumps
|   |   `-- Edges, canvas jumps, presentations, agent contexts,
|   |       alternatives, revision selections and reviews
|   |-- MappingCanvasState
|   |   |-- SelectionState: content membership
|   |   |-- DisplayState: ownership tree, panes, conversations and details
|   |   `-- Diagram views, controls, optional viewport/projection layout
|   `-- Version/checkpoint identity and geometry/status projections
|
`-- DefaultCanvasHistoryService (shared service, not a controller child)
    |-- WeakMap<CanvasEditingContext, CanvasHistory>
    |   `-- CanvasHistory (one per editing-context handle)
    |       |-- Record: head/baseline, past/future, checkpoints and revisions
    |       |-- Saved canvas views and generation candidates
    |       |-- DiagramRevisionEditor: resolve/merge retained revisions
    |       `-- Checkpoint encoder and incremental change log
    |-- openContext/append/navigate/forkContext/adopt
    |   `-- Document projections resolve retained immutable diagram revisions
    |-- prepareTransfer/prepareTransferNavigation
    |   `-- Linked navigation must be coordinated across both controllers
    `-- persistenceChanges(context, cursor) -> revision/checkpoint deltas
```

```
[Controller state and context-isolate]
```

```
MappingWorkspacePage: mounted surfaces and view helpers
|
|-- MappingEditorCanvas (per mounted CanvasSession)
|   |-- tldraw Editor: live geometry, camera and native undo navigation
|   |-- MappingEditorRuntime: attaches to the session controller
|   |   |-- shapeProjection -> native shapes and checkpoint references
|   |   |-- settle() -> controller.commitEditorGesture()
|   |   `-- Pointer geometry stays local; camera capture is not a semantic edit
|   |-- CanvasRuntime
|   |   |-- SelectionToolBridge and projected shape models
|   |   |-- LocalAnchorStore: measured renderer-local anchors
|   |   `-- NativeRoutingStore: connection geometry and routing
|   |-- MappingShapeUtil -> diagram, floating and side-panel content
|   `-- MappingPocSelectionCanvas (application overlay child)
|       |-- CanvasSelectionLayer / CanvasSelectionActions
|       |-- SelectionEffectsLayer / CursorCopyOverlay
|       `-- Region/subtree/highlight/clipboard actions -> controller
|-- SourceWindowPanel -> SourceCodePane / code-panel
|   |-- Selected content + DiagramSourceContext -> mapped source evidence
|   |-- File/source/definition requests -> ProjectSourceService
|   `-- Scroll/camera capture -> page-owned SourcePaneViewState
|-- DiagramSearchService / useDiagramSymbolSearch
|   `-- Text/symbol matches -> page focusBox -> canvas navigation
|-- ProjectionLayoutPanel
|   `-- Domain layout helpers + expected version -> commitProjectionLayout()
|-- MappingDiagramExplorer / MappingSubmenu / FloatingPane / WindowPanel
|-- ChangeSessionPreview / DiffTreePanel / treemap views
|   `-- Read proposal state; acceptance -> page publication/reload coordination
`-- CanvasViewControls / GeneratedCanvases / CanvasViewDiffPreview
    `-- Read saved views and generation candidates through controllers
```

```
[MappingWorkspacePage: mounted surfac]
```

```
createBackend: agent, review and source service wiring
|
|-- AgentDiagrammingSessionService
|   |-- Attachments, request receipts, execution runs and chat bindings
|   |-- CanvasReadAliases; DiagramEditService / DiagramBatchService
|   |-- Validated tool calls -> CanvasSessionPort or ChangeSessionService
|   `-- Uses CanvasApiProjection, AgentContextService and QuickJsAgentRuntime
|-- GenerationCanvasBridge (shared CanvasSessionPort implementation)
|   |-- Isolated generation contexts
|   |   `-- Controller + mutation receipts + queue + persistence callback
|   |-- Browser traffic -> injected CanvasSessionBridge
|   |   `-- Register/poll/reply protocol -> browser useAgentCanvasBridge
|   `-- Isolated candidates use domain commands without browser selection changes
|-- LiveCanvasService
|   `-- Bridge availability/selection -> liveCanvasPublisher consumers
|-- AgentContextService / AgentContextLibrary
|   `-- Reusable context snapshots -> agent editing and evaluation
|-- AgentChatService
|   `-- Uses ChatDiagramTools, MCP binding, Codex, FileChatStore and shared bridge
|-- SelectionService / LocalChatService
|   `-- Captured ASCII + selection + evidence -> Pi/Codex runtime requests
|-- ChangeSessionService
|   |-- Private history service and per-session serialization queues
|   |-- Persisted proposals: baseline/proposed documents, Git context, receipts
|   |-- Proposal edit -> headless MappingDocumentController
|   |   `-- Same semantic commands/history, separate from browser drafts
|   `-- accept(): proposal version + live baseline/name + saved revision checks
|       `-- projectCatalogs.acceptCanvasChanges() -> published acceptance
|-- DiffSessionWorkflowService / PushIntegrationService
|   `-- Repository hunks + canvases -> ChangeSessionService proposals
|-- CompareSessionService / ComparisonGenerationService
|   `-- Pinned comparison canvases and persisted generation runs
|-- EvalRunService
|   |-- Prepared inputs, running tasks and result writes
|   |-- LayoutTemplateService / ReferenceGenerationService
|   `-- JudgementService / ExperimentService
|-- EvalPromptService / EvalReferenceService / GeneratedCanvasCatalog
|   `-- Inputs and reusable outputs -> comparisons, evaluations and roll-ups
|-- ProjectSourceService
|   |-- files/source -> resolved repository or corpus -> CorpusAccess
|   `-- definitions -> optional ProjectLanguageService
|-- FileCompactionService
|   |-- Active task cancellation state
|   `-- Workflow + injected runtime/FileCompactionStore
|       `-- Source-validated compacted output -> CoreApplication/project catalog
`-- HTTP routes and dispose(): stop tasks, runtimes, bridges and language service
```

```
[createBackend: agent, review and sou]
```

```
Workspace persistence versus published representations
|
|-- WorkspacePersistence (owned by MappingWorkspacePage)
|   |-- Session cursors, subscriptions, known drafts and workspace index state
|   |-- Controller.persistenceChanges() + metadata/baseline -> record changes
|   |-- SourcePaneViewState.captureDisplay/captureCamera -> view records
|   |-- Active document + cross-canvas transfers -> workspace index
|   `-- Deduplicated batches -> WorkspaceStorage.records
|-- WorkspaceStorage (App-injected; page can create a fallback)
|   |-- RecordStorage: local records, batches and flush
|   `-- One lazily created storage worker per opened workspace
|       `-- Load/write/restore -> /api/mapping/workspace/records
|
`-- createBackend: durable service wiring
    |-- MappingWorkspaceService
    |   |-- Project-scoped loadRecords/applyBatch/portableExport/prepareImport
    |   `-- Calls injected MappingWorkspaceStore
    |-- MappingWorkspaceStore
    |   `-- WorkspaceRecordStore: durable workspace UI/history records
    |-- MappingDiagramService
    |   |-- Initialize/save/publishCheckpoint/delete
    |   `-- Uses catalog and captured workspace checkpoints for publication
    `-- DiagramStore / projectCatalogs / DiagramPersistence
        |-- Durable representation catalogs and diagram revisions
        |-- acceptCanvasChanges(): version-checked proposal publication
        `-- Workspace UI persistence does not itself publish representation revisions
```

```
[Workspace persistence versus publish]
```
