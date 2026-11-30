# OpenCode · P2 sample 3 · Recursive expansion · sample 1

[E16 · Name the subsystems before expanding them](../E16.md) · [Experiment overview](../README.md)

P3 · Second expansion · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/6124af03-383b-4fef-9856-1f0f64e08b37.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## OpenCode · P3 sample 1

```
OpenCode: session-centered runtime
Paths: packages/core/src. Indentation = ownership; -> = use of a peer.
|
|-- HTTP SessionHandler [packages/server/src/handlers/session.ts]
|   `-- -> Session.Service; transfer/stats/instructions also have direct adapters
`-- Host scope: shared services, not one service graph per Session
    |-- Session.Service [session.ts]
    |   |-- Captured Session.make() handle factory [session/session.ts]
    |   |   `-- forSession(id): bound operations; reload -> SessionStore
    |   |       |-- prompt -> Instance.provide -> SessionPrompt.prepare
    |   |       |   |-- -> Plugin.awaitActivation / session.prompt hook
    |   |       |   `-- prepare succeeds -> revert commit -> Inbox.admit; wake unless resume=false
    |   |       |-- skill/shell/synthetic -> prepared input or completion events
    |   |       |-- rename/archive/permissions/model/agent -> Bus events
    |   |       |-- compact -> Inbox barrier; interrupt/wait -> SessionExecution
    |   |       `-- revert stage/clear -> Snapshot; commit -> history-boundary event
    |   |-- create/fork/list/messages/log; command/diff/move adapters
    |   |   |-- create -> Project.resolve -> Bus.Created
    |   |   |   `-- Child uses parent location; metadata/permissions default to parent
    |   |   `-- reads/log -> SessionStore/Bus; command -> SessionCommand
    |   |-- generate adapter -> Instance.provide -> SessionGenerate helper
    |   |   `-- Auxiliary request; admits no input; publishes usage accounting
    |   `-- remove -> interrupt + awaitIdle -> Job.cancelSession -> transport.close
    |       `-- Clear environment; delete parent and its log before recursively removing children
    |-- SessionExecution [session/execution.ts; detail: execution]
    |   `-- Owns run/report coordinators; drain callback -> borrowed SessionRunner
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
        |-- Canonical Location.Ref cache; Instance.provide borrows entries
        |-- invalidate: detach routing -> LocationLifecycle.shutdown
        |   `-- Borrowed graph remains until running work releases it
        `-- Cached Instance graphs [instance.ts]: shared by sessions at each location
            |-- LocationLifecycle: close Permission/Form/Rpc interactions; publish shutdown
            |-- SessionRunnerLLM [session/runner/llm.ts; detail: runner]
            |   `-- Owns title fibers and SessionStep helper; uses sibling context/compaction
            |-- Context/model/tool services [detail: requests]
            |-- SessionCompaction: summary/precompute; manual/auto/overflow
            |   `-- -> Context/request + LLM; summary events -> Bus
            |-- SessionTitle -> auxiliary model requests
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

```
SessionExecution: host-owned execution machinery
[session/execution.ts; session/run-coordinator.ts; session/execution/subagent-report.ts]
|
|-- SessionRunCoordinator (constructed in SessionExecution's scope)
|   |-- Scoped FiberSet runtime
|   |-- executions: Map<SessionID, Execution>
|   |   `-- Execution: one process-local busy period per session
|   |       |-- owner fiber + done Deferred for joiners
|   |       |-- scope + pendingWake: coalesced input/steer doorbell
|   |       `-- stopping + interruptionReason
|   |-- Operations over that map
|   |   |-- run: start or join; stopping execution -> await then run fresh
|   |   |-- wake: start or ring doorbell; input scope subsumes steer
|   |   |-- interrupt: clear old wakes; acknowledge before cleanup completes
|   |   `-- settle: resolve joiners; late wake starts successor; awaitIdle rechecks
|   `-- Captured lifecycle callbacks
|       |-- started -> Bus.Execution.Started + Store.claim in one transaction
|       |   `-- -> report.started: bind startedSeq and current Job generation
|       |-- drain(sessionID): reload -> Store; borrow -> Instance.provide(session)
|       |   |-- -> SessionRunner.drain (location peer, not owned here)
|       |   `-- Moved/Reloaded -> reload placement and reacquire graph; carry continuation
|       `-- settled: one terminal observation per busy period
|           |-- Shutdown interruption -> publish Interrupted; preserve claim and running Job
|           `-- Other outcomes -> report.prepare -> Bus terminal with settlement.commit
|               `-- After commit -> settlement.deliver (best effort; outbox survives failure)
`-- SubagentReport coordinator
    |-- periods: Map<SessionID, {startedSeq, boundGeneration}>
    |-- prepare: consume period -> Job.prepareSubagentReport
    |   `-- Settlement closure
    |       |-- commit -> Store.release + Job report outbox in terminal transaction
    |       `-- deliver -> parent Inbox synthetic steer input; acknowledge via Job
    |           `-- -> coordinator.wake(parent), unless reverted or missing
    `-- Uses shared Store/Job/Inbox; owns no durable tables or Job fibers
```

```
[SessionExecution: host-owned executi]
```

```
SessionRunnerLLM: one service per cached location graph
[session/runner/llm.ts; step.ts; retry.ts]
|
|-- titles: scoped FiberMap<SessionID, fiber>
|   `-- Visible input for untitled root -> SessionTitle.generate; only if missing
|-- drain invocation: turn-local state, not a service per Session
|   |-- step, force, continuing, entering, stepped and promotable
|   |-- Entry -> Plugin.awaitActivation; settle stale compactions and tool calls
|   `-- advanceToStep closure + turn loop
|       |-- Closed location -> transport.close -> return Reloaded to Execution
|       |-- Inbox controls -> manual compaction or move; move returns Moved
|       |-- -> Context.select / InstructionState.prepare -> Inbox.promote -> Context.load
|       |-- Idle after a step -> idle hook; recheck Inbox before Complete
|       `-- Ready -> runStep; update turn state and repeat boundary
|-- runStep invocation: logical-step policy and retry loop
|   |-- assistantMessageID, initial context, recovery flags and retryAttempt
|   |-- SessionRunnerRetry helper: constructed for this logical step
|   |   `-- decide/wait -> retry hook / Bus.RetryScheduled; delay before retry
|   `-- Attempt preparation loop
|       |-- -> Context + Compaction: auto, precompute and overflow callback
|       |-- Retry refreshes context without promoting input; max steps -> toolChoice=none
|       |-- Prepared value: request/options/retry/executeTool; drops hook event copy
|       |   `-- executeTool wrapper -> activation gate -> captured Tool.Snapshot executor
|       `-- -> steps.attempt; interpret outcome -> retry/compact/continue or fail
`-- steps: SessionStep helper captured once (not a service or loop)
    |-- Captured references -> Bus, LLMClient, Snapshot, ToolOutput
    `-- attempt invocation: scoped resources, not shared between attempts
        |-- pendingStartSnapshot fiber -> Snapshot.capture
        |-- publisher: createLLMEventPublisher closure [detail: runner-publisher]
        |-- Provider consumer + toolRuns + settlement [detail: runner-attempt]
        `-- Outcomes -> runStep: Completed/Retry/RecoverFull/Compacted/OutputLimit
```

```
[SessionRunnerLLM: one service per ca]
```

```
SessionStep.attempt: scoped execution and settlement
[session/runner/step.ts; publisher internals: runner-publisher]
|
|-- Invocation inputs: prepared request, model, IDs and runner callbacks
|   `-- executeTool already wraps activation; retry/overflow policy stays in runner
|-- pendingStartSnapshot: scoped capture fiber
|   `-- -> Snapshot.capture; overlaps request; joined before first provider event
|-- publisher handle -> owned per-attempt closure [detail: runner-publisher]
|-- providerStream: consumer of LLMClient.stream(request, options)
|   |-- Publish each event -> publisher; ignore events after providerFailed
|   |-- Tool.Called publication completes before local execution is forked
|   |   `-- providerExecuted calls have no local fiber; results arrive in stream
|   `-- Read through stream end; ensuring -> publisher.flush
|-- toolRuns: array of local call records
|   `-- Each record
|       |-- call: provider ToolCall
|       |-- cancel: Deferred gate + listener count + cancelled flag
|       |   `-- trigger signals cooperative stop only if a tool is listening
|       `-- scoped execution fiber
|           |-- Reject calls when toolChoice=none
|           |-- -> prepared.executeTool -> activation gate -> advertised Tool.Snapshot
|           |-- progress callback -> publisher.progress
|           `-- -> ToolOutput.truncate -> publisher.toolExecution; Tool.Error -> failTool
`-- Settlement block: uninterruptible bookkeeping, interruptible stream/tool waits
    |-- Stop on interrupt: user -> signal listeners; immediately interrupt other tools
    |   `-- Wait up to 5 seconds, then interrupt remaining tools; collect exits
    |-- Join tools before terminal events; classify declines, interruption and defects
    |-- Non-user daemon handoff interrupt, no declines -> leave step/calls unsettled
    |-- Recovery/retry callbacks -> runner; transparent recovery only before output
    |-- -> publisher: record failures; fail unsettled or incomplete calls
    |-- Finish or failure -> Snapshot.capture/files + SessionUsage.record
    |   `-- -> publisher.publishStepFailure or direct Bus Step.Ended
    `-- Return Outcome to runStep, or propagate failure/interruption
```

```
[SessionStep.attempt: scoped executio]
```

```
Per-attempt LLM event publisher: durable-event adapter, not a tool executor
[session/runner/publish-llm-event.ts; createLLMEventPublisher(bus, input)]
|
|-- Captured inputs: Bus.publish, IDs, model metadata, start time, pending snapshot
|-- Step state: started/first-token/output/provider-failure flags, failure and finish
|   |-- startAssistant -> await pending snapshot -> publish Step.Started once
|   |-- streamed / firstToken -> publish Step.Streamed / Step.FirstToken
|   `-- record() -> immutable StepRecord consumed by attempt settlement
|       `-- needsContinuation derives from local called or settled tool states
|-- tools: Map<callID, ToolState> (state only; fibers belong to attempt)
|   `-- Each state: name, called/settled/providerExecuted, progress, input excerpt
|       |-- Input excerpt bounded to 2048 characters; retains total length
|       `-- malformed flag -> differentiated malformed/truncated/incomplete failure
|-- Fragment accumulators: text, reasoning and toolInput
|   `-- Each accumulator: chunks Map + nextOrdinal + start/append/end/flush closures
|       `-- Fragment: ordinal, values, pending text, native metadata, optional timer
|           |-- Text/reasoning timer: provider-child fiber; batches deltas every 100ms
|           |-- End -> interrupt timer, publish remaining delta and full content
|           `-- Tool input end -> persist full arguments; retain bounded error excerpt
`-- Publishing closures over this state
    |-- publish(LLMEvent): uninterruptible event mapping -> Bus
    |   |-- New content block -> publish pending deltas before block start
    |   |-- Tool.Called / provider-hosted Tool.Success or Tool.Failed
    |   `-- step-finish -> flush fragments; store finish/usage (not Step.Ended)
    |-- progress / toolExecution <- local tool fibers; -> Bus tool events
    |-- flush / failTool / failUnsettledTools / failIncompleteTools
    |-- failAssistant records failure; publishStepFailure -> Bus Step.Failed
    `-- Concurrency: synchronous check-and-mark; per-source order, no writer queue
```

```
[Per-attempt LLM event publisher: dur]
```
