# OpenCode · Phase 1 canvas · Recursive expansion · sample 1

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 2 · Expand canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/a90d36a3-4e85-4ddf-a4c3-994c3571ca51.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Restructure core component into canvas v2 · sample 1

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
|-- Capabilities: Config / Agent / Model / Plugin / Permission
|-- Environment: FileSystem / Shell / Snapshot
|-- Tool registry: built-ins, plugins, MCP and code-mode capabilities
|   `-- snapshot(permissions) -> definitions + execute capability
|-- SessionContext
|   |-- select -> session + agent + merged permissions + Tool snapshot
|   |   `-- Instructions: built-ins, discovery, skills, MCP, references, entries
|   |-- load -> resolved model + SessionHistory -> initial/active messages
|   `-- request -> shared SessionModelRequest (not privately owned)
|-- SessionModelRequest
|   |-- primary: plugin-shaped request + executeTool callback
|   `-- -> host SessionModelTransport.bind for session WebSocket options
|-- SessionCompaction
|   `-- estimate / compact / precompute: automatic, explicit and overflow paths
`-- SessionRunnerLLM (implements SessionRunner.Service)
    |-- titles: FiberMap keyed by sessionID; background title generation
    |-- drain / runStep closures: boundary and logical-step policy
    |   `-- -> shared context, compaction, inbox and request services
    `-- SessionStep helper (constructed once by this runner's layer)
        |-- Captures Bus / LLMClient / Snapshot / ToolOutput dependencies
        `-- attempt(): fresh scoped publisher, stream and tool-run records
```

```
[One cached location service graph (s]
```

```
SessionRunnerLLM boundary and logical-step policy
|
|-- drain invocation
|   |-- Local state: force, continuing, step, entering, stepped, promotable
|   |-- Entry: check work; await plugins; settle stale compactions/tool calls
|   |-- advanceToStep closure
|   |   |-- Closed location -> close transport; return Reloaded
|   |   |-- -> SessionInbox serialized inspection and control delivery
|   |   |   |-- move -> close transport; publish Moved; return Moved
|   |   |   `-- compaction -> preview history; explicit compact; inspect again
|   |   |-- Input boundary: queue on next turn; steer during continuation
|   |   |   |-- -> prepareContext: await plugins, select, prepare instructions
|   |   |   |-- -> promote eligible inbox input; load context
|   |   |   `-- -> titles FiberMap: generate title without blocking the model
|   |   `-- No work: idle hook after a model step may admit more input
|   |       `-- Otherwise Complete; no execution ownership lives here
|   `-- Loop: advanceToStep -> runStep -> increment step -> next boundary
|       `-- Can cross continuation and queued-turn boundaries in one drain
`-- runStep invocation (logical policy; not the attempt scope)
    |-- Local state: assistant ID, retry helper, recovery flags, loaded context
    |-- Context loop
    |   |-- First context from boundary; retries reload without promoting input
    |   |-- -> SessionCompaction.estimatePrompt / compact(auto) / precompute
    |   |   `-- Completed compaction -> fresh assistant ID and reload
    |   `-- -> baseTranscript -> context.request.primary
    |       |-- History + instructions + agent/model + selected tools
    |       |-- Plugin hooks shape request; transport supplies bound options
    |       `-- Step limit: toolChoice=none; keep tool definitions
    |-- -> SessionStep.attempt(prepared request + callbacks)
    |   |-- executeTool wrapper waits for plugin activation
    |   |-- retry callback -> retry helper + request retry hook
    |   `-- recoverOverflow callback -> compaction before durable output
    `-- Outcome handling
        |-- Completed -> continuation flag; precompute summary before idle
        |-- Retry -> wait; optionally replace assistant ID; reload context
        |-- RecoverFull -> retry with continuation recovery disabled
        |-- Compacted -> disable overflow recovery; new assistant ID; reload
        `-- OutputLimit -> bounded continuation or synthetic instruction
```

```
[SessionRunnerLLM boundary and logica]
```

```
SessionStep helper: attempt-local execution and settlement
|
|-- Captured service references (shared dependencies, not owned services)
|   `-- Bus / LLMClient / Snapshot / ToolOutput
`-- attempt() Effect scope
    |-- pendingStartSnapshot: scoped capture fiber overlaps provider request
    |-- Event publisher (createLLMEventPublisher)
    |   |-- Step record: started/output/failure/finish and continuation facts
    |   |-- Tool-state Map: called, settled, providerExecuted, progress, input
    |   |-- Text/reasoning fragments: ordinals, buffers and delta-flush fibers
    |   `-- -> Bus: text/reasoning/tool/step events update durable projections
    |-- toolRuns array: one record per locally executed call
    |   `-- call + scoped execution fiber + cooperative Cancel gate
    |-- Provider stream consumer -> LLMClient.stream(prepared request/options)
    |   |-- Await start snapshot before first publication
    |   |-- Publish each event; preserve per-source order, no shared writer queue
    |   |-- Local Tool.Called commits BEFORE forking execution
    |   |   |-- -> prepared.executeTool -> selected Tool snapshot.execute
    |   |   |   `-- Registry hooks/permissions; declines stay control failures
    |   |   `-- -> ToolOutput.truncate -> publisher.toolExecution
    |   |-- Provider-executed calls publish without a local execution fiber
    |   `-- Consume through stream end, not just finish; ensure publisher flush
    `-- Settlement (uninterruptible final publication; waits remain interruptible)
        |-- Await all local tool fibers; classify declines, defects, interrupts
        |-- Stop policy
        |   |-- User stop: signal tools awaiting Cancel; interrupt other tools
        |   |   `-- Up to 5 seconds to settle; interrupt remaining fibers
        |   `-- Teardown: interrupt all tools
        |-- Prepared daemon handoff, non-user interrupt, no declines
        |   `-- Leave calls/step unsettled for restart takeover; no step end
        |-- Before output: may return Compacted, RecoverFull or Retry
        |   `-- -> Runner-supplied overflow and retry callbacks
        |-- Settle failed/missing tools and assistant failures
        |-- -> Snapshot.capture/files + SessionUsage.record
        |   `-- -> Bus: final Step.Ended or failure with usage/snapshots/files
        `-- Return Outcome or propagate failure/interruption to runStep
```

```
[SessionStep helper: attempt-local ex]
```
