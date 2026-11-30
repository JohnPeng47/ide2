# Ghostty · step 4 canvas · Search · with description · Astra/high · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 3 · Project A into B · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/d1555053-3c5b-4cbb-a87f-9013e402c411.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v1).

## Search · with description · sample 1

```
Surface.search: projected composition
|
`-- search: ?Surface.Search                         owns optional session
    |-- state: terminal.search.Thread              owns worker state
    |   |-- search: ?TerminalSearch -> [A]          owns search orchestration
    |   |   |-- windows / flattened results -> [D]  owns copied search data
    |   |   `-- reconciliation / validation -> [C]  rejects stale identities
    |   |-- loop / refresh / mailbox -> [B]         schedules feeds and ticks
    |   |-- notify_state: NotifyState               owns notification diff cache
    |   `-- opts: borrowed endpoints
    |       |-- terminal -> io: terminal            outside this projection
    |       `-- mutex -> surface: renderer_state    outside this projection
    |-- thread: std.Thread                         owns worker handle
    |-- searchCallback_(event) -> [E]               publishes independent results
    `-- deinit(): stop.notify() -> join() -> state.deinit()

Surface owns the worker and joins it before releasing search state.
The terminal and its shared mutex are borrowed, not search-owned.
Source: src/Surface.zig
src/terminal/search/Thread.zig
```

```
[Surface.search: projected compositio]
```

```
[A] TerminalSearch: retained search state
|
|-- viewport: ViewportSearch                        owns visible-page search
|   |-- window: SlidingWindow                      owns copied text and mapping
|   |-- fingerprint.entries: ArrayList(Entry)       owns captured identities
|   |   `-- Entry: node / serial                    borrowed address plus generation
|   `-- active_dirty: ?bool                         enables mutable-area refresh
|
|-- screens: EnumMap(Key, ScreenSearch)             owns per-screen searches
|   |-- screen: *Screen                            borrowed live-screen identity
|   |-- active: ActiveSearch                       owns forward-search window
|   |-- history: ?HistorySearch                    owns reverse-search state
|   |   |-- searcher: PageListSearch                owns history window
|   |   |   |-- list: *PageList                     borrowed screen storage
|   |   |   `-- pin: *Pin                          registered progress location
|   |   `-- start_pin: *Pin                         registered active-history boundary
|   |-- active_results / history_results           owns flattened result arrays
|   |-- selected: ?SelectedMatch
|   |   |-- idx: usize                             newest match is zero
|   |   `-- highlight: Tracked                      registered selection bounds
|   `-- rows / cols / state                        dimensions and progress cache
|
|-- screen_generations: EnumMap(Key, usize)         owns captured screen generations
|-- active_key: ScreenSet.Key                       last fed active screen
`-- viewport_matches: ArrayList(Flattened)          owns cached viewport results
    `-- stale_viewport_matches: bool                recollect after viewport changes

Search owns buffers and caches, not screens or pages. Registered pins live in
PageList storage; valid-screen cleanup untracks them, invalid-screen cleanup does not.
Source: src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/Thread.zig
```

```
[[A] TerminalSearch: retained search ]
```

```
[D] SlidingWindow and Flattened: detached search data
|
|-- SlidingWindow                                  owns searchable copies
|   |-- needle: []const u8                          owns query bytes
|   |-- data: DataBuf                               owns encoded page text
|   |-- meta: MetaBuf                               owns mapping records
|   |   `-- Meta: node / serial / rows / cell_map
|   |       |-- node: *PageList.List.Node            borrowed identity only
|   |       `-- cell_map: ArrayList(Coordinate)      owns byte-to-cell mapping
|   `-- chunk_buf / overlap_buf / direction         result scratch and boundary search
|
|-- Flattened                                      owns cloned chunk metadata
|   |-- chunks: MultiArrayList(Chunk)
|   |   `-- Chunk: node / serial / start / end       identity and row interval
|   `-- top_x / bot_x                               endpoint cell columns
|
`-- append(node) -> appendPage()                    runs during locked loading
    |-- Acquire node.pagePreservingState(alloc)
    |   `-- -> page-storage: Node.pagePreservingState() [outside projection]
    |-- Copy text / coordinates / rows / serial; preserve soft-wrap overlap
    `-- Release preserved page; next() searches retained buffers later

Flattened clones own metadata, never terminal nodes. No pointer into temporary
page memory escapes appendPage(); compressed pages need not become resident.
Source: src/terminal/search/sliding_window.zig
src/terminal/highlight.zig
```

```
[[D] SlidingWindow and Flattened: det]
```

```
[B] Search thread: locked feeds and unlocked ticks
|
|-- changeNeedle(needle)                            enter from worker mailbox
|   |-- Ignore case-insensitively unchanged query
|   |-- Deinit old search under opts.mutex; reset events and diff cache
|   `-- Initialize nonempty query; lock -> feedLocked() -> unlock
|
|-- threadMain_()                                   repeat on search worker
|   |-- notify()                                    read search-owned state unlocked
|   |   |-- Recollect stale viewport matches from copied window
|   |   `-- Diff totals / selection; invoke callback with borrowed results
|   |-- Run loop.once if absent or complete; otherwise call tick() unlocked
|   |   |-- ScreenSearch.tickActive() -> consume copied active matches
|   |   |-- ScreenSearch.tickHistory() -> consume copied history matches
|   |   `-- Return progress | complete | blocked
|   |-- Lock opts.mutex on blocked -> feedLocked() -> unlock
|   `-- Run loop.no_wait; process pending messages before more progress
|
|-- refreshCallback()                              repeat every 24 milliseconds
|   |-- Lock opts.mutex even when search is complete
|   |-- feedLocked(): consume and clear search_viewport_dirty
|   |   `-- <- renderer: updateFrame() dirtiness [outside projection]
|   |-- TerminalSearch.feed(t, active_dirty)
|   |   |-- Reconcile screens and active_key
|   |   |-- Reload dirty active area; update viewport fingerprint and copies
|   |   |   `-- reloadActive() also searches the small active area while locked
|   |   `-- Feed history_feed / complete screens with more copied history
|   `-- Unlock; rearm refresh timer
|
`-- select(direction)                              handle navigation under mutex
    |-- TerminalSearch.select(): feed(t, false) before touching screen pins
    |-- ScreenSearch.select(): reload / prune -> choose valid match
    `-- Scroll if needed; invalidate selection diff to force notification

Complete means caught up with the last feed, not immutable final results.
Ticks and notifications avoid live page reads; feeding and selection require the mutex.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
```

```
[[B] Search thread: locked feeds and ]
```

```
[C] Search validation: reconcile changing storage
|
|-- screenIsValid(screens, key, search) -> bool      check before screen access
|   |-- Compare captured ScreenSet generation, then live pointer
|   |   `-- -> terminal: screens.generations [outside projection]
|   `-- feed(): remove invalid searcher; initialize newly live screen
|       |-- deinitScreenInvalid(): free owned copies only
|       `-- Retain valid per-screen results across primary/alternate switches
|
|-- resetIfDimensionsChanged() -> !bool             check before cached-coordinate use
|   |-- Compare screen.pages.rows / cols with cached dimensions
|   `-- Reinitialize whole ScreenSearch on change; discard old flattened results
|       `-- Called by feed(), reloadActive() and select()
|
|-- pruneHistory() -> void                          retire invalid cached matches
|   |-- Reject serial before page_serial_epoch -> drop remaining old suffix
|   |-- Validate each other chunk via pages.nodeIsValid(node, serial)
|   |   `-- -> page-storage: PageList live node identities [outside projection]
|   `-- Remove invalid result; clear or renumber selected match
|       |-- reloadActive(): validate selected history only on hot path
|       `-- select(): prune all candidates before tracking selection pins
|
`-- ViewportSearch.update(list) -> !bool            detect visible-page changes
    |-- Compare ordered node addresses and serials against fresh fingerprint
    |   `-- Compare cached values only; never dereference old addresses
    |-- Reload on fingerprint change or dirty overlapping active area
    `-- Copy viewport-covering pages plus soft-wrap overlap
        `-- Mark viewport cache stale; collection can include off-viewport matches

Screen generations protect against address reuse; page serials protect stored coordinates.
These identify storage, not every text edit. Active dirtiness triggers repeated search.
Source: src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/viewport.zig
src/terminal/PageList.zig
```

```
[[C] Search validation: reconcile cha]
```

```
[E] Surface.searchCallback_: owned result handoff
|
|-- Receive Event on search worker                  borrowed callback payload
|   |-- viewport_matches: []const Flattened         valid during callback only
|   `-- selected_match: ?{idx, highlight}           borrowed cached result
|
|-- Clone viewport_matches                         detach published memory
|   |-- Create arena; duplicate slice; clone each match's chunks
|   `-- Push search_viewport_matches{arena, matches} with .forever
|       `-- Transfer owned result -> [F]
|
|-- Clone selected_match when present              separate owned arena
|   |-- Push search_selected_match{arena, match}, or null to clear
|   `-- Publish selected index -> surface: surfaceMailbox() [outside projection]
|
|-- Wake renderer_thread after highlight messages
|   `-- Publish total_matches -> surface: surfaceMailbox() [outside projection]
|
`-- Handle quit                                    clear asynchronous consumers
    |-- Push null selection and empty viewport matches; wake renderer
    |-- Reset totals / selected index through Surface mailbox
    `-- Ignore complete event in Surface callback

Queued highlight payloads do not borrow search buffers. Renderer ownership begins
at handoff; search teardown can proceed after its worker stops publishing.
Source: src/Surface.zig
src/terminal/search/Thread.zig
src/renderer/message.zig
```

```
[[E] Surface.searchCallback_: owned r]
```

```
Renderer search highlights: projected composition
|
|-- search_matches: ?Message.SearchMatches          owns viewport result arena
|   `-- arena / matches: []const Flattened
|-- search_selected_match: ?Message.SearchMatch     owns selected result arena
|   `-- arena / match: Flattened
|-- search_matches_dirty: bool                      marks replacement pending
`-- mailbox installation / highlight application -> [F]

Renderer retains the transferred arenas until replacement or renderer deinit.
This is search overlay state, not ownership of the searched terminal.
Source: src/renderer/generic.zig
src/renderer/message.zig
```

```
[Renderer search highlights: projecte]
```

```
[F] Renderer: install and validate asynchronous highlights
|
|-- SearchMatches / SearchMatch                     incoming owned payloads
|   |-- arena: ArenaAllocator                      owns all result allocations
|   `-- Flattened.chunks                            copied identities and ranges
|-- row_data.pin / serial / highlights              snapshot-facing overlay fields
|   `-- -> renderer: terminal_state RenderState [outside projection]
|
|-- renderer.Thread.drainMailbox()                  install received search message
|   |-- Deinit previous arena for corresponding result slot
|   `-- Store new payload or null; set search_matches_dirty = true
|
|-- GenericRenderer.updateFrame()                   reconcile overlays with snapshot
|   |-- Complete terminal_state.endUpdate() outside shared lock
|   |-- Rebuild if search_matches_dirty or terminal_state.dirty
|   |   |-- Clear previous row highlights; dirty affected rows
|   |   |-- Apply selected match first via updateHighlightsFlattened()
|   |   `-- Apply viewport matches second; earlier highlights take priority
|   `-- RenderState.updateHighlightsFlattened()     uses copied snapshot values
|       |-- Require chunk.node == row_pin.node and chunk.serial == row_serial
|       |-- Require row within chunk.start .. chunk.end
|       |-- Skip mismatches without dereferencing terminal nodes
|       `-- Append tagged column range to row arena; mark row dirty
|
`-- GenericRenderer.deinit()                        retire final search results
    `-- Deinit remaining selected and viewport arenas

Async results may lag by a frame or two. Identity checks reject replaced storage,
not in-place content changes; refreshed feeds repair content-related staleness.
Source: src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/render.zig
src/renderer/message.zig
```

```
[[F] Renderer: install and validate a]
```
