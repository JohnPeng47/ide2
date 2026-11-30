# Mapping · core tree · P1 · Generate canvas · sample 3

[E16 · Name the subsystems before expanding them](../E16.md) · [Experiment overview](../README.md)

P1 · Generate canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/7d6dec87-10fb-4462-bb8d-071a7b63e59f.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v1).

## Mapping · P1 sample 3

```
Mapping: browser workspace (src/features/mapping/MappingPage.tsx)
|
`-- App
    |-- Client services: shared canvasHistory and WorkspaceStorage -> persistence diagram
    `-- MappingPocPage / MappingWorkspacePage
        |-- Active document, draft metadata, explorer and tool-window state
        |-- CanvasWorkspace: session lifetime + controller registry
        |   |-- Subscriptions and dirty-scene index
        |   |-- setDrafts(): create sessions; dispose replaced/removed sessions
        |   `-- CanvasDraft.session: one CanvasSession per open draft
        |       |-- Read-only document/presentation/selection/controls/geometry/status stores
        |       |-- Saved baseline: name + scene + edges determine dirty status
        |       |-- cursorCopy: pending pasted content
        |       |-- onCommit() -> workspace.onPersist() -> WorkspacePersistence
        |       `-- MappingDocumentController: semantic command boundary
        |           |-- CanvasEditingContext handle -> shared history service
        |           |-- ControllerSnapshot
        |           |   |-- MappingGridDocument
        |           |   |   |-- LineGridScene
        |           |   |   |   |-- Root container -> nested containers/diagram instances
        |           |   |   |   `-- Contents: immutable Diagram references
        |           |   |   |       |-- Identity/revision + highlights + jumps
        |           |   |   |       |-- DiagramContent: ASCII + pinned parser structure
        |           |   |   |       `-- DiagramSourceContext: binding/hash/mappings/evidence
        |           |   |   |           `-- forSelection() -> source ranges for source panes
        |           |   |   `-- Edges/jumps, presentations, contexts, alternatives/reviews
        |           |   `-- MappingCanvasState
        |           |       |-- SelectionState membership; sibling diagramViews and controls
        |           |       `-- DisplayState: owned pane tree + captured selection regions
        |           |-- applyUpdate/select/commitDocument/canvasView/layout commands
        |           |   |-- Version checks; reconcile connections, jumps and selection
        |           |   |-- Recorded edits -> history.append(); notify session stores
        |           |   `-- Transient selection/layout need not advance checkpoints
        |           `-- Optional editor driver reference -> mounted runtime, not owned editor
        |-- Mounted canvas surfaces (consume sessions; do not own their lifetime)
        |   `-- MappingEditorCanvas
        |       |-- tldraw Editor: live shapes, camera and native undo navigation
        |       |-- MappingEditorRuntime: synchronizes editor <-> controller
        |       |   `-- settle() -> controller.commitEditorGesture(); checkpoints -> native history
        |       |-- CanvasRuntime
        |       |   |-- SelectionToolBridge, LocalAnchorStore and NativeRoutingStore
        |       |   `-- Local read models -> shapeProjection / MappingShapeUtil renderers
        |       `-- MappingPocSelectionCanvas: application overlay
        |           |-- SelectionLayer/Actions, SelectionEffectsLayer, CursorCopyOverlay
        |           `-- Node/region/subtree, highlight and clipboard actions -> controller
        |-- Navigation and review surfaces
        |   |-- MappingDiagramExplorer, MappingSubmenu, FloatingPane and WindowPanel
        |   |-- SourceWindowPanel / SourceCodePane -> ProjectSourceService
        |   |-- DiagramSearchService / symbol search -> focusBox -> canvas camera
        |   |-- ProjectionLayoutPanel -> commitProjectionLayout(expectedVersion)
        |   `-- ChangeSessionPreview/DiffTree, canvas-view comparisons and treemaps
        |-- SourcePaneViewState: per-document/pane scroll + captured cameras
        |   `-- View changes -> WorkspacePersistence; outside semantic edits
        |-- WorkspacePersistence: subscriptions and per-session cursors -> persistence diagram
        |-- Transfer coordination: pending copy/move + cross-document transaction records
        |   `-- Linked undo/redo -> source AND destination controllers/history contexts
        |-- PromptComposerCoordinator
        |   |-- Prompt drafts, captured references, exact retries and polling timers
        |   `-- DiagramEditClient -> agent service; polls run status, not direct revision edits
        |-- useAgentCanvasBridge: register/poll/execute/reply; unregister on cleanup
        |   |-- Incoming mutations -> controller or DiagramRevisionReceiver
        |   |   `-- Receiver receipts -> apply once, flush persistence before acknowledgement
        |   `-- liveCanvasPublisher -> server availability/selection consumers
        |-- AgentChatPanel / selection conversations -> backend agent/chat services
        `-- Save/reload/publication coordination -> MappingDiagramService / project catalog
```

```
[Mapping: browser workspace (src/feat]
```

```
History, workspace persistence and publication
|
|-- DefaultCanvasHistoryService (canvasHistoryService.ts; shared, injected)
|   |-- WeakMap<CanvasEditingContext, CanvasHistory>: isolated runtime handles
|   |   `-- CanvasHistory
|   |       |-- Record: checkpoints, past/future, saved views and generation candidates
|   |       |-- Revision table + checkpoint diagram bindings
|   |       |-- DiagramRevisionEditor: resolves context-bound views
|   |       `-- Checkpoint encoder + incremental persistence changes
|   |-- append/navigate/forkContext/adopt -> context-local history
|   `-- prepareTransfer/navigation -> paired source/destination histories
|-- diagramRevisionStore (domain/core/diagrams/): shared runtime registry API
|   `-- Retained immutable revisions -> history resolution and document projections
|-- WorkspacePersistence (page-owned adapter; workspacePersistence.ts)
|   |-- Subscriptions + WeakMap<CanvasSession, sequence> persistence cursors
|   |-- workspace.onPersist() -> controller.persistenceChanges(cursor)
|   |-- SourcePaneViewState.captureDisplay/captureCamera -> view records
|   |-- Index: active document, document IDs and transfer transactions
|   `-- Deduplicated deltas + metadata + baseline + views -> RecordStorage.batch()
|-- WorkspaceStorage (client service; workspaceStorage.ts)
|   |-- RecordStorage: record state, batching, write/flush status
|   `-- One worker -> /api/mapping/workspace/records -> MappingWorkspaceService
|-- Backend workspace persistence (wired by createBackend)
|   |-- MappingWorkspaceService: project-scoped records + portable export/import
|   |   `-- loadRecords/applyBatch -> injected MappingWorkspaceStore
|   `-- MappingWorkspaceStore
|       |-- WorkspaceRecordStore: durable workspace records
|       `-- -> DiagramPersistence for retained diagram revisions
`-- Published representations (separate from workspace UI records)
    |-- MappingDiagramService: initialize/save/publishCheckpoint/delete
    |   `-- -> DiagramStore / project catalogs / DiagramPersistence
    `-- projectCatalogs.acceptCanvasChanges(): atomic proposal publication
        `-- Expected saved revision + acceptance receipt; durable catalog revisions
```

```
[History, workspace persistence and p]
```

```
Backend collaborators (src/server/app/bootstrap.ts: createBackend)
|
|-- AgentDiagrammingSessionService (application/mapping/agent/sessionService.ts)
|   |-- Attachments, request receipts, execution runs and ChatCanvasBindings
|   |-- CanvasReadAliases + CanvasApiProjection: tool-facing identities
|   |-- DiagramEditService + DiagramBatchService: revision proposals/applications
|   |-- Validated mutations -> GenerationCanvasBridge (injected CanvasSessionPort)
|   |-- Execution -> QuickJsAgentRuntime; context resolution -> AgentContextService
|   `-- Proposal-targeted calls -> ChangeSessionService (injected, not owned)
|-- GenerationCanvasBridge: shared CanvasSessionPort, not owned by AgentChatService
|   |-- Isolated contexts: controller + receipts + queue + persistence callback
|   |   `-- Same domain commands/history; browser selection is unchanged
|   `-- Held live port: CanvasSessionBridge
|       `-- dispatch -> browser useAgentCanvasBridge -> workspace controllers
|-- LiveCanvasService: availability and published selection reads
|-- AgentContextService -> AgentContextLibrary: reusable source/context snapshots
|-- AgentChatService
|   |-- Injected Codex connection, FileChatStore, ChatDiagramTools and MCP binding
|   `-- Candidate generation -> shared GenerationCanvasBridge
|-- SelectionService / LocalChatService
|   `-- Captured ASCII + selection + source evidence -> Pi/Codex runtime adapters
|-- ChangeSessionService (application/mapping/changes/changeSessionService.ts)
|   |-- Private history service + per-session mutation queues
|   |-- Stored sessions: baseline/proposed documents, pinned Git context and receipts
|   |-- Proposal mutation -> headless MappingDocumentController, separate from drafts
|   |   `-- Uses same history model as live workspace, but separate contexts
|   `-- accept(): validate proposal version + live baseline + saved catalog revision
|       `-- -> projectCatalogs.acceptCanvasChanges(); not a direct live-draft overwrite
|-- PushIntegrationService -> DiffSessionWorkflowService -> change proposals
|-- Comparison/evaluation services (separate /evals UI)
|   |-- CompareSessionService -> workspace service + GeneratedCanvasCatalog
|   |-- ComparisonGenerationService -> pinned comparison sessions
|   |-- EvalRunService: prepared inputs, generation cells, tasks and result writes
|   |   `-- Layout templates, reference generation, judgements and experiments
|   `-- EvalPromptService / EvalReferenceService; roll-ups -> reusable outputs
|-- ProjectSourceService (application/core/source/projectSource.ts)
|   |-- files/source -> resolve diagram repository/corpus binding -> CorpusAccess
|   `-- definitions -> optional ProjectLanguageService
|-- FileCompactionService
|   |-- Compaction workflow, injected agent runtime and FileCompactionStore
|   `-- Source-validated representations -> CoreApplication / project catalog
`-- Backend lifecycle: routes + shared stores/runtimes; dispose stops tasks and bridges
```

```
[Backend collaborators (src/server/ap]
```
