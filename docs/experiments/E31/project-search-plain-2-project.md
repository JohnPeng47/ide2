# Ghostty · step 4 canvas · Search · no description · Astra/high · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/7fdd3d2c-efa8-47a3-8a3d-2702bea2ea92.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v1).

## Search · no description · sample 2

```
Surface: search scope
|
`-- search: ?Surface.Search                         owns optional session
    |-- state: terminal.search.Thread -> [A]        owns worker resources
    |   `-- search: ?TerminalSearch -> [B]           owns search caches
    |-- thread: std.Thread -> [C]                   owns worker lifetime
    `-- searchCallback_(event) -> [D]               publishes copied results

Surface keeps Search at a stable address until its worker joins.
Source: src/Surface.zig
```

```
[Surface: search scope]
```

```
[A] Search worker ownership
|
|-- Surface.Search                                owns worker pair
|   |-- state: terminal.search.Thread             stable worker address
|   `-- thread: std.Thread                        joinable worker handle
|
|-- Thread                                        owns execution resources
|   |-- mailbox: *Mailbox                         owns allocated queue
|   |   |-- BlockingQueue(Message, 64)            bounded command storage
|   |   `-- change_needle | select                query and navigation
|   |-- loop: xev.Loop                            worker event loop
|   |-- wakeup / stop: xev.Async                  mailbox and shutdown signals
|   `-- refresh: xev.Timer                        periodic state observation
|
|-- search: ?TerminalSearch                       owns current query
|   `-- notify_state: NotifyState                 owns notification cache
|       |-- key / total / complete                last reported progress
|       `-- selected: ?Selected                   index and untracked bounds
|
`-- opts: Options                                 borrowed external endpoints
    |-- terminal: *Terminal                       borrowed emulator pointer
    |   `-- -> io: terminal                       outside search ownership
    |-- mutex: *Mutex                             shared terminal access lock
    |   `-- -> surface: renderer_state.mutex       outside search ownership
    `-- event_cb / event_userdata                 borrowed callback and surface

The worker owns search state, not the terminal or its mutex.
Thread.deinit() is safe only after the worker has joined.
Source: src/Surface.zig
src/terminal/search/Thread.zig
```

```
[[A] Search worker ownership]
```

```
[B] TerminalSearch data and validity
|
|-- viewport: ViewportSearch                       owns visible-page search
|   |-- window: SlidingWindow                      owns copied search input
|   |-- fingerprint: Fingerprint                   owns page identity list
|   |   `-- entries: node / serial                  borrowed identity tokens
|   `-- active_dirty: ?bool                         mutable-area invalidation hint
|
|-- screens: EnumMap(Key, ScreenSearch)             owns per-screen searchers
|   |-- screen_generations / active_key             screen validity and routing
|   `-- ScreenSearch                               retains results across switches
|       |-- screen: *Screen                        borrowed live screen
|       |   `-- -> terminal: screens               outside search ownership
|       |-- active: ActiveSearch                   owns forward search window
|       |-- history: ?HistorySearch                owns reverse search window
|       |   |-- searcher: PageListSearch            borrowed list; owned buffers
|       |   `-- start_pin / searcher.pin            registered history locations
|       |-- active_results / history_results       owns flattened result arrays
|       |-- selected: ?SelectedMatch               owns tracked highlight handle
|       |   `-- idx / highlight                    newest-first index and bounds
|       `-- rows / cols / state                    dimensions and search progress
|
|-- viewport_matches: ArrayList(Flattened)          owns cached viewport results
|   `-- stale_viewport_matches: bool               deferred result collection
|
`-- SlidingWindow                                  owns matching buffers
    |-- needle / data / overlap_buf                query and formatted text
    |-- meta: node / serial / rows / cell_map       copied identity and coordinates
    |-- chunk_buf: MultiArrayList(Chunk)            reusable result chunk storage
    `-- direction: forward | reverse               active versus history traversal

Search buffers own text and metadata, never terminal pages.
Tracked pin storage belongs to the outside page-storage: PageList; valid-screen cleanup unregisters it.
Flattened results own chunk arrays but retain only borrowed node identities.
Source: src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/sliding_window.zig
src/terminal/search/viewport.zig
```

```
[[B] TerminalSearch data and validity]
```

```
[C] Search over changing state
|
|-- Surface.performBindingAction(.search)           start or replace query
|   |-- Initialize Search in Surface.search         preserve stable worker address
|   |-- Spawn Thread.threadMain(&state)             start dedicated worker
|   `-- Push change_needle; notify wakeup           transfer query command
|       `-- Thread.changeNeedle()                   replace changed query state
|           |-- Skip ASCII-case-equivalent needle  preserve existing search
|           |-- Deinit old search under mutex      release valid tracked pins
|           `-- Initialize TerminalSearch; feed    acquire initial input
|
|-- Thread.threadMain_()                            interleave work and messages
|   |-- notify()                                   diff search-owned results
|   |-- TerminalSearch.tick()                      search copies without lock
|   |   |-- Search active, then history             advance per-screen state
|   |   `-- Return blocked                         request additional input
|   |-- Lock mutex; feedLocked(); unlock           load when blocked
|   `-- Run loop.no_wait or loop.once              poll working; wait complete
|
|-- Thread.refreshCallback()                        revisit state every 24 ms
|   `-- Lock mutex; feedLocked(); unlock           refresh even after completion
|       |-- Consume search_viewport_dirty          clear renderer-provided hint
|       |   `-- <- renderer: updateFrame()          outside snapshot dirty producer
|       `-- TerminalSearch.feed(t, active_dirty)   reconcile and copy input
|           |-- Reconcile screen pointer+generation reject replaced screen handles
|           |-- Reload dirty active area           restart on changed dimensions
|           |-- Update viewport fingerprint        detect page identities and serials
|           |-- Feed history_feed or complete      resume history; prune stale results
|           `-- SlidingWindow.append(node)         format text and cell mapping
|               `-- pagePreservingState()          temporary decode; no residency change
|
|-- Surface.performBindingAction(.navigate_search)  enqueue next or previous
|   `-- Thread.select() under mutex                reconcile before pin access
|       |-- TerminalSearch.select()                feed current screens first
|       |-- ScreenSearch.select()                  reload, prune, wrap result index
|       |-- Scroll only if match misses viewport   preserve visible selection position
|       `-- Invalidate notification selection      force callback and renderer wakeup
|
`-- Surface.Search.deinit()                         stop session in order
    |-- Notify stop; join thread                   await worker exit callback
    `-- Thread.deinit()                            release resources and search
        `-- Lock mutex for search.deinit(terminal) unregister remaining valid pins

Terminal access and pin mutation require the shared mutex; tick searches owned copies.
A complete search keeps receiving feeds because terminal state can change.
Source: src/Surface.zig
src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/sliding_window.zig
```

```
[[C] Search over changing state]
```

```
[D] Search result publication
|
|-- Thread.notify()                                inspect search-owned state
|   |-- Reset total and selection on screen switch force active-screen reporting
|   |-- Compare matchesLen() with cached total     report results found so far
|   |-- Collect stale viewportMatches()            cache flattened page matches
|   `-- Compare selected index and bounds          suppress unchanged selection
|
|-- Surface.searchCallback_(event)                  run on search worker
|   |-- Clone viewport_matches into arena          deep-copy chunk arrays
|   |-- Clone selected_match into separate arena   keep independent replacement lifetime
|   |-- Push renderer messages -> [E]              transfer arena ownership
|   |   `-- Notify renderer_thread.wakeup          request highlight update
|   `-- Push search_total / search_selected        publish active-screen UI values
|       `-- -> surface: surfaceMailbox()           outside main-thread dispatch
|
|-- Surface.searchCallback_(.quit)                  clear published search state
|   |-- Push null selected and empty viewport      replace renderer payloads
|   |-- Notify renderer_thread.wakeup              request highlight removal
|   `-- Push null total and selected index         reset external UI state
|
`-- Surface.searchCallback_(.complete)              ignore completion event
    `-- Continue timer-driven feeds                search remains live

Callback payloads are borrowed search data; mailbox payloads own cloned arenas.
Callbacks run on the search thread and cannot freely read mutable Surface state.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/Surface.zig
```

```
[[D] Search result publication]
```

```
Renderer: search highlight scope
|
`-- search match/highlight data                    owns received payloads
    |-- search_matches / search_selected_match -> [E]
    `-- search_matches_dirty -> [F]                schedules highlight application

Search data is separate from the renderer's terminal snapshot.
Source: src/renderer/generic.zig
src/renderer/message.zig
```

```
[Renderer: search highlight scope]
```

```
[E] Renderer search payloads
|
|-- search_matches: ?Message.SearchMatches          owns viewport payload
|   |-- arena: ArenaAllocator                      owns payload allocations
|   `-- matches: []const Flattened                 whole intersecting-page matches
|
|-- search_selected_match: ?Message.SearchMatch     owns selected payload
|   |-- arena: ArenaAllocator                      independent payload lifetime
|   `-- match: Flattened                           selected result geometry
|
|-- Flattened                                      copied highlight description
|   |-- top_x / bot_x                              endpoint column bounds
|   `-- chunks: MultiArrayList(Chunk)               owns copied chunk array
|       |-- node: *PageList.List.Node               borrowed identity only
|       |-- serial: u64                            copied storage generation
|       `-- start / end                            half-open page row bounds
|
`-- search_matches_dirty: bool                     pending payload change
    `-- -> renderer: terminal_state                outside frame snapshot target
        `-- row highlights: tag / range            derived frame-local search styling

Arenas belong to the renderer after mailbox transfer and are freed on replacement or teardown.
Flattened payloads neither own nor keep terminal page nodes alive.
Source: src/renderer/message.zig
src/renderer/generic.zig
src/terminal/highlight.zig
```

```
[[E] Renderer search payloads]
```

```
[F] Apply asynchronous search highlights
|
|-- renderer.Thread handles search messages        replace retained payloads
|   |-- Deinit previous payload arena              release superseded geometry
|   |-- Install new viewport or selected payload   accept ownership transfer
|   `-- Set search_matches_dirty = true            request highlight rebuild
|
|-- GenericRenderer.updateFrame()                   apply to current snapshot
|   |-- Finish terminal_state.endUpdate()          leave terminal critical section
|   |-- Check payload dirty or snapshot dirty      refresh geometry when needed
|   |-- Clear prior row highlights                 dirty previously highlighted rows
|   |-- Apply selected match first                 selected search takes priority
|   `-- Apply viewport matches second              add ordinary search highlights
|       `-- RenderState.updateHighlightsFlattened() compare copied snapshot metadata
|           |-- Match node identity and serial     reject stale storage generations
|           |-- Check page-relative row range      skip nonintersecting chunks
|           `-- Append tag and column range        dirty matching snapshot rows
|
`-- GenericRenderer.rebuildCells()                  choose search cell colors
    |-- Prefer ordinary terminal selection         outside screen: selection
    |-- Prefer selected-search over search         preserve highlight insertion order
    `-- Read configured foreground/background      style matching cells only

Messages may lag the displayed viewport; stale identities are skipped without dereferencing nodes.
Highlight application reads the renderer snapshot, not the live terminal.
Source: src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[F] Apply asynchronous search highli]
```
