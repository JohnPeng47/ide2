# Pi · core → canvas seed · Vertical restructure · sample 3

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 1 · Core diagram → canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/0807ddfc-08b4-41ff-9c2e-eeae17beca5b.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:2:alternative`

Pinned prompt **Restructure core component into canvas** (v1).

## Restructure core component into canvas v1 · sample 2

```
Pi coding-agent core: runtime composition
|
|-- AgentSessionRuntime [agent-session-runtime.ts]
|   |-- current AgentSession [agent-session.ts]
|   |   |-- Public API and subscriber list
|   |   |   `-- prompt / steer / followUp / abort / compact / navigateTree; state getters
|   |   |-- Run coordination and recovery state
|   |   |   |-- prompt preparation, run bookkeeping, pending messages, settlement
|   |   |   `-- Separate cancellation: compaction, branch summary, retry and bash
|   |   |-- Agent [packages/agent/src/agent.ts]
|   |   |   |-- _state: messages, model, thinkingLevel, tools, streamingMessage
|   |   |   |   `-- isStreaming, pendingToolCalls, errorMessage
|   |   |   |-- steeringQueue / followUpQueue; activeRun abort controller
|   |   |   `-- prompt() / continue() -> agent-loop.ts functions, not owned objects
|   |   |-- SessionManager reference [created or accepted by SDK]
|   |   |   `-- Owns canonical history; Agent.messages is the working projection
|   |   |-- ExtensionRunner [constructed and bound by AgentSession]
|   |   |   |-- -> ResourceLoader supplies extensions and extension runtime
|   |   |   `-- Input, context, tool, provider and boundary hooks
|   |   |-- Tool registries: _baseToolDefinitions / _toolDefinitions / _toolRegistry
|   |   |   |-- Built-ins bound to cwd: read / bash / edit / write by default
|   |   |   |-- Additional built-ins: powershell / grep / find / ls
|   |   |   |-- -> SDK custom tools + ExtensionRunner registrations
|   |   |   `-- wrapRegisteredTools() -> callable tools installed on Agent
|   |   |-- _handleAgentEvent() subscription
|   |   |   |-- -> ExtensionRunner first, then public subscribers
|   |   |   `-- message_end -> SessionManager append ordinary/custom messages
|   |   |-- References -> settingsManager / modelRuntime / resourceLoader below
|   |   |-- CacheWarmer reference: SDK-created; cancelled on disposal
|   |   `-- dispose()
|   |       `-- Abort; invalidate extension contexts; disconnect; cleanup resources
|   |-- AgentSessionServices [agent-session-services.ts; cwd-bound bundle]
|   |   |-- SettingsManager reference
|   |   |   `-- -> Session policies and SDK request transport/retry/timeout options
|   |   |-- ResourceLoader reference
|   |   |   `-- Extensions, skills, templates and other prompt resources
|   |   `-- ModelRuntime reference [model-runtime.ts]
|   |       |-- MutableModels from pi-ai createModels(); provider/model registries
|   |       |-- RuntimeCredentials -> supplied credentials or default AuthStorage
|   |       |-- resolveModel() -> physical model for a virtual selection
|   |       `-- streamSimple() -> authenticated provider request
|   `-- Replacement operations: newSession() / switchSession() / fork()
|       |-- -> abort session and await settlement; emit session_shutdown
|       |-- -> host invalidation callback; session.dispose()
|       `-- -> factory creates replacement; apply(); rebindSession()
|
`-- External callers and assembly [not owned by the runtime]
    |-- CLI main.ts: InteractiveMode / runPrintMode / runRpcMode
    |   `-- -> AgentSessionRuntime; current session API and event subscriptions
    `-- SDK createAgentSession() [sdk.ts]
        |-- Creates or accepts history/settings/model/resource dependencies
        |-- Restored branch + settings + explicit options -> model/thinking/tools
        |-- Constructs Agent, then AgentSession; returns session without CLI runtime
        `-- Installs streamFn -> ModelRuntime; extension provider hooks and settings
```

```
[Pi coding-agent core: runtime compos]
```

```
AgentSession execution and context maintenance [agent-session.ts]
|
|-- prompt() / _preparePrompt()
|   |-- prompt(): extension command may handle input without starting a run
|   |-- Input hooks -> skill/template expansion -> model/auth validation if idle
|   `-- While streaming: explicit steer/followUp behavior required, else error
|-- _startRun() / _prepareRun()
|   |-- Check compaction; emit before_agent_start; normalize images
|   |-- Prompt options + tool loadout -> starting messages and system patch
|   `-- -> Agent.prompt(messages)
|-- Agent.prompt() / continue() -> agent-loop.ts runLoop()
|   |-- prepareRequest(): AgentSession-installed request projection
|   |   |-- -> SessionManager.buildSessionProjection(): canonical messages
|   |   |-- context.tools retains executable Agent tools
|   |   `-- -> ModelRuntime.resolveModel(): virtual routing; retain user selection
|   |-- streamAssistantResponse()
|   |   |-- transformContext() -> extension context hook -> convertToLlm()
|   |   `-- Agent streamFn -> ModelRuntime.streamSimple() -> provider response
|   |-- executeToolCalls()
|   |   |-- Lookup context.tools; prepare arguments; validateToolArguments()
|   |   |-- beforeToolCall -> tool.execute(signal, onUpdate) -> afterToolCall
|   |   `-- Tool results -> transcript; results/steering can trigger another turn
|   |-- Follow-ups drain when the loop would otherwise stop
|   `-- Events -> AgentSession._handleAgentEvent(); agent_end ends this loop
|-- _handlePostAgentRun() and pre-settlement boundary
|   |-- Retryable error -> _prepareRetry() -> Agent.continue()
|   |-- Overflow/threshold compaction recovery -> possible Agent.continue()
|   `-- Boundary continuation and queues settle -> agent_settled, beyond agent_end
|-- compact() / _checkCompaction() / _runAutoCompaction()
|   |-- Branch history + model limits + settings -> prepareCompaction()
|   |-- Extension can cancel or supply summary; otherwise default summarization
|   `-- -> appendCompaction(); refresh projected Agent context, preserve history
|-- navigateTree()
|   `-- -> SessionManager.branch() or branchWithSummary(); refresh context
`-- abort()
    `-- Cancel Agent/recovery work and await waitForIdle()
```

```
[AgentSession execution and context m]
```

```
SessionManager: canonical conversation history [session-manager.ts]
|
|-- Owned tree state: fileEntries + byId + leafId
|   |-- SessionEntry.id / parentId connect the selected root-to-leaf path
|   `-- Messages, settings, custom entries, summaries and context edits
|-- appendMessage() / appendCustomMessageEntry()
|   |-- <- AgentSession message_end; streaming deltas are not separate entries
|   `-- Bash execution and summary message kinds are persisted elsewhere
|-- _persist(): optional JSONL storage
|   `-- Initial flush waits for a user or assistant message; later writes append
|-- buildSessionProjection(entries, leafId, byId)
|   |-- Selected path + latest compaction -> retained context entries
|   |-- ContextEditEntry -> replacement content or omission from model context
|   `-- Projected messages + model/thinking metadata + source-entry provenance
|-- buildSessionContext()
|   `-- -> SDK restores Agent messages; request projection rebuilds canonical input
|-- appendCompaction(summary, firstKeptEntryId, ...)
|   `-- Context becomes summary + retained entries; underlying history remains
|-- branch(entryId) / branchWithSummary()
|   `-- Select an alternate continuation without rewriting old history
`-- createBranchedSession(leafId)
    `-- Copy the selected path into a separate session for runtime fork
```

```
[SessionManager: canonical conversati]
```
