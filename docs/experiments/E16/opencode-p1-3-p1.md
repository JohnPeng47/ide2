# OpenCode · core tree · P1 · Generate canvas · sample 3

[E16 · Name the subsystems before expanding them](../E16.md) · [Experiment overview](../README.md)

P1 · Generate canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/7c60844e-b9e9-4def-8e84-5277801c7317.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v1).

## OpenCode · P1 sample 3

```
OpenCode session runtime [packages/core/src; fe355244]
|
|-- HTTP SessionHandler [packages/server/src/handlers/session.ts]
|   `-- -> Session.Service; log streams replayable progress
|-- Host-scoped services (shared, not owned by individual sessions)
|   |-- Session.Service [session.ts]
|   |   |-- create/fork/list/messages/log
|   |   |   `-- -> Project.resolve; Bus events; SessionStore reads / Bus.log
|   |   |-- Session.make() facade [session/session.ts]
|   |   |   `-- forSession(id): lightweight handles; reload -> SessionStore
|   |   |       |-- prompt: -> Instance.provide(session)
|   |   |       |   |-- -> SessionPrompt.prepare: activation gate + prompt hook
|   |   |       |   `-- commit staged revert; -> Inbox.admit; -> Execution.wake
|   |   |       |-- rename/archive/permissions/model/agent -> Bus events
|   |   |       `-- shell/skill/compact/interrupt -> input/events/execution
|   |   |-- command -> SessionCommand -> Command.execute; generate -> SessionGenerate
|   |   `-- remove: interrupt + awaitIdle -> Job.cancelSession -> transport.close
|   |       `-- delete parent + event log, then recursively remove children
|   |-- SessionExecution [session/execution.ts]
|   |   |-- SessionRunCoordinator (constructed here) [session/run-coordinator.ts]
|   |   |   |-- Per-session execution: fiber, completion waiters, pending wake
|   |   |   `-- One busy period per ID in this process; sessions run concurrently
|   |   |-- SubagentReport coordinator [session/execution/subagent-report.ts]
|   |   |   `-- -> Job settlement/outbox + parent Inbox; then wake parent
|   |   `-- drain: -> Instance.provide(session) -> selected SessionRunner
|   |       `-- Started -> durable claim; terminal releases except shutdown
|   |-- Job / SubagentJob [job.ts; session/subagent-job.ts]
|   |   |-- Job owns work fibers, cancellation and recovery/report records
|   |   `-- SubagentJob.start -> Job.start -> Execution.resume(child)
|   |-- SessionRestart [session/execution/restart.ts]
|   |   `-- Explicit boot sweep -> claims/jobs -> resume or completion notices
|   |-- Schedule [schedule.ts; schedule/check.ts; schedule/sql.ts]
|   |   `-- Persisted schedules + leased loop -> unattended checks -> Session.prompt
|   |-- SessionModelTransport [session/model-transport.ts]
|   |   `-- Per-session connections/exchanges; bind/close/closeAll
|   |-- Shared persistence and admission [expanded: durable]
|   `-- Project / Credential / PersistentPty (shared supporting services)
|-- LocationServiceMap (host cache) [location-services.ts; location-service-map.ts]
|   |-- Canonical Location.Ref keys; invalidate detaches routing before shutdown
|   `-- Borrowed Instance graph [instance.ts; instance/service.ts]
|       |-- LocationLifecycle: closes Permission/Form/Rpc on shutdown
|       |   `-- Borrowers keep old graph alive until release; runner hands off
|       |-- SessionRunnerLLM implements SessionRunner [session/runner/llm.ts]
|       |   |-- Title fiber map (one auxiliary title task per session)
|       |   |-- drain/runStep: -> activation gate; Inbox promotion; Context load
|       |   |   `-- -> Compaction; retry/max-step policy; stale-call settlement
|       |   |-- SessionStep closure (constructed here) [session/runner/step.ts]
|       |   |   `-- attempt: one provider attempt and scoped tool fibers
|       |   |       |-- -> LLMClient.stream(prepared request)
|       |   |       |-- -> prepared.executeTool; -> ToolOutput.truncate
|       |   |       |-- Event publisher -> Bus: text/reasoning/tools/usage/errors
|       |   |       `-- Join or cancel tools before settling the attempt
|       |   `-- Reloaded/Moved -> Execution reacquires selected Instance
|       |-- SessionContext [session/context.ts] (shared within this graph)
|       |   |-- select -> Store + Agent + permission-filtered Tool.snapshot
|       |   `-- load -> RunnerModel + SessionHistory + instruction sources
|       |-- SessionRunnerModel [session/runner/model.ts]
|       |   `-- Session choice > agent preference > fallback; -> resolver + hook
|       |-- SessionModelRequest [session/model-request.ts]
|       |   |-- System/transcript/tools/limits + hooks -> prepared request
|       |   `-- Prepared value: retains advertised snapshot executor + stream options
|       |       `-- -> shared transport only for runner session WebSocket requests
|       |-- SessionCompaction / SessionTitle [session/{compaction,title}.ts]
|       |   `-- -> Context/model requests/LLM; -> Bus summaries, titles and usage
|       `-- Location capabilities and extension host [expanded: capabilities]
`-- Conversation utility modules (not extra per-session service owners)
    |-- SessionHistory: active transcript + instruction/model updates -> durable rows
    |-- SessionRevert: stage/clear/commit boundary -> Snapshot restore + Bus
    |-- SessionDiff / SessionTransfer / SessionStats: review / import-export / usage
    `-- SessionGenerate: auxiliary request; no input admission or history mutation
```

```
[OpenCode session runtime [packages/c]
```

```
Shared persistence and input admission (host scope)
|
|-- Database.Service [database/database.ts]
|   |-- SQLite event sequences/events [event/sql.ts]
|   |-- Session/message/part/inbox rows + execution claims [session/sql.ts]
|   `-- Instruction state/entries; job recovery/outbox; schedules and leases
|-- Bus [bus.ts]
|   |-- Durable publish/publishAll -> Database transaction
|   |   |-- Allocate sequence + store event -> registered projectors
|   |   `-- Local commit hook (e.g. claim/settlement); commit before notification
|   |-- log(after, follow): history -> Synced watermark -> live when requested
|   `-- subscribe: volatile delivery; project/replay support materialization
|-- SessionProjector [session/projector.ts]
|   |-- Registers handlers -> Bus.project (not a child owned by Bus)
|   |-- Message projection -> SessionMessageUpdater + SessionStored encoding
|   `-- -> SQL parts, lifecycle, inbox delivery, forks, compaction, costs/tokens
|-- SessionStore [session/store.ts]
|   |-- Indexed session/message reads, pagination and active context -> Database
|   `-- claim/release/countResume -> durable restart continuity
|-- SessionInbox [session/inbox.ts]
|   |-- Per-session serialization; reconcile/admit/cancel/steer/queue
|   |-- Pending user/synthetic input + compaction/move barriers -> Bus -> SQL
|   `-- nextPromotable/promote: steer between steps; queue at input boundary
|-- SessionBlob [session/blob.ts] (media helpers, not a separate database owner)
|   `-- Encoded media references for stored messages/inbox; decode on reads
|-- InstructionEntry / InstructionState [session/{instruction-entry,instruction-state}.ts]
|   `-- Durable guidance values consumed by Context/History
`-- Execution settlement protocol (cross-service, not another owner)
    |-- Started event + claim commit atomically; shutdown preserves claim
    |-- Terminal + release + Job report bookkeeping commit together
    `-- Recovery is at-least-once, not a cross-process execution lock
```

```
[Shared persistence and input admissi]
```

```
Location capabilities (members of the borrowed Instance graph)
|
|-- Config [config.ts; config/{discovery,managed,normalize,variable,watch}.ts]
|   `-- Discovered/managed settings -> config plugins transform service registries
|-- Plugin service [plugin.ts; plugin/service.ts]
|   |-- Active plugin slots/generations; activation/update/close
|   |-- Host/supervisor/module machinery -> scoped extension execution
|   `-- PluginInternal installs built-ins -> agents/providers/tools/config adapters
|-- PluginHooks [plugin/hooks.ts] (shared graph service, not owned by a tool)
|   `-- Prompt/context/model/tool/permission/idle hooks; activation gates callers
|-- Tool.Service [tool.ts; tool/runtime.ts]
|   |-- Transformable registry: definitions + executors
|   |-- Snapshot: permission-filtered immutable request inventory
|   |   `-- CodeMode catalog/execution tool -> sandbox over allowed capabilities
|   `-- execute -> before/after hooks -> normalized output (caller truncates)
|-- Built-in tool plugins [tool/plugin/] (installed by extension host)
|   |-- read/write/edit/patch/glob/grep -> FileSystem/FileWrite/FileAccess
|   |-- shell -> Shell; webfetch/websearch/image -> external capabilities
|   |-- skill/todo/question/artifact/opencode; MCP resources/events
|   |-- subagent -> Session.create/prompt + global SubagentJob
|   `-- schedule -> global Schedule
|-- Mcp / McpTool [mcp/; tool/mcp.ts]
|   |-- Connections, discovery, OAuth and remote servers
|   `-- -> Tool registry + context instructions
|-- Permission / Form [permission.ts; permission/saved.ts; form.ts]
|   |-- Pending requests/waiters; rules + saved approvals + interactive answers
|   |-- assert -> agent/session policy; request/answer events -> shared Bus
|   `-- close rejects pending interactions <- LocationLifecycle.shutdown
|-- Agent / Skill / Reference and instruction services
|   |-- InstructionDiscovery / BuiltIns / SkillInstructions / ReferenceInstructions
|   `-- SessionInstructions -> Bus synthetic guidance; Context consumes sources
|-- Model / Provider / ModelResolver / AISDK [model.ts; provider.ts; aisdk*.ts]
|   `-- Catalogs/adapters -> request model; -> shared Credential; LLMClient streams
|-- Environment [environment/]
|   `-- Driver selected by Location.directory + workspace placement
|-- FileSystem / FileAccess / FileMutation / FileWrite / Formatter
|   `-- -> Environment: file reads, search, permission-aware edits and formatting
|-- Shell / Pty [shell.ts; pty/]
|   `-- -> Environment process spawning; -> shared PersistentPty daemon lifetime
`-- Snapshot / Vcs [snapshot.ts; vcs.ts; vcs/patch.ts]
    `-- capture/files/diff/restore -> step tracking, file review and revert
```

```
[Location capabilities (members of th]
```
