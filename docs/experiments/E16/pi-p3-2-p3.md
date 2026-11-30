# Pi · P2 sample 2 · Recursive expansion · sample 2

[E16 · Name the subsystems before expanding them](../E16.md) · [Experiment overview](../README.md)

P3 · Second expansion · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/c22d711f-9a98-4da2-a205-9a2cc856015d.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Pi · P3 sample 2

```
Pi coding-agent session core
|  Nesting = held parts/method groups; "->" = calls/data, not containment
|
|-- Mode host: InteractiveMode / print / RPC
|   |-- -> session commands and subscriptions
|   `-- -> runtime replacement and host rebinding
|
|-- Assembly: createAgentSession() [sdk.ts]
|   |-- -> projection + model/settings/resources restore initial state
|   `-- -> constructs Agent + CacheWarmer + AgentSession
|
`-- AgentSessionRuntime [agent-session-runtime.ts]
    |-- Replacement: switch / new / fork / import
    |   `-- abort -> shutdown -> dispose -> factory -> rebind host
    |-- AgentSessionServices: cwd-bound held service references
    |   `-- -> shared policy, resources and model access
    `-- Current AgentSession [agent-session.ts]
        |-- Run coordination: session fields and method groups
        |   `-- Event bridge/subscribers; -> Agent and extension hooks
        |-- Agent: held turn engine [agent.ts]
        |   `-- Live state + queue objects + active run + callback bindings
        |-- SessionManager: held canonical history
        |   `-- projection -> Agent context (not the raw entry list)
        |-- Context maintenance [session methods, not manager methods]
        |   `-- compaction / navigation / retry -> history + Agent
        |-- ExtensionRunner: session-owned hook and API bindings
        |-- Tool environment: definitions, registry, loadout, nested calls
        |-- Shell state: cancellation + pending BashExecutionMessage
        |   `-- executeBash -> bash executor; ordered result -> history
        |-- CacheWarmer: session-held optional SDK collaborator
        |   |-- Eligible request/prefix; settle -> idle or stop (mode-dependent)
        |   `-- -> ModelRuntime; appendUsage -> history + entry event
        |-- Model selection: setModel / cycleModel / thinking
        |   `-- -> Agent + history; optional SettingsManager persistence
        |-- reload(): invalidate runner; reload settings/resources
        |   `-- rebuild bindings/registry; session_start when bound
        `-- dispose(): abort work; invalidate runner; detach listeners
            `-- cancel CacheWarmer; clean session resources
```

```
[Pi coding-agent session core]
```

```
AgentSessionServices: cwd-bound held references
|  [agent-session-services.ts; injected objects may be shared]
|
|-- Scope: cwd + agentDir + diagnostics
|-- SettingsManager [settings-manager.ts]
|   |-- Global/project/effective settings; project trust
|   |-- Storage, dirty fields, serialized writes, diagnostics
|   `-- -> run/queue/tool/retry/compaction/request policy
|-- ResourceLoader reference (default: DefaultResourceLoader)
|   |-- Package/discovery state (default implementation)
|   |-- Loaded extensions + runtime registration state
|   |   `-- -> session-owned ExtensionRunner (not a loader child)
|   `-- Prompt resources -> session prompt preparation
`-- ModelRuntime reference
    |-- MutableModels + RuntimeCredentials + ModelConfig
    |-- Provider registration, virtual routing, availability
    |   `-- <- loader registrations via services factory / runner
    |-- resolveModel / getAuth / login / logout / streamSimple
    |   `-- -> pi-ai provider catalog, auth and streaming
    `-- Callers (relationships, not owned children)
        |-- SDK stream wrapper -> streamSimple
        |   `-- Settings timeouts/retries + extension provider hooks
        |-- Summary requests and CacheWarmer -> model streaming
        `-- ExtensionRunner's ModelRegistry facade -> model/auth operations
```

```
[AgentSessionServices: cwd-bound held]
```

```
AgentSession: extension and tool environment
|
|-- ExtensionRunner [extensions/runner.ts]
|   |-- Loaded extension/runtime references + flags/registrations
|   |-- Mode/UI bindings, command actions, error listeners
|   |-- ModelRegistry facade -> shared ModelRuntime
|   |-- Context reads -> SessionManager; actions -> AgentSession/host
|   `-- Input/context/tool/provider/boundary hooks affect execution
|-- Definition-first tool environment [agent-session.ts]
|   |-- Built-in/custom/extension definitions + executable registry
|   |-- Active/callable exposure, allow/deny, pending/hidden names
|   |-- setActiveToolsByName -> Agent tools + transcript declarations
|   `-- Built-ins [tools/index.ts]
|       |-- Default: read, bash, edit, write
|       |-- Additional: grep, find, ls, powershell
|       `-- -> adapters, file-mutation queue, truncation/renderers
|-- NestedToolCallRunner (lazy session-owned instance)
|   |-- ctx.executeTool -> callable registry -> runToolCall hooks
|   `-- Nested calls + usage -> parent tool-result message
|-- executeBash / recordBashResult (separate shell entry point)
|   |-- -> executeBashWithOperations; deltas -> subscribers
|   `-- Deferred results preserve tool-result order -> history
`-- Runtime rebuilding [session._buildRuntime / reload]
    |-- -> ResourceLoader's loaded extensions and registration state
    |-- Construct Runner + ModelRegistry; bind session/host actions
    |-- -> settings for tool construction; rebuild registry/loadout
    `-- Built-in extension factories supplied by application
        |-- llama.cpp, codemode, tool-search, MCP
        `-- Last three replaceable by matching registrations
```

```
[AgentSession: extension and tool env]
```

```
AgentSession: canonical history and context maintenance
|
|-- SessionManager [session-manager.ts]
|   |-- Header + append-only entry tree: JSONL or memory
|   |-- Parent links, current leaf, entry indexes and labels
|   |-- Messages, selections, summaries, context edits, custom/usage
|   |-- append* -> child at leaf; branch -> moves leaf, keeps siblings
|   `-- buildSessionProjection / buildSessionContext
|       |-- Selected path + latest compaction + context edits
|       `-- Effective messages/model/thinking -> Agent live state
|-- Compaction (AgentSession-owned coordination)
|   |-- Thresholds: projection + model limits + settings
|   |-- -> compaction helpers; extension may cancel/supply summary
|   |-- Otherwise -> model-backed summary request
|   `-- appendCompaction -> refreshed projection -> Agent
|-- Tree navigation (AgentSession.navigateTree)
|   |-- -> optional generateBranchSummary
|   `-- -> manager branch operations -> restored Agent context
|-- Retry / overflow recovery (AgentSession-owned coordination)
|   |-- Budget/backoff + abortable wait
|   |-- Recovery omissions append null context edits
|   |   `-- Raw failed attempt/results remain; projection omits them
|   `-- transient -> Agent.continue(); overflow -> compaction
`-- Inspection/export (AgentSession APIs + helper modules)
    `-- Stored entries + projection + renderers -> stats/JSONL/HTML
```

```
[AgentSession: canonical history and ]
```

```
AgentSession: run coordination and event bridge
|  [agent-session.ts fields/methods, not separate coordinator objects]
|
|-- Run-control state
|   |-- Preflight count; active/abort flags; idle-wait promise
|   `-- Retry/compaction state -> history-recovery
|-- Input and pending-message state
|   |-- Displayed steering/follow-up text; queued-image tracking
|   |-- Pending next-turn/custom messages
|   `-- prompt / steer / followUp
|       |-- -> ExtensionRunner input hooks; skills/templates
|       `-- -> Agent prompt or typed message queues
|-- Run lifecycle methods
|   |-- _startRun(): mark active; _prepareRun()
|   |   |-- -> compaction check; before_agent_start hook
|   |   `-- Prepare prompt/loadout; consume pending next-turn messages
|   |-- -> Agent.prompt(); post-run recovery -> Agent.continue()
|   |-- -> agent_before_settle boundary; commit drafts; may continue
|   `-- Finally: flush pending shell/custom messages; settle
|-- Agent-event bridge state
|   |-- Subscription + public listener list
|   |-- Message-to-entry IDs; boundary-dispatch tracking
|   |-- _handleAgentEvent()
|   |   |-- Nested-call records -> parent tool-result; update displayed queues
|   |   |-- -> ExtensionRunner first -> public subscribers
|   |   |-- message_end -> append supported messages to SessionManager
|   |   `-- turn_end -> flush pending custom messages
|   `-- _emitAgentSettled()
|       |-- -> CacheWarmer.onAgentSettled(); clear session run flag
|       |-- -> extensions then subscribers; drain deferred settled actions
|       `-- Resolve session idle wait only when idle
`-- Hook bindings installed on held Agent
    |-- prepareRequest -> canonical projection; optional model routing
    |-- prepareNextTurn -> refreshed context/model/tools
    `-- finishTurn -> extension boundary + committed history drafts
```

```
[AgentSession: run coordination and e]
```

```
Agent: held turn engine [packages/agent/src/agent.ts]
|
|-- MutableAgentState
|   |-- Messages + model + thinking level + executable tools
|   |-- Streaming message/flag; pending tool-call IDs; error
|   `-- systemPrompt derived from transcript system messages
|-- Two PendingMessageQueue instances
|   |-- Steering queue; follow-up queue
|   `-- Each holds messages + mode: all / one-at-a-time
|-- ActiveRun (only while running)
|   |-- AbortController
|   `-- Completion promise + resolver
|-- Listener Set
|   `-- processEvents(): reduce state, then await listeners
|       `-- -> AgentSession event bridge
|-- Held callback/config bindings
|   |-- SDK streamFunction + context/LLM conversion callbacks
|   `-- Session request/next-turn/finish-turn and tool hooks
`-- prompt / continue (methods)
    |-- Snapshot messages/tools; bind queue-drain callbacks
    |-- runWithLifecycle(): create ActiveRun; finally finishRun()
    |   `-- agent_end listeners finish before ActiveRun clears
    `-- -> runAgentLoop / runAgentLoopContinue [agent-loop.ts functions]
        |-- Local context/config; inner turns/tools/steering, outer follow-ups
        |-- -> session request/next-turn/finish-turn callbacks
        |-- -> streamAssistantResponse()
        |   |-- transformContext -> convertToLlm
        |   `-- -> SDK stream wrapper -> ModelRuntime.streamSimple
        |-- -> executeToolCalls(): sequential or parallel
        |   |-- Lookup executable tools in context.tools; before/after hooks
        |   `-- Token-limit truncation: error results, no tool execution
        `-- Events -> Agent.processEvents(); results -> local context
```

```
[Agent: held turn engine [packages/ag]
```

```
DefaultResourceLoader [resource-loader.ts]
|  Implements ResourceLoader; references need not be exclusively owned
|
|-- Shared references
|   |-- SettingsManager -> trust / resource selections
|   `-- EventBus -> supplied to extension loading
|-- DefaultPackageManager (constructed by loader)
|   |-- cwd / agentDir / built-in names
|   `-- SettingsManager reference -> resolve packages + enabled paths
|-- Discovery inputs and indexes
|   |-- Additional paths, inline factories, built-in factory map
|   |-- Disable flags + override callbacks
|   `-- Resource metadata, extension source maps, last loaded paths
|-- extensionsResult: LoadExtensionsResult
|   |-- extensions[]: loaded Extension objects
|   |   |-- Handlers / tools / commands / flags / shortcuts
|   |   `-- Renderers + source metadata
|   |-- Errors / warnings
|   `-- runtime: shared ExtensionRuntime
|       |-- flagValues + MCP server registry
|       |-- Pending provider/native/virtual registrations
|       |   `-- -> services factory or bound runner -> ModelRuntime
|       `-- API/context function bindings -> installed by session's runner
|-- Prompt/resource caches
|   |-- Skills / prompts / themes + diagnostics
|   |-- Context file records; system/append prompt text + source paths
|   `-- -> session prompt preparation and mode rendering
`-- reload / extendResources (loader methods)
    |-- reload -> optional trust callback -> SettingsManager.reload
    |-- -> package resolution; enabled paths + factory loading
    |-- Omit replaceable extensions with conflicting registrations
    |-- Replace caches/metadata; extendResources adds resource paths
    `-- getExtensions() -> AgentSession._buildRuntime; not a runner owner
```

```
[DefaultResourceLoader [resource-load]
```

```
ModelRuntime [model-runtime.ts]
|  Held by services/session; methods below operate on held parts
|
|-- MutableModels (pi-ai ModelsImpl)
|   |-- Provider map: composed Provider objects
|   |-- ModelsStore reference (default: file or memory)
|   |-- AuthContext + identity; refresh controllers/generations
|   |-- Per-provider publication promise chains
|   `-- CredentialStore reference -> same RuntimeCredentials below
|-- RuntimeCredentials
|   |-- CredentialStore reference (default: AuthStorage)
|   `-- Runtime API-key overrides + pending modification promises
|-- ModelConfig
|   `-- Parsed provider configurations + load/validation error
|-- Registration/composition state
|   |-- Default/current built-ins; native/config extension provider maps
|   |-- Virtual-model map: model + routing callback per provider/model
|   `-- Composition errors; -> composeModelProvider / withVirtualModels
|-- Availability snapshot and refresh sequencing
|   |-- All/available models; configured/stored providers; auth checks
|   `-- Global/provider sequence counters + availability error
|-- Credential operation queues: per-provider promise tails
|   `-- login/logout/API-key changes -> synchronize catalog + availability
`-- Model/auth operations (methods; not additional service objects)
    |-- registerProvider / registerNativeProvider / registerVirtualModel
    |   `-- Update registrations -> recompose held Models + refresh snapshot
    |-- resolveModel -> held virtual routing callback
    |   `-- Validate physical target + auth; clamp thinking; return routing state
    |-- getAuth -> Models auth resolution + configured headers
    `-- streamSimple
        |-- Normalize context; virtual route if needed
        |   `-- Cap output; drop caller credentials when provider changes
        `-- prepareRequest -> auth/base URL/headers/env -> Provider.streamSimple
```

```
[ModelRuntime [model-runtime.ts]]
```
