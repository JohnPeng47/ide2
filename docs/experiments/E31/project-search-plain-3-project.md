# Ghostty · step 4 canvas · Search · no description · Astra/high · sample 3

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/6cbe1c12-c027-4448-9ce7-a1d3a949fc86.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v1).

## Search · no description · sample 3

```
Surface: search scope
|
`-- search: ?Surface.Search (owns)
    |-- state: terminal.search.Thread -> [A]
    |   |-- search: ?TerminalSearch -> [B]
    |   `-- threadMain_() / refreshCallback() -> [C]
    |-- thread: std.Thread                         owned worker handle
    |   `-- deinit() -> stop.notify() -> join() -> state.deinit()
    `-- searchCallback_(event) -> [D]
        |-- renderer mailbox                      copied highlight handoff
        `-- -> outside surface: surfaceMailbox() -> handleMessage()

Surface owns the optional worker and joins it before releasing its state.
Source: src/Surface.zig
```

```
[Surface: search scope]
```

```
Renderer: search highlight scope
|
`-- Search match/highlight data received through renderer mailbox
    |-- search_matches / search_selected_match -> [E]
    `-- updateFrame(): apply search highlights -> [F]
        `-- -> outside renderer: terminal_state, the owned RenderState snapshot

Only search payloads and their application are expanded here.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[Renderer: search highlight scope]
```

```
[A] Surface.Search worker
|
|-- state: terminal.search.Thread (owns)
|   |-- mailbox: *Mailbox (owns)                   bounded command queue
|   |   `-- BlockingQueue(Message, 64)             change_needle or select
|   |-- loop / wakeup / stop (owns)                worker event machinery
|   |-- refresh: xev.Timer (owns)                  terminal refresh cadence
|   |   `-- REFRESH_INTERVAL = 24 ms               continues after completion
|   |-- search: ?TerminalSearch (owns)             current needle state
|   `-- notify_state: NotifyState                  last published values
|       |-- key / total / selected                 active screen comparison
|       `-- complete: bool                         completion already emitted
|
|-- state.opts: Options                           borrowed access endpoints
|   |-- terminal: *Terminal (borrowed)
|   |   `-- -> outside io: terminal
|   |-- mutex: *Mutex (shared)
|   |   `-- -> outside surface: renderer_state.mutex
|   `-- event_cb / event_userdata                  callback and surface pointer
|       `-- searchCallback runs on search thread, not main thread
|
`-- thread: std.Thread (owns)                      operating system worker
    |-- Surface .search(nonempty) -> init / spawn at stable field address
    |   `-- .start_search alone -> outside services: runtime search UI
    `-- Search.deinit() -> stop.notify() -> join() -> state.deinit()
        |-- Release timer / signals / loop / mailbox after join
        `-- Lock borrowed mutex -> release search buffers and live pins

The worker owns search state, not the terminal or Surface. Surface remains valid through the callback lifetime.
Source: src/Surface.zig
src/terminal/search/Thread.zig
```

```
[[A] Surface.Search worker]
```

```
[B] TerminalSearch retained state
|
|-- screens: EnumMap(ScreenSet.Key, ScreenSearch) (owns)
|   `-- screens[key]: ScreenSearch                 one per live screen
|       |-- screen: *Screen (borrowed)
|       |   `-- -> outside screen: Screen and pages
|       |-- active: ActiveSearch (owns)
|       |   `-- window: SlidingWindow (owns)        copied active page text
|       |-- history: ?HistorySearch (owns)
|       |   |-- searcher: PageListSearch (owns)
|       |   |   |-- window: SlidingWindow (owns)    copied history page text
|       |   |   `-- list / pin                     borrowed list; tracked frontier
|       |   `-- start_pin: *Pin                     tracked history boundary
|       |-- active_results / history_results (owns)
|       |   `-- ArrayList(Flattened)                independently cloned chunks
|       |-- selected: ?SelectedMatch
|       |   |-- idx: usize                         zero means newest match
|       |   `-- highlight: Tracked                  registered endpoint pins
|       `-- state / rows / cols                    progress and dimensions
|
|-- screen_generations: EnumMap(Key, usize)        captured screen identities
|   |-- active_key: ScreenSet.Key                  latest fed screen selector
|   `-- generation + screen pointer               replacement validity check
|
|-- viewport: ViewportSearch (owns)                independent visible search
|   |-- fingerprint.entries: ArrayList(Entry)      covering page identities
|   |   `-- node / serial                          copied identity pairs
|   |-- active_dirty: ?bool                        mutable area invalidation
|   `-- window: SlidingWindow (owns)
|       |-- needle / data / overlap_buf (owns)     substring and copied bytes
|       |-- meta: CircBuf(Meta) (owns)             byte to cell mapping
|       |   `-- node / serial / rows / cell_map    copied page metadata
|       `-- chunk_buf (owns)                       reusable result storage
|
`-- viewport_matches: ArrayList(Flattened) (owns)
    |-- stale_viewport_matches: bool               collection invalidation marker
    `-- Cached matches cover viewport pages, possibly beyond visible rows

Each searcher owns its own window; windows do not own terminal pages. Tracked pins belong to the external PageList pool and are untracked only while that storage is valid.
Source: src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/pagelist.zig
src/terminal/search/viewport.zig
src/terminal/search/sliding_window.zig
```

```
[[B] TerminalSearch retained state]
```

```
[C] Search progress over changing terminal state
|
|-- Thread.wakeupCallback() -> drainMailbox()
|   |-- changeNeedle(text) -> ignore ASCII-case-equivalent needle
|   |   |-- Deinit previous search under mutex; emit cleared results
|   |   `-- Initialize copied needle -> lock -> initial feedLocked()
|   `-- Dispatch select commands to the navigation path below
|
|-- Thread.threadMain_() -> repeat
|   |-- notify(search, callback, userdata) -> [D]
|   |-- Run loop.once when no search or search is complete
|   |-- TerminalSearch.tick() -> complete | progress | blocked
|   |   `-- Advance active -> history -> history_feed / complete
|   |-- Lock opts.mutex on blocked -> feedLocked(search)
|   `-- Run loop.no_wait between ticks to process commands and timers
|
|-- refreshCallback() -> feedLocked(search) every 24 ms
|   |-- Lock opts.mutex; read and clear search_viewport_dirty
|   |   `-- <- outside renderer: updateFrame() marks dirty terminal snapshots
|   |-- TerminalSearch.feed(terminal, active_dirty)
|   |   |-- Reconcile live screens using pointer and generation
|   |   |   `-- Discard invalid searchers without touching their dead pins
|   |   |-- reloadActive() when dirty; check dimensions before cached pointers
|   |   |   |-- Restart ScreenSearch on resize / reflow
|   |   |   `-- Rebuild active results; reconcile history and selected index
|   |   |-- ViewportSearch.update() -> compare fingerprint and active dirtiness
|   |   |   `-- Copy changed viewport pages plus soft-wrap overlap
|   |   `-- Feed screen searchers needing data, including complete searchers
|   |       |-- Append history pages through tracked frontier
|   |       `-- Prune stale results at exhaustion; resume for newly found pages
|   |-- SlidingWindow.append() -> pagePreservingState() -> format copied text
|   |   `-- -> outside page-storage: Node.pagePreservingState(); release view
|   `-- Unlock before normal ticks; reloadActive also searches while locked
|
`-- Thread.select(next | prev) -> lock opts.mutex
    |-- TerminalSearch.select() -> feed current state before selecting
    |-- ScreenSearch.select() -> reset dimensions / reload active / prune
    |   `-- Move through newest-first results; wrap and replace tracked pins
    |-- Scroll only when no viewport chunk overlaps the selected match
    |   `-- -> outside screen: Screen.scroll(.pin)
    `-- Invalidate notify_state.selected -> unlock -> publish next loop

Normal ticks search copied text, not live pages. Completion is relative to the last feed; periodic feeding continues. Preserved-page reads leave compressed nodes compressed.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/sliding_window.zig
```

```
[[C] Search progress over changing te]
```

```
[D] Search notifications and ownership handoff
|
|-- Thread.notify(search, callback, userdata) -> void
|   |-- Reset cached total / selected when active_key changes
|   |-- Compare matchesLen() -> emit total_matches
|   |-- Collect stale viewportMatches() -> emit viewport_matches
|   |   `-- Borrow flattened matches for callback duration
|   |-- Compare index / untracked endpoints -> emit selected_match
|   `-- Emit complete once per needle; Surface ignores this event
|
|-- Surface.searchCallback_(event) -> !void
|   |-- Clone viewport matches / selected match into fresh arena
|   |   `-- Clone chunk arrays; never acquire terminal page ownership
|   |-- Push search_viewport_matches / search_selected_match -> [E]
|   |   `-- Transfer arena; notify renderer_thread.wakeup
|   `-- Push search_total / search_selected for the active screen
|       `-- -> outside surface: surfaceMailbox() -> handleMessage()
|           `-- -> outside services: apprt.runtime.performAction()
|
`-- Thread exit -> emit quit
    |-- Push null selected match / empty viewport matches
    |-- Notify renderer wakeup; push null total / selected index
    `-- Return callback before Search.deinit() finishes joining

Callbacks run on the search thread and borrow search-owned results. Queued renderer messages own independent clones; UI notifications carry values, not terminal pointers.
Source: src/Surface.zig
src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
```

```
[[D] Search notifications and ownersh]
```

```
[E] Renderer search payloads
|
|-- search_matches: ?Message.SearchMatches (owns)
|   |-- arena: ArenaAllocator                      transferred payload storage
|   `-- matches: []const Flattened                 viewport page matches
|
|-- search_selected_match: ?Message.SearchMatch (owns)
|   |-- arena: ArenaAllocator                      independent selected storage
|   `-- match: Flattened                           selected result geometry
|
|-- Flattened                                     copied highlight representation
|   |-- chunks: MultiArrayList(Chunk)              owned by payload arena
|   |   `-- Chunk
|   |       |-- node: *PageList.List.Node          identity only after handoff
|   |       |-- serial: u64                        captured storage generation
|   |       `-- start / end                        row bounds; end exclusive
|   `-- top_x / bot_x                              inclusive column endpoints
|
`-- search_matches_dirty: bool                    pending highlight rebuild
    |-- HighlightTag.search_match                  ordinary search styling
    |-- HighlightTag.search_match_selected         selected search styling
    `-- -> outside renderer: terminal_state.row_data.highlights

Payloads own chunk arrays, never page nodes. Their asynchronous geometry can lag the rendered viewport. Replacement and renderer deinit release retained arenas.
Source: src/renderer/message.zig
src/renderer/generic.zig
src/renderer/Thread.zig
src/terminal/highlight.zig
```

```
[[E] Renderer search payloads]
```

```
[F] Apply search highlights to a frame
|
|-- renderer.Thread drains search messages
|   |-- Deinit previous arena for the corresponding payload
|   |-- Install incoming SearchMatches / optional SearchMatch
|   `-- Set search_matches_dirty = true
|
|-- GenericRenderer.updateFrame(): refresh search overlays
|   |-- Wait until snapshot endUpdate() has finished outside terminal lock
|   |   `-- -> outside renderer: terminal_state snapshot update
|   |-- Check search_matches_dirty or terminal_state.dirty
|   |-- Clear prior row highlights; mark affected rows dirty
|   |-- updateHighlightsFlattened(search_match_selected, selected)
|   `-- updateHighlightsFlattened(search_match, viewport_matches)
|
|-- RenderState.updateHighlightsFlattened() -> Allocator.Error!void
|   |-- Iterate snapshot rows and flattened chunks
|   |-- Compare node identity / copied serial / row bounds
|   |   `-- Skip mismatched generations and nonoverlapping rows
|   |-- Append tagged column ranges into row-owned highlight storage
|   `-- Mark affected rows dirty; promote clean snapshot to partial
|
`-- GenericRenderer.rebuildCells(): resolve highlight colors
    |-- Prefer terminal selection over every search highlight
    |   `-- <- outside renderer: terminal_state selection snapshot
    |-- Prefer selected search match over ordinary search match
    |   `-- Earlier appended highlight wins overlapping ranges
    `-- Apply search foreground / background or selected-search colors
        `-- -> outside renderer: per-surface renderable cells

Highlight application never dereferences live page nodes. Snapshot identity checks reject stale storage, not every content change; asynchronous highlights may briefly lag. Highlight allocation failures are logged without failing the frame.
Source: src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[F] Apply search highlights to a fra]
```
