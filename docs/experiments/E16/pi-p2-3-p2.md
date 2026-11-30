# Pi · P1 sample 1 · P2 · Expand canvas · sample 3

[E16 · Name the subsystems before expanding them](../E16.md) · [Experiment overview](../README.md)

P2 · Expand canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/c9db6aa3-4abd-4aa3-a309-428856687241.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Pi · P2 sample 3

```
Pi coding-agent session core
|  Nesting = held parts; "->" = calls/data, not containment
|
|-- Mode host: InteractiveMode / print / RPC
|   |-- -> session commands and subscriptions
|   `-- -> runtime replacement and host rebinding
|
|-- Assembly: createAgentSession() [sdk.ts]
|   |-- -> projection + model/settings/resources restore initial state
|   `-- constructs Agent + CacheWarmer + AgentSession
|
`-- AgentSessionRuntime [agent-session-runtime.ts]
    |-- Replacement: switch / new / fork / import
    |   `-- abort -> shutdown -> dispose -> factory -> rebind host
    |-- AgentSessionServices: cwd-bound held service references
    |   `-- -> shared policy, resources and model access
    `-- Current AgentSession [agent-session.ts]
        |-- Run coordination
        |   |-- Preflight/run flags; displayed queues; pending messages
        |   |-- prompt / steer / followUp / abort / waitForIdle
        |   |   `-- -> ExtensionRunner input hooks + resource expansion
        |   `-- _startRun(): -> Agent.prompt(); recovery -> continue()
        |-- Agent: held turn engine [agent.ts]
        |   |-- Live messages/model/thinking/tools/streaming state
        |   |-- Steering + follow-up queues; active run; listeners
        |   `-- prompt / continue -> runAgentLoop*() [functions]
        |       |-- Inner turns/tools/steering; outer follow-ups
        |       |-- -> session request/next-turn/finish-turn hooks
        |       |-- streamAssistantResponse(): transform + convertToLlm
        |       |   `-- -> SDK stream wrapper -> ModelRuntime
        |       `-- executeToolCalls(): sequential or parallel
        |           `-- -> registry + hooks; truncated arguments never executed
        |-- SessionManager: held canonical history
        |   `-- projection -> Agent context (not the raw entry list)
        |-- Context maintenance [session methods, not manager methods]
        |   `-- compaction / navigation / retry -> history + Agent
        |-- ExtensionRunner: session-owned hook and API bindings
        |-- Tool environment: definitions, registry, loadout, nested calls
        |-- Shell state: cancellation + pending BashExecutionMessage
        |   `-- executeBash -> bash executor; ordered result -> history
        |-- CacheWarmer: session-held optional SDK collaborator
        |   |-- Tracks eligible request/prefix; settlement starts idle phase
        |   `-- -> ModelRuntime; appendUsage -> history + entry event
        |-- Event bridge and public subscribers
        |   |-- Agent event -> extensions first -> public listeners
        |   |-- message_end -> SessionManager append
        |   `-- agent_settled after retries and boundary continuations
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
AgentSessionServices: cwd-bound reference bundle
|  [agent-session-services.ts; held references need not be exclusive]
|
|-- cwd + agentDir; creation diagnostics
|-- SettingsManager [settings-manager.ts]
|   |-- Global/project/effective settings; project trust
|   |-- Storage, dirty fields, serialized writes, diagnostics
|   `-- -> run/queue/tool/retry/compaction/request policy
|-- ResourceLoader reference (interface)
|   |-- DefaultResourceLoader implementation
|   |   |-- Package manager + discovery configuration
|   |   |-- LoadExtensionsResult: definitions + runtime registrations
|   |   |   |-- -> session-owned ExtensionRunner during rebuilding
|   |   |   `-- Pending registrations -> ModelRuntime via service creation
|   |   `-- Resource caches + metadata + diagnostics
|   `-- reload/discovery
|       `-- -> settings/trust policy; supplies prompts and runtime inputs
`-- ModelRuntime reference [model-runtime.ts]
    |-- MutableModels catalog + RuntimeCredentials overlay
    |-- ModelConfig + provider/virtual-model registration maps
    |-- Availability snapshot + refresh/credential operation tracking
    |-- resolveModel / getAuth / login / logout / streamSimple
    |   `-- -> composed pi-ai providers for auth and streaming
    `-- Incoming calls (callers are not owned children)
        |-- SDK stream wrapper -> streamSimple
        |   `-- Applies settings timeouts/retries + extension provider hooks
        |-- Summary requests and CacheWarmer -> model streaming
        `-- ExtensionRunner's ModelRegistry facade -> model/auth operations
```

```
[AgentSessionServices: cwd-bound refe]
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
DefaultResourceLoader: held discovery and resource state
|  [resource-loader.ts; implementation of ResourceLoader]
|
|-- cwd/agentDir; paths, disable flags, override callbacks
|-- SettingsManager reference + EventBus reference
|   `-- May be injected; not exclusively loader-owned
|-- DefaultPackageManager (constructed by loader)
|   |-- -> same SettingsManager for resource/package policy
|   `-- resolve / resolveExtensionSources -> enabled paths + metadata
|-- Extension factory inputs
|   |-- Inline factory list + built-in factory map
|   `-- Final loading -> replacement/conflict diagnostics
|-- LoadExtensionsResult (held; passed by reference to runner)
|   |-- Loaded extension definitions; errors and warnings
|   `-- ExtensionRuntime
|       |-- Flag values + MCP server registry
|       |-- Pending provider/native-provider/virtual-model registrations
|       |   `-- -> service creation / runner binding -> ModelRuntime
|       `-- Action bindings + invalidation state
|           `-- -> session-owned runner installs actions; loader is not runner
|-- Resource caches
|   |-- Skills / templates / themes + per-kind diagnostics
|   |-- Context files + system/append prompt text and source paths
|   `-- Last paths + package metadata + extension source maps
|       `-- extendResources -> merge paths and refresh affected caches
`-- reload() (loader operation, not session runtime rebuilding)
    |-- Optional pre-trust extension pass -> host trust resolver
    |-- -> SettingsManager.reload; package resolution; extension loading
    |-- Replace extension result; refresh resource caches
    `-- getExtensions/getSkills/getPrompts/... -> session consumers
```

```
[DefaultResourceLoader: held discover]
```

```
ModelRuntime: catalog, credentials and request state
|  [model-runtime.ts; may be shared by session callers]
|
|-- MutableModels (created via pi-ai createModels)
|   |-- Composed provider map
|   |-- ModelsStore reference: injected, file-backed or in-memory
|   |-- Refresh generations/controllers + publication chains
|   `-- -> same RuntimeCredentials for provider auth
|-- RuntimeCredentials [runtime-credentials.ts]
|   |-- CredentialStore reference (default: DefaultAuthStorage)
|   |-- Nonpersistent API-key override map
|   `-- Pending store modifications; settled() awaits completion
|-- ModelConfig [model-config.ts]
|   `-- Parsed provider overlays + load error; refreshed from models.json
|-- Provider composition state
|   |-- Default/builtin + native extension provider maps
|   |-- Extension config overlays + composition errors
|   |-- Virtual models indexed by provider and model ID
|   `-- recomposeProvider -> composed provider installed in MutableModels
|-- Availability snapshot
|   |-- All/available models; configured/stored providers; auth checks
|   `-- Refresh sequence guards + error state reject stale updates
|-- Credential-operation promises (serialized per provider)
|   `-- login/logout -> MutableModels -> synchronize credential state
`-- Request operations (methods, not separate held engines)
    |-- resolveModel -> virtual resolver or concrete selection
    |-- getAuth -> catalog/provider auth using credential overlay
    `-- streamSimple -> normalized context + lazy stream
        |-- Virtual route -> output cap; discard cross-provider credentials
        `-- prepareRequest -> auth/base URL + merged/transformed headers
            `-- -> composed provider.streamSimple; returns event stream
```

```
[ModelRuntime: catalog, credentials a]
```
