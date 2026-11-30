# Pi · Phase 1 canvas · Recursive expansion · sample 3

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 2 · Expand canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/f2b40c59-53b7-4615-8d31-94f5ad33bd49.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:3:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Restructure core component into canvas v2 · sample 3

```
Pi coding-agent core: ownership and retained references
|
|-- CLI hosts: InteractiveMode / runPrintMode / runRpcMode
|   `-- -> consume AgentSessionRuntime; subscribe to session events
|
|-- SDK factory: createAgentSession()
|   |-- Restored branch + settings + options -> model/thinking/tools
|   `-- -> constructs Agent and AgentSession; runtime wrapper optional
|
`-- AgentSessionRuntime [agent-session-runtime.ts]
    |-- Current AgentSession [agent-session.ts]
    |   |-- API: prompt / steer / followUp / abort / compact / navigateTree
    |   |   `-- state/messages/model getters; subscribe(listener)
    |   |-- Agent [retained execution engine; agent.ts]
    |   |   |-- _state: messages, model, thinking, tools, streaming/error state
    |   |   |-- steeringQueue / followUpQueue; activeRun + abort controller
    |   |   `-- prompt()/continue() -> agent-loop functions
    |   |-- SessionManager [retained canonical history; session-manager.ts]
    |   |   `-- Owns entry tree and selected leaf; Agent messages are a projection
    |   |-- ExtensionRunner [created and bound by _buildRuntime()]
    |   |   `-- -> ResourceLoader extensions; session context and hook dispatch
    |   |-- Tool registries: definitions + wrapped callable implementations
    |   |   `-- _refreshToolRegistry() -> installs Agent tool loadout
    |   |-- Run bookkeeping and recovery controllers
    |   |   |-- prompt preflight, pending messages, retry and settlement state
    |   |   |-- Compaction / branch-summary / retry / bash cancellation
    |   |   `-- compact()/recovery -> history entries; refresh Agent context
    |   |-- Agent subscription and public listener collection
    |   |   `-- Events -> extension hooks -> listeners; message_end -> history
    |   |-- CacheWarmer [retained optional helper]
    |   |-- Service references -> runtime services below
    |   `-- dispose()
    |       `-- Abort; invalidate extension contexts; detach; cancel/clean resources
    |
    |-- AgentSessionServices [cwd-bound infrastructure bundle]
    |   |-- cwd / agentDir / diagnostics
    |   |-- SettingsManager [created or supplied]
    |   |-- ResourceLoader [extensions, skills, templates]
    |   `-- ModelRuntime [created or supplied; provider/model/auth boundary]
    |
    `-- Replacement operations: newSession / switchSession / fork
        |-- Before-switch/fork hooks may cancel
        |-- teardownCurrent() -> await session.abort() and idle settlement
        |-- -> session_shutdown hooks -> host UI invalidation -> dispose()
        `-- -> factory -> apply new session/services -> rebindSession()
```

```
[Pi coding-agent core: ownership and ]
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
Request boundary: retained parts and service references
|
|-- AgentSession (request-related retained parts)
|   |-- Agent
|   |   |-- prepareRequest [installed by AgentSession]
|   |   |   |-- -> SessionManager.buildSessionProjection(): canonical messages
|   |   |   `-- -> ModelRuntime.resolveModel(): branch-aware virtual routing
|   |   |       `-- Retained selection unchanged; physical request may differ
|   |   |-- SDK-installed callbacks [sdk.ts]
|   |   |   |-- transformContext -> current ExtensionRunner.emitContext()
|   |   |   |-- convertToLlm -> provider messages; optional image filtering
|   |   |   `-- streamFn -> ModelRuntime.streamSimple()
|   |   |       `-- Settings + provider hooks -> request options/observations
|   |   |-- beforeToolCall / afterToolCall [installed by AgentSession]
|   |   |   `-- -> ExtensionRunner tool interception; not wrapper-owned
|   |   `-- state.tools -> executable loadout from session tool registry
|   |-- ExtensionRunner [_buildRuntime() creates and binds]
|   |   |-- <- ResourceLoader supplies extensions and shared runtime
|   |   `-- -> Registered definitions + execution contexts for tool wrappers
|   |-- Tool machinery [_refreshToolRegistry()]
|   |   |-- Definition maps + callable registry + loadout policy
|   |   `-- Transcript declarations != executable Agent context.tools
|   `-- Service references -> settingsManager / resourceLoader / modelRuntime
|
`-- AgentSessionServices (separate infrastructure bundle)
    `-- ModelRuntime [model-runtime.ts; also referenced by SDK callbacks]
        |-- pi-ai Models: provider registry and model storage
        |-- RuntimeCredentials -> supplied credentials or default AuthStorage
        `-- resolveModel()/streamSimple() -> routed, authenticated requests
```

```
[Request boundary: retained parts and]
```

```
ExtensionRunner: retained registrations, bindings and guards [extensions/runner.ts]
|
|-- Retained references supplied by _buildRuntime()
|   |-- extensions[] <- ResourceLoader
|   |   `-- Extension records
|   |       |-- handlers: event -> ordered handler arrays
|   |       |-- tools: name -> RegisteredTool (definition + sourceInfo)
|   |       `-- commands / flags / shortcuts / renderers
|   |-- runtime: shared ExtensionRuntime <- ResourceLoader
|   |   `-- bindCore() installs session actions and provider callbacks
|   |-- sessionManager -> canonical history (not owned here)
|   `-- ModelRegistry facade -> service-held ModelRuntime
|-- Bound context callbacks and host UI
|   |-- Session getters / abort / compact / callable tools / executeTool
|   |-- Command actions: waitForIdle / replacement / navigation / reload
|   `-- uiContext + mode; prompt depth / active prompt bookkeeping
|-- Dispatch and diagnostics
|   |-- emit*() -> loaded handlers with guarded contexts
|   |-- getAllRegisteredTools(): first extension registration per name wins
|   |   `-- -> AgentSession._refreshToolRegistry()
|   `-- errorListeners + command/shortcut diagnostics
`-- Context factories and lifetime guard
    |-- createContext(): lazy getters and session actions
    |-- createToolContext(id, signal): callable tools + nested executeTool()
    |   `-- -> AgentSession._executeNestedToolCall()
    |-- createCommandContext(): replacement and navigation actions
    `-- staleMessage; invalidate() also invalidates shared runtime
        `-- <- AgentSession.dispose()/reload(); old guarded contexts reject
```

```
[ExtensionRunner: retained registrati]
```

```
AgentSession tool machinery [agent-session.ts]
|
|-- Definition storage
|   |-- _baseToolDefinitions <- createAllToolDefinitions(cwd, options)
|   |   |-- Default active: read / bash / edit / write
|   |   `-- Additional: powershell / grep / find / ls; overrides supported
|   |-- _customTools <- SDK definitions
|   |-- _toolDefinitions: name -> definition + sourceInfo
|   |   `-- Refresh merges built-ins, runner registrations, then SDK tools
|   `-- _toolPromptSnippets / _toolPromptGuidelines
|-- Callable storage
|   `-- _toolRegistry: name -> AgentTool
|       `-- wrapRegisteredTools() -> wrapToolDefinition()
|           |-- Schema / execution metadata + execute adapter
|           |-- -> ExtensionRunner.createToolContext(id, signal)
|           `-- -> definition.execute(id, args, signal, update, ctx)
|-- Loadout policy and projection state
|   |-- Allowed/excluded filters + _pendingToolNames
|   |-- Exposure + defaultActive determine activation/declaration
|   |-- _hiddenDeclarations <- prepareLoadout() hooks
|   |-- _applyToolLoadout() -> Agent.state.tools (executable implementations)
|   |   `-- Active order retained; descriptions may be overridden
|   `-- Request projection hides declarations, not stored history
|-- Nested execution
|   |-- _getCallableTools(): active direct + registered codemode/deferred
|   `-- _nestedToolCalls: lazy NestedToolCallRunner
|       |-- -> agent-core runToolCall() with session before/after hooks
|       `-- Records nested calls/usage -> parent tool result
`-- Hook installation (separate from wrappers)
    |-- Agent.beforeToolCall -> runner.emitToolCall()
    `-- Agent.afterToolCall -> runner.emitToolResult() -> normalize images
```

```
[AgentSession tool machinery [agent-s]
```
