# OpenCode · core → canvas seed · Vertical restructure · sample 3

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 1 · Core diagram → canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/b0f2d4d1-5ddc-452f-96ca-5cc5b17f0c3e.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:2:alternative`

Pinned prompt **Restructure core component into canvas** (v1).

## Restructure core component into canvas v1 · sample 2

```
OpenCode session engine - host scope
|
|-- Session.Service (public facade; session.ts)
|   |-- Session.make(): shared host-service bindings
|   |   `-- forSession(id): bound operations, not mutable conversation copies
|   |-- prompt(id, input)
|   |   |-- -> Store.get; Inbox.reconcile(messageID)
|   |   |-- -> Instance.provide: prepare; then commit staged revert; admit
|   |   `-- -> Execution.wake unless resume=false; return admission
|   |-- create / fork / revert / compact / move / permissions / agent / model
|   |   `-- -> shared services; children inherit location, default metadata/permissions
|   |-- get / list / messages / inbox / log
|   |   `-- -> Store / Inbox / Bus.log, keyed by the same sessionID
|   |-- resume / interrupt / wait -> SessionExecution
|   `-- remove: interrupt -> awaitIdle -> cancel jobs -> close transport
|       `-- delete parent, then recursively remove children
|
|-- SessionExecution (host-owned execution service)
|   |-- SessionRunCoordinator
|   |   `-- executions: Map<sessionID, Execution> (process-local)
|   |       |-- owner fiber + done Deferred + scope + pendingWake
|   |       |-- stopping + interruptionReason
|   |       `-- one busy period per session; sessions run concurrently
|   |-- Lifecycle hooks installed on coordinator
|   |   |-- started -> Bus publication + Store.claim in one transaction
|   |   |-- drain -> Instance.provide(session) -> SessionRunner.drain
|   |   |   `-- Moved / Reloaded: reacquire location and continue
|   |   `-- settled -> terminal publication + claim release / report commit
|   |       `-- shutdown interruption preserves claim instead
|   |-- SubagentReport helper (owned here; Job service is shared)
|   |   `-- durable owed report -> parent Inbox synthetic steer -> wake parent
|   `-- wake coalesces; resume runs/joins; interrupt acknowledges early
|       `-- ownership and awaitIdle extend through cleanup + settlement
|
|-- Shared host services (dependencies, not children of a session handle)
|   |-- Store / Inbox / Bus / Database: durable state and projections
|   |-- Job / SessionModelTransport: generation reports and session transport
|   |-- SessionRestart: explicitly invoked orphan-claim recovery
|   |   `-- durable retry budget -> Execution.wake; at-least-once effects
|   `-- Instance selector -> LocationServiceMap.get(session.location)
|
`-- LocationServiceMap (host-owned cache)
    `-- Location.Ref -> borrowed location service graph
        |-- shared capabilities + SessionContext / Compaction / Runner
        `-- reload detaches routing; borrowed steps retain old graph until handoff
```

```
[OpenCode session engine - host scope]
```

```
Durable state and publication (shared host subsystem)
|
|-- Database: session aggregate retained independently of execution
|   |-- SessionTable (session/sql.ts): identity, project and location
|   |   |-- parent_id for children; fork_session_id + boundary for forks
|   |   |-- agent/model, permissions, metadata, revert, tokens/cost, times
|   |   `-- execution claim: time_suspended; durable resume_attempts
|   |-- SessionMessageTable: ordered history
|   |   `-- SessionPartTable: assistant text/reasoning/tool calls/results
|   |-- SessionInboxTable: pending inputs and compaction/move controls
|   |   |-- steer: eligible mid-continuation; queue: next-turn boundary
|   |   `-- promotion consumes pending work into projected history
|   `-- InstructionStateTable + InstructionEntryTable: instruction state
|
|-- Bus.publish(SessionEvent.*) (bus.ts)
|   |-- durable publication transaction
|   |   |-- aggregate sequence + registered SessionProjector callbacks
|   |   |   `-- SessionMessageUpdater folds stream/tool events into SQL
|   |   |-- optional local commit callback (claim/release/report)
|   |   `-- EventTable payloads only if configured({ persist: true })
|   `-- post-commit live notification -> observers
|
|-- SessionStore (session/store.ts): get / messages / context / claims
|   `-- reads projections -> API snapshots and runner context/history
|-- SessionInbox (session/inbox.ts): reconcile / admit / promote
|   `-- publishes durable admission/delivery; IDs checked against lifecycle
`-- Job service's durable report state (separate from session aggregate)
    `-- terminal commit retains owed child report; delivery targets parent Inbox
```

```
[Durable state and publication (share]
```

```
Location service graph (instance.ts; location-services.ts)
|
|-- Shared location capabilities
|   |-- Config / Agent / Model / Plugin / Permission
|   |-- FileSystem / Shell / Snapshot / ToolOutput
|   `-- Tool registry: plugin + MCP + code-mode capabilities and hooks
|       `-- snapshot(permissions): advertised definitions + execute
|
|-- SessionContext (session/context.ts)
|   |-- select -> Store.get + Agent + merged permissions -> Tool.snapshot
|   |-- instructions: built-ins / discovery / skills / MCP / references / entries
|   `-- load -> resolved model + SessionHistory -> active messages / initial text
|-- SessionModelRequest: baseTranscript + primary -> prepared request
|   `-- plugin hooks shape request; -> shared SessionModelTransport.bind
|-- SessionCompaction: estimate / compact / precompute
|   `-- context pressure, explicit control and overflow use this service
|
`-- SessionRunnerLLM implements SessionRunner (session/runner/llm.ts)
    |-- SessionStep.make(): captured dependencies and attempt operation
    |-- drain(sessionID): continuation loop
    |   |-- await plugin activation; settle stale compactions/tool calls
    |   |-- advanceToStep -> Inbox controls or eligible input promotion
    |   |   `-- no work: idle hook may admit input; otherwise Complete
    |   |-- -> Context.select/load + Compaction + ModelRequest.primary
    |   |   `-- agent step limit: disable calls but retain tool definitions
    |   `-- runStep -> attempt outcome: retry / recover / compact / continue / finish
    |       `-- retry refreshes context without promoting more input
    `-- SessionStep.attempt scope (session/runner/step.ts)
        |-- attempt-local publisher + snapshot capture + tool-fiber collection
        |-- -> LLMClient.stream(prepared.request, options)
        |   |-- consume through stream end, not just finish event
        |   `-- publisher -> Bus -> projected text/reasoning/usage/tool events
        |-- local tool call: publish Tool.Called, then fork scoped execution
        |   |-- -> prepared.executeTool -> selected Tool.Snapshot.execute
        |   |-- declines/cancelled questions remain control failures
        |   `-- -> ToolOutput.truncate -> publisher.toolExecution -> Bus
        `-- await tool settlement before final step events
            |-- user stop: cooperative cancellation, then interrupt remainder
            `-- daemon handoff can leave work unsettled for restart recovery
```

```
[Location service graph (instance.ts;]
```

```
Server boundary and observation (outside session ownership)
|
|-- SessionHandler (server/src/handlers/session.ts)
|   `-- request handlers -> Session.Service; submission does not own run
|-- Snapshot reads -> Session.get / messages / inbox -> projected state
|-- Historical log -> Session.log -> Bus.log ordered aggregate history
|   `-- historical replay requires retained event payloads
`-- EventFeed (server/src/event-feed.ts)
    |-- observes Bus.listen; Bus.subscribe also offers volatile live events
    |-- subscriber map -> bounded queues -> encoded SSE frames
    |   `-- slow subscriber fails on overflow (default capacity 4096)
    `-- disconnect releases subscriber, not session execution
```

```
[Server boundary and observation (out]
```
