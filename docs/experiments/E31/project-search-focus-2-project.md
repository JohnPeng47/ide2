# Ghostty · step 4 canvas · Search · with description · Astra/high · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/4498e42d-d60e-452e-8ce8-2d4d329a3584.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v1).

## Search · with description · sample 2

```
Surface.search -- projected composition
|
`-- search: ?Surface.Search (owns)
    |-- state: terminal.search.Thread -> [A]
    |   |-- search: ?TerminalSearch -> [B]
    |   |-- threadMain_() / refreshCallback() -> [C]
    |   `-- feedLocked() -> [D]
    |-- thread: std.Thread                 worker handle
    `-- searchCallback_() -> [E]           result publication

Surface owns the worker state and joins its thread before freeing it.
Source: src/Surface.zig
```

```
[Surface.search -- projected composit]
```

```
Renderer search highlights -- projected composition
|
`-- search match/highlight data (owns)
    |-- search_matches / search_selected_match -> [F]
    `-- search_matches_dirty / updateFrame() -> [G]

Only search-related renderer state is expanded here.
Source: src/renderer/generic.zig
```

```
[Renderer search highlights -- projec]
```

```
[A] Surface.Search and search.Thread
|
|-- Surface.Search (owns)
|   |-- state: terminal.search.Thread       stable embedded state
|   `-- thread: std.Thread                 dedicated worker handle
|
|-- Thread (owns)
|   |-- mailbox: *Mailbox                  bounded command queue
|   |   `-- Message: change_needle | select
|   |-- loop / wakeup / stop / refresh     event loop resources
|   |-- search: ?TerminalSearch            current query state
|   `-- notify_state: NotifyState          last published values
|       `-- key / total / selected / complete
|
|-- opts: Options (borrowed endpoints)
|   |-- mutex -> outside surface: renderer_state.mutex (shared)
|   |-- terminal -> outside io: terminal
|   `-- event_cb / event_userdata -> Surface.searchCallback / Surface
|
`-- Search.deinit() -> void
    |-- stop.notify() -> thread.join()
    `-- state.deinit() -> free resources; deinit search under mutex

The worker mutates search-owned state during execution. Terminal access uses the borrowed mutex.
Surface remains alive through callbacks and joins before destroying Thread state.
Source: src/Surface.zig
src/terminal/search/Thread.zig
```

```
[[A] Surface.Search and search.Thread]
```

```
[B] TerminalSearch and copied search state
|
|-- TerminalSearch (owns)
|   |-- screens: EnumMap(Key, ScreenSearch)       live screen searchers
|   |-- screen_generations: EnumMap(Key, usize)  captured screen identities
|   |-- active_key: ScreenSet.Key                last fed active screen
|   |-- viewport: ViewportSearch                 visible region search
|   `-- viewport_matches / stale_viewport_matches
|       `-- ArrayList(Flattened) (owns)           cached viewport results
|
|-- screens[key]: ScreenSearch (owns)
|   |-- screen: *Screen (borrowed) -> outside terminal: ScreenSet.all
|   |-- active: ActiveSearch                     mutable page search
|   |-- history: ?HistorySearch                  older page search
|   |   |-- searcher: PageListSearch             reverse sliding window
|   |   `-- start_pin / searcher.pin             registered history positions
|   |-- active_results / history_results        owned flattened results
|   |-- selected: ?SelectedMatch
|   |   `-- idx / highlight: Tracked             index and tracked bounds
|   `-- rows / cols / state                     dimensions and progress
|       `-- active | history | history_feed | complete
|
|-- viewport: ViewportSearch (owns)
|   |-- window: SlidingWindow                   copied viewport page text
|   |-- fingerprint.entries[]: { node, serial }  captured page identities
|   `-- active_dirty: ?bool                      mutable content invalidation
|
`-- SlidingWindow (owns buffers, not pages)
    |-- needle / data / overlap_buf              copied searchable bytes
    |-- meta[]: { node, serial, rows, cell_map }  copied coordinate mapping
    |-- chunk_buf: MultiArrayList(Flattened.Chunk)
    `-- append(node) -> pagePreservingState() -> format and copy
        |-- Preserve wrapped-page overlap for cross-page matches
        `-- Release temporary page view; retain no page-memory pointers

Tracked pins are registered in outside screen: pages; valid teardown untracks them.
Destroyed-screen teardown frees only search-owned memory, never already-destroyed pins.
Source: src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/viewport.zig
src/terminal/search/sliding_window.zig
```

```
[[B] TerminalSearch and copied search]
```

```
[C] Search progress with concurrent terminal IO
|
|-- changeNeedle(needle)                       enter through worker mailbox
|   |-- Compare query ignoring ascii case; skip unchanged query
|   |-- Lock mutex -> deinit old search -> unlock
|   |-- Reset notifications; publish empty old results
|   `-- Initialize nonempty query -> lock -> feedLocked() -> unlock
|
|-- threadMain_()                             repeat worker iteration
|   |-- notify()                              read search-owned state only
|   |   |-- Reset total/selection diff on active_key change
|   |   `-- Collect stale viewport cache; emit changed results
|   |-- Run loop.once when absent or complete; wait for an event
|   `-- TerminalSearch.tick()                 progress without terminal lock
|       |-- ScreenSearch.tick() -> search copied active/history windows
|       |-- Clone matches into owned result arrays
|       |-- On blocked: lock -> feedLocked() -> unlock
|       `-- Run loop.no_wait -> process pending events -> repeat
|
|-- refreshCallback()                         recurring 24 ms timer
|   |-- Lock mutex -> feedLocked() -> unlock
|   `-- Rearm timer even after search reports complete
|
`-- select(to)                               navigation mailbox command
    |-- Lock mutex -> TerminalSearch.select(t, to, .if_needed)
    |   |-- feed(t, false)                    reconcile before touching pins
    |   `-- Select match; scroll if not visible
    `-- Invalidate selected notification cache on success -> unlock

Unlocked ticks and notify do not dereference live terminal pages.
Feed may also rescan the small active area while locked; complete only means caught up.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
```

```
[[C] Search progress with concurrent ]
```

```
[D] Locked feed and stale-storage reconciliation
|
|-- Thread.feedLocked(s)                      caller holds shared mutex
|   |-- Read t.flags.search_viewport_dirty -> active_dirty
|   |-- Clear flag                           consume renderer dirty signal
|   `-- TerminalSearch.feed(t, active_dirty)
|
|-- Reconcile screens                        before accessing cached pins
|   |-- Capture t.screens.active_key
|   |-- screenIsValid() -> generation equality AND pointer equality
|   |   `-- Remove invalid searcher via deinitScreenInvalid()
|   `-- Initialize missing live searchers; capture ScreenSet generation
|
|-- Reload active area when active_dirty
|   |-- Mark viewport.active_dirty -> ScreenSearch.reloadActive()
|   |-- resetIfDimensionsChanged()            restart before cached access
|   |-- validateSelectedHistory()             reject invalid page identities
|   `-- Reload copied active pages; rescan; reconcile history and selection
|
|-- ViewportSearch.update(active.pages)
|   |-- Compare ordered { node, serial } fingerprint values
|   |-- Reload on fingerprint change or dirty active-page overlap
|   `-- Mark stale_viewport_matches if updated
|       `-- Collect once during notify; cache until another update
|
`-- Feed ScreenSearch in history_feed or complete state
    |-- Check dimensions -> reset on resize/reflow
    |-- PageListSearch.feed() -> copy older pages using tracked frontier
    |   `-- Resume history ticks if new data exists, even after complete
    `-- pruneHistory() when no more data is fed
        |-- Reject pre-reset serials using page_serial_epoch
        |-- Validate remaining chunks via PageList.nodeIsValid(node, serial)
        `-- Drop invalid results; clear or reindex affected selection

Generation checks distinguish replacement storage even when addresses are reused.
Cached pointer values are compared, not dereferenced to establish validity.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/viewport.zig
```

```
[[D] Locked feed and stale-storage re]
```

```
[E] Surface.searchCallback_ publishes owned results
|
|-- Receive Thread.Event                     runs on search worker
|   |-- Borrow viewport_matches for callback duration only
|   `-- Treat Surface as stable endpoints, not mutable main-thread state
|
|-- Handle viewport_matches
|   |-- Create ArenaAllocator
|   |-- Duplicate Flattened slice; clone every match's chunk array
|   `-- Push search_viewport_matches -> [F]   transfer arena and matches
|
|-- Handle selected_match
|   |-- Clone highlight into a fresh arena when present
|   |-- Push search_selected_match payload, or null to clear
|   `-- Push index or null -> outside surface: surfaceMailbox()
|
|-- Wake renderer after highlight publication
|   |-- renderer_thread.wakeup.notify()
|   `-- Route total_matches -> outside surface: surfaceMailbox()
|       `-- search_total                     main-thread count notification
|
`-- Handle quit                              emitted as worker exits
    |-- Push null selected match and empty viewport matches
    |-- Wake renderer
    `-- Push null total and index -> outside surface: surfaceMailbox()

Callback data is not retained directly: messages own independent arena-backed copies.
The complete event is ignored here; quitting clears highlights through the same mailbox.
Source: src/Surface.zig
src/terminal/search/Thread.zig
```

```
[[E] Surface.searchCallback_ publishe]
```

```
[F] Renderer-owned search payloads
|
|-- search_matches: ?Message.SearchMatches (owns)
|   |-- arena: ArenaAllocator                 payload allocation owner
|   `-- matches: []const Flattened            cloned viewport matches
|
|-- search_selected_match: ?Message.SearchMatch (owns)
|   |-- arena: ArenaAllocator                 separate selected allocation
|   `-- match: Flattened                      cloned selected match
|
|-- Flattened                                value with owned chunks
|   |-- top_x / bot_x                         inclusive column bounds
|   `-- chunks: MultiArrayList(Chunk)
|       |-- node: *PageList.List.Node          borrowed identity only
|       |-- serial: u64                       captured storage generation
|       `-- start / end                       half-open page row range
|
`-- search_matches_dirty: bool                pending highlight rebuild
    `-- HighlightTag: search_match | search_match_selected

Payload ownership moves through the mailbox into renderer fields; page ownership never moves.
Replacement and renderer teardown free the corresponding arenas.
Source: src/renderer/message.zig
src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/highlight.zig
```

```
[[F] Renderer-owned search payloads]
```

```
[G] Apply asynchronous highlights to a frame snapshot
|
|-- Consume search message                    renderer worker mailbox
|   |-- Deinit previous field's arena, if present
|   `-- Install payload -> set search_matches_dirty = true
|
|-- updateFrame() -> outside renderer: terminal_state snapshot
|   |-- Observe snapshot dirtiness while terminal lock is held
|   |   `-- Set search_viewport_dirty for the next locked feed -> [D]
|   `-- Finish snapshot update outside terminal lock
|
|-- Rebuild highlights if message dirty OR snapshot dirty
|   |-- Clear prior row highlights; mark affected rows dirty
|   |-- updateHighlightsFlattened(selected)    higher priority first
|   `-- updateHighlightsFlattened(viewport)    ordinary search matches
|
|-- Match each chunk against copied snapshot row identity
|   |-- Compare chunk.node == row.pin.node
|   |-- Compare chunk.serial == row.serial
|   |-- Check start <= row.pin.y < end
|   `-- Append tagged column range only when all checks pass
|       `-- Mark row dirty and snapshot partially dirty
|
`-- Pass tagged rows -> outside renderer: rebuildCells()
    `-- Resolve search colors; selected match wins highlight overlap

Highlight application never dereferences terminal nodes outside the lock.
Storage mismatch suppresses stale chunks, but ordinary content edits may lag until refresh.
Source: src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[G] Apply asynchronous highlights to]
```
