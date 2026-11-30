# Ghostty · step 4 canvas · Search · with description · v2 hub · Astra/high · sample 3

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/79d33a45-0d87-4dbc-b16e-4020ef138401.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## Search · with description · sample 3

```
Search over changing terminal state
|
|-- surface.search: ?Surface.Search                 owns search lifetime
|   |-- state / thread -> [A]                      worker and control
|   |-- search: ?TerminalSearch -> [B]              copied search state
|   |-- threadMain_() -> [C]                        locked feeds unlocked ticks
|   `-- TerminalSearch.feed() -> [D]                reconcile changing storage
|
|-- renderer search state                         owns delivered results
|   |-- SearchMatches / SearchMatch -> [E]         highlight payload structure
|   `-- searchCallback_() -> [F]                   transfer and apply results
|
`-- boundaries                                    borrowed external services
    |-- -> surface: renderer_state.mutex           shared terminal access lock
    |-- -> io: terminal                            authoritative mutable emulator
    `-- -> services: App.mailbox                   main thread ui dispatch

Search owns copies and search progress, never terminal storage.
Renderer receives independent highlight allocations, not search buffers.
Source: src/Surface.zig
src/terminal/search/Thread.zig
src/renderer/message.zig
```

```
[Search over changing terminal state]
```

```
[A] Surface.Search and search.Thread
|
|-- Surface.Search                                owned optional surface value
|   |-- state: terminal.search.Thread              stable address for worker
|   `-- thread: std.Thread                         owned worker handle
|
|-- Thread                                        owns execution resources
|   |-- mailbox: *Mailbox                          owned bounded queue
|   |   `-- change_needle / select                 query and navigation commands
|   |-- loop / wakeup / stop                       owned event loop controls
|   |-- refresh: xev.Timer                         periodic twenty-four millisecond feed
|   |-- search: ?TerminalSearch                    owned query execution state
|   `-- notify_state: NotifyState                  last published active-screen values
|
|-- opts: Options                                 borrowed endpoints
|   |-- terminal: *Terminal                        -> io: terminal
|   |-- mutex: *Mutex                              -> surface: renderer_state.mutex
|   `-- event_cb / event_userdata                  searchCallback and borrowed surface
|
`-- Search.deinit() -> void                        ordered lifetime boundary
    |-- stop.notify() -> thread.join()             finish worker callbacks first
    `-- state.deinit()                             release loop queue search state
        `-- lock(mutex) -> search.deinit(terminal)  release live tracked pins

The worker mutates search progress; mailbox producers submit commands.
Surface remains alive until the worker has joined.
Source: src/Surface.zig
src/terminal/search/Thread.zig
```

```
[[A] Surface.Search and search.Thread]
```

```
[B] TerminalSearch and copied search state
|
|-- TerminalSearch                                owns per-query state
|   |-- screens: EnumMap(Key, ScreenSearch)        owned searcher per live screen
|   |-- screen_generations: EnumMap(Key, usize)    captured screen identities
|   |-- active_key: ScreenSet.Key                  active at last feed
|   `-- viewport / viewport_matches                owned viewport search and cache
|       `-- stale_viewport_matches: bool           deferred cache recollection
|
|-- ScreenSearch                                  owns one screen's results
|   |-- screen: *Screen                            borrowed terminal screen
|   |-- rows / cols                                captured resize dimensions
|   |-- active: ActiveSearch                       owns forward search window
|   |-- history: ?HistorySearch                    owns reverse history searcher
|   |   |-- searcher: PageListSearch                borrowed list; owned window
|   |   `-- start_pin / searcher.pin               tracked by screen page storage
|   |-- active_results / history_results           owned flattened highlight arrays
|   `-- selected: ?SelectedMatch                   index and tracked highlight
|       `-- highlight.start / highlight.end        pins owned by page storage
|
|-- ViewportSearch                                owns visible-page search state
|   |-- window: SlidingWindow                      owned text and mapping buffers
|   |-- fingerprint.entries[]: {node, serial}      captured page identities
|   `-- active_dirty: ?bool                        controls mutable-area rescanning
|
`-- SlidingWindow                                 owns searchable copies
    |-- needle / data / overlap_buf                query bytes and encoded text
    |-- meta[]: {node, serial, rows, cell_map}      captured coordinates and identities
    `-- chunk_buf: MultiArrayList(Chunk)            reusable borrowed-result storage

Stored node addresses are identities, not ownership or unlocked read permission.
Searchers retain primary and alternate results across screen switches.
Pins belong to the external screen's PageList; valid cleanup unregisters them.
Source: src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/viewport.zig
src/terminal/search/sliding_window.zig
```

```
[[B] TerminalSearch and copied search]
```

```
[C] Search worker feed and tick cycle
|
|-- changeNeedle(needle)                            enter through worker mailbox
|   |-- compare(needle)                            ignore case-insensitive unchanged query
|   |-- deinit(previous) under mutex               release pins and reset notifications
|   |-- emit(empty results)                        clear previous query output
|   `-- init(needle) -> feedLocked()               copy query; initial locked feed
|
|-- feedLocked(s)                                  hold shared terminal mutex
|   |-- read / clear(search_viewport_dirty)        consume renderer-maintained dirty flag
|   |   `-- <- renderer: updateFrame()             marks dirty after snapshot changes
|   `-- TerminalSearch.feed(t, active_dirty)       -> [D]
|
|-- threadMain_()                                  repeat on search worker
|   |-- notify(s)                                  unlocked search-owned reads
|   |   |-- diff(active_key / total / selected)    reset per-screen notification cache
|   |   `-- viewportMatches()                      collect stale copied-window results
|   |-- isComplete() -> loop.run(.once)            wait for timer or command
|   |-- tick()                                    unlocked copied-buffer search
|   |   |-- active -> history                      scan active then history windows
|   |   |-- history_feed -> blocked                wait for more copied text
|   |   `-- blocked -> lock -> feedLocked()        fetch without unlocked terminal reads
|   `-- loop.run(.no_wait)                         service messages between ticks
|
`-- refreshCallback() / select()                   maintain changing search state
    |-- refreshCallback() -> feedLocked()          lock every twenty-four milliseconds
    |   `-- feed(complete search)                   prune stale results; resume older pages
    `-- select(next | prev) under mutex            reconcile then validate candidates
        |-- reloadActive() -> pruneHistory()       refresh before tracking selection
        `-- select(.if_needed)                     scroll if match misses viewport

Ticks and notifications consume search-owned copies without the terminal lock.
Feeds, navigation and live-pin cleanup require the shared mutex.
Completion describes the last feed; periodic feeds continue afterward.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
```

```
[[C] Search worker feed and tick cycl]
```

```
[D] Locked feed reconciles terminal changes
|
|-- TerminalSearch.feed(t, active_dirty)            caller holds terminal mutex
|   |-- capture(t.screens.active_key)              choose current screen results
|   |-- screenIsValid(key, search)                 compare generation then screen pointer
|   |   |-- deinitScreenInvalid()                  discard replaced screen searcher
|   |   |   `-- free(owned buffers only)           never touch already-freed pins
|   |   `-- init(missing ScreenSearch)             capture current screen generation
|   `-- reloadActive() if active_dirty             refresh mutable active screen
|       |-- resetIfDimensionsChanged()             replace search before cached-node access
|       |-- validateSelectedHistory()              reject stale selected page coordinates
|       `-- active.update()                        copy active pages; reconcile history growth
|
|-- viewport.update(active.pages)                  detect visible-page changes
|   |-- compare(fingerprint entries)               node address plus captured serial
|   |-- check(active_dirty and overlap)            detect edits without page replacement
|   `-- reload(window) -> stale_viewport_matches   copy covering pages and wrapped overlap
|
|-- ScreenSearch.feed() when needsFeed()           history_feed or complete states
|   |-- resetIfDimensionsChanged()                 discard pre-reflow cached coordinates
|   |-- PageListSearch.feed()                      load older pages via tracked frontier
|   |   `-- SlidingWindow.append(node)             encode text and copy coordinate mapping
|   |       `-- -> page-storage: pagePreservingState()  temporary decode if compressed
|   `-- pruneHistory() when exhausted              validate cached result chunks
|       |-- serial < page_serial_epoch             discard pre-reset result suffix
|       `-- nodeIsValid(node, serial)               remove individually invalid matches
|           `-- adjust(selected index)             clear selection if its match vanished
|
`-- return() -> unlock(mutex)                      leave copied data for ticks
    `-- retain(valid inactive-screen searches)     avoid full restart on screen switches

Generation checks precede access to replaced screens or stale coordinates.
Page identity checks compare captured pointers against live nodes, not freed memory.
Compressed-page reads leave the node's representation unchanged.
Source: src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/viewport.zig
src/terminal/search/sliding_window.zig
src/terminal/PageList.zig
```

```
[[D] Locked feed reconciles terminal ]
```

```
[E] Highlight results at the renderer boundary
|
|-- terminal.highlight.Flattened                   owns coordinate chunks when cloned
|   |-- chunks: MultiArrayList(Chunk)              page-relative covered row ranges
|   |   |-- node: *PageList.List.Node              borrowed identity; possibly stale
|   |   |-- serial: u64                            captured page generation
|   |   `-- start / end                            half-open row bounds
|   `-- top_x / bot_x                              first and last column bounds
|
|-- renderer.Message                              transfers independent payload storage
|   |-- search_viewport_matches: SearchMatches     owns arena and highlight array
|   |   `-- arena / matches[]                      chunks allocated within same arena
|   `-- search_selected_match: ?SearchMatch        null clears selected result
|       `-- arena / match                          owns selected highlight chunks
|
|-- GenericRenderer                               owns accepted mailbox payloads
|   |-- search_matches: ?SearchMatches             current viewport-page matches
|   |-- search_selected_match: ?SearchMatch        current selected result
|   `-- search_matches_dirty: bool                 request highlight reconstruction
|
`-- terminal_state.row_data                       borrowed context for result application
    |-- pin / serial                              copied snapshot row identities
    `-- highlights[]                              renderer snapshot-owned tagged ranges
        `-- -> renderer: terminal_state           snapshot remains renderer-owned

Cloning duplicates coordinate arrays, never terminal pages or tracked pins.
Replacement and renderer teardown free retained payload arenas.
Source: src/terminal/highlight.zig
src/renderer/message.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[E] Highlight results at the rendere]
```

```
[F] Publish and apply owned search highlights
|
|-- Thread.notify() -> Surface.searchCallback_()   execute on search worker
|   |-- borrow(viewport_matches / selected_match)  callback-time search-owned results
|   |-- init(arena) -> clone(Flattened chunks)     allocate independent payload storage
|   |-- mailbox.push(.forever)                     transfer to renderer queue
|   |   `-- SearchMatches / SearchMatch            -> [E]
|   `-- renderer_thread.wakeup.notify()            schedule result consumption
|
|-- renderer.Thread.drainMailbox()                 install search payload
|   |-- deinit(previous arena)                     release superseded coordinates
|   |-- assign(search_matches | selected_match)    renderer accepts payload ownership
|   `-- set(search_matches_dirty = true)           invalidate prior highlight ranges
|
|-- GenericRenderer.updateFrame()                  apply after snapshot endUpdate()
|   |-- check(payload dirty or snapshot dirty)     rebuild only when needed
|   |-- clear(previous row highlights)             mark affected rows dirty
|   |-- updateHighlightsFlattened(selected)        selected result has priority
|   |-- updateHighlightsFlattened(viewport)        add ordinary search highlights
|   `-- compare(node / serial / row bounds)        use captured snapshot identities
|       |-- skip(mismatched generation)            tolerate stale asynchronous messages
|       `-- append(tagged column range)            mark matched row dirty
|
`-- publish(control events)                        keep ui and renderer synchronized
    |-- total_matches / selected idx               -> services: App.mailbox
    |   `-- -> surface: handleMessage()            main-thread search ui actions
    |-- selected_match = null                      clear selected renderer payload
    `-- quit                                      emit clears before worker exits
        |-- send(null selected / empty matches)    wake renderer to remove highlights
        `-- send(null total / null index)          reset main-thread search status

Renderer application never dereferences captured terminal node pointers.
Results can lag by frames; identity checks prevent stale-storage application, not all lag.
The callback uses only stable Surface endpoints while running on the search thread.
Source: src/Surface.zig
src/terminal/search/Thread.zig
src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[F] Publish and apply owned search h]
```
