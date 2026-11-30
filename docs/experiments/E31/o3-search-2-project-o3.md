# Ghostty · step 4 canvas · Search over changing state · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 4 · Project all six candidates · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/43429f2f-d8c9-47ec-98d9-99dc723e2ce8.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## Search over changing state · sample 2

```
Search over changing terminal state
|
|-- search: ?Surface.Search, owns              optional session worker
|   |-- state / thread -> [A]                 worker and control boundary
|   |-- state.search: ?TerminalSearch, owns
|   |   |-- screens / viewport -> [B]         independent search snapshots
|   |   `-- feed(t) / tick() -> [C]           reconcile then advance
|   `-- searchCallback_(event) -> [E]         publish independent results
|
`-- renderer search data, owns                asynchronous highlight consumer
    |-- search_matches / selected -> [D]     arena backed result storage
    `-- updateHighlightsFlattened()           validate against frame identity
        `-- -> renderer: terminal_state      outside frame snapshot owner

Search owns copied text and results, not terminal screens or pages. Refresh and delivery are asynchronous, not an atomic view of live text.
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
|-- Search.state: terminal.search.Thread, owns
|   |-- mailbox: *Mailbox, owns                 queued search commands
|   |   |-- change_needle: WriteReq             copied query payload
|   |   `-- select: next | prev                 navigation request
|   |-- loop / wakeup / stop, owns              serialized worker control
|   `-- refresh: xev.Timer, owns                periodic terminal reconciliation
|       `-- REFRESH_INTERVAL = 24 ms            continues after completion
|
|-- Search.thread: std.Thread, owns             worker lifetime handle
|   |-- init + spawn(threadMain)                stable state address
|   `-- deinit(): stop.notify() -> join()
|       `-- state.deinit()                      release after worker exits
|
|-- Thread.search: ?TerminalSearch, owns        current query engine
|   |-- changeNeedle(): replace under lock      release old tracked registrations
|   `-- notify_state: NotifyState, owns         event suppression cache
|       |-- key / total / selected             active screen observations
|       `-- complete                           completion already reported
|
`-- opts: Options                              borrowed terminal access boundary
    |-- terminal: *Terminal, borrowed
    |   `-- -> io: terminal                    authoritative emulator outside scope
    |-- mutex: *Mutex, shared
    |   `-- -> surface: renderer_state.mutex    protects terminal access
    `-- event_cb / event_userdata, borrowed
        `-- Surface.searchCallback_()           runs on search thread

Surface outlives its search worker. Search state is worker-managed until join; teardown then releases it under the terminal lock where necessary. Callbacks must not access mutable Surface state directly.
Source: src/Surface.zig
src/terminal/search/Thread.zig
```

```
[[A] Surface.Search and search.Thread]
```

```
[B] TerminalSearch and copied search storage
|
|-- screens: EnumMap(Key, ScreenSearch), owns
|   |-- screen: *Screen, borrowed                 live identity only
|   |   `-- -> terminal: screens                  external screen lifetime
|   |-- active: ActiveSearch, owns                mutable area search window
|   |-- history: ?HistorySearch, owns             incremental reverse history search
|   |   |-- searcher: PageListSearch, owns
|   |   `-- start_pin / searcher.pin              tracked progress registrations
|   |       `-- -> screen: pages                  page list owns pin storage
|   |-- active_results / history_results, owns    flattened match arrays
|   |-- selected: ?SelectedMatch                 moving selection anchor
|   |   |-- idx                                  zero means newest match
|   |   `-- highlight: Tracked                    registered endpoint pins
|   `-- rows / cols / state                      resize baseline and progress
|       `-- active | history | history_feed | complete
|
|-- screen_generations: EnumMap(Key, usize)       captured screen identities
|   `-- active_key: ScreenSet.Key                 last fed active screen
|
|-- viewport: ViewportSearch, owns                separate visible region search
|   |-- fingerprint.entries: node / serial        page identity sequence
|   |-- active_dirty: ?bool                       mutable overlap needs refresh
|   `-- window: SlidingWindow, owns               viewport pages plus wrap overlap
|       `-- viewport_matches / stale flag         owned cache collected on demand
|
`-- SlidingWindow, owns                          shared lower level design
    |-- needle / data                            query and copied text bytes
    |-- meta: node / serial / rows / cell_map     copied byte to cell mapping
    |-- chunk_buf                                reusable match coordinates
    `-- append(node): pagePreservingState()
        `-- appendPage() -> owned buffers        no page memory escapes

Search owns buffers and flattened chunk arrays, not the referenced page nodes. Tracked pin registrations use external PageList storage. TerminalSearch owns the viewport result cache alongside its viewport searcher.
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
[C] Refresh, reconcile and advance search
|
|-- Thread.changeNeedle() -> initial feed          establish first snapshot
|   `-- Lock(opts.mutex) -> feedLocked(s)
|       |-- Read + clear search_viewport_dirty
|       |   `-- <- renderer: updateFrame()         sets flag for dirty snapshot
|       `-- TerminalSearch.feed(t, active_dirty)
|
|-- TerminalSearch.feed()                          caller holds terminal lock
|   |-- Capture(t.screens.active_key)
|   |-- Reconcile(screens) -> [B]                  retained per screen searchers
|   |   |-- Check(ScreenSet generation + pointer)
|   |   |-- deinitScreenInvalid() on mismatch      free only independent memory
|   |   |   `-- Skip(dead pin untracking)          screen already freed pins
|   |   `-- Initialize(missing live screens)       retain valid inactive searches
|   |-- reloadActive() if active_dirty
|   |   |-- resetIfDimensionsChanged()             discard pre reflow results
|   |   |-- Validate(selected history identity)    before inspecting coordinates
|   |   `-- Copy + rescan(active area)             reconcile history and selection
|   |-- viewport.update(active.pages)
|   |   |-- Compare(node + serial fingerprint)     detect page replacement or movement
|   |   |-- Recheck(dirty active overlap)          detect mutable text changes
|   |   `-- Copy(pages + wrapped overlap)          mark viewport cache stale
|   `-- ScreenSearch.feed() when needsFeed()
|       |-- Check(dimensions) -> reset if changed
|       |-- Load(history window)                  copy enough bytes for progress
|       |-- Resume(complete -> history)            discover newly prepended pages
|       `-- pruneHistory() when history exhausted
|           |-- Drop(pre reset epoch suffix)       whole list reset invalidation
|           `-- Validate(node + serial)            remove individual stale results
|
|-- Unlock(opts.mutex) -> Thread loop              resume concurrent terminal io
|   |-- notify()                                  inspect search owned state only
|   |-- TerminalSearch.tick()                      advance copied search windows
|   |   |-- ScreenSearch.tickActive/tickHistory()  collect owned flattened matches
|   |   `-- Return(progress | blocked | complete)
|   |-- Lock + feedLocked() if blocked             replenish from live terminal
|   `-- Run(loop.no_wait | loop.once)              poll work or wait when complete
|
`-- refreshCallback() every 24 ms                  revisit even completed searches
    `-- Lock -> feedLocked() -> unlock            changes enter through feeds

Complete means caught up at the last feed, not permanently finished. Active reload can search while locked; incremental ticks use copied data without terminal access. Page validation uses live-list identity checks, never dereferences an old result pointer.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/viewport.zig
src/terminal/PageList.zig
```

```
[[C] Refresh, reconcile and advance s]
```

```
[D] Renderer search result ownership
|
|-- search_matches: ?Message.SearchMatches, owns
|   |-- arena: ArenaAllocator                     payload lifetime container
|   `-- matches: []const Flattened                viewport page matches
|       `-- Includes(page overlap)                not necessarily visible cells only
|
|-- search_selected_match: ?Message.SearchMatch, owns
|   |-- arena: ArenaAllocator                     independent selected payload
|   `-- match: Flattened                          selected result coordinates
|
|-- Flattened                                    copied highlight description
|   |-- chunks: MultiArrayList(Chunk), owns        deep copied into payload arena
|   |   |-- node: *PageList.Node, borrowed         identity token not owned storage
|   |   |-- serial: u64                           captured page generation
|   |   `-- start / end                           half open page row interval
|   `-- top_x / bot_x                             boundary cell columns
|
`-- search_matches_dirty: bool                    pending highlight rebuild
    |-- terminal_state.row_data                   comparison data from frame
    |   `-- -> renderer: terminal_state           outside owned frame snapshot
    `-- row pin / serial / highlights            copied identity and styled ranges

Each installed payload owns its arena and chunk arrays, never terminal pages. Replacement and renderer deinit release old arenas. Copied generations allow matching without dereferencing potentially dead nodes.
Source: src/renderer/message.zig
src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/highlight.zig
src/terminal/render.zig
```

```
[[D] Renderer search result ownership]
```

```
[E] Select, publish and apply owned highlights
|
|-- Thread.select(next | prev)                      reconcile before navigation
|   |-- Lock -> TerminalSearch.select(t)
|   |   |-- feed(t, false)                         validate screen lifetime first
|   |   |-- ScreenSearch.select()                  reset dimensions and reload active
|   |   |   `-- pruneHistory() -> track candidate  validate before creating pins
|   |   `-- Scroll(viewport) if needed             make selected match visible
|   `-- Clear(notify_state.selected) -> unlock     force selection notification
|
|-- Thread.notify()                                no terminal lock needed
|   |-- Reset(total / selected cache) on key change
|   |-- viewportMatches() when stale               collect from copied viewport data
|   |-- Diff(total / selected / complete)          active screen values and completion
|   `-- Call(Surface.searchCallback_)              borrowed callback result lifetime
|
|-- Surface.searchCallback_(event)                  search thread publisher
|   |-- Clone(viewport matches + every chunks list)
|   |   `-- Push(search_viewport_matches)          transfer arena backed payload
|   |-- Clone(selected highlight) or send null
|   |   `-- Push(search_selected_match)            transfer separate arena payload
|   |-- Push(total / selected index)
|   |   `-- -> surface: surfaceMailbox()           outside main thread ui dispatch
|   `-- Notify(renderer_thread.wakeup)             schedule highlight consumption
|
|-- renderer.Thread.drainMailbox()                 install result payloads -> [D]
|   |-- Deinit(previous payload arena)
|   `-- Assign(new payload) -> set dirty           renderer retains ownership
|
|-- GenericRenderer.updateFrame()                  apply after snapshot update
|   |-- Clear(prior row highlights) if dirty       search or terminal snapshot changed
|   |-- updateHighlightsFlattened(selected)        selected styling takes priority
|   |-- updateHighlightsFlattened(viewport matches)
|   |   |-- Compare(node identity + copied serial)
|   |   |-- Check(row within chunk interval)       ignore stale or unrelated rows
|   |   `-- Append(tag + cell range) -> mark dirty
|   `-- -> renderer: updateFrame()                 remaining frame construction outside scope
|
`-- Search.deinit() -> stop -> worker quit          clear published search state
    |-- Send(null selected + empty viewport)       reset renderer payloads
    |-- Send(null total + null selected index)     reset surface ui values
    `-- Join -> Thread.deinit()                    release worker and registrations

Callback results are cloned before their borrowed lifetime ends. Renderer validation reads copied frame identities, not live page nodes. Delivery can lag a frame or two; generation checks do not guarantee freshness after in-place text edits.
Source: src/Surface.zig
src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[E] Select, publish and apply owned ]
```
