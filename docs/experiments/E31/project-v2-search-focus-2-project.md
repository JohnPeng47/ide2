# Ghostty · step 4 canvas · Search · with description · v2 hub · Astra/high · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/eb015725-a34c-4e58-a3e5-0855cf1c043f.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## Search · with description · sample 2

```
Search over changing terminal state
|
|-- search: ?Surface.Search                         owns optional worker
|   |-- state / thread -> [A]                       worker lifetime
|   |-- search: ?TerminalSearch -> [B]               retained search model
|   |   |-- viewport: ViewportSearch                visible page results
|   |   `-- screens[key]: ScreenSearch              active and history results
|   |
|   |-- threadMain_() -> [C]                        locked feeds unlocked ticks
|   `-- TerminalSearch.feed() -> [D]                reconcile changing storage
|
`-- renderer search highlights                     owns delivered results
    |-- SearchMatches / SearchMatch -> [E]          copied highlight payloads
    |-- searchCallback_() -> [F]                    publish replace and apply
    `-- outside renderer: updateFrame()             consumes search highlights

Search owns copied search data, not terminal pages.
Renderer results are asynchronous and independently owned.
Source: src/Surface.zig
src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/renderer/generic.zig
```

```
[Search over changing terminal state]
```

```
[A] Surface.Search and search.Thread
|
|-- Surface.Search                                 owned by surface.search
|   |-- state: terminal.search.Thread               stable embedded state
|   `-- thread: std.Thread                          owned worker handle
|
|-- Thread                                         owns worker machinery
|   |-- mailbox: *Mailbox                           owns allocated queue
|   |   `-- change_needle | select                  query and navigation commands
|   |-- loop / wakeup / stop / refresh              owns event loop resources
|   |   `-- REFRESH_INTERVAL = 24                   milliseconds between feeds
|   |-- search: ?TerminalSearch -> [B]              owns current query
|   `-- notify_state: NotifyState                   last delivered values
|       `-- key / total / selected / complete       notification diff cache
|
|-- opts: Options                                  borrowed external endpoints
|   |-- mutex -> outside surface: renderer_state.mutex
|   |-- terminal -> outside io: terminal
|   `-- event_cb / event_userdata                   callback and borrowed surface
|
|-- Surface.search(text)                            starts on nonempty query
|   |-- Thread.init() -> Thread.spawn()             installs stable state first
|   `-- mailbox.push(change_needle) -> wakeup.notify()
|
`-- Search.deinit()                                 ordered worker teardown
    |-- stop.notify() -> thread.join()              wait for callback completion
    `-- state.deinit()                              release worker resources
        `-- lock(mutex) -> search.deinit(terminal)   release live tracked pins

The surface outlives its search worker and callbacks.
Worker state is destroyed only after joining the thread.
Source: src/Surface.zig
src/terminal/search/Thread.zig
```

```
[[A] Surface.Search and search.Thread]
```

```
[B] TerminalSearch and copied search state
|
|-- TerminalSearch                                 owns per-query model
|   |-- viewport: ViewportSearch                    owns visible-page search
|   |   |-- window: SlidingWindow                   owns copied text and metadata
|   |   `-- fingerprint.entries[]: {node, serial}    copied storage identities
|   |-- screens: EnumMap(Key, ScreenSearch)         owns live-screen searchers
|   |-- screen_generations: EnumMap(Key, usize)     captured screen identities
|   |-- active_key                                 last fed screen selector
|   `-- viewport_matches / stale_viewport_matches   owns cached flattened results
|
|-- ScreenSearch                                   one borrowed screen
|   |-- screen: *Screen -> outside terminal: screens
|   |-- active: ActiveSearch                        owns active-area window
|   |-- history: ?HistorySearch                     owns history searcher
|   |   |-- searcher: PageListSearch                 borrowed list owned window
|   |   `-- start_pin / searcher.pin                registered search progress
|   |       `-- outside page-storage: tracked_pins  storage maintains locations
|   |-- active_results / history_results            owns flattened result arrays
|   |-- selected: ?SelectedMatch                    index and tracked highlight
|   |   `-- idx = 0                                 most recent match
|   `-- rows / cols / state                         captured size and progress
|
`-- SlidingWindow                                  owns searchable copies
    |-- data: DataBuf                               encoded plain text bytes
    |-- meta: MetaBuf                               copied byte-to-cell mapping
    |   `-- node / serial / rows / cell_map         identity and coordinate data
    |-- needle / overlap_buf / chunk_buf            owned matching buffers
    `-- Flattened -> [E]                            page chunks without page reads

Searchers borrow screens and pages; copied text belongs to their windows.
Tracked pins belong to live page storage and must be released while valid.
Cached node addresses are identities, not permission to dereference pages.
Source: src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/pagelist.zig
src/terminal/search/sliding_window.zig
```

```
[[B] TerminalSearch and copied search]
```

```
[C] Search worker feed and tick cycle
|
|-- changeNeedle(needle)                            consume mailbox command
|   |-- Compare needle ignoring ascii case         keep unchanged query
|   |-- Lock -> deinit(previous) -> unlock          release old tracked state
|   |-- Emit zero total / null selected / empty viewport
|   `-- Init(nonempty needle) -> lock -> feedLocked() -> unlock
|
|-- threadMain_()                                   repeat incremental work
|   |-- notify(search) -> [F]                       read search-owned results
|   |-- Check isComplete()                         caught up at last feed
|   |   `-- loop.run(.once)                         wait for events when complete
|   |-- TerminalSearch.tick()                      advance without terminal lock
|   |   |-- ScreenSearch.tickActive()               consume copied active window
|   |   |-- ScreenSearch.tickHistory()              consume copied history window
|   |   `-- Clone matches into result arrays        retain chunk metadata
|   |-- Handle .blocked -> lock(mutex)              all unfinished searches blocked
|   |   `-- feedLocked() -> [D] -> unlock(mutex)     refresh and load more data
|   `-- loop.run(.no_wait)                          interleave messages and timers
|
|-- refreshCallback()                              runs every 24 milliseconds
|   |-- Lock -> feedLocked(search) -> unlock        refresh even after completion
|   `-- Rearm refresh timer                        continue observing changes
|
`-- select(next | prev)                            consume navigation command
    |-- Lock -> TerminalSearch.select()            reconcile before touching pins
    |   |-- feed(terminal, false)                   refresh screen identities
    |   |-- ScreenSearch.select()                   reset reload prune then choose
    |   `-- Scroll selected match if needed        mutate viewport under lock
    `-- Clear notified selection -> unlock         force subsequent notification

Ticks and notifications use search-owned copies, not page contents.
Locked feeds can also perform matching during active-area refresh.
Completion is relative to the last feed; the timer continues checking.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
```

```
[[C] Search worker feed and tick cycl]
```

```
[D] Locked feed reconciles changing terminal state
|
|-- feedLocked(search)                             caller holds shared mutex
|   |-- Read and clear search_viewport_dirty        consume active refresh hint
|   |   `-- outside renderer: updateFrame()         sets hint on dirty snapshot
|   `-- TerminalSearch.feed(terminal, active_dirty)
|
|-- Reconcile screens                              refresh borrowed identities
|   |-- Set active_key from terminal               route per-screen results
|   |-- Check captured generation + screen pointer
|   |   `-- deinitScreenInvalid() on mismatch       free copies without dead pins
|   `-- Init missing ScreenSearch                  capture current screen generation
|
|-- Reload active screen when active_dirty         replace mutable-area results
|   |-- resetIfDimensionsChanged()                 restart after size or reflow
|   |-- validateSelectedHistory()                  reject obsolete selected chunks
|   `-- reloadActive()                             copy and search active data
|       `-- Reconcile history growth and selection preserve usable result positions
|
|-- ViewportSearch.update(pages)                    refresh visible-page window
|   |-- Compare {node, serial} fingerprint         never dereference old identities
|   |-- Check active overlap when dirty            detect edits without page movement
|   `-- Rebuild changed window                     include soft-wrap boundary overlap
|       |-- SlidingWindow.append()                 copy text and coordinate metadata
|       |   `-- outside page-storage: pagePreservingState()
|       `-- Set stale_viewport_matches              recollect during notification
|
`-- Feed screens needing data                      history_feed or complete
    |-- ScreenSearch.feed()                        reset dimensions before inspection
    |-- PageListSearch.feed()                      copy next older pages
    |   `-- Resume .history when data arrives      includes newly prepended history
    `-- pruneHistory() at exhausted frontier       discard invalid cached results
        |-- serial < page_serial_epoch             drop pre-reset result suffix
        `-- nodeIsValid(node, serial)               check against live page list
            `-- Remove invalid result              clear or adjust selected index

Screen generations distinguish replacement screens even at reused addresses.
Page serials distinguish reused or relaid-out nodes; old pointers are compared only.
Temporary decoded pages are released after copying; search does not retain them.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/viewport.zig
src/terminal/search/sliding_window.zig
src/terminal/PageList.zig
```

```
[[D] Locked feed reconciles changing ]
```

```
[E] Owned highlight payloads and renderer slots
|
|-- Flattened                                      owns chunk metadata only
|   |-- chunks: MultiArrayList(Chunk)               captured page segments
|   |   |-- node: *PageList.Node                    borrowed opaque page identity
|   |   |-- serial: u64                            captured page generation
|   |   `-- start / end                             half-open page row range
|   `-- top_x / bot_x                               inclusive boundary columns
|
|-- renderer.Message                               ownership transfer envelopes
|   |-- search_viewport_matches: SearchMatches
|   |   |-- arena: ArenaAllocator                   owns payload allocation lifetime
|   |   `-- matches: []const Flattened              deep-copied highlight list
|   `-- search_selected_match: ?SearchMatch
|       |-- arena: ArenaAllocator                   owns selected highlight copy
|       `-- match: Flattened                        null message clears selection
|
`-- GenericRenderer                                owns installed search results
    |-- search_matches: ?SearchMatches              current viewport payload
    |-- search_selected_match: ?SearchMatch         current selected payload
    |-- search_matches_dirty: bool                  requests highlight rebuild
    `-- outside renderer: terminal_state           independent render snapshot
        `-- row_data.pin / serial / highlights     copied identities and row ranges

Owning highlight metadata does not own or extend terminal page lifetime.
Renderer replacement frees the previous arena; renderer teardown frees retained arenas.
Source: src/terminal/highlight.zig
src/renderer/message.zig
src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[E] Owned highlight payloads and ren]
```

```
[F] Publish search results and apply safe highlights
|
|-- Thread.notify()                                runs without terminal lock
|   |-- Reset total and selection diff on screen switch
|   |-- Collect stale viewportMatches()            search copied viewport window
|   |-- Diff total / selected / complete            emit changed search state
|   `-- Invoke Surface.searchCallback_()            remains on search worker
|
|-- Surface.searchCallback_()                      detach callback-lifetime data
|   |-- Clone viewport array and each Flattened -> [E]
|   |-- Clone selected Flattened into separate arena
|   |-- Push owned renderer messages -> wakeup.notify()
|   |-- Send total and selected index              no highlight pointers to ui
|   |   `-- outside surface: surfaceMailbox() -> outside services: App.mailbox
|   `-- Handle .quit                               publish null selected and empty list
|       `-- Reset total and selected index         clear surface search status
|
|-- renderer.Thread drains mailbox                 install delivered ownership
|   |-- Deinit previous slot arena                 release superseded payload
|   `-- Store replacement -> search_matches_dirty = true
|
`-- GenericRenderer.updateFrame()                  apply after snapshot update
    |-- Check search_matches_dirty or snapshot dirty
    |-- Clear previous row highlights              mark affected rows dirty
    |-- Apply selected before viewport matches     selected highlight takes priority
    |   `-- RenderState.updateHighlightsFlattened()
    |       |-- Compare chunk.node with row.pin.node
    |       |-- Compare chunk.serial with row.serial
    |       |-- Check row within chunk start/end   reject unrelated or obsolete chunks
    |       `-- Append tagged column ranges        use snapshot row arenas
    `-- Continue outside renderer: rebuildCells()  consume updated row highlights

Callbacks borrow search results only until they return; messages carry deep copies.
Highlight application compares captured identities without dereferencing page nodes.
Storage-generation safety is not a text revision check; fresh feeds repair content lag.
Source: src/terminal/search/Thread.zig
src/Surface.zig
src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[F] Publish search results and apply]
```
