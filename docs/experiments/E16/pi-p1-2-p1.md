# Pi · core tree · P1 · Generate canvas · sample 2

[E16 · Name the subsystems before expanding them](../E16.md) · [Experiment overview](../README.md)

P1 · Generate canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/d3d211df-86c9-4140-a1ca-99919421cfd5.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v1).

## Pi · P1 sample 2

```
Pi coding-agent session core
|
|-- Application boundary: main.ts + interactive / print / RPC modes
|   |-- I/O, subscriptions and extension UI bindings
|   `-- -> runtime replacement commands; rebind host to the next session
|
|-- SDK assembly: createAgentSession() [core/sdk.ts]
|   |-- -> injected/default services + SessionManager.buildSessionContext()
|   |-- Restores messages, model, thinking level and tool selection
|   `-- Creates Agent, CacheWarmer and AgentSession; injects stream wrapper
|
`-- AgentSessionRuntime [core/agent-session-runtime.ts]
    |-- Current AgentSession [core/agent-session.ts]
    |   |-- Run coordination and public control
    |   |   |-- Active/preflight flags, idle wait, listeners, displayed queues
    |   |   |-- Pending custom messages and session-owned abort controllers
    |   |   |-- prompt / steer / followUp / abort / waitForIdle / subscribe
    |   |   `-- _preparePrompt / _prepareRun / _startRun
    |   |       |-- -> resources + ExtensionRunner input/before_agent_start hooks
    |   |       `-- -> Agent.prompt(); recovery/continuations -> Agent.continue()
    |   |-- Agent: held turn engine and live state [detail: engine]
    |   |   `-- SDK stream wrapper -> settings, extension hooks, ModelRuntime, warmer
    |   |-- SessionManager: held canonical history [detail: history]
    |   |-- ExtensionRunner: session-created execution bridge
    |   |   |-- Loaded extensions/runtime references, bindings and error listeners
    |   |   |-- ModelRegistry facade -> shared ModelRuntime; reads -> SessionManager
    |   |   `-- Bound actions -> session; replacement/UI actions -> host bindings
    |   |-- Tool environment: definitions, executable registry and loadout
    |   |   |-- Built-in/custom/extension tools; allow/deny, pending/hidden names
    |   |   |-- Built-ins: read, bash, edit, write; grep, find, ls, powershell
    |   |   |-- setActiveToolsByName / preparation -> Agent tools + declarations
    |   |   `-- Lazy NestedToolCallRunner: ctx.executeTool -> hooks + registry
    |   |       `-- Nested calls and usage -> parent tool-result message
    |   |-- Shell work: executeBash / recordBashResult
    |   |   |-- Abort controllers + pending BashExecutionMessage queue
    |   |   `-- -> bash-executor operations; output -> subscribers; result -> history
    |   |-- Context maintenance and recovery (session methods, not engine state)
    |   |   |-- compact / auto-compaction -> core/compaction helpers
    |   |   |   |-- -> settings + branch projection + model limits
    |   |   |   |-- -> extension summary/cancel hook, else Agent.streamFunction
    |   |   |   `-- -> appendCompaction; refreshed projection -> Agent
    |   |   |-- navigateTree -> optional branch summary + history branch operations
    |   |   `-- Retry budget/backoff + abortable wait -> context edits + continue
    |   |-- Event bridge: _handleAgentEvent / _emitAgentSettled
    |   |   |-- Agent events -> extensions first -> public subscribers
    |   |   |-- message_end -> history; delayed inserts preserve tool-result order
    |   |   `-- Recovery/boundary continuations finish -> warmer + agent_settled
    |   |-- CacheWarmer: held request snapshot, validity check and warming state
    |   |   `-- -> ModelRuntime; usage -> SessionManager; onWarmed -> entry_appended
    |   |-- Model selection: setModel / cycleModel / setThinkingLevel
    |   |   `-- -> Agent + history metadata; optional defaults -> settings
    |   |-- Inspection/export -> history + projection + tool renderers
    |   |-- reload: shutdown/invalidate runner; reload settings/resources; rebuild
    |   |   `-- Preserves flags/tool intent; session_start only when bindings exist
    |   `-- dispose: abort work, invalidate runner, detach listeners, cancel warmer
    |-- AgentSessionServices: cwd-bound service references [detail: services]
    |   `-- Shared with session; injection allowed, not session-private copies
    `-- Replacement lifecycle: switch / new / fork / import
        |-- -> abort old session; session_shutdown; host teardown; dispose
        `-- -> factory creates next session/services; apply; host rebind
```

```
[Pi coding-agent session core]
```

```
Agent: session-held turn engine [packages/agent/src/agent.ts]
|
|-- Mutable live state
|   |-- Messages + system prompt, selected model and thinking level
|   `-- Executable tools and streaming status (not the canonical history)
|-- Scheduling
|   |-- Steering/follow-up queues, active-run promise and AbortController
|   `-- Event listeners -> AgentSession event bridge
|-- Injected callbacks
|   |-- prepareRequest / prepareNextTurn / finishTurn -> session hooks
|   |-- transformContext -> ExtensionRunner; convertToLlm -> provider messages
|   `-- streamFunction -> SDK wrapper -> ModelRuntime.streamSimple()
`-- prompt / continue
    `-- -> runAgentLoop / runAgentLoopContinue [agent-loop.ts functions]
        |-- Inner loop: assistant responses, tool results and steering
        |-- Outer loop: follow-ups; boundary decisions may request continuation
        |-- streamAssistantResponse()
        |   `-- Context transform/conversion -> streamFunction; deltas -> events
        `-- executeToolCalls / runToolCall
            |-- Prepare arguments; before/after hooks -> session/extensions
            |-- Sequential or parallel dispatch -> session's callable tools
            |-- Results -> live conversation + message lifecycle events
            `-- Length-truncated response: fail tool calls, do not execute
```

```
[Agent: session-held turn engine [pac]
```

```
SessionManager: session-held canonical history [core/session-manager.ts]
|
|-- Stored session tree (JSONL or in-memory)
|   |-- Header, entries, parent links, current leaf, ID index and labels
|   `-- Messages, model/thinking changes, summaries, context edits, custom data, usage
|-- Append operations
|   |-- New entry becomes a child of the current leaf
|   `-- -> persistence; raw failed attempts remain available for inspection
|-- Branch operations: getBranch / getTree / branch / createBranchedSession
|   `-- Move leaf or copy a branch; alternate history is not deleted
`-- Projection API: buildSessionProjection / buildSessionContext
    |-- -> pure projection helpers in session-manager.ts
    |-- Selected branch + latest compaction + retained range
    |-- Latest context edits replace/omit model-visible content
    |   `-- Session recovery writes edits for failed attempts and paired results
    |-- Custom data entries are not custom-message context entries
    `-- Effective messages + selection metadata -> Agent live context
        `-- Session restore also uses branch selection to preserve virtual models
```

```
[SessionManager: session-held canonic]
```

```
AgentSessionServices [core/agent-session-services.ts]
|
|-- cwd, agentDir and creation diagnostics
|-- ModelRuntime reference [core/model-runtime.ts]
|   |-- MutableModels, RuntimeCredentials, ModelConfig and availability snapshots
|   |-- Built-in/configured/extension providers and virtual-model registrations
|   |-- resolveModel / streamSimple: model + context + auth -> provider request
|   |   `-- -> @earendil-works/pi-ai catalog, credentials and streaming engine
|   `-- Availability, login/logout, provider registration and model lookup APIs
|-- SettingsManager reference [core/settings-manager.ts]
|   |-- Global/project/effective settings and project-trust state
|   |-- Storage, dirty fields, serialized writes and diagnostics
|   `-- Policies -> session, tools, recovery, resource loader and SDK requests
`-- ResourceLoader reference (normally DefaultResourceLoader)
    |-- Package/resource resolution, metadata and diagnostics
    |-- Retained skills, templates, themes, context files and prompt text
    |   `-- -> session prompt construction; themes -> mode UI
    |-- Loaded extensions + extension runtime -> session's ExtensionRunner
    |   |-- Built-ins: llama.cpp, codemode, tool-search and MCP
    |   `-- Codemode/tool-search/MCP registrations can be replaced
    `-- reload() -> refreshed resources; session rebuilds runner and tool registry
```

```
[AgentSessionServices [core/agent-ses]
```
