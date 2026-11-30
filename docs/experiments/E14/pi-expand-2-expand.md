# Pi · Phase 1 canvas · Recursive expansion · sample 2

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 2 · Expand canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/f2b40c59-53b7-4615-8d31-94f5ad33bd49.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:2:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Restructure core component into canvas v2 · sample 2

```
AgentSessionRuntime [agent-session-runtime.ts]: retained runtime
|
|-- Current AgentSession [agent-session.ts]
|   |-- Agent [retained execution engine; see engine]
|   |   `-- prompt()/continue() -> agent-loop functions, not a loop object
|   |-- SessionManager [retained canonical history]
|   |   `-- Entry tree + selected leaf -> projected Agent messages
|   |-- ExtensionRunner [created and bound by _buildRuntime()]
|   |   `-- <- ResourceLoader extensions; binds session context and hooks
|   |-- Tool registries: definitions + wrapped callable implementations
|   |   `-- _refreshToolRegistry() -> installs Agent tool loadout
|   |-- Run bookkeeping and recovery controllers
|   |   |-- Preflight, pending messages, retry and settlement state
|   |   |-- Compaction / branch-summary / retry / bash cancellation
|   |   `-- compact()/recovery -> history entries; refresh Agent context
|   |-- Agent subscription and public listener collection
|   |   `-- Events -> extension hooks -> listeners; message_end -> history
|   |-- CacheWarmer [retained optional helper]
|   |-- Service references -> settingsManager / resourceLoader / modelRuntime
|   |-- API: prompt / steer / followUp / abort / compact / navigateTree
|   |   `-- state/messages/model getters; subscribe(listener) <- CLI hosts
|   `-- dispose() [synchronous cleanup; does not await settlement]
|       `-- Request aborts; invalidate contexts; detach; cancel/clean resources
|
|-- AgentSessionServices [cwd-bound infrastructure bundle; see services]
|   |-- cwd / agentDir / diagnostics
|   |-- SettingsManager [created or supplied]
|   |-- ResourceLoader [default factory creates DefaultResourceLoader]
|   `-- ModelRuntime [created or supplied; referenced by session + SDK]
|
|-- Host bindings: rebindSession / beforeSessionInvalidate callbacks
|   `-- <- InteractiveMode / runPrintMode / runRpcMode consume runtime
|
`-- Replacement operations: newSession / switchSession / fork
    |-- Before-switch/fork hooks may cancel
    |-- teardownCurrent() -> await session.abort() and idle settlement
    |-- -> session_shutdown hooks -> host UI invalidation -> dispose()
    |-- -> createRuntime factory -> apply new session/services
    |   `-- SDK createAgentSession() constructs Agent + AgentSession, not wrapper
    |       `-- Restored branch + settings + options -> model/thinking/tools
    `-- -> rebindSession(); optional withSession callback
```

```
[AgentSessionRuntime [agent-session-r]
```

```
AgentSession run orchestration [agent-session.ts]
|
|-- prompt(text, options)
|   |-- Extension command may handle input before _preparePrompt()
|   |-- Input hooks -> skill/template expansion
|   |-- Streaming: explicit steer/followUp policy queues; otherwise throws
|   `-- Idle: validate model/auth -> _startRun()
|-- _prepareRun()
|   |-- Check compaction -> before_agent_start hooks -> normalize images
|   `-- Prompt options + tool loadout -> starting messages/system patch
|-- Agent.prompt(messages) / Agent.continue()
|   `-- -> runAgentLoop()/runAgentLoopContinue() [agent-loop.ts]
|       |-- prepareRequest hook -> canonical projection and model routing
|       |-- streamAssistantResponse()
|       |   `-- transformContext -> convertToLlm -> configured stream function
|       |-- Assistant tool calls -> executeToolCalls()
|       |   `-- Validate -> beforeToolCall -> execute(signal, update) -> afterToolCall
|       |-- Tool results + steering -> another assistant turn
|       |-- Follow-ups drain when the loop would otherwise stop
|       `-- Events -> Agent state + AgentSession event handler
|-- _handlePostAgentRun()
|   |-- Retryable error / overflow compaction -> Agent.continue()
|   `-- Queues added by agent_end handlers may restart execution
|-- Before-settle boundary handlers may request continuation
|   `-- Queues and recovery finish -> agent_settled (later than agent_end)
`-- abort()
    `-- Cancel Agent and recovery work -> await waitForIdle()
```

```
[AgentSession run orchestration [agen]
```

```
SessionManager: canonical history [session-manager.ts]
|
|-- Retained storage
|   |-- fileEntries + byId + leafId
|   `-- Entry id/parentId tree: messages, settings, summaries, context edits
|-- appendMessage() / appendCustomMessageEntry()
|   |-- <- AgentSession message_end; deltas are not separate entries
|   `-- _persist() -> JSONL when enabled
|       `-- First write waits for a user or assistant message
|-- buildSessionProjection(entries, leafId, byId)
|   |-- Root-to-leaf path -> latest compaction + retained context entries
|   |-- Context edits replace/omit model-visible content, not stored originals
|   `-- Messages + model/thinking metadata + source-entry provenance
|-- buildSessionContext() -> restored/finalized Agent messages
|-- branch(entryId) -> move leaf without rewriting old history
|   `-- <- navigateTree(); createBranchedSession() copies a selected path
`-- appendCompaction(summary, firstKeptEntryId, ...)
    |-- <- Session.compact()/auto recovery: prepareCompaction()
    |-- Extension can cancel/supply summary; otherwise default summarizer
    `-- Refresh projection -> smaller model context; retain underlying tree
```

```
[SessionManager: canonical history [s]
```

```
Request collaborators (cross-component detail, not one owner)
|
|-- AgentSession-held request machinery
|   |-- _installAgentRequestProjection() installs Agent.prepareRequest
|   |   |-- -> SessionManager.buildSessionProjection(): canonical messages
|   |   `-- Virtual selection + branch routing state -> ModelRuntime.resolveModel()
|   |       `-- Physical request model may differ from retained selection
|   |-- ExtensionRunner [extensions/runner.ts]
|   |   |-- <- ResourceLoader supplies extensions; session binds context
|   |   `-- Input/context/tool/provider/boundary hooks; contexts invalidated on dispose
|   `-- _toolDefinitions / _toolRegistry
|       |-- createAllToolDefinitions(cwd, options) -> built-ins
|       |-- Defaults: read / bash / edit / write
|       |-- Additional: powershell / grep / find / ls
|       |-- Custom + extension + built-in definitions -> wrapRegisteredTools()
|       `-- Messages declare visibility; Agent context.tools holds execution
|
|-- SDK-installed Agent request callbacks [sdk.ts]
|   |-- transformContext -> ExtensionRunner.emitContext()
|   |-- convertToLlm -> provider messages (including image filtering)
|   `-- streamFn -> ModelRuntime.streamSimple(model, context, options)
|       |-- Settings -> transport/retry/timeout options
|       `-- Extension hooks transform headers/payload and observe responses
|
`-- ModelRuntime [held by services; referenced by session and SDK callbacks]
    |-- pi-ai Models instance: providers + model storage
    |-- RuntimeCredentials -> supplied credentials or default AuthStorage
    `-- resolveModel()/streamSimple() -> routed, authenticated provider request
```

```
[Request collaborators (cross-compone]
```

```
Agent [agent.ts; retained by AgentSession]
|
|-- _state: MutableAgentState
|   |-- messages [live transcript; refreshed from canonical history]
|   |-- model / thinkingLevel [retained selection, not per-request routing]
|   |-- tools [callable implementations; installed by AgentSession]
|   `-- isStreaming / streamingMessage / pendingToolCalls / errorMessage
|-- steeringQueue + followUpQueue [two PendingMessageQueue instances]
|   |-- Each holds AgentMessage[] and mode: all / one-at-a-time
|   `-- createLoopConfig() supplies drain callbacks -> loop polling
|-- activeRun [present only during execution]
|   |-- AbortController -> signal passed to loop and listeners
|   `-- promise + resolve -> waitForIdle(); finishRun() resolves and clears
|-- listeners [Set; subscribe() returns removal closure]
|   `-- processEvents(): reduce _state first, then await each listener
|       `-- -> AgentSession handler: extension hooks, listeners, persistence
|-- Retained request callbacks and execution options
|   |-- SDK: convertToLlm / transformContext / streamFunction / provider hooks
|   |   `-- -> service-held ModelRuntime; current runner via mutable reference
|   |-- Session: prepareRequest / tool hooks / boundary + next-turn hooks
|   `-- sessionId / transport / budgets / retry delay / toolExecution / identity
`-- prompt()/continue() [methods; no retained loop instance]
    |-- createContextSnapshot() copies messages + callable tool arrays
    |-- createLoopConfig() captures selection, callbacks and queue access
    `-- runWithLifecycle() creates activeRun -> runAgentLoop*() functions
        `-- finishRun() clears streaming state after awaited event listeners
```

```
[Agent [agent.ts; retained by AgentSe]
```

```
AgentSessionServices [agent-session-services.ts; held by runtime]
|
|-- cwd / agentDir / diagnostics [creation context and non-fatal issues]
|-- SettingsManager [created or supplied; also referenced by session + loader]
|   |-- SettingsStorage [file backend by default; custom/in-memory supported]
|   |-- globalSettings + projectSettings -> merged settings
|   |-- projectTrusted + load errors + diagnostic errors
|   `-- Modified-field sets/maps + writeQueue -> scoped persistence
|-- ResourceLoader [retained reference; default implementation below]
|   `-- DefaultResourceLoader [resource-loader.ts]
|       |-- SettingsManager reference -> same bundle settings, not a new owner
|       |-- EventBus [supplied or created] + DefaultPackageManager [created]
|       |-- Configured paths / inline factories / overrides / disable flags
|       |-- extensionsResult [loaded extensions, errors, ExtensionRuntime]
|       |   `-- getExtensions() -> session constructs/binds ExtensionRunner
|       |-- Cached resources: skills / prompts / themes / context files
|       |-- System/append prompts + source paths + resource metadata
|       `-- reload() -> refresh resource caches and diagnostics
|-- ModelRuntime [created or supplied; internals in boundary diagram]
|   `-- <- session routing + SDK-installed Agent streaming callbacks
`-- Factory relationships [external functions, not retained parts]
    |-- <- createAgentSessionServices(): construct/load bundle
    |   `-- Register providers/models; refresh locally; collect flag diagnostics
    `-- -> createAgentSessionFromServices(): pass shared references to SDK
        `-- -> AgentSession and Agent callbacks share these services
```

```
[AgentSessionServices [agent-session-]
```
