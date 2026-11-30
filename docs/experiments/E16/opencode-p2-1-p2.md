# OpenCode · P1 sample 1 · P2 · Expand canvas · sample 1

[E16 · Name the subsystems before expanding them](../E16.md) · [Experiment overview](../README.md)

P2 · Expand canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/d72d65ce-861f-43a6-9048-dd5adcfacf6a.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## OpenCode · P2 sample 1

```
OpenCode: session-centered runtime
Paths: packages/core/src unless noted; indentation holds parts, -> relates peers.
|
|-- HTTP SessionHandler [packages/server/src/handlers/session.ts]
|   `-- -> Session.Service; transfer/stats/instructions also have direct adapters
`-- Host scope: shared services, not one service graph per Session
    |-- Session.Service [session.ts]
    |   |-- Captured Session.make() handle factory [session/session.ts]
    |   |   `-- forSession(id): lightweight bound operations; reload -> SessionStore
    |   |       |-- prompt -> Instance.provide -> SessionPrompt.prepare
    |   |       |   |-- -> Plugin.awaitActivation / session.prompt hook
    |   |       |   `-- prepare succeeds -> revert commit -> Inbox.admit -> Execution.wake
    |   |       |-- skill/shell/synthetic -> prepared input or completion events
    |   |       |-- rename/archive/permissions/model/agent -> Bus events
    |   |       |-- compact -> Inbox barrier; interrupt/wait -> SessionExecution
    |   |       `-- revert stage/clear -> Snapshot; commit -> history-boundary event
    |   |-- create/fork/list/messages/log; command/diff/move adapters
    |   |   |-- create -> Project.resolve -> Bus.publish(SessionEvent.Created)
    |   |   |   `-- Child uses parent location; metadata/permissions default to parent
    |   |   `-- reads/log -> SessionStore/Bus; command -> SessionCommand
    |   |-- generate -> SessionGenerate helper in borrowed location
    |   |   `-- Auxiliary request; no input admission; publishes usage accounting
    |   `-- remove -> interrupt + awaitIdle -> Job.cancelSession -> transport.close
    |       `-- Clear environment; delete parent and log before recursively removing children
    |-- SessionExecution [session/execution.ts; detail: execution]
    |   |-- Owned RunCoordinator + SubagentReport helper
    |   `-- drain callback -> Instance.provide(session) -> location's SessionRunner
    |-- Job [job.ts]: work fibers, cancellation, recovery records and report outbox
    |-- SubagentJob [session/subagent-job.ts]
    |   `-- start -> Job.start(run: Execution.resume(child)); global context, not plugin lifetime
    |-- SessionRestart [session/execution/restart.ts]
    |   `-- Explicit startup sweep -> claims/jobs -> resume/notices; at-least-once
    |-- Schedule [schedule.ts; schedule/{check,sql}.ts]
    |   `-- Stored schedules + DB-leased loop -> due checks -> Session.prompt
    |-- Durable state and admission services [detail: state]
    |-- Shared integrations: SessionModelTransport, Credential, PermissionSaved
    |   |-- Transport owns per-session channels; remove/move/reload -> close
    |   `-- PersistentPty owns daemon-backed process lifetime, not location Pty
    `-- LocationServiceMap [location-services.ts; location-service-map.ts]
        |-- Canonical Location.Ref cache entries; Instance.provide borrows entries
        |   `-- Each cached Instance graph [instance.ts]: shared by sessions at that location
        |       |-- LocationLifecycle: closes interactions on shutdown
        |       |-- SessionRunnerLLM [session/runner/llm.ts; detail: runner]
        |       |-- Context/model/tool services [detail: requests]
        |       |-- SessionCompaction: summary/precompute; manual/auto/overflow
        |       |   `-- -> Context/request + LLM; summary events -> Bus
        |       |-- SessionTitle: auxiliary title requests
        |       `-- Environment, policy and extension services [detail: location]
        `-- invalidate: detach routing -> lifecycle.shutdown
            `-- Borrowed graph stays alive until running work releases it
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

```
SessionExecution: host-owned execution routing
[session/execution.ts; session/run-coordinator.ts; session/execution/subagent-report.ts]
|
|-- SessionRunCoordinator: scoped helper, not another shared service
|   |-- executions: Map<SessionID, Execution>; scoped FiberSet runtime
|   |   `-- Execution: one process-local busy period per session
|   |       |-- owner fiber + done Deferred for joiners
|   |       |-- current promotion scope + coalesced pendingWake
|   |       `-- stopping flag + interruption reason
|   |-- run/resume: start or join; stopping execution -> wait then run fresh
|   |-- wake: start idle key or merge pendingWake (input subsumes steer)
|   |-- interrupt: clear pending wake, signal owner; cleanup is asynchronous
|   |-- awaitIdle: await done and recheck for a successor
|   `-- Busy-period hooks supplied by SessionExecution
|       |-- started -> Bus.publish(Execution.Started) commit -> Store.claim
|       |   `-- -> report.started captures sequence and current Job generation
|       |-- drain -> SessionExecution's location-routing callback
|       `-- settled: terminal publication before done resolves
|           |-- -> report.prepare; user interruption -> Job.cancel
|           |-- -> Bus terminal + report.commit; then best-effort report.deliver
|           `-- Shutdown: publish Interrupted, preserve claim and running Job
|-- SubagentReport: captured helper, with periods Map<SessionID, Period>
|   |-- Period: startedSeq + optional bound Job generation
|   |-- prepare -> Job.prepareSubagentReport; returns settlement closures
|   |   |-- commit (inside Bus transaction) -> Store.release + Job report outbox
|   |   `-- deliver -> parent Inbox synthetic steer; acknowledge via Job
|   |       `-- -> coordinator.wake(parent), unless parent is reverted
|   `-- Missing parent cleans report; failed delivery retains recovery marker
`-- Location-routing drain callback
    |-- -> Store.get(sessionID) -> Instance.provide(session) -> Runner.drain
    |-- Complete: return to coordinator
    `-- Moved / Reloaded: reacquire graph, carry continuation and drain again
```

```
[SessionExecution: host-owned executi]
```

```
SessionRunnerLLM: one service in each cached location graph
[session/runner/{llm,step,publish-llm-event,retry}.ts]
|
|-- Captured SessionStep helper: dependencies, not a separate service/loop
|   `-- attempt: scoped work and settlement
|       |-- Snapshot capture fiber -> shared Snapshot service
|       |-- LLM event publisher: per-attempt progress and outcome record
|       |   `-- -> Bus: text/reasoning/tool/usage/error and settlement events
|       |-- Provider stream consumer -> LLMClient.stream(prepared request)
|       |   `-- Publish Tool.Called before launching local tool fiber
|       |-- toolRuns: call + scoped fiber + cooperative cancel handle
|       |   |-- -> prepared.executeTool -> captured Tool.Snapshot executor
|       |   `-- -> ToolOutput.truncate -> publisher.toolExecution
|       `-- Settlement: join/cancel tools, flush stream; durable final events
|           |-- User stop: cooperative cancellation with timeout; teardown interrupts
|           `-- Daemon handoff: can leave calls/step unsettled for restart recovery
|-- titles: scoped FiberMap keyed by SessionID
|   `-- Visible input on untitled root -> SessionTitle.generate (nonblocking)
`-- drain operation: per-call turn state and local routines
    |-- State: force, continuation, step, entering, stepped, promotable scope
    |-- Entry -> Inbox eligibility; Plugin.awaitActivation; settle stale calls/compactions
    |-- advanceToStep boundary routine
    |   |-- Closed location -> transport.close -> Reloaded result
    |   |-- Inbox move barrier -> transport.close + Bus.Moved -> Moved result
    |   |-- Inbox compaction barrier -> shared SessionCompaction
    |   |-- -> Context.select + Inbox.promote (queue at input boundary; steer between steps)
    |   |   `-- -> Context.load; launch title fiber when eligible
    |   `-- Idle boundary -> plugin idle hook; Complete if no more work
    `-- -> captured runStep routine (fresh state per invocation)
        |-- Assistant ID, retry state via SessionRunnerRetry.make, recovery flags
        |-- -> Context load/refresh + Compaction auto/precompute/overflow policy
        |-- -> Context.request.primary: prepared request; max steps disables tools
        |-- -> SessionStep.attempt; tool dispatch waits for plugin activation
        `-- Attempt outcome -> retry, compaction, output-limit recovery or continuation
```

```
[SessionRunnerLLM: one service in eac]
```
