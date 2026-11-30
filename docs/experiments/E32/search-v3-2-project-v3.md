# Step 4 canvas · Search over changing state · projection\_def · v3 · Astra/high · sample 2

[E32 · Revisit five topics with a pinned definition](../E32.md) · [Experiment overview](../README.md)

Project five A's with projection\_def (v3) · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/79bf2a6c-fd96-4041-ab64-d27e68960e73.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v3).

## Search over changing state · v3 sample 2

```
Search over changing terminal state
|
|-- search: ?Surface.Search                          owns optional search session
|   |-- state: terminal.search.Thread -> [A]         owns worker resources
|   |   `-- search: ?TerminalSearch -> [B]           owns query and caches
|   |-- thread: std.Thread                          owns worker handle
|   |   |-- threadMain_() -> [C]                     interleaves progress and events
|   |   `-- feedLocked() -> [D]                      reconciles changing terminal storage
|   `-- searchCallback_() -> [F]                     transfers copied results
|       |-- viewport_matches / selected_match       renderer bound highlights
|       `-- total_matches / selected.idx            surface bound counters
|
|-- renderer.search_*                               owns delivered result caches
|   |-- SearchMatches / SearchMatch -> [E]          independent highlight allocations
|   `-- search_matches_dirty                        requests highlight rebuild
|
`-- opts: borrowed terminal access                  shared synchronization boundary
    |-- terminal -> io: terminal                    authoritative emulator outside scope
    `-- mutex -> surface: renderer_state.mutex       protects live terminal access

Search owns buffers and query state, never the terminal or its pages.
Results describe progressively refreshed state, not an atomic terminal-wide snapshot.
Source: src/Surface.zig
src/terminal/search/Thread.zig
src/renderer/generic.zig
```

```
[Search over changing terminal state]
```

```
[A] Surface.Search and search.Thread
|
|-- Surface.Search                                  owns session wrapper
|   |-- state: terminal.search.Thread               stable address before spawn
|   `-- thread: std.Thread                          joined before state destruction
|
|-- Thread                                          owns worker resources
|   |-- mailbox: *Mailbox                           allocated blocking queue
|   |   |-- Mailbox = BlockingQueue(Message, 64)     bounded command admission
|   |   `-- Message = change_needle | select         query and navigation commands
|   |-- loop: xev.Loop                              worker event dispatcher
|   |-- wakeup / stop: xev.Async                     command and shutdown signals
|   `-- refresh: xev.Timer                          periodic terminal observations
|       `-- refresh_active / refresh_c              timer lifecycle state
|
|-- search: ?TerminalSearch                          owns current search state
|   |-- needle()                                    borrowed query bytes
|   `-- notify_state: NotifyState                   last published values
|       |-- key: ScreenSet.Key                      active screen identity
|       |-- total: ?usize / complete: bool           count and completion cache
|       `-- selected: ?Selected                     copied comparison coordinates
|           `-- idx / highlight: Untracked          no tracked pin ownership
|
`-- opts: Options                                   borrowed callback endpoints
    |-- terminal: *Terminal                         -> io: terminal
    |-- mutex: *Mutex                               -> surface: renderer_state.mutex
    `-- event_cb / event_userdata                   Surface callback and borrowed self
        `-- Event                                   callback scoped result view
            |-- viewport_matches / selected_match   borrowed highlight metadata
            `-- total_matches / complete / quit     scalar or lifecycle events

Surface owns the worker; Thread owns the mailbox and search state.
Callback payloads must be copied before retaining them beyond the callback.
Source: src/Surface.zig
src/terminal/search/Thread.zig
```

```
[[A] Surface.Search and search.Thread]
```

```
[B] TerminalSearch and per-screen state
|
|-- TerminalSearch                                  owns query-wide search state
|   |-- screens: EnumMap(Key, ScreenSearch)          retained across screen switches
|   |-- screen_generations: EnumMap(Key, usize)      captured screen incarnations
|   |-- active_key: ScreenSet.Key                   active screen at last feed
|   `-- viewport_matches: ArrayList(Flattened)       owns cached viewport results
|       `-- stale_viewport_matches: bool            requests recollection after update
|
|-- viewport: ViewportSearch                         owns visible-region searcher
|   |-- window: SlidingWindow                       forward copied-text search
|   |-- fingerprint.entries[]                       owns captured identity sequence
|   |   `-- node / serial                           borrowed address plus generation
|   `-- active_dirty: ?bool                         mutable area refresh hint
|
|-- screens[key]: ScreenSearch                      owns one screen's search state
|   |-- screen: *Screen                             borrowed live screen
|   |-- rows / cols                                 captured resize dimensions
|   |-- active: ActiveSearch                        owns forward search window
|   |-- history: ?HistorySearch                     owns reverse search state
|   |   |-- searcher: PageListSearch                 window and borrowed PageList
|   |   `-- start_pin / searcher.pin: *Pin           registered in PageList pool
|   |-- active_results / history_results            owns flattened result arrays
|   |-- selected: ?SelectedMatch                    owns tracked registration lifetime
|   |   `-- idx / highlight: Tracked                 newest match has index zero
|   `-- state: active | history | history_feed | complete
|
`-- SlidingWindow                                   owns searchable copies
    |-- needle / data / overlap_buf                 query and encoded text buffers
    |-- meta[]                                      owns byte-to-cell mapping
    |   |-- node / serial / rows                    copied page identity metadata
    |   `-- cell_map: ArrayList(Coordinate)          byte offsets to terminal cells
    `-- chunk_buf: MultiArrayList(Chunk)             reusable flattened match storage
        `-- next() -> ?Flattened                    borrowed until next mutation

Search retains results for each live screen; only active-screen totals are published.
PageList owns pin storage; search releases registrations while that storage remains valid.
No page-memory pointer escapes the copying operation into a search window.
Source: src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/viewport.zig
src/terminal/search/pagelist.zig
src/terminal/search/sliding_window.zig
```

```
[[B] TerminalSearch and per-screen st]
```

```
[C] Search worker progress and lifetime
|
|-- Surface.search(nonempty)                         enter or update session
|   |-- Initialize Search in place                  preserve worker state address
|   |-- Spawn Thread.threadMain()                   start event loop
|   `-- Push change_needle -> wakeup.notify()        schedule query change
|       `-- Thread.changeNeedle()                   replace query when different
|           |-- Compare ascii.eqlIgnoreCase()       unchanged query returns immediately
|           |-- Lock -> deinit old search -> unlock
|           |-- Emit cleared totals and highlights  invalidate previous query output
|           `-- Init TerminalSearch -> lock -> feedLocked() -> unlock
|
|-- Thread.threadMain_()                             repeat while loop runs
|   |-- Run loop.once if search is null             wait for commands
|   |-- notify() -> [F]                              publish search-owned changes
|   |-- Run loop.once if isComplete()               wait without busy searching
|   |-- TerminalSearch.tick()                       no terminal lock acquired
|   |   |-- Tick each ScreenSearch                  consume copied search buffers
|   |   |-- Return progress | complete              continue toward notification
|   |   `-- Return blocked                          all unfinished searches need data
|   |       `-- Lock -> feedLocked() -> [D] -> unlock
|   `-- Run loop.no_wait                            process commands between ticks
|
|-- refreshCallback()                               run about every 24 milliseconds
|   |-- Lock -> feedLocked() -> unlock              observe changes even after completion
|   `-- Rearm while refresh_active                  continue periodic reconciliation
|
`-- Surface.Search.deinit()                         finish session lifetime
    |-- Notify stop -> loop.stop()                  end worker execution
    |-- Emit quit callback                          clear renderer and surface outputs
    |-- Join thread                                 wait before freeing worker state
    `-- Thread.deinit()                             release loop and mailbox resources
        `-- Lock -> TerminalSearch.deinit(terminal) -> unlock

Ticks and notifications use copied search state; feeds access the shared terminal.
A feed can also search the small active area while locked; matching is not all unlocked.
Source: src/Surface.zig
src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
```

```
[[C] Search worker progress and lifet]
```

```
[D] Locked reconciliation and selection
|
|-- Thread.feedLocked(s)                             enter with terminal mutex held
|   |-- Read and clear flags.search_viewport_dirty
|   |   `-- <- renderer: updateFrame()               sets hint after dirty snapshot
|   `-- TerminalSearch.feed(t, active_dirty)         reconcile before live access
|
|-- Set active_key -> reconcile screens             preserve valid per-screen work
|   |-- screenIsValid(key, search)                  compare captured generation first
|   |   `-- Require existing screen and pointer equality
|   |-- deinitScreenInvalid() on mismatch           free only independent search memory
|   |   `-- Remove searcher and generation          never untrack already freed pins
|   `-- Init searchers for newly live screens       capture ScreenSet generations
|
|-- Reload active area when active_dirty            refresh mutable text results
|   |-- Set viewport.active_dirty                   request visible-region rescan
|   `-- ScreenSearch.reloadActive()                 update active screen searcher
|       |-- resetIfDimensionsChanged()              restart before inspecting old results
|       |-- validateSelectedHistory()               reject stale selected page identities
|       |-- ActiveSearch.update()                   copy active pages and wrapped overlap
|       |-- Reconcile newly scrolled history        preserve older search progress
|       `-- Search active copy and repair selection adjust indices or replace selection
|
|-- Update viewport -> feed waiting screens         collect fresh search inputs
|   |-- ViewportSearch.update(active.pages)         compare node and serial sequence
|   |   |-- Compare captured values only            never dereference cached old nodes
|   |   `-- Copy changed or dirty-overlapping pages  include soft-wrap boundary overlap
|   |       `-- Mark stale_viewport_matches          recollect results during notification
|   `-- ScreenSearch.feed() if needsFeed()           includes complete searchers
|       |-- Check dimensions -> history.feed()      copy older pages via tracked frontier
|       |-- Resume history when data appears        includes newly prepended history
|       `-- Complete and prune when exhausted       discard invalid cached results
|           |-- Reject serials before page_serial_epoch
|           `-- Validate each node/serial in live list; adjust selection indices
|
`-- Thread.select(next | prev)                      secondary locked operation
    |-- TerminalSearch.select() -> feed(t, false)    reconcile screens before pins
    |-- ScreenSearch.select()                       validate candidates before tracking
    |   |-- Reset dimensions -> reloadActive()      refresh active matches
    |   `-- pruneHistory() -> select next/previous   wrap newest-to-oldest result index
    |-- Scroll only if selected match is not visible
    |   `-- -> screen: scroll(.pin)                 external viewport mutation
    `-- Clear notify_state.selected on success      force selection callback

Screen generations protect replacement screens; page serials protect recycled storage.
Reload validates selected history only; exhaustive history pruning is deferred.
All live terminal and tracked-pin operations shown here require the shared mutex.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/viewport.zig
src/terminal/PageList.zig
```

```
[[D] Locked reconciliation and select]
```

```
[E] Owned highlight payloads and renderer caches
|
|-- highlight.Flattened                             copied geometry, not page ownership
|   |-- chunks: MultiArrayList(Chunk)                owned when cloned
|   |   |-- node: *PageList.List.Node                borrowed identity, possibly stale
|   |   |-- serial: u64                             captured storage generation
|   |   `-- start / end                             row interval, end exclusive
|   `-- top_x / bot_x                               first and last column bounds
|
|-- renderer.Message                                transfers allocation ownership
|   |-- search_viewport_matches: SearchMatches
|   |   |-- arena: ArenaAllocator                   owns array and cloned chunks
|   |   `-- matches: []const Flattened              viewport-page match geometry
|   `-- search_selected_match: ?SearchMatch
|       |-- arena: ArenaAllocator                   owns selected match chunks
|       `-- match: Flattened                        null payload clears selection
|
|-- GenericRenderer                                 owns latest delivered payloads
|   |-- search_matches: ?SearchMatches              current viewport highlight cache
|   |-- search_selected_match: ?SearchMatch         current selected highlight cache
|   `-- search_matches_dirty: bool                  cache changed since rebuild
|
`-- terminal_state.row_data                         renderer-owned snapshot comparison
    |-- pin / serial                                copied row identity and generation
    |-- highlights                                  owns generated row highlight ranges
    `-- dirty                                       requests affected row rebuild

Cloning copies chunk arrays, never terminal pages or pin registrations.
Renderer replacement and deinit free the retained arenas.
Generation identity detects obsolete storage, not every in-place text change.
Source: src/terminal/highlight.zig
src/renderer/message.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[E] Owned highlight payloads and ren]
```

```
[F] Publish search results and apply highlights
|
|-- Thread.notify(s, cb, userdata)                   read search-owned state unlocked
|   |-- Reset total/selected cache on active_key change
|   |-- Compare matchesLen() -> total_matches       count active-screen results so far
|   |-- Collect viewportMatches() when stale        clone and cache drained window results
|   |   `-- Emit viewport_matches                   borrowed for callback duration
|   |-- Compare selected index and coordinates      suppress unchanged selection events
|   |   `-- Emit selected_match or null             expose flattened selected geometry
|   `-- Emit complete once per query                Surface ignores this event
|
|-- Surface.searchCallback_()                       execute on search worker
|   |-- Clone viewport array and each Flattened     allocate independent arena payload
|   |-- Clone selected Flattened or send null       allocate separate selection arena
|   |-- Push renderer messages -> wakeup.notify()   transfer payload ownership
|   |   `-- SearchMatches / SearchMatch -> [E]       retain beyond callback lifetime
|   `-- Push search_total / search_selected         send scalar values separately
|       `-- -> surface: surfaceMailbox()            main-thread UI notification route
|
|-- renderer.Thread drains search messages          install latest received payloads
|   |-- Deinit previous arena                       release superseded geometry
|   |-- Assign replacement or null                  renderer owns new arena
|   `-- Set search_matches_dirty                    request highlight regeneration
|
|-- GenericRenderer.updateFrame()                   apply outside terminal critical section
|   |-- Rebuild if search cache or snapshot dirty
|   |-- Clear old row highlights                    dirty rows that lost highlights
|   |-- Apply selected before viewport matches      selected highlight takes priority
|   `-- RenderState.updateHighlightsFlattened()     compare copied snapshot metadata
|       |-- Match node address and captured serial  reject obsolete storage identity
|       |-- Check row in chunk start..end           constrain geometry to matching rows
|       `-- Append tagged column range -> dirty row never dereference payload node
|
`-- Surface.searchCallback_(quit)                   clear all published search state
    |-- Send null selected and empty viewport       replace renderer-owned caches
    |-- Wake renderer                               schedule clearing on screen
    `-- Send null total and selected index          reset surface counters

Only viewport matches and the selected match reach the renderer, not all history results.
Copied identities allow safe delayed consumption; refreshed highlights can still lag IO.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/Surface.zig
src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[F] Publish search results and apply]
```
