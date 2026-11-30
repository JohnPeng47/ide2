# Ghostty · step 4 canvas · Search · with description · Astra/high · sample 3

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/eda08ebc-16be-4b09-b114-a779aa07ef34.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v1).

## Search · with description · sample 3

```
Surface.search
|
`-- search: ?Surface.Search                         owns optional session
    |-- state: terminal.search.Thread -> [A]        owns search machinery
    |   |-- threadMain_() / feedLocked() -> [B]      schedules incremental work
    |   `-- TerminalSearch.feed() -> [C]            reconciles changing storage
    |-- thread: std.Thread                         owns worker handle
    |   `-- deinit(): stop.notify() -> join() -> state.deinit()
    `-- searchCallback_(event)                      runs on search worker
        |-- viewport_matches / selected_match -> [E]
        `-- total / selected index -> outside surface: surfaceMailbox()

Surface outlives its search worker. Joining precedes freeing search state.
Source: src/Surface.zig
```

```
[Surface.search]
```

```
Renderer search highlights
|
`-- search_matches / search_selected_match          owns received results
    |-- SearchMatches / SearchMatch -> [D]          arena-backed payloads
    `-- mailbox -> updateHighlightsFlattened() -> [E]

Only the search-related renderer state is expanded here.
Source: src/renderer/generic.zig
src/renderer/message.zig
```

```
[Renderer search highlights]
```

```
[A] Search-owned state
|
|-- Thread.state                                    owns worker machinery
|   |-- mailbox: *Mailbox / loop / wakeup / stop     owns control resources
|   |-- refresh: xev.Timer                          owns periodic refresh
|   |-- notify_state: NotifyState                   caches emitted values
|   `-- opts: Options                               borrowed endpoints
|       |-- terminal -> outside io: terminal
|       |-- mutex -> outside surface: renderer_state.mutex
|       `-- event_cb / event_userdata -> Surface.searchCallback()
|
|-- search: ?TerminalSearch                         owns query state
|   |-- screens: EnumMap(Key, ScreenSearch)          owns per-screen searches
|   |-- screen_generations: EnumMap(Key, usize)      captures screen identity
|   |-- active_key: ScreenSet.Key                   selects reporting screen
|   |-- viewport: ViewportSearch                    owns viewport search
|   |   |-- window: SlidingWindow                   owns copied search input
|   |   `-- fingerprint.entries: node / serial      captures viewport identities
|   `-- viewport_matches / stale_viewport_matches   owns cached highlights
|
|-- screens[key]: ScreenSearch                      retains inactive results
|   |-- screen: *Screen                             borrowed screen reference
|   |-- active: ActiveSearch                        owns forward search window
|   |-- history: ?HistorySearch                     owns reverse search window
|   |   `-- searcher.pin / start_pin: *Pin           registered in borrowed pages
|   |-- active_results / history_results            owns flattened match arrays
|   |-- selected: ?SelectedMatch                    owns selection registration
|   |   `-- idx / highlight: TrackedHighlight        pins belong to page storage
|   `-- rows / cols / state                         caches dimensions and progress
|
`-- window: SlidingWindow                           owns reusable buffers
    |-- needle / data / overlap_buf                 copied query and text
    |-- meta: node / serial / rows / cell_map        copied coordinate mapping
    `-- chunk_buf: MultiArrayList(Chunk)             reusable result storage

Search owns buffers, never terminal pages. Registered pins belong to the live PageList.
Retaining a node address does not retain the node's lifetime.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/sliding_window.zig
src/terminal/search/viewport.zig
```

```
[[A] Search-owned state]
```

```
[B] Locked feeds and unlocked progress
|
|-- changeNeedle(needle)                             starts query processing
|   |-- Deinit old TerminalSearch under mutex
|   |-- Emit cleared results; initialize copied needle
|   `-- Lock opts.mutex -> feedLocked() -> unlock
|
|-- threadMain_()                                   interleaves work and events
|   |-- notify()                                    reads search-owned state
|   |   |-- Diff active-screen totals and selection
|   |   `-- Collect stale viewportMatches() from copied input
|   |-- isComplete() -> loop.run(.once)              waits without stopping refresh
|   |-- tick() -> complete | progress | blocked     runs without terminal lock
|   |   |-- ScreenSearch.tickActive()/tickHistory()
|   |   |   `-- Search copied windows; clone resulting highlights
|   |   `-- blocked -> lock -> feedLocked() -> unlock
|   `-- loop.run(.no_wait)                          services controls between ticks
|
|-- refreshCallback()                               runs every 24 ms
|   |-- Lock -> feedLocked() -> unlock              refreshes even completed search
|   `-- Rearm refresh timer while active
|
|-- feedLocked(s)                                   requires shared terminal mutex
|   |-- Read and clear terminal.flags.search_viewport_dirty
|   |   `-- <- outside renderer: updateFrame() marks dirty snapshots
|   |-- TerminalSearch.feed(t, active_dirty) -> [C]
|   `-- SlidingWindow.append(node)                  copies text and coordinates
|       |-- pagePreservingState() -> appendPage() -> preserved.deinit()
|       `-- Include soft-wrap overlap               finds cross-page matches
|
`-- Thread.select(to)                               locks before navigation
    |-- TerminalSearch.select(): feed(t, false) before inspecting pins
    `-- Select result; scroll if needed; invalidate notification cache

Ticks and notifications avoid reading live terminal contents. Feeds and selection require the mutex.
A feed can also search: reloadActive() rebuilds active results while locked.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/sliding_window.zig
```

```
[[B] Locked feeds and unlocked progre]
```

```
[C] Reconcile search with changing storage
|
|-- TerminalSearch.feed(t, active_dirty)             enters with terminal locked
|   |-- Set active_key from t.screens.active_key
|   |-- screenIsValid(): compare generation, then live Screen pointer
|   |   |-- Reject removed/replaced screens even if addresses repeat
|   |   `-- deinitScreenInvalid()                   frees only search-owned memory
|   |-- Initialize missing ScreenSearch; capture generation
|   `-- Keep valid inactive searches                preserves background progress
|
|-- reloadActive() if active_dirty                  refreshes mutable area
|   |-- resetIfDimensionsChanged()                  restarts on rows/cols change
|   |   `-- Replace cached results before inspecting stale coordinates
|   |-- validateSelectedHistory()                   checks node and serial pairs
|   `-- Copy active pages; reconcile history growth; rebuild active results
|
|-- ViewportSearch.update(pages)                    checks visible page identities
|   |-- Compare fingerprint node / serial / length
|   |   `-- Compare captured values; never dereference old pointers
|   |-- Recopy if changed, or dirty active pages overlap viewport
|   `-- Set stale_viewport_matches when updated
|
`-- ScreenSearch.feed() when state.needsFeed()      includes complete searches
    |-- Check dimensions before further history work
    |-- PageListSearch.feed()                       follows tracked history pin
    |   |-- garbage pin -> no more input
    |   `-- Copy older pages; resume history if new pages appeared
    `-- pruneHistory() when history input exhausted
        |-- serial < page_serial_epoch -> discard obsolete suffix
        |-- Otherwise nodeIsValid(node, serial) -> remove invalid matches
        `-- Clear or reindex selected result as matches disappear

Screen generation and page serial are distinct identity checks, not text revisions.
Completion is relative to the last feed. Destroyed screens' pins must not be untracked.
Source: src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/viewport.zig
src/terminal/search/pagelist.zig
src/terminal/ScreenSet.zig
src/terminal/PageList.zig
```

```
[[C] Reconcile search with changing s]
```

```
[D] Owned highlight payloads
|
|-- renderer.Message                                transfers result ownership
|   |-- search_viewport_matches: SearchMatches
|   |   |-- arena: ArenaAllocator                   owns complete payload storage
|   |   `-- matches: []const Flattened              arena-owned array and chunks
|   `-- search_selected_match: ?SearchMatch
|       |-- arena: ArenaAllocator                   owns selected payload storage
|       `-- match: Flattened                        arena-owned chunk metadata
|
|-- Flattened                                       describes page-relative bounds
|   |-- chunks: MultiArrayList(Chunk)                owns copied chunk array
|   |   |-- node: *PageList.List.Node                borrowed identity only
|   |   |-- serial: u64                             captured storage generation
|   |   `-- start / end                             half-open row interval
|   `-- top_x / bot_x                               first and last column bounds
|
|-- GenericRenderer                                 owns installed payloads
|   |-- search_matches: ?SearchMatches
|   |-- search_selected_match: ?SearchMatch
|   `-- search_matches_dirty: bool                  requests highlight rebuild
|
`-- terminal_state.row_data                         snapshot highlight destination
    |-- pin.node / pin.y / serial                   copied row identities
    `-- highlights: tag / range                     row-arena-owned render metadata
        `-- search_match_selected | search_match    selected has priority

Payload arenas own arrays and chunks, not pages. Renderer replacement and deinit release them.
Row identities allow matching without dereferencing terminal nodes.
Source: src/renderer/message.zig
src/renderer/generic.zig
src/terminal/highlight.zig
src/terminal/render.zig
```

```
[[D] Owned highlight payloads]
```

```
[E] Publish and apply search highlights
|
|-- Thread.notify() -> Surface.searchCallback_()     runs on search worker
|   |-- Receive borrowed viewport or selected Flattened results
|   |-- Allocate arena; clone arrays and each match's chunks
|   |-- Push search message with .forever -> [D]     transfers owned payload
|   |-- Notify renderer_thread.wakeup
|   `-- Send count / selected index -> outside surface: surfaceMailbox()
|
|-- renderer.Thread.drainMailbox()                  installs received payload
|   |-- Deinit previous matching payload arena
|   `-- Assign new payload; set search_matches_dirty = true
|
|-- GenericRenderer.updateFrame()                   rebuilds snapshot highlights
|   |-- Test search_matches_dirty or terminal_state.dirty
|   |-- Clear old row highlights; mark affected rows dirty
|   |-- updateHighlightsFlattened(selected)          adds highest priority first
|   `-- updateHighlightsFlattened(viewport matches)
|       |-- Compare chunk.node == snapshot row.pin.node
|       |-- Compare captured chunk.serial == snapshot row.serial
|       |-- Check start <= row.pin.y < end
|       `-- Append tag / column range; mark row dirty
|
`-- Surface.searchCallback_(.quit)                  clears published search state
    |-- Enqueue null selected match and empty viewport payload
    |-- Wake renderer; reset UI count and index through Surface mailbox
    `-- Join worker before Thread.deinit()           completes search shutdown

Highlight application uses snapshot data outside the terminal critical section.
Identity mismatches are skipped without dereferencing nodes. Same-generation text changes can still lag until refresh.
Source: src/terminal/search/Thread.zig
src/Surface.zig
src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[E] Publish and apply search highlig]
```
