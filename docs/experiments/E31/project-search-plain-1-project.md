# Ghostty · step 4 canvas · Search · no description · Astra/high · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/050dbd7e-1bd5-4d60-b04c-c1cafd45e6bf.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v1).

## Search · no description · sample 1

```
Surface.search -- search over changing terminal state
|
`-- search: ?Surface.Search                         owns optional worker
    |-- state: terminal.search.Thread -> [A]        worker resources
    |   |-- search: ?TerminalSearch -> [B]           cached search composition
    |   `-- feedLocked() -> [D]                     changing state reconciliation
    |-- thread: std.Thread -> [C]                   worker execution lifetime
    `-- searchCallback_() -> [E]                    result publication boundary

Surface owns the worker until stop and join complete.
Source: src/Surface.zig
```

```
[Surface.search -- search over changi]
```

```
Renderer search match/highlight data
|
`-- search data                                    owns received payloads
    |-- search_matches / search_selected_match -> [F]
    `-- search_matches_dirty -> [G]                 highlight refresh trigger

These are search results, not ownership of terminal storage.
Source: src/renderer/generic.zig
```

```
[Renderer search match/highlight data]
```

```
[A] terminal.search.Thread resources
|
|-- mailbox: *Mailbox                              owns allocated queue
|   |-- Mailbox = BlockingQueue(Message, 64)        bounded control channel
|   `-- Message = change_needle | select            query and navigation
|       `-- change_needle: MessageData(u8, 255)     owned message data
|
|-- loop / wakeup / stop / refresh                  owns event resources
|   |-- loop: xev.Loop                             worker event loop
|   |-- wakeup / stop: xev.Async                    control signal handles
|   `-- refresh: xev.Timer                         periodic refresh timer
|       `-- REFRESH_INTERVAL = 24                  milliseconds between feeds
|
|-- search: ?TerminalSearch                        owns current query state
|-- notify_state: NotifyState                      last published values
|   |-- key / total / complete                     screen and progress cache
|   `-- selected?: idx + UntrackedHighlight        last selection coordinates
|
`-- opts: Options                                  borrowed access endpoints
    |-- terminal -> outside io: terminal           authoritative emulator
    |-- mutex -> outside surface: renderer_state.mutex
    `-- event_cb / event_userdata                  callback and surface pointer

The search worker mutates its search caches; terminal access uses the shared mutex.
The Surface and borrowed terminal outlive worker shutdown and state cleanup.
Source: src/terminal/search/Thread.zig
src/Surface.zig
```

```
[[A] terminal.search.Thread resources]
```

```
[B] TerminalSearch and per-screen caches
|
|-- viewport: ViewportSearch                       owns visible-page search
|   |-- window: SlidingWindow                      owns copied search buffers
|   |-- fingerprint.entries: node + serial         captured page identities
|   `-- active_dirty: ?bool                        mutable area invalidation
|-- viewport_matches / stale_viewport_matches      owns cache and invalidation flag
|
|-- screens: EnumMap(Key, ScreenSearch)             owns live-screen searchers
|   `-- ScreenSearch                               one retained screen cache
|       |-- screen: *Screen                        borrowed terminal screen
|       |   `-- -> outside terminal: screens        screen lifetime authority
|       |-- active: ActiveSearch                    owns active-area window
|       |-- history?: HistorySearch                 owns history search state
|       |   |-- searcher: PageListSearch             reverse history window
|       |   `-- start_pin / searcher.pin: *Pin       registered progress locations
|       |-- active_results / history_results        owns flattened match arrays
|       |-- selected?: idx + TrackedHighlight        registered selection bounds
|       |   `-- idx = 0                              newest known match
|       `-- rows / cols / state                     dimensions and progress
|           `-- state = active | history | history_feed | complete
|-- screen_generations: EnumMap(Key, usize)         replacement detection
|-- active_key: ScreenSet.Key                       reported screen selector
|
`-- SlidingWindow                                  owned by each searcher
    |-- needle / data / overlap_buf                 copied query and text
    |-- meta: node + serial + cell_map              byte-to-cell identity map
    |-- chunk_buf: MultiArrayList(Chunk)             reusable match storage
    `-- direction: forward | reverse                scanning orientation
        `-- next() -> ?Flattened                    ascii case-insensitive substring

Primary and alternate searches retain independent results across screen switches.
Tracked pins belong to outside screen: pages; valid search teardown unregisters them.
Windows own text copies, never terminal pages. Viewport matches cover pages, not exact visible bounds.
Source: src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/viewport.zig
src/terminal/search/pagelist.zig
src/terminal/search/sliding_window.zig
```

```
[[B] TerminalSearch and per-screen ca]
```

```
[C] Run and stop a Surface search
|
|-- Surface.performBindingAction(.search)           enter query lifecycle
|   |-- Initialize Search in place                  keep stable state address
|   |   `-- Thread.init() -> spawn(threadMain)       allocate then start worker
|   `-- Push change_needle -> wakeup.notify()        deliver owned query data
|       `-- drainMailbox() -> changeNeedle()         replace current query
|           |-- Skip eqlIgnoreCase(old, new)         retain equivalent query
|           `-- Deinit old; init new; feedLocked()  reset results under lock
|
|-- Thread.threadMain_()                            interleave work and events
|   |-- Arm wakeup / stop / refresh                 register event callbacks
|   `-- Repeat until loop.stopped()                 cooperative search loop
|       |-- notify() -> [E]                         publish changed search state
|       |-- Run loop.once if absent or complete     wait for control or refresh
|       `-- TerminalSearch.tick()                   search copied data unlocked
|           |-- Feed on blocked -> [D]              acquire terminal mutex
|           `-- Run loop.no_wait                    handle pending control events
|
|-- refreshCallback()                               refresh even after completion
|   `-- Lock -> feedLocked() -> unlock              copy latest terminal changes
|       `-- Rearm refresh timer                     continue periodic reconciliation
|
`-- Surface.Search.deinit()                         stop before freeing state
    |-- stop.notify() -> loop.stop()                end worker event loop
    |-- Emit quit via searchCallback_()             clear published search state
    `-- thread.join() -> state.deinit()             release worker resources
        `-- Lock -> TerminalSearch.deinit()         unregister still-valid pins

Empty Surface query text ends the worker; nonempty text reuses it when present.
No terminal lock is held while tick scans owned buffers. Completion is not permanent.
Source: src/Surface.zig
src/terminal/search/Thread.zig
```

```
[[C] Run and stop a Surface search]
```

```
[D] Feed search from changing terminal state
|
|-- Thread.feedLocked(s)                            require shared terminal mutex
|   |-- Read and clear search_viewport_dirty        consume renderer invalidation
|   |   `-- <- outside renderer: updateFrame()      dirty snapshot sets flag
|   `-- TerminalSearch.feed(t, active_dirty)        reconcile borrowed terminal
|
|-- Reconcile ScreenSet                             validate before using caches
|   |-- Compare key generation and screen pointer   detect removed or replaced screens
|   |-- deinitScreenInvalid()                       free caches without dead pins
|   `-- Initialize missing ScreenSearch             retain other live-screen results
|
|-- Reload active area when dirty                   rescan mutable contents
|   |-- resetIfDimensionsChanged()                  discard pre-reflow cached results
|   `-- ScreenSearch.reloadActive()                 refresh selection and history boundary
|-- Update ViewportSearch                           compare node and serial fingerprint
|   `-- Copy changed pages and soft-wrap overlap    mark viewport matches stale
|
|-- Feed history when history_feed or complete      discover additional older pages
|   |-- ScreenSearch.feed()                         check dimensions and load data
|   `-- Prune stale history results at exhaustion   reject invalid storage identities
|
`-- SlidingWindow.append(node)                      copy while storage is protected
    |-- -> outside page-storage: Node.pagePreservingState()
    |-- Format plain unwrapped text + cell_map      own bytes and coordinates
    `-- Release preserved page                      keep only copied search data

Feeds are the only way TerminalSearch learns terminal changes; callers serialize them.
Preserved reads leave compressed nodes compressed. No temporary decoded page pointer escapes.
Search completion means caught up at the last feed; later feeds can resume history work.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/viewport.zig
src/terminal/search/sliding_window.zig
```

```
[[D] Feed search from changing termin]
```

```
[E] Select and publish search results
|
|-- Thread.select(next | prev)                      receive navigation message
|   |-- Lock -> TerminalSearch.select(t, .if_needed)
|   |   |-- Feed and validate before selecting      reconcile screen and stale matches
|   |   |-- Track next match; wrap at ends          newest-to-oldest for next
|   |   `-- Scroll if no match chunk is visible     reveal selected result
|   |       `-- -> outside screen: pages viewport
|   `-- Reset notify_state.selected on success      force selection notification
|
|-- Thread.notify()                                 compare search-owned state
|   |-- Reset total / selected cache on screen switch
|   |-- Emit total_matches for active screen       count known results so far
|   |-- Collect stale viewportMatches()            independent viewport search results
|   |-- Emit selected_match when index or bounds change
|   `-- Emit complete once per query                surface ignores this event
|
`-- Surface.searchCallback_(event)                  execute on search thread
    |-- Clone viewport or selected Flattened data  allocate independent arena payload
    |   `-- Push renderer messages -> [F]           transfer ownership then wake renderer
    |-- Push total / selected index                metadata without highlight ownership
    |   `-- -> outside surface: surfaceMailbox() -> handleMessage()
    |       `-- -> outside services: performAction()  update host search interface
    `-- Handle quit                                clear both consumers
        |-- Send empty viewport + null selected    wake renderer after publication
        `-- Send null total + null selected index  reset host search status

Callbacks may only access stable Surface values, not arbitrary main-thread state.
Viewport callback data is borrowed; queued renderer payloads are deep copies.
Selection navigation holds the terminal mutex; notification reads search-owned caches.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/Surface.zig
```

```
[[E] Select and publish search result]
```

```
[F] Renderer-owned search payloads
|
|-- search_matches: ?Message.SearchMatches          owns latest viewport payload
|   |-- arena: ArenaAllocator                      owns cloned match storage
|   `-- matches: []const Flattened                 page-covering matches
|-- search_selected_match: ?Message.SearchMatch     owns selected match payload
|   |-- arena: ArenaAllocator                      owns cloned highlight storage
|   `-- match: Flattened                           selected result coordinates
|
|-- Flattened                                      independent highlight metadata
|   |-- chunks: MultiArrayList(Chunk)               owns copied chunk list
|   |   |-- node: *PageList.List.Node               non-owning identity only
|   |   |-- serial: u64                            captured storage generation
|   |   `-- start / end                             row bounds within page
|   `-- top_x / bot_x                               first and last column bounds
|
|-- Message                                        transferred queue values
|   |-- search_viewport_matches: SearchMatches      viewport replacement payload
|   `-- search_selected_match: ?SearchMatch         null clears selected highlight
|
`-- search_matches_dirty: bool -> [G]               pending highlight refresh

Arenas transfer from the search callback to the renderer; no page ownership transfers.
Node pointers may already be stale when consumed and must not be dereferenced here.
Replacement and renderer deinit release retained arenas.
Source: src/renderer/message.zig
src/renderer/generic.zig
src/renderer/Thread.zig
src/terminal/highlight.zig
```

```
[[F] Renderer-owned search payloads]
```

```
[G] Apply asynchronous search highlights
|
|-- renderer.Thread.drainMailbox()                  install received search payload
|   |-- Deinit previous arena                       release superseded match storage
|   `-- Assign payload; set search_matches_dirty   request highlight rebuild
|
|-- updateFrame(): search highlight phase          use completed frame snapshot
|   |-- -> outside renderer: terminal_state         owned RenderState snapshot
|   |-- Check search dirty or snapshot dirty        account for either side changing
|   `-- Clear previous row highlights               dirty rows that lost highlights
|
|-- RenderState.updateHighlightsFlattened()         map results onto copied rows
|   |-- Apply selected match first                  give selected search priority
|   `-- Apply viewport matches second              attach ordinary search tags
|       |-- Compare node pointer + copied serial    reject mismatched generations
|       |-- Check row within chunk start..end       restrict to matching rows
|       `-- Append tagged column range              mark row and snapshot dirty
|
`-- rebuildCells(): search coloring                 consume row highlight tags
    |-- Prefer normal terminal selection           preserve selection precedence
    |   `-- <- outside screen: selection            independent user selection
    `-- Use search-selected or search colors       produce highlighted cells
        `-- -> outside renderer: drawFrame()        normal presentation path

Highlight mapping runs outside the terminal critical section and never dereferences nodes.
Messages may lag the viewport by a frame or two; generation checks prevent stale-node use.
Generation checks do not make the text snapshot and search result temporally identical.
Source: src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[G] Apply asynchronous search highli]
```
