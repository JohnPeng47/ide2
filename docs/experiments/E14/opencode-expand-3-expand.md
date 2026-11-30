# OpenCode · Phase 1 canvas · Recursive expansion · sample 3

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 2 · Expand canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/a90d36a3-4e85-4ddf-a4c3-994c3571ca51.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:3:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Restructure core component into canvas v2 · sample 3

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
|-- Shared location capabilities (not owned by the runner)
|   |-- Config / Agent / Model / Plugin / PluginHooks / Permission
|   |-- FileSystem / Shell / Snapshot / ToolOutput
|   |-- Tool registry: built-ins, plugins, MCP and code-mode
|   |   `-- snapshot(permissions) -> definitions + execute capability
|   |-- SessionContext
|   |   |-- select -> session, agent, merged permissions, tools, instructions
|   |   |   `-- Built-ins, discovery, skills, MCP, references, stored entries
|   |   |-- load -> resolved model + SessionHistory -> initial/active messages
|   |   `-- request -> shared SessionModelRequest
|   |-- SessionModelRequest
|   |   `-- primary -> plugin hooks; session transport binds options
|   `-- SessionCompaction
|       `-- estimate / compact / precompute: automatic, explicit, overflow
|
`-- SessionRunnerLLM (implements SessionRunner.Service)
    |-- Captured references -> shared capabilities, Bus, Store, SQL, Job
    |-- titles: FiberMap keyed by sessionID -> SessionTitle.generate
    |-- drain invocation: continuation/boundary state (expanded separately)
    |   |-- advanceToStep -> inbox delivery + SessionContext.select/load
    |   `-- runStep -> compaction + request.primary -> steps.attempt
    `-- steps: SessionStep.make() helper (not another service)
        |-- Captures Bus / LLMClient / Snapshot / ToolOutput references
        `-- attempt invocation: scoped publisher + tool fibers + settlement
```

```
[One cached location service graph (s]
```

```
SessionRunnerLLM: one drain invocation
|
|-- Invocation-local boundary state
|   |-- force / continuing / step / entering / stepped / promotable
|   `-- Entry -> await plugin activation; settle stale compactions/tool calls
|-- advanceToStep boundary loop
|   |-- Location closed -> close transport; return Reloaded + continuation
|   |-- Serialized inbox inspection -> deliver eligible controls
|   |   |-- move -> close transport; publish Moved; return continuation
|   |   `-- compaction -> select context; preview history; compact manually
|   |-- No eligible work -> idle hook may admit input; otherwise Complete
|   `-- Ready context
|       |-- prepareContext -> await plugins; select; InstructionState.prepare
|       |-- Promote input: steer during continuation; queue at turn boundary
|       |   `-- Newly visible root input -> runner's title FiberMap
|       `-- SessionContext.load -> model + durable history
`-- runStep invocation: logical-step policy
    |-- Local assistantMessageID + SessionRunnerRetry helper
    |-- Recovery flags + retryAttempt + first loaded context
    `-- Attempt loop
        |-- Retry reloads context without promoting more inbox work
        |-- -> SessionCompaction: estimate, auto compact, precompute
        |   `-- Compaction can replace history and reset assistant ID
        |-- Prepared request
        |   |-- baseTranscript: history + instructions + agent/model + tools
        |   |-- -> context.request.primary: plugin shaping + transport options
        |   |-- Step limit: disable calls, retain definitions for cached prefix
        |   `-- Keep request/options/retry/executeTool, not the hook transcript
        |-- -> runner's steps.attempt(prepared, recovery callbacks)
        |   `-- executeTool waits for plugin activation before delegation
        `-- Outcome handling
            |-- Completed -> continue boundary loop or finish this turn
            |-- Retry -> wait; optionally allocate a fresh assistant ID
            |-- RecoverFull / Compacted -> bounded recovery and context reload
            `-- OutputLimit -> bounded continuation; may publish synthetic text
```

```
[SessionRunnerLLM: one drain invocati]
```

```
SessionStep helper: one scoped attempt invocation
|
|-- Attempt-owned state
|   |-- pendingStartSnapshot fiber -> Snapshot.capture (overlaps request)
|   |-- Event publisher (createLLMEventPublisher)
|   |   |-- StepRecord: output, failure, finish/usage, continuation facts
|   |   |-- Tool-state map + text/reasoning/tool-input fragment buffers
|   |   |   `-- Ordinals and batched deltas; flush at stream boundaries
|   |   `-- -> Bus: content/tool/step events -> shared projections/live feed
|   `-- toolRuns[] (local calls only)
|       `-- Each run: ToolCall + execution fiber + cancel gate
|-- Provider stream consumer -> LLMClient.stream(prepared request/options)
|   |-- Consume through stream end, not merely the finish event
|   |-- Await start snapshot before first publication
|   |-- Publish Tool.Called before forking local tool execution
|   |   `-- Tool fiber
|   |       |-- prepared.executeTool -> selected Tool snapshot.execute
|   |       |   `-- Registry hooks + permissions; declines remain control failures
|   |       `-- ToolOutput.truncate -> publisher -> next-step history
|   `-- Provider-hosted results -> publisher; no local execution fiber
`-- Settlement (final durable publications are uninterruptible)
    |-- Flush publisher; mark stream complete; await all tool exits
    |-- stopTools on interruption
    |   |-- User stop -> signal listening cancel gates; interrupt other tools
    |   `-- Wait up to 5 seconds, then interrupt remaining tools
    |-- Daemon handoff interruption (not user stop, no declines)
    |   `-- Leave calls and step unsettled for restart recovery
    |-- Before visible output -> overflow callback / transport recovery
    |-- Classify failures, declines and missing/incomplete tool results
    |-- End snapshot -> file changes; usage -> tokens/cost
    |   `-- Publish Step.Ended / Step.Failed after tool settlement
    `-- Return Outcome or fail/interrupt -> runner owns next-step policy
```

```
[SessionStep helper: one scoped attem]
```
