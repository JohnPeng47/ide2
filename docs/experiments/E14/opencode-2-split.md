# OpenCode · core → canvas seed · Vertical restructure · sample 2

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 1 · Core diagram → canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/b0f2d4d1-5ddc-452f-96ca-5cc5b17f0c3e.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v1).

## Restructure core component into canvas v1 · sample 1

```
OpenCode session engine: host-scoped composition
|
|-- Session.Service: public boundary
|   |-- Session.make(): shared-service closures
|   |   `-- forSession(id): ID-bound handles; read current stored state
|   |       |-- get / messages / inbox -> durable readers
|   |       |-- prompt: reconcile ID -> prepare -> admit
|   |       |   |-- -> Instance.provide(session) for preparation
|   |       |   |-- Commit staged revert only after preparation succeeds
|   |       |   `-- -> SessionExecution.wake unless resume === false
|   |       |-- resume / interrupt / wait -> SessionExecution
|   |       `-- revert / compact / permissions / agent / model controls
|   |-- create / fork / move / list
|   |   `-- -> publish changes or read projected state
|   |-- remove: interrupt -> awaitIdle -> cancel jobs -> close transport
|   |   `-- Delete parent, then recursively remove children
|   `-- log -> Bus aggregate history; requires retained event payloads
|
|-- SessionExecution: process-local execution owner
|   |-- SessionRunCoordinator
|   |   |-- executions: Map<sessionID, Execution>
|   |   |   `-- Execution: one busy period per session
|   |   |       |-- owner fiber + done Deferred
|   |   |       `-- pendingWake / scope / stopping / interruptionReason
|   |   |-- wake coalesces; run starts or joins; sessions run concurrently
|   |   |-- started hook -> Bus: Started + durable claim atomically
|   |   `-- settled hook -> terminal publication after cleanup
|   |       `-- awaitIdle includes settlement and late-wake successors
|   |-- drain dispatch -> Instance.provide(session) -> SessionRunner
|   |   `-- Moved / Reloaded: reload session, reacquire graph, continue
|   `-- SubagentReport helper
|       |-- -> shared Job generations and durable report outbox
|       `-- Terminal commit releases claim; delivery -> parent inbox + wake
|
|-- SessionRestart: separately invoked startup recovery service
|   `-- -> orphan claims + retry budget + owed reports; at-least-once
|
|-- Durable state and publication subsystem
|   `-- Shared Bus / SessionProjector / SessionStore / SessionInbox / SQL
|
|-- LocationServiceMap: shared cache keyed by canonical Location.Ref
|   `-- Instance.provide(session) borrows the session's location graph
|
|-- SessionModelTransport: global service with session-bound transport
`-- Job: shared execution generations and completion-report storage
```

```
[OpenCode session engine: host-scoped]
```

```
Durable state and publication subsystem
|
|-- SQL: session aggregate survives inactive execution and restart
|   |-- SessionTable: sessionID, project and location identity
|   |   |-- agent / model / permissions / metadata / revert / usage / times
|   |   |-- parent_id: child-session relationship
|   |   |-- fork_session_id + fork_boundary: separate fork provenance
|   |   `-- time_suspended: execution claim; resume_attempts: retry budget
|   |-- SessionMessageTable: ordered messages
|   |   `-- SessionPartTable: text / reasoning / tool calls and results
|   |-- SessionInboxTable: durable pending work
|   |   |-- steer: eligible during continuation
|   |   `-- queue: next-turn boundary; compaction/move: control items
|   `-- InstructionStateTable + InstructionEntryTable: durable instructions
|
|-- Bus: shared event publication and observation
|   |-- Durable publication transaction
|   |   |-- -> registered SessionProjector handlers
|   |   |-- Aggregate sequence + projections + optional commit callback
|   |   `-- EventTable payload retention only when persist is enabled
|   `-- After commit -> volatile live subscribers
|-- SessionProjector: registered projection handlers
|   `-- SessionMessageUpdater folds step/text/reasoning/tool events
|       `-- -> SQL messages and parts
|-- SessionInbox: admission and lifecycle operations -> Bus + SQL
`-- SessionStore: get / messages / context over projected SQL
    `-- Same durable state serves API readers and runner requests
```

```
[Durable state and publication subsys]
```

```
LocationServiceMap: cached, scoped capability graphs
|
`-- Per canonical Location.Ref: shared by sessions at that location
    |-- Config / Agent / Model / Plugin / Tool / Permission
    |-- FileSystem / Shell / Snapshot / instruction providers
    |-- SessionContext: select + load
    |   |-- -> SessionStore and SessionHistory: coherent projected history
    |   |-- Agent + merged permissions -> Tool.snapshot
    |   |-- Built-ins/discovery/skills/MCP/references/entries -> instructions
    |   `-- Resolved model + instructions + history -> loaded context
    |-- SessionCompaction: shared compaction service
    |   `-- Automatic pressure / explicit control / provider overflow
    |-- SessionModelRequest: request shaping and tool-execution callbacks
    |   |-- History + instructions + model + tools -> plugin-shaped request
    |   `-- -> global SessionModelTransport for session transport binding
    `-- SessionRunnerLLM: implements SessionRunner.Service
        |-- drain: invocation state, not another persistent session object
        |   |-- Await plugin activation; settle stale tools/compactions
        |   |-- advanceToStep -> deliver controls or promote eligible inbox
        |   |   `-- No work: idle hook may admit input; otherwise Complete
        |   |-- -> SessionContext.select + load
        |   |-- runStep: logical-step policy
        |   |   |-- -> SessionCompaction estimate / compact / precompute
        |   |   |-- -> baseTranscript -> context.request.primary
        |   |   |-- Step limit: disable calls, retain tool definitions
        |   |   `-- -> SessionStep.attempt -> outcome
        |   |       `-- Retry/recover/compact/continue/finish; retry reloads
        |   |           context without promoting another inbox item
        |   `-- Location closed or moved -> return handoff to execution
        `-- SessionStep helper: captured dependencies, not a separate service
            `-- attempt scope
                |-- Snapshot capture + event publisher + tool-run records
                |-- Provider stream -> LLMClient.stream; consume to end
                |   `-- publisher -> Bus -> durable session projections
                |-- Local tool call: publish Tool.Called, then fork execution
                |   |-- prepared.executeTool -> Tool.Snapshot.execute
                |   |-- Registry supplies plugin/MCP/code-mode capabilities
                |   |-- Declined permissions/questions remain control failures
                |   `-- ToolOutput.truncate -> publisher -> next-step history
                `-- Settle tools before final step events
                    `-- User stop: cooperative cancellation, then interruption

Reload lifecycle: detach old cache routing and signal shutdown
`-- Borrowed graphs remain alive until handoff/release; scopes free resources
```

```
[LocationServiceMap: cached, scoped c]
```

```
Server and client observation: outside execution ownership
|
|-- SessionHandler -> Session.Service
|   |-- Commands submit work; HTTP request does not own the agent run
|   |-- get / messages / inbox -> projected snapshots
|   `-- log -> ordered aggregate history, if payloads were retained
`-- EventFeed -> SSE clients
    |-- -> Bus live observation; not historical replay
    |-- Per-subscriber bounded queues
    |   `-- Overflow fails slow subscribers rather than growing memory
    `-- Disconnect releases subscription, not session execution
```

```
[Server and client observation: outsi]
```
