# OpenCode · Phase 1 canvas · Recursive expansion · sample 2

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 2 · Expand canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/a90d36a3-4e85-4ddf-a4c3-994c3571ca51.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:2:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Restructure core component into canvas v2 · sample 2

```
OpenCode session engine
|
|-- Server adapters (outside core session ownership)
|   |-- SessionHandler -> Session.Service
|   `-- EventFeed: bounded SSE subscriber queues
|       `-- <- Bus live events; disconnect releases only subscriber
|
|-- Host-scoped session services
|   |-- Session.Service (public API)
|   |   |-- create / fork / remove
|   |   |   |-- Children inherit location and default metadata/permissions
|   |   |   `-- remove -> stop, awaitIdle, cancel jobs, close transport, delete family
|   |   `-- Session.make(): shared handle factory
|   |       |-- forSession(id): reload state; no private conversation object
|   |       |-- get / messages / inbox -> shared projected state
|   |       |-- prompt: reconcile ID -> prepare -> admit durable inbox item
|   |       |   |-- Preparation succeeds before committing staged revert
|   |       |   `-- -> execution.wake unless resume === false
|   |       |-- revert / compact / move / permissions / agent / model controls
|   |       `-- resume / interrupt / wait -> SessionExecution
|   |
|   |-- SessionExecution
|   |   |-- SessionRunCoordinator
|   |   |   |-- executions: Map<sessionID, Execution>
|   |   |   |   `-- owner fiber, done Deferred, pendingWake, stop/reason state
|   |   |   |-- wake coalesces; run starts or joins; one owner per session
|   |   |   `-- interrupt acknowledges early; awaitIdle includes settlement
|   |   |-- Lifecycle hooks
|   |   |   |-- started -> Bus publication + Store.claim in one transaction
|   |   |   |-- drain -> Instance.provide(session) -> selected runner
|   |   |   |   `-- Moved / Reloaded -> reacquire graph and continue
|   |   |   `-- settled -> terminal commit; shutdown preserves claim
|   |   `-- SubagentReport coordinator
|   |       |-- -> Job generations; terminal commit retains owed report
|   |       `-- -> parent inbox synthetic item -> wake parent execution
|   |-- SessionRestart
|   |   |-- Startup sweep -> orphaned claims, retry budgets, owed reports
|   |   `-- At-least-once recovery; external effects can repeat
|   `-- Shared state services -> durable SQL
|
`-- LocationServiceMap
    |-- Cached service graphs keyed by canonical Location.Ref
    |-- Instance.provide(session) selects by session.location
    `-- Reload detaches routing; active steps retain borrowed graph
        `-- Borrow release permits scope finalization
```

```
[OpenCode session engine]
```

```
Durable state and shared projection services
|
|-- SQL storage (outlives requests and active executions)
|   |-- Per-session aggregate rows
|   |   |-- SessionTable: identity, location, parent/fork links, configuration
|   |   |   |-- Metadata, revert, tokens, cost and lifecycle timestamps
|   |   |   `-- time_suspended = execution claim; resume_attempts = retry budget
|   |   |-- SessionMessageTable: messages ordered by sequence
|   |   |   `-- SessionPartTable: ordered assistant text/reasoning/tool content
|   |   |-- SessionInboxTable: admitted work not yet delivered into history
|   |   |   |-- steer: eligible during continuation; queue: next-turn boundary
|   |   |   `-- compaction / move: control items
|   |   `-- InstructionStateTable + InstructionEntryTable: baselines/entries
|   `-- EventTable: optional retained payloads, not the projection store
|
|-- Bus: shared event publication and subscriptions
|   |-- Durable publication transaction
|   |   |-- Invoke registered projectors + optional operational commit hook
|   |   `-- Advance aggregate sequence; retain payload only when persist=true
|   `-- After commit -> volatile live subscribers
|-- SessionProjector: registers callbacks with Bus
|   |-- SessionMessageUpdater: folds step/text/reasoning/tool events
|   `-- -> SQL projections for session, history, inbox and instructions
|-- SessionInbox: shared admission/lifecycle service
|   |-- reconcile -> ID lifecycle checks; admit -> Bus publication
|   `-- Delivery -> projected history; pending items survive request exit
`-- SessionStore: shared projected-state access
    |-- get / messages / context -> SQL and SessionHistory
    |-- claim / release -> durable execution intent, distinct from busy status
    `-- Same projected state serves API readers and runner context

Session.log -> ordered aggregate history; replay needs retained event payloads
```

```
[Durable state and shared projection ]
```

```
One cached location service graph (shared by sessions at this location)
|
|-- SessionRunnerLLM (implements SessionRunner.Service)
|   |-- titles: FiberMap keyed by session ID (background title fibers)
|   |-- Control operations: drain / prepareContext / runStep
|   `-- SessionStep helper (constructed once by this runner)
|       `-- Captures shared Bus / LLMClient / Snapshot / ToolOutput references
|-- SessionContext (shared loader, not a per-session conversation)
|   |-- select(sessionID) -> Selection value
|   |   |-- Session + selected agent
|   |   |-- Tool snapshot: definitions + execute capability
|   |   |   `-- -> Tool.snapshot(merged agent/session permissions)
|   |   `-- Instructions: built-ins, discovery, skills, MCP, references, entries
|   |-- load(selection) -> Loaded value
|   |   |-- Selected values + resolved model
|   |   `-- Initial instructions + active history -> SessionHistory
|   `-- request reference -> shared SessionModelRequest service
|-- SessionModelRequest
|   `-- primary -> plugin hooks, request/options and snapshot-backed executeTool
|       `-- -> SessionModelTransport.bind for session WebSocket options
|-- SessionCompaction
|   |-- Background/precomputed summary state keyed by session ID
|   `-- compact / precompute; estimatePrompt is a module helper
|-- Tool registry
|   |-- Revision state: tools, definitions, namespaces; code-mode catalog cache
|   `-- snapshot(permissions) -> filtered capability used by context/request
|       `-- execute -> registry hooks and permission checks
|-- Shared capabilities: Config / Agent / Model / Plugin / Permission
`-- Environment services: FileSystem / Shell / Snapshot

Host Bus/Store/Inbox are shared dependencies; execution ownership stays outside.
```

```
[One cached location service graph (s]
```

```
SessionRunnerLLM control operations
|
|-- drain(input): one borrowed-graph invocation, not the execution owner
|   |-- Local boundary state: force, continuing, step, entering, stepped
|   |-- Startup -> await plugin activation; settle stale compactions/tool calls
|   `-- advanceToStep (closure over this drain's boundary state)
|       |-- Location closed -> close transport; return Reloaded
|       |-- -> SessionInbox: inspect eligible durable work under serialization
|       |   |-- Move -> deliver control + publish Moved; return Moved
|       |   `-- Manual compaction -> deliver marker; select/preview; compact
|       |-- Input boundary -> prepareContext; promote eligible inbox items
|       |   |-- Queued prompts at turn boundaries; steer during continuation
|       |   |-- Promoted top-level untitled input -> titles FiberMap
|       |   |   `-- -> SessionTitle.generate (does not block the model)
|       |   `-- -> SessionContext.load -> runStep; advance local step counter
|       `-- No work -> idle hook after model work; recheck inbox or Complete
|-- prepareContext(sessionID)
|   `-- -> plugin activation; SessionContext.select; InstructionState.prepare
`-- runStep(loaded, step): logical step policy
    |-- Local assistant ID, retry helper and recovery guards
    |-- Attempt loop
    |   |-- Retry -> reload context without promoting more inbox input
    |   |-- -> SessionCompaction: estimate / auto compact / precompute
    |   |   `-- Completed compaction -> new assistant ID and reload history
    |   |-- baseTranscript -> context.request.primary
    |   |   |-- History + instructions + agent/model + selected tools
    |   |   `-- Step limit -> toolChoice none; keep definitions for caching
    |   `-- -> SessionStep.attempt(prepared request, retry/recovery callbacks)
    `-- Outcome handling
        |-- Completed -> continue or finish; idle precompute when finished
        |-- Retry -> wait/backoff; optionally allocate fresh assistant ID
        |-- Compacted / RecoverFull -> guarded retry with refreshed context
        `-- OutputLimit -> bounded continuation; synthetic instruction if needed
```

```
[SessionRunnerLLM control operations]
```

```
SessionStep helper: scoped attempt execution
|
|-- Captured references -> Bus / LLMClient / Snapshot / ToolOutput
`-- attempt(input): owns transient streaming/tool work, not durable history
    |-- Pending start-snapshot fiber -> Snapshot.capture
    |-- Attempt-local event publisher (createLLMEventPublisher)
    |   |-- Step flags/record: started, output, failure, finish, continuation
    |   |-- Tool-state map: called, settled, provider-executed, progress
    |   |-- Text/reasoning fragments: ordinals, buffers, delta timers
    |   `-- -> Bus.publish: text/reasoning/tool/usage/step projections
    |-- toolRuns[]: local call + scoped fiber + cooperative cancel handle
    |-- Provider stream consumer -> LLMClient.stream(request, options)
    |   |-- Join start snapshot before first event; publish through stream end
    |   |-- Local Tool.Called commit precedes tool-fiber creation
    |   |   `-- Owned tool fiber
    |   |       |-- -> prepared.executeTool -> selected Tool snapshot.execute
    |   |       |   `-- Registry hooks / permissions; tools disabled at step limit
    |   |       `-- -> ToolOutput.truncate -> publisher.toolExecution
    |   `-- Provider-executed tools are published, not forked locally
    `-- Settlement (final durable publications are uninterruptible)
        |-- Mark streamed; join owned tool fibers before final step events
        |-- User stop -> cooperative tool cancel; interrupt remaining fibers
        |-- Declines / cancelled questions -> control failure, not tool output
        |   `-- Closed location can return continuation for graph handoff
        |-- Process-daemon handoff interruption -> leave calls/step unsettled
        |   `-- Next runner invocation settles stale work after restart
        |-- Before visible output -> overflow/full-request recovery or retry
        |-- Settle failures, missing hosted results and incomplete tool inputs
        |-- End snapshot + file changes + usage -> Step.Ended or step failure
        `-- Return Completed / Retry / RecoverFull / Compacted / OutputLimit
```

```
[SessionStep helper: scoped attempt e]
```
