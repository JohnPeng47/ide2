# Step 4 canvas · Search over changing state · projection\_def · v3 · Astra/high · sample 1

[E32 · Revisit five topics with a pinned definition](../E32.md) · [Experiment overview](../README.md)

Project five A's with projection\_def (v3) · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/87c31905-659e-4d7a-92a7-cb2e30d95e99.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v3).

## Search over changing state · v3 sample 1

```
Search over changing terminal state
|
|-- search: ?Surface.Search -> [A]              owns worker lifetime
|   |-- state: terminal.search.Thread          owns search machinery
|   `-- thread: std.Thread                     join before releasing state
|
|-- state.search: ?TerminalSearch -> [B]       owns copied search state
|   |-- screens: EnumMap(Key, ScreenSearch)    per live screen progress
|   |-- viewport: ViewportSearch              separate visible match search
|   `-- windows / results / tracked selection
|
|-- Thread.threadMain_() -> [C]                interleave work and events
|   |-- tick() / notify()                     use search-owned memory
|   `-- feedLocked()                          access shared terminal state
|
|-- TerminalSearch.feed() -> [D]              reconcile changing storage
|   |-- screen generations / page serials    reject obsolete identities
|   `-- reloadActive() / select()             refresh mutable results
|
|-- renderer search fields -> [E]             owns received highlights
|   `-- SearchMatches / SearchMatch           arena-backed flattened data
`-- Surface.searchCallback_() -> [F]           publish independent copies
    |-- renderer mailbox                     transfer highlight ownership
    `-- -> surface: handleMessage()           counts and selected index

Search owns buffers and results, not the terminal or its pages.
Shared terminal access uses the borrowed renderer.State mutex.
Source: src/Surface.zig
src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/renderer/generic.zig
```

```
[Search over changing terminal state]
```

```
[A] Surface.Search and worker ownership
|
|-- Surface.Search                            owns session search
|   |-- state: terminal.search.Thread         stable in surface storage
|   `-- thread: std.Thread                    dedicated worker handle
|
|-- Thread                                    owns scheduling resources
|   |-- mailbox: *BlockingQueue(Message, 64)   allocated owned queue
|   |   |-- change_needle: MessageData        owned query payload
|   |   `-- select: ScreenSearch.Select       navigation request
|   |-- loop: xev.Loop                        worker event loop
|   `-- wakeup / stop / refresh               async handles and timer
|
|-- Thread.search: ?TerminalSearch            owns current query state
|   |-- notify_state: NotifyState             last published values
|   |   `-- key / total / selected / complete
|   `-- REFRESH_INTERVAL = 24                 milliseconds between feeds
|
`-- Thread.opts: Options                      borrowed access endpoints
    |-- terminal: *Terminal                   -> io: terminal
    |-- mutex: *Mutex                         -> surface: renderer_state.mutex
    `-- event_cb / event_userdata             Surface callback and pointer
        `-- searchCallback()                  worker thread execution

Surface remains alive until its search worker has joined.
Thread.deinit() is only safe after the worker exits.
Source: src/Surface.zig
src/terminal/search/Thread.zig
```

```
[[A] Surface.Search and worker owners]
```

```
[B] TerminalSearch and copied search state
|
|-- TerminalSearch                            owns query orchestration
|   |-- screens: EnumMap(Key, ScreenSearch)   searchers for live screens
|   |-- screen_generations: EnumMap           captured screen identities
|   |-- active_key: ScreenSet.Key             last fed active screen
|   `-- viewport_matches / stale_viewport_matches
|       `-- ArrayList(Flattened)              owned cached visible results
|
|-- screens[key]: ScreenSearch                owns per-screen search
|   |-- screen: *Screen                       borrowed terminal screen
|   |-- rows / cols                           captured layout dimensions
|   |-- active: ActiveSearch                  owns forward search window
|   |-- history: ?HistorySearch               optional reverse search
|   |   |-- searcher: PageListSearch           owns copied window
|   |   |   `-- list / pin                     borrowed list and tracked pin
|   |   `-- start_pin: *Pin                    registered history frontier
|   |-- active_results / history_results      owned flattened matches
|   |-- selected: ?SelectedMatch              retained match location
|   |   `-- idx / highlight: Tracked           newest-first index and pins
|   `-- state: active | history | history_feed | complete
|
|-- viewport: ViewportSearch                  owns independent viewport scan
|   |-- window: SlidingWindow                 forward search buffers
|   |-- fingerprint.entries                   owned identity list
|   |   `-- node / serial                     captured values, not page data
|   `-- active_dirty: ?bool                    caller supplied dirty tracking
|
`-- SlidingWindow                             owns searchable copies
    |-- needle / data / overlap_buf           query and encoded text
    |-- meta: CircBuf(Meta)                   byte-to-cell mapping
    |   `-- node / serial / rows / cell_map   captured identity and coordinates
    `-- chunk_buf: MultiArrayList(Chunk)      reusable match output storage

Tracked pins belong to the outside page-storage: PageList pools; search unregisters live pins.
Windows own text and mappings, never the referenced page nodes.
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
[C] Search worker execution cycle
|
|-- Surface search action(text)               establish worker state
|   |-- Initialize Search in stable storage   nonempty first query
|   |-- Spawn Thread.threadMain()             start dedicated worker
|   `-- Push change_needle; notify wakeup     transfer query payload
|
|-- Thread.changeNeedle(needle)               replace query when different
|   |-- Return if equal ignoring ascii case  retain existing search
|   |-- Lock; deinit old search; unlock       release live tracked pins
|   |-- Emit empty results; reset notify_state
|   `-- Initialize TerminalSearch; lock and feed
|
|-- Thread.threadMain_()                      repeat until stopped
|   |-- notify()                              diff search-owned state
|   |   |-- Reset total/selection cache       active screen key changed
|   |   `-- Emit totals / viewport / selection / complete
|   |-- Run loop.once if absent or complete  wait for timer or mailbox
|   |-- TerminalSearch.tick()                 unlocked copied-data work
|   |   |-- ScreenSearch.tickActive()         consume active window matches
|   |   `-- ScreenSearch.tickHistory()        consume history; request feed
|   |-- Lock on blocked; feedLocked() -> [D]  reload before further progress
|   `-- Run loop.no_wait                      service messages between ticks
|
|-- refreshCallback()                         keep completed searches current
|   |-- Lock; feedLocked(); unlock            every twenty-four milliseconds
|   `-- Rearm refresh timer                   while refresh remains active
|
`-- Search.deinit()                           stop before releasing state
    |-- Notify stop; loop.stop()              terminate worker loop
    |-- Emit quit callback                   request highlight and ui reset
    |-- Join worker                          finish callbacks first
    `-- Thread.deinit()                       release queue and search state
        `-- Lock around TerminalSearch.deinit(terminal)

Tick and notify do not read live terminal pages.
Feeds can perform locked active-area searching; not all matching runs unlocked.
Source: src/Surface.zig
src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
```

```
[[C] Search worker execution cycle]
```

```
[D] Locked feed and change reconciliation
|
|-- Thread.feedLocked(search)                  enter with shared mutex held
|   |-- Read and clear search_viewport_dirty   consume renderer dirty signal
|   |   `-- <- renderer: updateFrame()         sets flag after dirty snapshot
|   `-- TerminalSearch.feed(terminal, dirty)
|
|-- Reconcile TerminalSearch.screens           validate before using screens
|   |-- Capture terminal.screens.active_key
|   |-- Compare generation(key) and pointer   detect removal or replacement
|   |   `-- deinitScreenInvalid()              free copies, skip dead pins
|   `-- Initialize missing ScreenSearch       capture new screen generation
|
|-- Refresh active area and viewport           copy current terminal data
|   |-- reloadActive() if active_dirty         rescan mutable active area
|   |   |-- resetIfDimensionsChanged()         rebuild before cached access
|   |   |-- Validate selected history chunks   clear stale selected result
|   |   `-- Rebuild active results             adjust history frontier and index
|   |-- ViewportSearch.update()                compare node/serial fingerprint
|   |   `-- Reload changed or dirty pages      include wrapped boundary overlap
|   |-- SlidingWindow.append(node)             copy text and cell mappings
|   |   |-- node.pagePreservingState()         -> page-storage: PreservedPage
|   |   `-- Release preserved page             no page-memory pointer escapes
|   `-- Mark viewport matches stale            collect later from owned window
|
|-- Feed history_feed or complete screens      continue newest-to-oldest scan
|   |-- Reset on changed dimensions            discard pre-reflow coordinates
|   |-- PageListSearch.feed()                  advance tracked pin to older pages
|   |   `-- Resume history if data appears     includes newly prepended pages
|   `-- pruneHistory() on exhaustion           reject obsolete cached matches
|       |-- Reject serial below page_serial_epoch
|       `-- Check node/serial against live list
|           `-- Remove invalid results         clear or shift selected index
|
`-- TerminalSearch.select(t, to, .if_needed)   separate locked navigation path
    |-- feed(t, false)                         reconcile before touching pins
    |-- ScreenSearch.select()                  reset, reload, prune, then choose
    |   `-- Track chosen match endpoints       wrap next or previous selection
    `-- Scroll if no viewport overlap          -> screen: Screen.scroll()
        `-- Reset notification selection cache; publish on next loop

Completion means caught up as of a feed, not permanently finished.
Storage generations are identity checks, not revisions of mutable text.
Source: src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/terminal/search/screen.zig
src/terminal/search/viewport.zig
src/terminal/search/pagelist.zig
src/terminal/search/sliding_window.zig
src/terminal/PageList.zig
```

```
[[D] Locked feed and change reconcili]
```

```
[E] Renderer-owned search highlight data
|
|-- GenericRenderer search fields             owns received message payloads
|   |-- search_matches: ?SearchMatches        viewport-page matches
|   |-- search_selected_match: ?SearchMatch   selected match independently
|   `-- search_matches_dirty: bool            request highlight reconstruction
|
|-- renderer.Message payloads                 ownership crosses mailbox
|   |-- SearchMatches                         viewport result bundle
|   |   |-- arena: ArenaAllocator             owns array and chunk copies
|   |   `-- matches: []const Flattened        immutable received matches
|   `-- SearchMatch                           selected result bundle
|       |-- arena: ArenaAllocator             owns selected chunk copy
|       `-- match: Flattened                  immutable selected highlight
|
|-- Flattened                                 owns coordinates, not pages
|   |-- chunks: MultiArrayList(Chunk)          copied page-spanning segments
|   |   `-- node / serial / start / end       identity and exclusive row bounds
|   `-- top_x / bot_x                         first and last column bounds
|
`-- RenderState.row_data                      existing snapshot comparison data
    |-- pin / serial                          copied row identity
    `-- highlights / dirty                    owned per-row highlight state
        `-- -> renderer: terminal_state       frame snapshot outside search

Flattened node pointers are identity tokens, not ownership or safe dereference rights.
Replacing or destroying renderer search fields frees their old arenas.
Source: src/renderer/message.zig
src/renderer/generic.zig
src/renderer/Thread.zig
src/terminal/highlight.zig
src/terminal/render.zig
```

```
[[E] Renderer-owned search highlight ]
```

```
[F] Publish and apply asynchronous highlights
|
|-- Thread.notify() -> Surface.searchCallback_()
|   |-- Collect stale viewportMatches()        drain copied viewport window
|   |-- Diff active-screen total and selection
|   `-- Borrow event highlights                callback lifetime only
|
|-- Surface.searchCallback_()                  execute on search worker
|   |-- Allocate arena for viewport event      duplicate array and clone chunks
|   |-- Allocate arena for selected event      clone selected match chunks
|   |-- Push renderer message; notify wakeup   transfer owned payloads -> [E]
|   `-- Push total/index to surfaceMailbox()   -> surface: handleMessage()
|       `-- -> services: runtime.performAction()  main-thread ui notification
|
|-- renderer.Thread handles search messages    install received ownership
|   |-- Deinit previous field arena            release superseded results
|   |-- Assign new payload or null             preserve separate selected field
|   `-- Set search_matches_dirty = true        request next-frame rebuild
|
|-- GenericRenderer.updateFrame()              apply against frame snapshot
|   |-- Rebuild if search or terminal dirty    clear old row highlights
|   |-- Apply selected match first             selected styling takes priority
|   |-- Apply viewport matches second
|   `-- RenderState.updateHighlightsFlattened()
|       |-- Compare node identity and serial   copied values only
|       |-- Check row within chunk bounds      ignore nonmatching snapshot rows
|       `-- Append tagged ranges; mark dirty   outside terminal critical section
|
`-- Surface.searchCallback_(quit)              clear published search state
    |-- Send selected null and empty matches   wake renderer to remove highlights
    |-- Send total null and selected null      clear main-thread search status
    `-- Ignore complete event                  no surface completion action

Callback data is cloned before it outlives the search callback.
Highlight application never dereferences captured page pointers.
Delivery is asynchronous: valid storage identity does not prevent brief text lag.
Source: src/Surface.zig
src/terminal/search/Thread.zig
src/terminal/search/terminal.zig
src/renderer/Thread.zig
src/renderer/generic.zig
src/terminal/render.zig
```

```
[[F] Publish and apply asynchronous h]
```
