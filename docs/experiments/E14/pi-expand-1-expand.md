# Pi · Phase 1 canvas · Recursive expansion · sample 1

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 2 · Expand canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/f2b40c59-53b7-4615-8d31-94f5ad33bd49.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Restructure core component into canvas v2 · sample 1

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
AgentSession request boundary [retained parts and service references]
|
|-- Agent [retained; SDK-created]
|   |-- prepareRequest [installed by _installAgentRequestProjection()]
|   |   |-- -> SessionManager.buildSessionProjection(): canonical messages
|   |   `-- Virtual selection + branch routing -> ModelRuntime.resolveModel()
|   |       `-- Physical request model may differ from retained selection
|   |-- SDK-installed request callbacks [sdk.ts]
|   |   |-- transformContext -> ExtensionRunner.emitContext()
|   |   |-- convertToLlm -> provider messages; optional image filtering
|   |   `-- streamFunction -> ModelRuntime.streamSimple(model, context, options)
|   |       |-- Settings -> transport/retry/timeout options
|   |       `-- Runner hooks -> headers/payload; response/stream observation
|   `-- beforeToolCall / afterToolCall [installed by session]
|       `-- -> Runner tool_call / tool_result; normalize result images
|
|-- ExtensionRunner [created and bound by _buildRuntime()]
|   |-- Retains loader-supplied extensions + shared ExtensionRuntime
|   `-- Session bindings, host bindings, hook dispatch, stale-context guard
|-- Tool machinery [session-held maps and optional nested-call runner]
|   |-- _toolDefinitions / _toolRegistry / prompt metadata / selection state
|   |-- _refreshToolRegistry() -> wraps definitions using ExtensionRunner
|   `-- Messages declare visibility; Agent context.tools holds execution
|
`-- Service references [infrastructure held by AgentSessionServices]
    |-- ResourceLoader -> supplies extensions, skills, templates
    |-- SettingsManager -> runtime configuration
    `-- ModelRuntime [also captured by SDK callbacks]
        |-- pi-ai Models instance: providers + model storage
        |-- RuntimeCredentials -> supplied credentials or default AuthStorage
        `-- resolveModel()/streamSimple() -> routed, authenticated request
```

```
[AgentSession request boundary [retai]
```

```
ExtensionRunner [held by AgentSession; extensions/runner.ts]
|
|-- extensions[] [references supplied by ResourceLoader]
|   `-- Each loaded Extension
|       |-- handlers: event -> handler list
|       |-- tools: name -> RegisteredTool
|       `-- commands / flags / shortcuts / renderers
|-- runtime [shared ExtensionRuntime reference from loader]
|   `-- bindCore() installs session actions and provider-registration callbacks
|       |-- sendMessage / appendEntry -> session and canonical history
|       |-- setActiveTools / refreshTools -> session tool machinery
|       `-- registerProvider / registerVirtualModel -> ModelRuntime
|-- Context dependencies and bindings
|   |-- SessionManager reference + ModelRegistry facade over ModelRuntime
|   |-- Session callbacks: model, idle, signal, abort, compact, callable tools
|   |-- Host UI context / mode / command actions / shutdown handler
|   `-- createContext() / createCommandContext() / createToolContext()
|       |-- Lazy guarded getters expose current session and UI state
|       |-- Command actions -> bound replacement/navigation/reload handlers
|       `-- Tool context.executeTool() -> session nested-call machinery
|-- Dispatch and diagnostics
|   |-- emit*() -> registered input/context/tool/provider/boundary handlers
|   |-- getAllRegisteredTools() -> definitions consumed by session registry
|   `-- errorListeners + command/shortcut diagnostics
`-- Lifetime guard: staleMessage
    `-- invalidate() -> shared runtime.invalidate(); captured contexts reject use
        `-- <- Session.dispose() or reload; runner does not own host or services
```

```
[ExtensionRunner [held by AgentSessio]
```

```
AgentSession tool machinery [agent-session.ts]
|
|-- Definition stores
|   |-- _baseToolDefinitions <- createAllToolDefinitions(cwd, options)
|   |   |-- Defaults: read / bash / edit / write
|   |   `-- Additional: powershell / grep / find / ls
|   |-- _customTools <- SDK; extension tools <- Runner.getAllRegisteredTools()
|   `-- _toolDefinitions: merged, filtered definitions + source metadata
|       `-- _toolPromptSnippets / _toolPromptGuidelines
|-- _toolRegistry: Map<string, AgentTool>
|   `-- _refreshToolRegistry() -> wrapRegisteredTools() -> callable adapters
|       |-- Custom/extension names override built-ins
|       `-- execute(...) -> definition.execute(..., runner.createToolContext(...))
|-- Loadout state
|   |-- _pendingToolNames / allow-exclude filters / _hiddenDeclarations
|   `-- _setActiveTools() -> _applyToolLoadout() + rebuild system prompt
|       |-- prepareLoadout hooks may alter descriptions/hide declarations
|       |-- -> Agent.state.tools: active execution implementations
|       `-- -> Messages: provider-visible declarations (separate projection)
`-- _nestedToolCalls: lazy NestedToolCallRunner
    |-- <- Runner tool context.executeTool(parent call, name, args)
    |-- -> _getCallableTools(): active direct + registered codemode/deferred
    |-- -> runToolCall(): validation, session hooks, execution
    `-- Nested events -> ExtensionRunner -> session listeners
```

```
[AgentSession tool machinery [agent-s]
```
