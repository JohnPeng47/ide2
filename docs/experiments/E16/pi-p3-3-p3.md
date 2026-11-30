# Pi · P2 sample 2 · Recursive expansion · sample 3

[E16 · Name the subsystems before expanding them](../E16.md) · [Experiment overview](../README.md)

P3 · Second expansion · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/76dae51e-abfd-412f-a3fb-1a49f18ed630.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Pi · P3 sample 3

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
AgentSessionServices: cwd-bound service bundle [agent-session-services.ts]
|  Held references, not exclusive ownership; supplied objects may be shared
|
|-- cwd + agentDir + diagnostics
|-- settingsManager: SettingsManager
|   |-- Global/project/effective settings + project-trust state
|   |-- Storage reference + dirty tracking + write queue + diagnostics
|   `-- Policy getters -> session run/tools/retry/compaction; SDK requests
|-- resourceLoader: ResourceLoader
|   `-- DefaultResourceLoader (default implementation)
|       |-- SettingsManager reference -> same bundle settings
|       |-- EventBus reference + DefaultPackageManager
|       |-- LoadExtensionsResult
|       |   |-- Loaded Extension[] + diagnostics
|       |   `-- ExtensionRuntime: registration state + flag values
|       |       `-- -> session-owned ExtensionRunner during rebuild
|       |-- Skills/templates/themes/context/system prompt caches
|       |-- Path/source metadata + resource diagnostics
|       `-- reload/discovery -> prompt preparation + runtime rebuild
`-- modelRuntime: ModelRuntime
    |-- MutableModels catalog + RuntimeCredentials overlay + ModelConfig
    |-- Provider/virtual-model registrations + availability snapshot
    |-- resolveModel / getAuth / login / logout / streamSimple
    |   `-- -> composed pi-ai providers: catalog, auth and streaming
    `-- Call sites (arrows only; not owned collaborators)
        |-- <- SDK stream wrapper -> streamSimple
        |   `-- Settings timeouts/retries + extension provider hooks
        |-- <- Summary requests and CacheWarmer -> streaming
        `-- <- ExtensionRunner's ModelRegistry -> model/auth operations
```

```
[AgentSessionServices: cwd-bound serv]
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
SettingsManager: held policy and persistence [settings-manager.ts]
|  Methods shown beside their state; callers remain outside this object
|
|-- Settings snapshots
|   |-- globalSettings + projectSettings
|   `-- settings: effective deep merge; applyOverrides affects this view
|-- projectTrusted flag
|   |-- Untrusted: ignore project reads; reject project writes
|   `-- setProjectTrusted -> clear project dirty state; rebuild effective view
|-- storage: SettingsStorage reference (one backend)
|   |-- FileSettingsStorage: global/project paths
|   |   `-- withLock -> lock/read/update/write; release in finally
|   `-- Or InMemorySettingsStorage: global/project serialized values
|-- Dirty tracking (separate global/project)
|   |-- Modified field sets + nested-key maps
|   `-- save/saveProjectSettings -> snapshot settings + dirty keys
|-- writeQueue: serialized Promise chain
|   |-- -> storage.withLock: merge dirty snapshot into latest stored values
|   |-- Project writes recheck trust; errors collected by queue
|   `-- flush() waits; reload() waits before rereading both scopes
|-- Diagnostic state
|   |-- Per-scope load errors + settings paths + SettingsError[]
|   |-- Load errors block saving that scope until cleared
|   `-- drainErrors() -> callers; clears collected errors
`-- Policy getter/setter methods
    |-- -> AgentSession: run/queue/tool/retry/compaction policy
    |-- -> DefaultResourceLoader/PackageManager: discovery settings
    `-- <- SDK buildRequestOptions() reads timeout/retry/identity policy
        `-- SDK -> ModelRuntime.streamSimple(options); no direct dependency
```

```
[SettingsManager: held policy and per]
```

```
ModelRuntime: held model/auth infrastructure [model-runtime.ts]
|  Fields below are runtime-owned unless marked as references
|
|-- models: MutableModels (pi-ai ModelsImpl)
|   |-- Provider map: composed provider objects
|   |-- ModelsStore reference: file-backed or in-memory catalog cache
|   |-- CredentialStore reference -> this runtime's RuntimeCredentials
|   |-- AuthContext + optional identity
|   `-- Refresh generations/controllers + publication chains
|-- credentials: RuntimeCredentials [runtime-credentials.ts]
|   |-- CredentialStore reference (default: DefaultAuthStorage)
|   |-- Nonpersistent API-key overrides by provider
|   `-- Pending modification promises; settled() -> await writes
|-- config: ModelConfig [model-config.ts]
|   `-- Frozen provider config map from models.json + load error
|-- Provider composition state
|   |-- Default/builtin providers + native/config extension overlays
|   |-- Virtual model maps: model definitions + routing callbacks
|   |-- Composition errors by provider
|   `-- recomposeProvider() -> composeModelProvider -> models.setProvider
|-- Availability state
|   |-- Snapshot: all/available models, configured/stored providers, auth
|   `-- Global/per-provider refresh sequence guards + error state
|-- Credential-operation tails by provider
|   `-- login/logout/runtime key changes -> serialize; refresh derived state
`-- Request/routing methods (not additional objects)
    |-- resolveModel(virtual selection)
    |   `-- -> registered route; validate physical target + auth; return route
    |-- getAuth(model) -> MutableModels; merge configured headers
    `-- streamSimple(model, context, options)
        |-- <- SDK wrapper: settings-derived request options + hooks
        |-- <- Summary requests / CacheWarmer (independent callers)
        |-- Normalize context; defer work via lazyStream
        |-- Virtual model -> resolveModel; cap output; drop cross-provider auth
        `-- Physical model -> prepareRequest
            |-- -> provider lookup + getAuth; merge URL/headers/env
            |-- -> caller transformHeaders when supplied
            `-- -> composed provider.streamSimple; events to caller
```

```
[ModelRuntime: held model/auth infras]
```
