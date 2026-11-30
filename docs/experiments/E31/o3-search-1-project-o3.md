# Ghostty · step 4 canvas · Search over changing state · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 4 · Project all six candidates · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/9ee4ef5a-875e-4e0d-bedc-d7a30afe2343.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## Search over changing state · sample 1

```
Search over changing terminal state
|
|-- search: ?Surface.Search                         owns worker lifetime
|   |-- state / thread -> [A]                       execution and control
|   |-- state.search: ?TerminalSearch -> [B]         owns search model
|   |   |-- screens[key]: ScreenSearch              per-screen progress
|   |   `-- viewport: ViewportSearch                independent visible matches
|   `-- feedLocked() / tick() -> [C]                refresh and reconciliation
|
|-- searchCallback_(event) -> [E]                   publishes copied results
|   |-- viewport_matches / selected_match          renderer-bound highlights
|   `-- total_matches / selected.idx               main-thread notifications
|
`-- renderer search data -> [D]                    owns delivered arenas
    |-- search_matches / search_selected_match     independent result slots
    `-- search_matches_dirty                       rebuild highlight overlays

Search owns buffers, not terminal screens or pages. Renderer delivery transfers copies, not the searcher's result arrays.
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
|-- Surface.Search                                 owned optional component
|   |-- state: terminal.search.Thread              owns worker resources
|   `-- thread: std.Thread                         joinable worker handle
|
|-- state: Thread                                  search-thread mutable state
|   |-- mailbox: *Mailbox                          owns bounded queue
|   |   `-- Message: change_needle | select         query and navigation
|   |-- loop / wakeup / stop / refresh             owns event-loop resources
|   |   `-- REFRESH_INTERVAL = 24                   milliseconds between refreshes
|   |-- search: ?TerminalSearch                    owns current query
|   `-- notify_state: NotifyState                  owns notification cache
|       |-- key / total / complete                 last reported progress
|       `-- selected: ?{idx, highlight}             untracked endpoint comparison
|
|-- opts: Options                                  borrowed external endpoints
|   |-- terminal: *Terminal                        -> io: terminal
|   |-- mutex: *Mutex                              -> surface: renderer_state.mutex
|   `-- event_cb / event_userdata                  searchCallback / borrowed Surface
|
`-- Search lifecycle                               main-thread control
    |-- .search(text) -> init() -> spawn()          stable state address
    |   `-- mailbox.push(change_needle) -> wakeup   begins query processing
    |-- threadMain() -> [C]                        interleaves search and events
    `-- deinit() -> stop.notify() -> join()         waits before resource release
        |-- Thread.deinit()                        frees loop and mailbox
        `-- lock(mutex) -> search.deinit(terminal)  releases valid tracked pins

Surface outlives the callback and joins search before renderer and IO shutdown. Shared terminal access uses the borrowed mutex, not a search-owned lock.
Source: src/Surface.zig
src/terminal/search/Thread.zig
```

```
[[A] Surface.Search and search.Thread]
```

```
[B] TerminalSearch and copied search state
|
|-- TerminalSearch                                 owns query-wide state
|   |-- screens: EnumMap(Key, ScreenSearch)         retains initialized screens
|   |-- screen_generations: EnumMap(Key, usize)     captured screen lifetimes
|   |-- active_key: ScreenSet.Key                   last fed screen selector
|   |-- viewport: ViewportSearch                   owns visible-page search
|   `-- viewport_matches / stale_viewport_matches  owns cached flattened results
|
|-- screens[key]: ScreenSearch                     owns per-screen search state
|   |-- screen: *Screen                            borrowed terminal screen
|   |-- rows / cols                                captured layout dimensions
|   |-- active: ActiveSearch                       owns forward search window
|   |-- history: ?HistorySearch                    owns reverse search state
|   |   |-- searcher: PageListSearch                borrowed list; owned window
|   |   `-- start_pin / searcher.pin: *Pin          registered in borrowed PageList
|   |-- active_results / history_results           owns cloned result arrays
|   |-- selected: ?{idx, highlight: Tracked}        retained selection registration
|   |   `-- idx = 0                                most recent match
|   `-- state: active | history | history_feed | complete
|
|-- viewport: ViewportSearch                       owns separate visible search
|   |-- window: SlidingWindow                      owns copied search data
|   |-- fingerprint.entries[]: {node, serial}      captured page identities
|   `-- active_dirty: ?bool                        mutable-area refresh hint
|
`-- SlidingWindow                                  owns searchable copies
    |-- needle / data / overlap_buf                 query and encoded text
    |-- meta[]: {node, serial, rows, cell_map}       captured coordinate mapping
    |   `-- node: *PageList.List.Node               identity only; no ownership
    |-- chunk_buf: MultiArrayList(Chunk)            reusable match output
    `-- next() -> Flattened -> [D]                  cloned before retention

Searchers borrow screens and register pins in their PageLists; they do not own either storage. append() copies text and coordinates while locked, including from temporary decoded pages; page-memory pointers do not escape. Inactive screens retain independent search progress.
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
[C] Refresh search while terminal state changes
|
|-- changeNeedle(needle)                            start or replace query
|   |-- Deinit previous search under mutex         release valid registrations
|   `-- Init TerminalSearch -> lock -> feedLocked  capture initial terminal state
|
|-- feedLocked(s)                                  shared mutex held
|   |-- Read and clear search_viewport_dirty       consume renderer refresh hint
|   |   `-- <- renderer: updateFrame()             sets hint on dirty snapshot
|   `-- TerminalSearch.feed(t, active_dirty)       reconcile before live access
|       |-- Update active_key                      follow current screen
|       |-- Check screenIsValid(key, search)       generation plus pointer identity
|       |   |-- Reject removed/replaced screens    deinitScreenInvalid()
|       |   |   `-- Free owned memory only         never untrack dead pins
|       |   `-- Init missing ScreenSearch          capture current generation
|       |-- Reload active screen if dirty         reloadActive()
|       |   |-- Reset on rows/cols change          discard pre-reflow caches
|       |   |-- Validate selected history          live node-plus-serial checks
|       |   `-- Re-search active; repair selection includes work under lock
|       |-- ViewportSearch.update(pages)           compare captured fingerprint
|       |   |-- Compare node plus serial          never dereference old pointers
|       |   |-- Reload changed or dirty overlap   copy pages and wrapped overlap
|       |   `-- Mark viewport cache stale          collect once after change
|       `-- ScreenSearch.feed() when needsFeed     history_feed or complete
|           |-- Reset on dimension change         layout invalidates results
|           |-- PageListSearch.feed()              copy older pages via tracked pin
|           `-- Prune history when exhausted      reject stale result chunks
|               |-- Check nodeIsValid(node, serial) remove individual stale matches
|               `-- Check page_serial_epoch        discard pre-reset suffix
|
|-- threadMain_()                                  repeat without holding mutex
|   |-- notify() -> [E]                            read search-owned results
|   |-- Wait if isComplete()                       event loop runs once
|   `-- TerminalSearch.tick() otherwise            advance copied-data searches
|       |-- .progress -> continue                  active then reverse history
|       |-- .blocked -> lock -> feedLocked()       load more terminal data
|       `-- Run loop(.no_wait)                     service messages between ticks
|
`-- refreshCallback() / select()                   revisit changing terminal
    |-- refreshCallback() -> lock -> feedLocked()  repeat even after completion
    |   `-- Resume newly discovered history        includes prepended pages
    `-- select() -> lock -> TerminalSearch.select  reconcile before touching pins
        |-- feed(t, false) -> ScreenSearch.select  reload and prune candidates
        `-- Track match; scroll if needed          reset selected notification cache

Only feeds learn terminal changes; complete means caught up with the last feed. Unlocked ticks search copied text, but active-area reloads also search under the lock. Generation checks protect storage identity, not immediate content freshness.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/viewport.zig
src/terminal/search/pagelist.zig
src/renderer/generic.zig
```

```
[[C] Refresh search while terminal st]
```

```
[D] Highlight payloads and renderer-owned slots
|
|-- Flattened                                      owns chunk metadata
|   |-- chunks: MultiArrayList(Chunk)              copied page-relative spans
|   |   |-- node: *PageList.List.Node               borrowed identity token
|   |   |-- serial: u64                            captured storage generation
|   |   `-- start / end                            half-open page row range
|   `-- top_x / bot_x                              inclusive endpoint columns
|
|-- renderer.Message                               ownership-transfer payloads
|   |-- search_viewport_matches: SearchMatches     all visible-page matches
|   |   |-- arena: ArenaAllocator                  owns array and cloned chunks
|   |   `-- matches: []const Flattened              independent search-result copy
|   `-- search_selected_match: ?SearchMatch        selected match or clear
|       |-- arena: ArenaAllocator                  owns cloned match chunks
|       `-- match: Flattened                       independent selected-result copy
|
`-- GenericRenderer                                owns installed payloads
    |-- search_matches: ?SearchMatches             latest viewport delivery
    |-- search_selected_match: ?SearchMatch        latest selection delivery
    |-- search_matches_dirty: bool                 overlay invalidation flag
    `-- terminal_state: RenderState                -> renderer: owned frame snapshot
        `-- row pin / copied serial                comparison target for highlights

A payload owns its arrays and chunks, never terminal nodes or pages. Flattened spans can be inspected without dereferencing their node tokens. Replacing a renderer slot frees its old arena; renderer teardown frees retained arenas.
Source: src/terminal/highlight.zig
src/renderer/message.zig
src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[D] Highlight payloads and renderer-]
```

```
[E] Publish search results and apply highlights
|
|-- Thread.notify(s, cb)                            search thread; unlocked
|   |-- Reset per-screen diff on active_key change force total and selection checks
|   |-- Emit changed total_matches                 active-screen count so far
|   |-- Collect stale viewportMatches()            search copied viewport window
|   |   `-- Cache cloned Flattened results         may extend beyond visible rows
|   `-- Emit changed selected_match                index plus endpoint comparison
|
|-- Surface.searchCallback_(event)                  still on search thread
|   |-- Clone viewport array and every chunk       new arena-owned payload
|   |-- Clone selected highlight or send null      independent selected payload
|   |-- Push renderer mailbox -> wakeup.notify()   transfer payloads -> [D]
|   `-- Push total / selected.idx                  no highlight ownership transfer
|       `-- -> surface: surfaceMailbox()           main-thread handleMessage()
|           `-- -> services: runtime performAction search count and selected index
|
|-- renderer.Thread handles search messages        renderer-thread installation
|   |-- Deinit previous slot arena                 release replaced result memory
|   `-- Assign incoming payload; set dirty         search_matches_dirty = true
|
|-- Rebuild overlays when results or frame dirty   renderer updateFrame()
|   |-- Clear prior row highlights                 mark affected rows dirty
|   |-- Apply selected match before other matches selected highlight takes priority
|   `-- -> renderer: terminal_state.updateHighlightsFlattened()
|       |-- Compare node token and copied serial   reject mismatched storage identity
|       |-- Require row within chunk range         intersect current snapshot rows
|       `-- Append highlight ranges; dirty rows    no live node dereference
|
`-- Search shutdown -> .quit                       clear downstream search state
    |-- Push null selected and empty viewport      wake renderer for clearing
    |-- Push null total and selected index         reset main-thread search display
    `-- Ignore .complete in Surface callback       completion is not shutdown

Callback highlight memory is borrowed only for the callback; publication deep-copies it. Renderer matching uses snapshot identities outside the terminal lock. Async results can lag a frame or two; matching generations do not certify unchanged text.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/Surface.zig
src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[E] Publish search results and apply]
```
