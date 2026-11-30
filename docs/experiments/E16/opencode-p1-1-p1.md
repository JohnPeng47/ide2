# OpenCode · core tree · P1 · Generate canvas · sample 1

[E16 · Name the subsystems before expanding them](../E16.md) · [Experiment overview](../README.md)

P1 · Generate canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/e3e2b915-4950-41f0-9c4b-51cef9ffcad9.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v1).

## OpenCode · P1 sample 1

```
OpenCode: session-centered runtime
Paths below: packages/core/src; arrows are calls, not containment.
|
|-- HTTP SessionHandler [packages/server/src/handlers/session.ts]
|   `-- -> Session.Service; transfer/stats/instructions also have direct adapters
`-- Host scope: shared services, not one service graph per Session
    |-- Session.Service [session.ts]
    |   |-- Session.make() handle factory [session/session.ts]
    |   |   `-- forSession(id): lightweight bound operations; reload -> SessionStore
    |   |       |-- prompt -> Instance.provide -> SessionPrompt.prepare
    |   |       |   |-- -> Plugin.awaitActivation / session.prompt hook
    |   |       |   `-- prepare succeeds -> revert commit -> Inbox.admit -> Execution.wake
    |   |       |-- skill/shell/synthetic -> prepared input or completion events
    |   |       |-- rename/archive/permissions/model/agent -> Bus events
    |   |       |-- compact -> Inbox barrier; interrupt/wait -> SessionExecution
    |   |       `-- revert stage/clear -> Snapshot; commit -> history-boundary event
    |   |-- create/fork/list/messages/log; command/generate/diff/move adapters
    |   |   |-- create -> Project.resolve -> Bus.Created
    |   |   |   `-- Child uses parent location; metadata/permissions default to parent
    |   |   `-- reads/log -> SessionStore/Bus; command -> SessionCommand
    |   `-- remove -> interrupt + awaitIdle -> Job.cancelSession -> transport.close
    |       `-- Delete parent and its log before recursively removing children
    |-- SessionExecution [session/execution.ts]
    |   |-- SessionRunCoordinator [session/run-coordinator.ts]
    |   |   `-- Per-session execution: fiber + waiters + coalesced pending wake
    |   |       `-- One active busy period per session in this process
    |   |-- SubagentReport coordinator [session/execution/subagent-report.ts]
    |   |   `-- terminal commit -> claim release + Job outbox; deliver -> parent Inbox
    |   `-- drain callback -> Instance.provide(session) -> SessionRunner.drain
    |       `-- Reloaded/Moved -> reacquire graph; shutdown preserves execution claim
    |-- Job / SubagentJob / SessionRestart [job.ts; session/{subagent-job.ts,execution/}]
    |   |-- Job owns work fibers, cancellation, recovery records and report outbox
    |   |-- SubagentJob.start -> Job.start(run: Execution.resume(child))
    |   `-- Restart sweep -> claims/jobs -> resume or completion notices (at-least-once)
    |-- Schedule [schedule.ts; schedule/{check,sql}.ts]
    |   `-- Stored schedules + DB-leased loop -> due checks -> Session.prompt
    |-- Durable state and admission services [detail: state]
    |-- Shared integrations: SessionModelTransport, Credential, PermissionSaved
    |   |-- Transport owns per-session channels; remove/move/reload -> close
    |   `-- PersistentPty owns daemon-backed process lifetime, not location Pty
    `-- LocationServiceMap [location-services.ts; location-service-map.ts]
        |-- Cache keyed by canonical Location.Ref; Instance.provide borrows entries
        `-- Each cached Instance graph [instance.ts]: shared by sessions at that location
            |-- LocationLifecycle: invalidate detaches routing and closes interactions
            |   `-- Borrowed graph remains until running work releases it
            |-- SessionRunnerLLM [session/runner/llm.ts]
            |   |-- drain: promote Inbox; settle stale calls; await plugin activation
            |   |-- runStep: retries/max steps -> Context.load / Compaction
            |   |-- SessionStep helper captured by runner [session/runner/step.ts]
            |   |   `-- attempt scope
            |   |       |-- Snapshot capture -> file-change tracking
            |   |       |-- Provider stream -> LLMClient.stream(prepared request)
            |   |       |-- Tool fibers -> prepared.executeTool -> ToolOutput.truncate
            |   |       |   `-- Join or cancel before attempt settlement
            |   |       `-- Event publisher -> Bus: text/reasoning/tools/usage/errors
            |   `-- Title-generation fiber map -> SessionTitle
            |-- Context/model/tool services [detail: requests]
            |-- SessionCompaction: summary/precompute; manual/auto/overflow
            |   `-- -> Context/request + LLM; summary events -> Bus
            |-- SessionTitle; SessionGenerate helper -> auxiliary model requests
            |   `-- Generate admits no input; does publish usage accounting
            `-- Environment, policy and extension services [detail: location]
```

```
[OpenCode: session-centered runtime]
```

```
Durable state and admission: host-shared services
[bus.ts; database/database.ts; session/{store,inbox,projector,sql}.ts]
|
|-- Database.Service: SQLite
|   |-- Event sequence rows; optional retained event payloads [event/sql.ts]
|   |-- Session/message/part/inbox rows + execution claim fields [session/sql.ts]
|   `-- Job, schedule, instruction and saved-policy records
|-- Bus: publication and observation boundary
|   |-- Durable publish/publishAll transaction
|   |   |-- Run registered projectors + local commit hook; advance sequence
|   |   `-- Retain event payload only when configured with persist: true
|   |-- Post-commit notification -> live subscribers
|   |-- log(after, follow): retained history -> Synced watermark -> DB-backed tail
|   |   `-- Payload replay/tail requires retention; default persist is false
|   `-- subscribe is volatile; replay applies serialized durable events
|-- SessionProjector: registers handlers with Bus (not owned by Bus)
|   |-- Message materialization helpers: SessionMessageUpdater + SessionStored
|   |   `-- -> message/part tables; optional SessionBlob media storage
|   `-- Inbox delivery, forks, lifecycle, compaction, costs and token usage -> rows
|-- SessionStore: indexed session/message reads, pagination and active context
|   |-- Reads -> SQLite; decodes stored messages and media references
|   `-- Started -> claim; terminal -> release; restart -> countResume
|-- SessionInbox: pending user/synthetic inputs and compaction/move barriers
|   |-- Per-session serialized reconcile/admit/cancel/steer/queue
|   |   `-- -> Bus events -> SessionProjector -> inbox rows
|   `-- nextPromotable/promote -> visible input at runner boundaries
|       |-- steer eligible between steps
|       `-- queue eligible at next input/idle boundary
|-- InstructionEntry / InstructionState: durable session guidance
|-- SessionHistory helpers: decode active transcript and instruction/model changes
|   `-- -> message rows; honor revert and compaction boundaries
`-- SessionTransfer / SessionStats helpers
    `-- Import/export -> Session/Bus; usage queries -> projected SQL rows
```

```
[Durable state and admission: host-sh]
```

```
Location graph: context, model requests and tool capabilities
[session/context.ts; session/model-request.ts; tool.ts]
|
|-- SessionContext (shared service, not owned by one runner)
|   |-- select -> Store + Agent + instruction sources + Tool.snapshot(policy)
|   |   `-- Selection holds session, agent, instructions and Tool.Snapshot
|   |-- load -> SessionRunnerModel + SessionHistory
|   |   `-- Loaded holds fixed model, rendered instructions, messages and snapshot
|   `-- request reference -> SessionModelRequest
|-- SessionRunnerModel [session/runner/model.ts]
|   `-- Explicit session model, else agent preference, else resolver fallback
|       |-- Unavailable explicit session model is an error, not fallback
|       `-- -> plugin resolve hook -> ModelResolver
|-- Model / Provider / AISDK: catalogs and provider adapters
|   `-- ModelResolver -> provider route + shared Credential -> resolved model
|-- Agent / Skill / Reference / instruction-source services
|   `-- Discovery + built-ins + skill/reference/MCP + session entries -> Context
|-- SessionModelRequest [session/model-request.ts]
|   |-- baseTranscript: SystemPrompt + toLLMMessages
|   |-- prepare: hooks, media compatibility, tool definitions, token budget
|   `-- Prepared request
|       |-- LLM request + options -> LLMClient (@opencode/ai/effect)
|       |-- Durable runner only -> shared SessionModelTransport.bind + Affinity
|       `-- executeTool closes over advertised Tool.Snapshot, including executors
|           `-- -> snapshot.execute; never look up a newer registry revision
|-- Tool.Service [tool.ts; tool/runtime.ts]
|   |-- Transformable registry: definitions, executors and namespaces
|   |   `-- <- PluginInternal/built-in plugins, extensions and McpTool
|   |-- snapshot(policy): permission-filtered definitions + captured executors
|   |   |-- Code Mode inventory and sandboxed execute capability
|   |   `-- execute -> before/after hooks -> executor -> content normalization
|   `-- check: permitted Code Mode program without a model step
|-- Mcp / McpTool [mcp/; tool/mcp.ts]
|   `-- Connections/discovery -> tool registry and context instructions
`-- Tool executor interactions (implementations installed by plugins)
    |-- File/shell tools -> Environment + FileSystem/FileWrite/Shell
    |-- Skill/todo/question/artifact; web/image; opencode; MCP resources/events
    |-- Subagent tool -> Session.create/prompt + SubagentJob.start
    |-- Schedule tools -> shared Schedule
    `-- Permission.assert / Form -> policy checks and interactive user answers
```

```
[Location graph: context, model reque]
```

```
Location graph: resources, policy and extensions
[instance.ts; location-services.ts]
|
|-- Location / LocationLifecycle
|   |-- Placement: directory + optional workspaceID; -> Project/Workspace/Worktree
|   `-- shutdown -> Permission.close + Form.close + Rpc.close; publish shutdown
|-- Environment [environment/]: selected local or workspace driver
|-- FileSystem / FileAccess / FileMutation / FileWrite / Formatter
|   `-- Files, search and edits -> Environment driver
|-- Shell / Pty [shell.ts; pty/]: location-scoped process/terminal services
|   `-- Long-lived daemon work -> host-shared PersistentPty
|-- Snapshot / Vcs [snapshot.ts; vcs.ts; vcs/patch.ts]
|   `-- capture/files/diff/restore -> step tracking, SessionDiff and SessionRevert
|-- Permission / Form [permission.ts; form.ts]
|   |-- Pending interaction waiters; close rejects/ends outstanding interactions
|   `-- Agent/session rules + host PermissionSaved + replies -> allow/deny; -> Bus
|-- Config [config.ts; config/]
|   `-- Discovery/managed settings/watch -> config plugins transform services
|-- Plugin service [plugin.ts; plugin/service.ts]
|   |-- Active generation slots, activation scopes and readiness gate
|   |   `-- Per-generation PluginHost facade; update/close releases generation
|   `-- awaitActivation gates prompt preparation, runner steps and tool dispatch
|-- PluginSupervisor / module loader [plugin/{supervisor,module}.ts]
|   `-- Resolve/update plugin generations -> Plugin service
|-- PluginInternal [plugin/internal.ts]: built-in plugin definitions
|   `-- Install providers/agents/tools/config adapters -> sibling registries
`-- PluginHooks [plugin/hooks.ts]: shared extension-point registry
    `-- Prompt/context/model/tool/permission/idle callers -> registered hooks
```

```
[Location graph: resources, policy an]
```
