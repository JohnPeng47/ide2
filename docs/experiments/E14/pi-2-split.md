# Pi · core → canvas seed · Vertical restructure · sample 2

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 1 · Core diagram → canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/0807ddfc-08b4-41ff-9c2e-eeae17beca5b.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v1).

## Restructure core component into canvas v1 · sample 1

```
Pi coding-agent core
|
|-- AgentSessionRuntime (CLI runtime owner)
|   |-- current AgentSession
|   |   |-- API: prompt / steer / followUp / abort / compact / navigateTree
|   |   |-- Run orchestration and recovery
|   |   |   `-- -> held Agent.prompt()/continue(); settle beyond agent_end
|   |   |-- Agent (held execution engine)
|   |   |   |-- _state: messages, model, thinking, tools, streaming state
|   |   |   |-- steeringQueue / followUpQueue; activeRun abort controller
|   |   |   `-- prompt()/continue() -> agent-loop.ts functions
|   |   |-- SessionManager (held canonical history manager)
|   |   |   `-- Owns entry tree and selected leaf, not Agent's live state
|   |   |-- Tool registry + definitions + ExtensionRunner
|   |   |   `-- -> ResourceLoader extensions; -> Agent callable tools
|   |   |-- Run flags, pending messages and public event listeners
|   |   |   `-- Agent events -> extension handlers -> subscribers -> persistence
|   |   |-- Recovery controllers: compaction, summaries, retry; bash controllers
|   |   |-- CacheWarmer handle
|   |   `-- Service references -> settings, resources and model runtime below
|   |-- AgentSessionServices (cwd-bound infrastructure bundle)
|   |   |-- SettingsManager
|   |   |-- ResourceLoader
|   |   `-- ModelRuntime
|   `-- Replacement: newSession / switchSession / fork
|       |-- await session.abort(): settle outgoing results before replacement
|       |-- -> session_shutdown hooks -> host UI invalidation callback
|       |-- session.dispose(): invalidate extension contexts; detach listeners
|       |   `-- Abort remaining work including bash; cancel warmer; clean resources
|       `-- -> factory -> apply new session/services -> rebindSession callback
|
|-- CLI hosts: InteractiveMode / runPrintMode / runRpcMode
|   `-- -> AgentSessionRuntime; use its current session API
`-- SDK factory: createAgentSession() (runtime wrapper not required)
    |-- Creates or accepts history manager, settings, model runtime and resources
    |-- Restored branch + settings + explicit options -> initial selection/tools
    `-- Constructs Agent -> AgentSession; returns session to caller
```

```
[Pi coding-agent core]
```

```
AgentSession: run coordination
|
|-- prompt() / _preparePrompt()
|   |-- Extension command may handle input without an LLM run
|   |-- -> input hooks; skill/template expansion
|   |-- Streaming: require streamingBehavior -> steer/followUp; otherwise throw
|   `-- Idle: validate model/auth -> _startRun()
|-- _startRun() / _prepareRun()
|   |-- Check compaction -> before_agent_start -> normalize images
|   |-- Prompt options + tool loadout -> messages and system patch
|   `-- -> Agent.prompt(messages)
|-- Held Agent
|   |-- Live state, message queues and activeRun controller
|   `-- prompt()/continue() -> runAgentLoop()/runAgentLoopContinue()
|       |-- prepareRequest -> canonical history projection and model routing
|       |-- streamAssistantResponse -> transformContext -> convertToLlm -> streamFn
|       |-- Assistant tool calls -> executeToolCalls -> tool-result messages
|       |-- Tool results / steering -> another assistant turn
|       |-- Follow-ups drain when the loop would otherwise stop
|       `-- -> Agent events -> AgentSession._handleAgentEvent()
|-- _handlePostAgentRun() + before-settle boundary
|   |-- Retryable errors / overflow recovery -> Agent.continue()
|   |-- Boundary continuation and late queues can restart the low-level loop
|   `-- Finally -> agent_settled, not merely agent_end
|-- compact() / automatic compaction
|   |-- Branch + model limits/settings -> prepareCompaction()
|   |-- -> extension cancellation/summary, or default summary generation
|   `-- -> appendCompaction() -> refresh finalized Agent context
`-- abort(): cancel agent/recovery work -> await waitForIdle()
    `-- Bash has separate abortBash(); dispose() invokes it
```

```
[AgentSession: run coordination]
```

```
SessionManager: canonical conversation history
|
|-- fileEntries + byId + leafId
|   |-- Append-only entries linked by id / parentId
|   `-- Messages, model/thinking changes, summaries and context edits
|-- appendMessage() / appendCustomMessageEntry()
|   |-- <- AgentSession handles message_end after extension/public dispatch
|   `-- Streaming deltas are not separate history entries
|-- _persist()
|   |-- Optional JSONL storage
|   `-- First write waits for a user or assistant message; setup alone stays in memory
|-- buildSessionProjection()
|   |-- Selected root-to-leaf path + latest compaction -> retained context
|   |-- Context edits replace or omit model-visible content
|   `-- Messages + selection metadata + source-entry provenance
|-- buildSessionContext()
|   `-- Projection -> restored Agent messages and model/thinking metadata
|-- branch(entryId)
|   `-- Moves leaf without rewriting old history <- AgentSession.navigateTree()
|-- createBranchedSession()
|   `-- Selected path -> separate session continuation
`-- appendCompaction(summary, firstKeptEntryId, ...)
    `-- Shrinks projected context; underlying history remains
```

```
[SessionManager: canonical conversati]
```

```
AgentSession: tools and extensions
|
|-- _baseToolDefinitions / _toolDefinitions
|   |-- createAllToolDefinitions(cwd): working-directory-bound built-ins
|   |-- Default active: read / bash / edit / write
|   `-- Also available: powershell / grep / find / ls
|-- ExtensionRunner
|   |-- <- ResourceLoader supplies extensions and extension runtime
|   |-- Bound session context -> SessionManager and model-registry facade
|   `-- Hooks: input, context, tools, provider requests and run boundaries
|-- _refreshToolRegistry() -> _toolRegistry
|   |-- Built-ins + SDK custom tools + registered extension tools
|   |-- wrapRegisteredTools(..., runner) -> callable implementations
|   `-- -> Agent tools; transcript declarations describe provider visibility
`-- Installed tool hooks and loadout projection
    `-- -> agent-loop.ts executeToolCalls() (external execution functions)
        |-- context.tools lookup + schema/arguments -> validateToolArguments()
        |-- beforeToolCall -> tool.execute(..., signal, onUpdate) -> afterToolCall
        |-- -> filesystem / shell / custom operations
        `-- Tool results -> transcript -> subsequent assistant requests
```

```
[AgentSession: tools and extensions]
```

```
Provider boundary: history becomes provider input
|
|-- AgentSession-installed prepareRequest hook
|   |-- <- SessionManager projection; retain Agent callable tools in context
|   |-- Virtual selection + branch routing state + messages -> resolveModel()
|   `-- Physical request model may differ; Agent retains user's selection
|-- Agent request pipeline (callbacks wired by SDK/session)
|   |-- transformContext -> extension context hook
|   |-- convertToLlm -> provider-compatible messages
|   `-- streamFn -> ModelRuntime.streamSimple(model, context, options)
|       |-- <- settings: transport, retry and timeout policy
|       `-- -> extension header/payload hooks and response/stream observation
`-- ModelRuntime (held by runtime service bundle; referenced by session)
    |-- pi-ai Models instance: createModels({credentials, modelsStore})
    |-- RuntimeCredentials -> supplied credential store or default AuthStorage
    |-- Provider registries, model configuration and virtual-model definitions
    |-- resolveModel(): virtual selection -> routed physical model/state
    `-- streamSimple(): prepare authenticated request -> provider stream
        `-- Assistant deltas/completion -> Agent events
```

```
[Provider boundary: history becomes p]
```
