# Pi · core tree · P1 · Generate canvas · sample 3

[E16 · Name the subsystems before expanding them](../E16.md) · [Experiment overview](../README.md)

P1 · Generate canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/5d1e9a92-7ac0-44d8-89ba-0eceee69adef.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v1).

## Pi · P1 sample 3

```
Pi coding-agent session core
|
|-- Application hosts: InteractiveMode / print / RPC
|   `-- -> session commands + subscriptions; runtime replacement/rebinding
|
`-- AgentSessionRuntime [core/agent-session-runtime.ts:74]
    |-- Replacement lifecycle: switch / new / fork / import
    |   `-- abort -> shutdown hooks -> dispose -> factory -> host rebind
    |-- AgentSessionServices: cwd-bound service references [services detail]
    |-- Runtime factory callback -> services + SDK createAgentSession()
    |   `-- -> restore projection + selection; construct Agent, warmer, session
    `-- Current AgentSession [core/agent-session.ts:409]
        |-- Run coordination and public control
        |   |-- Active/preflight flags; displayed queues; pending custom messages
        |   |-- prompt / steer / followUp / abort / waitForIdle / subscribe
        |   |-- _preparePrompt / _prepareRun / _startRun
        |   |   |-- -> runner commands, input interception, before_agent_start
        |   |   |-- -> resources + images + tool/system changes -> input
        |   |   `-- -> Agent.prompt(); recovery/boundaries -> Agent.continue()
        |   `-- _handleAgentEvent / _emitAgentSettled
        |       |-- -> extension handlers first, then public subscribers
        |       |-- message_end -> SessionManager append message/custom entry
        |       `-- settled after recovery/continuations -> warmer + listeners
        |-- Agent: live turn engine [engine detail]
        |-- SessionManager: held canonical history [history detail]
        |-- Context maintenance and recovery (session-owned operations)
        |   |-- compact / auto-compaction: limits + settings + projection
        |   |   |-- -> runner may cancel/summarize; else summary via streamFunction
        |   |   `-- -> appendCompaction; refreshed projection -> Agent
        |   |-- navigateTree -> optional branch summary -> branch + restore
        |   `-- Retry budget/backoff + abort controller
        |       `-- -> omit recovery attempt by context edit; continue/compact
        |-- Tool environment: definitions, executable registry, loadout
        |   |-- Built-in/custom/extension tools; allow/deny + pending names
        |   |-- Active/callable tools + hidden declarations -> Agent/context
        |   |-- Default: read, bash, edit, write; also grep, find, ls, powershell
        |   |-- -> tool adapters, mutation queue, truncation and renderers
        |   `-- NestedToolCallRunner (lazy): ctx.executeTool -> registry + hooks
        |       `-- Nested calls/usage -> parent tool-result message
        |-- Shell execution state (separate from model tool dispatch)
        |   |-- Abort controllers + pending BashExecutionMessage results
        |   `-- executeBash -> bash-executor; chunks -> subscribers
        |       `-- recordBashResult -> history/context; defer to keep result order
        |-- ExtensionRunner [core/extensions/runner.ts:364]
        |   |-- Holds loaded extension/runtime references, UI/mode bindings
        |   |-- Commands + input/context/tool/provider/boundary hooks
        |   |-- Bound actions -> session; reads -> SessionManager
        |   `-- ModelRegistry compatibility facade -> shared ModelRuntime
        |-- CacheWarmer: eligible request snapshot + warming lifecycle
        |   `-- -> ModelRuntime.streamSimple; usage -> history + session events
        |-- Model selection: setModel / cycleModel / setThinkingLevel
        |   `-- -> Agent + history metadata; optional defaults -> settings
        |-- Inspection/export -> stored entries, projection, tool renderers
        |-- reload(): shutdown/invalidate runner; preserve flags/tool intent
        |   `-- -> reload settings/resources; rebuild runner/registry
        |       `-- session_start + resource extension when bindings exist
        |-- dispose(): abort work, invalidate runner, unsubscribe, cancel warmer
        `-- Borrowed service references -> runtime services, not private copies
```

```
[Pi coding-agent session core]
```

```
Agent - held by AgentSession
[packages/agent/src/agent.ts:194; agent-loop.ts]
|
|-- Mutable live state
|   `-- Messages, model, thinking, tools, streaming status
|-- Scheduler
|   |-- Steering and follow-up queues (not the UI's displayed queues)
|   `-- Active run promise/controller + event listeners
|-- Installed callbacks (supplied by AgentSession / SDK)
|   |-- prepareRequest / prepareNextTurn / finishTurn -> session orchestration
|   |-- beforeToolCall / afterToolCall -> session extension hooks
|   `-- transformContext + convertToLlm + injected streamFunction
`-- prompt / continue -> runAgentLoop / runAgentLoopContinue
    |-- Inner loop: assistant response, tool results, steering
    |-- Outer loop: follow-ups after the agent would otherwise stop
    |-- streamAssistantResponse()
    |   |-- Context hook -> conversion -> normalized provider messages
    |   |-- -> SDK request wrapper -> ModelRuntime.streamSimple
    |   |   `-- Settings retry/timeout policy + extension provider hooks
    |   `-- Deltas -> lifecycle events -> AgentSession event bridge
    `-- executeToolCalls / runToolCall (loop helpers, not owned objects)
        |-- Prepare arguments; before/after hooks; parallel or sequential
        |-- -> executable tools from session registry -> tool-result messages
        `-- Output-limit-truncated tool calls fail without execution
```

```
[Agent - held by AgentSession]
```

```
SessionManager - held by AgentSession
[core/session-manager.ts:995]
|
|-- Canonical session tree (JSONL persistence or in-memory)
|   |-- Header + entries + parent links + current leaf
|   |-- Entry index, labels and label timestamps
|   `-- Messages, model/thinking changes, compaction/branch summaries,
|       context edits, custom entries and usage records
|-- append*(): new child at current leaf
|   |-- <- session message bridge, shell results, model selection
|   |-- <- compaction/navigation summaries + retry omission edits
|   `-- <- CacheWarmer -> appendUsage (warming usage records)
|-- getBranch / getTree / branch / createBranchedSession
|   `-- Branching moves the leaf; alternate history is retained
`-- buildSessionProjection / buildSessionContext [line 544]
    |-- Selected branch + latest compaction + context edits
    |-- Effective messages + model/thinking metadata; source provenance
    |-- Recovery edits omit failed attempts and matching tool results
    |   `-- Raw stored attempts remain available for inspection
    |-- -> SDK restoration + AgentSession request/context refresh
    `-- -> statistics / JSONL export / HTML rendering (session/export helpers)
```

```
[SessionManager - held by AgentSessio]
```

```
AgentSessionServices - references held by AgentSessionRuntime
[core/agent-session-services.ts]
|
|-- cwd + agentDir + diagnostics
|-- SettingsManager [core/settings-manager.ts:272]
|   |-- Global/project settings, merged policy and project trust
|   |-- Storage, dirty fields, serialized writes and diagnostics
|   `-- -> session/tools/recovery + SDK transport/retry/shell/image policy
|-- DefaultResourceLoader [core/resource-loader.ts:343]
|   |-- Package manager, event bus, paths/source metadata, diagnostics
|   |-- Retained resources: extensions, skills, templates, themes,
|   |   context files and system-prompt text
|   |-- Built-ins: llama.cpp; replaceable codemode, tool-search, MCP
|   |-- -> loaded extension/runtime references -> session ExtensionRunner
|   `-- -> skills/templates/context/system text -> prompt construction
`-- ModelRuntime [core/model-runtime.ts:174]
    |-- MutableModels + RuntimeCredentials + ModelConfig + snapshots
    |-- Built-in/configured/extension providers + virtual models
    |-- getAvailable / getAuth / login/logout / registerProvider / resolveModel
    |-- streamSimple: resolve model + auth/config -> provider request
    |   `-- -> @earendil-works/pi-ai catalog, credentials and streaming
    |-- <- extension provider registrations; ModelRegistry delegates here
    `-- Shared by Agent requests, summaries and CacheWarmer

Service factory accepts injected model/settings; creates/reloads loader.
Replacement factory resolves services for target cwd; SDK may also run alone.
```

```
[AgentSessionServices - references he]
```
