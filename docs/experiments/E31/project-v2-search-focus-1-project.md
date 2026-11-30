# Ghostty · step 4 canvas · Search · with description · v2 hub · Astra/high · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/14d0a61c-7d87-4c09-a1e4-92ade421e5be.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## Search · with description · sample 1

```
Search over changing terminal state
|
|-- search: ?Surface.Search                       owns worker lifetime
|   |-- state / thread -> [A]                     worker and borrowed endpoints
|   |-- search: ?TerminalSearch -> [B]             owned search hierarchy
|   |-- threadMain_() -> [C]                       locked feeds, unlocked progress
|   `-- feed() / select() -> [D]                   reconcile changing storage
|
|-- highlights: search-to-renderer results
|   |-- Flattened / SearchMatches -> [E]           owned buffers, borrowed identities
|   `-- notify() -> searchCallback_() -> [F]        publish and install results
|
`-- boundaries: borrowed external services
    |-- -> surface: renderer_state.mutex          shared terminal exclusion
    |-- -> io: terminal                           authoritative changing emulator
    `-- -> surface: surfaceMailbox()              counts and selected index

Search owns its working data, not terminal storage. Renderer payloads own independent highlight buffers.
Source: src/Surface.zig
src/terminal/search/Thread.zig
src/renderer/message.zig
```

```
[Search over changing terminal state]
```

```
[A] Surface.Search worker ownership
|
|-- Search: optional Surface field                owns lifetime wrapper
|   |-- state: terminal.search.Thread             owns worker state
|   `-- thread: std.Thread                        joinable worker handle
|
|-- Thread: search component
|   |-- mailbox: *Mailbox                         owns bounded queue
|   |   `-- Message: change_needle | select        query or navigation request
|   |-- loop / wakeup / stop                      owns event machinery
|   |-- refresh: xev.Timer                        owns periodic refresh trigger
|   |   `-- REFRESH_INTERVAL = 24                  milliseconds between feeds
|   |-- search: ?TerminalSearch                   owns current query state
|   `-- notify_state: NotifyState                 owns last emitted values
|       |-- key / total / selected                active screen notification cache
|       `-- complete: bool                        completion already reported
|
|-- opts: Options                                borrowed integration endpoints
|   |-- mutex -> surface: renderer_state.mutex    shared terminal exclusion
|   |-- terminal -> io: terminal                  borrowed search source
|   `-- event_cb / event_userdata                 callback and borrowed surface
|
`-- Search.deinit() -> void
    |-- stop.notify() -> thread.join()            finish callbacks before destruction
    `-- state.deinit()                            release worker resources
        `-- lock mutex -> search.deinit(terminal) release valid tracked pins

The search worker mutates its search state; producers communicate through its mailbox. Surface remains alive through worker shutdown.
Source: src/Surface.zig
src/terminal/search/Thread.zig
```

```
[[A] Surface.Search worker ownership]
```

```
[B] TerminalSearch and copied search state
|
|-- TerminalSearch                               owns query orchestration
|   |-- screens: EnumMap(Key, ScreenSearch)       owns per-screen searchers
|   |-- screen_generations: EnumMap(Key, usize)   captured screen lifetimes
|   |-- active_key: ScreenSet.Key                 last fed active screen
|   `-- viewport_matches / stale_viewport_matches owns cached viewport results
|
|-- screens[key]: ScreenSearch
|   |-- screen: *Screen                          borrowed live screen
|   |-- rows / cols                              captured search dimensions
|   |-- active: ActiveSearch                     owns forward search window
|   |-- history: ?HistorySearch                  owns reverse search state
|   |   |-- searcher: PageListSearch              owns window; borrows list
|   |   `-- start_pin / searcher.pin: *Pin        registered in borrowed pagelist
|   |-- active_results / history_results         owns flattened match arrays
|   |-- selected: ?SelectedMatch
|   |   |-- idx: usize                           zero means newest match
|   |   `-- highlight: TrackedHighlight           registered bounds in terminal
|   `-- state: active | history | history_feed | complete
|
|-- viewport: ViewportSearch                      owns visible-region searcher
|   |-- window: SlidingWindow                    owns forward search buffers
|   |-- fingerprint.entries: { node, serial }[]   copied page identity pairs
|   `-- active_dirty: ?bool                      mutable-area refresh hint
|
`-- SlidingWindow                                owns data for unlocked searching
    |-- needle / data / overlap_buf              copied query and encoded text
    |-- meta: { node, serial, rows, cell_map }[]   copied coordinates and identities
    |-- chunk_buf: MultiArrayList(Chunk)          reusable borrowed-result storage
    `-- appendPage() -> owned text and cell_map   no page-memory pointer escapes
        `-- -> page-storage: pagePreservingState() temporary access while locked

Search buffers own text and coordinates, never terminal pages. Cached node pointers are identity tokens until validated against live storage.
Source: src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/viewport.zig
src/terminal/search/pagelist.zig
src/terminal/search/sliding_window.zig
```

```
[[B] TerminalSearch and copied search]
```

```
[C] Search worker feed/tick cycle
|
|-- Surface.search(text) -> mailbox.change_needle
|   |-- Create Search in stable Surface storage   start worker on first query
|   `-- Push request -> wakeup.notify()           wake mailbox consumer
|
|-- Thread.changeNeedle(needle) -> void
|   |-- Skip ascii case-insensitive equal query   preserve existing progress
|   |-- Deinit old search under mutex             release terminal registrations
|   |-- Emit cleared results -> init new search   copy nonempty query
|   `-- Lock mutex -> feedLocked() -> unlock      establish initial input
|
|-- threadMain_() -> repeat
|   |-- notify(search)                            read search-owned results only
|   |-- Wait loop.once if absent or complete      timer remains available
|   |-- TerminalSearch.tick()                     run without terminal mutex
|   |   |-- ScreenSearch.tickActive()             consume copied active window
|   |   `-- ScreenSearch.tickHistory()            consume copied history window
|   |-- Lock on blocked -> feedLocked() -> unlock load another search batch
|   `-- loop.run(.no_wait)                        service messages between ticks
|
|-- refreshCallback() -> feedLocked()             periodic even after completion
|   |-- Lock borrowed terminal mutex
|   |-- Read and clear search_viewport_dirty      renderer-maintained change hint
|   |   `-- <- renderer: updateFrame()            sets flag on dirty snapshot
|   `-- TerminalSearch.feed(t, active_dirty) -> [D]
|
`-- Thread.select(next | prev) -> void
    |-- Lock -> TerminalSearch.select() -> unlock reconcile before using pins
    `-- Reset selected notification cache         publish selection and scroll

Ticks and notifications do not read live terminal storage. Feeds require exclusion and may also search the small active area while locked.
Source: src/Surface.zig
src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/renderer/generic.zig
```

```
[[C] Search worker feed/tick cycle]
```

```
[D] Reconcile search with changing terminal storage
|
|-- TerminalSearch.feed(t, active_dirty)           caller holds terminal mutex
|   |-- Capture t.screens.active_key              choose current result view
|   |-- Validate each ScreenSearch
|   |   |-- Compare ScreenSet generation          reject replaced screen lifetime
|   |   `-- Compare live screen pointer           reject missing or different screen
|   |-- Remove invalid searchers                  deinitScreenInvalid()
|   |   `-- Free owned buffers only               never untrack destroyed pins
|   `-- Init missing live screen searchers        retain unaffected screen results
|
|-- Reload active screen when active_dirty
|   |-- resetIfDimensionsChanged()                rebuild on rows/cols change
|   |-- validateSelectedHistory()                 check captured node/serial pairs
|   |-- ActiveSearch.update() -> reloadActive()   copy and re-search mutable area
|   `-- Repair history frontier and selection     account for scrolling and pruning
|
|-- ViewportSearch.update(active.pages)
|   |-- Compare fingerprint node/serial entries   never dereference cached pointers
|   |-- Check active_dirty plus active overlap    detect in-place text changes
|   `-- Copy covering pages and wrapped overlap   stale_viewport_matches = true
|
|-- ScreenSearch.feed() when history_feed | complete
|   |-- Check dimensions before cached coordinates
|   |-- PageListSearch.feed()                     follow tracked frontier safely
|   |   `-- Resume history if older pages appear  completion can become running
|   `-- pruneHistory() when exhausted
|       |-- Reject serial < page_serial_epoch    discard pre-reset result suffix
|       `-- Validate remaining node/serial pairs  remove invalid results individually
|           `-- -> page-storage: nodeIsValid()    compare against live list
|
`-- TerminalSearch.select(t, to, .if_needed)
    |-- feed(t, false)                            reconcile screen lifetime first
    |-- ScreenSearch.select()                     reset, reload, prune candidates
    |-- Track valid selected bounds              next/previous wraps at ends
    `-- Scroll only when selected match is hidden -> screen: pages viewport

Screen generations protect whole-screen lifetimes; page serials protect storage identities. Completion describes the last feed, not future terminal contents.
Source: src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/viewport.zig
src/terminal/search/pagelist.zig
src/terminal/PageList.zig
src/terminal/ScreenSet.zig
```

```
[[D] Reconcile search with changing t]
```

```
[E] Highlight payloads and renderer-owned state
|
|-- terminal.highlight.Flattened                  owns coordinate buffers
|   |-- chunks: MultiArrayList(Chunk)
|   |   |-- node: *PageList.List.Node             borrowed identity, not page ownership
|   |   |-- serial: u64                           copied storage generation
|   |   `-- start / end                           page-relative row bounds
|   `-- top_x / bot_x                             endpoint column bounds
|
|-- Thread.Event                                 callback-scoped search results
|   |-- viewport_matches: []const Flattened       borrowed from search cache
|   |-- selected_match: ?{ idx, highlight }       borrowed selected result
|   `-- total_matches / complete / quit           count and lifecycle signals
|
|-- renderer.Message                             ownership-transfer payloads
|   |-- SearchMatches: { arena, matches }         owns array and cloned chunks
|   `-- SearchMatch: { arena, match }             owns selected highlight chunks
|
`-- GenericRenderer                              owns installed result payloads
    |-- search_matches: ?SearchMatches            viewport page matches
    |-- search_selected_match: ?SearchMatch       selected match or cleared state
    |-- search_matches_dirty: bool               pending highlight rebuild
    `-- terminal_state.row_data                   snapshot-side comparison inputs
        `-- pin / serial / highlights            copied identity and rendered ranges

Cloning highlight buffers does not retain terminal pages. Payloads contain no terminal-wide revision; node/serial checks guard storage identity, not instantaneous text freshness.
Source: src/terminal/highlight.zig
src/terminal/search/Thread.zig
src/renderer/message.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[E] Highlight payloads and renderer-]
```

```
[F] Publish owned highlights and validate for rendering
|
|-- Thread.notify(search, cb)                     runs on search worker
|   |-- Reset count/selection cache on key change active screen changed
|   |-- Diff total and selected result            suppress unchanged notifications
|   |-- Collect stale viewportMatches()           drain copied window into cache
|   `-- Call Surface.searchCallback_()            borrowed event data during callback
|
|-- Surface.searchCallback_(event)
|   |-- Allocate arena -> clone Flattened chunks independent result ownership
|   |   `-- Build SearchMatches | SearchMatch -> [E]
|   |-- Push renderer mailbox with .forever       transfer payload on delivery
|   |-- Notify renderer_thread.wakeup             request consumer progress
|   `-- Push total/index -> surface: surfaceMailbox() main-thread ui updates
|
|-- renderer.Thread handles search messages
|   |-- Deinit previous payload arena             release superseded result buffers
|   |-- Assign new payload or null                renderer owns installed data
|   `-- Set search_matches_dirty = true           request highlight rebuild
|
|-- GenericRenderer.updateFrame()                 search or snapshot dirty
|   |-- Clear previous row highlights             mark affected rows dirty
|   |-- Apply selected match before other matches selected highlight takes priority
|   `-- RenderState.updateHighlightsFlattened()   operates without terminal lock
|       |-- Compare chunk.node with row.pin.node
|       |-- Compare chunk.serial with row.serial  reject stale storage generations
|       |-- Check row lies in chunk bounds        clip to snapshot rows
|       `-- Append tagged column range            mark matched rows dirty
|
`-- Search shutdown -> Event.quit
    |-- Push selected=null and empty viewport     clear renderer search state
    |-- Push total=null and selected=null         clear surface ui state
    `-- Renderer replacement/deinit frees arenas  end result ownership

Renderer matching never dereferences captured page nodes. Results may lag edits until refresh; generation checks are not a globally synchronized search revision.
Source: src/terminal/search/Thread.zig
src/Surface.zig
src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[F] Publish owned highlights and val]
```
