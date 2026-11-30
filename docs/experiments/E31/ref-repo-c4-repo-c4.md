# Ghostty · step 3 canvas · Expand canvas to step 4 · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Expand canvas to step 4 · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/fc9733b8-04b3-4856-b3aa-e7c711b89677.json) · Cell `5d0321a1-9d4d-4ca7-95ea-1d13cf6fab34:1:alternative`

Pinned prompt **Ghostty recursive expansion** (v1).

## Ghostty · recursive step 4

```
Surface: one terminal session (src/Surface.zig)
|
|-- Session flags: id, focused, visible, readonly, child_exited, command_timer
|-- app, rt_app, rt_surface: borrowed application/runtime references
|-- init() -> constructs owned state; starts renderer and IO workers
|-- deinit() -> joins search, renderer, IO; then frees resources and grid ref
|-- close() -> rt_surface.close(needsConfirmQuit()); host completes destruction
|-- surfaceMailbox(): address adapter, not a separate owned queue
|   `-- -> App.mailbox -> main-thread handleMessage() -> runtime UI actions
|-- config: copied DerivedConfig; config_conditional_state
|   `-- updateConfig() -> replaces settings; messages IO and renderer
|-- font_grid_key, font_size, font_metrics, font_size_adjusted
|   `-- setFontSize() -> SharedGridSet.ref(); sends grid replacement to renderer
|-- size: renderer.Size (screen pixels, cells, padding)
|   `-- scale/size callbacks -> resize() -> IO and renderer resize messages
|-- keyboard: Keyboard; pressed_key; last_binding_trigger
|   |-- Key sequences, queued input, active key-table stack
|   `-- keyCallback() -> bindings/actions, otherwise encodeKey()
|       `-- -> input.key_encode using io.terminal modes -> queueIo()
|-- mouse: Mouse (buttons, modifiers, links, SelectionGesture)
|   `-- Callbacks -> terminal selection/viewport; mouse encoding; runtime URLs
|-- Text, IME and clipboard callbacks
|   `-- -> renderer_state.preedit; runtime clipboard; mode-aware paste encoding
|-- queueIo(): ownership-transferring outgoing message gate
|   `-- -> io.queueMessage(); readonly drops writes, not selection/scroll/copy
|-- io: owned termio.Termio [expanded in IO diagram]
|-- io_thread: owned termio.Thread; io_thr: worker handle
|   |-- Event loop, stop signal, resize coalescing, selection-scroll timers
|   `-- -> drains io.mailbox; backend writes; synchronized-output timeout
|-- renderer_state: owned renderer.State shared-access bridge
|   |-- Surface-allocated mutex, demand/handoff counters, preedit, mouse state
|   |-- terminal pointer -> io.terminal; inspector pointer -> owned inspector
|   `-- lockDemand()/unlockDemand() arbitrate snapshots with busy IO parsing
|-- renderer: owned GenericRenderer(GraphicsAPI) [expanded in renderer diagram]
|-- renderer_thread: owned renderer.Thread; renderer_thr: worker handle
|   |-- Mailbox, event loop, wakeup/draw signals, blink/animation timers
|   |-- Wakeup -> renderer.updateFrame()/drawFrame(); visibility gates work
|   `-- Compression scheduler -> io.terminal incremental scrollback compression
|-- draw() -> renderer.drawFrame(true), for host-driven synchronous drawing
|-- search: optional owned Surface.Search
|   |-- state: terminal.search.Thread
|   |   |-- Mailbox, refresh timer, TerminalSearch/ScreenSearch, match tracking
|   |   `-- -> io.terminal under shared lock; copies data for searching
|   |-- thread: worker handle; Search.deinit() stops and joins it
|   `-- searchCallback_()
|       |-- -> renderer mailbox: viewport and selected-match highlights
|       `-- -> Surface mailbox: match count and selected index
`-- inspector: optional owned Inspector (src/inspector/Inspector.zig)
    |-- GUI state, mouse inspection, key history and VT recording
    |-- activate/deactivate -> shared pointer; notifies IO and renderer
    `-- recordKeyEvent() <- input events/bytes; recordPtyRead() <- Termio
```

```
[Surface: one terminal session (src/S]
```

```
io: owned termio.Termio (src/termio/Termio.zig)
|
|-- backend: Backend.exec -> Exec [expanded beside this diagram]
|   |-- initTerminal() -> sibling terminal: initial pwd and geometry
|   `-- threadEnter(td) -> starts child; fills worker-local td.backend.exec
|-- terminal_stream: terminal.Stream(StreamHandler)
|   |-- parser: Parser; retains escape-sequence parsing state
|   `-- handler: StreamHandler (src/termio/stream_handler.zig)
|       |-- apc / dcs: stateful protocol handlers
|       |-- kitty_clipboard_grants / kitty_clipboard_write
|       |-- tmux_viewer: optional, when tmux control mode is compiled in
|       |-- terminal: borrowed pointer to sibling terminal
|       |   `-- Parser callbacks -> mutate emulator under shared mutex
|       |-- termio_mailbox: borrowed pointer -> queue protocol replies
|       `-- Surface messages and renderer wakeups -> external consumers
|-- terminal: terminal.Terminal [screen storage expanded below]
|   `-- Authoritative emulator, not renderer-owned frame data
|-- mailbox: owned termio.Mailbox
|   `-- queueMessage() -> Surface.io_thread drains messages; backend writes
|-- config: DerivedConfig; size: cached renderer.Size
|-- thread_enter_state: optional arena + initial input
|   `-- threadEnter() attempts startup input, then destroys temporary state
|-- processOutput(bytes): lock borrowed renderer_state.mutex
|   |-- Normal path -> terminal_stream.nextSlice(bytes)
|   |-- Inspector active -> recordPtyRead() + byte-wise parsing
|   `-- Replies queued during parsing -> mailbox.notify()
|-- resize(): under the same shared mutex
|   |-- backend.resize() + terminal.resize(): coordinate PTY and grid
|   `-- -> renderer resize message and wakeup
|-- Borrowed endpoints: renderer_state, renderer mailbox/wakeup, Surface address
`-- deinit(): releases backend, terminal, config, mailbox and stream state
    `-- Worker shutdown precedes this; ThreadData is worker-local, not a field
```

```
[io: owned termio.Termio (src/termio/]
```

```
renderer: GenericRenderer(GraphicsAPI) (src/renderer/generic.zig)
|
|-- terminal_state: owned terminal.RenderState snapshot
|-- font_shaper: owned font.Shaper
|-- Per-surface GPU frames, shaders, cells and images
|-- Search match/highlight data received through renderer mailbox
|-- font_grid: borrowed SharedGrid pointer; device: App-scoped dependency
|-- updateFrame(shared renderer.State)
|   |-- lockDemand() -> snapshot io.terminal -> unlockDemand()
|   `-- Snapshot + font grid + selection/search -> renderable cells/images
|-- drawFrame() -> selected Metal or OpenGL graphics implementation
|-- setFontGrid() <- renderer.Thread handles replacement message
|   `-- Thread installs new grid, then SharedGridSet.deref(old_key)
`-- Lifecycle -> releases per-surface resources, not the App-owned device
```

```
[renderer: GenericRenderer(GraphicsAP]
```

```
Outside Surface: application and host services
|
|-- App (src/App.zig): borrowed by Surface
|   |-- surfaces: registry of runtime surfaces, not Surface-owned layout
|   |-- mailbox: application queue for surface-addressed messages
|   |   `-- Dispatch checks active surface -> Surface.handleMessage()
|   |-- font_grid_set: owned font.SharedGridSet
|   |   `-- Ref-counted SharedGrid entries (src/font/SharedGrid.zig)
|   |       |-- Owned resolver/fallback collection and font metrics
|   |       `-- Codepoint/glyph caches and grayscale/color atlases
|   `-- device: owned, lazily initialized renderer.Device
`-- apprt.runtime / host (src/apprt.zig)
    |-- Native UI and window/tab/split lifecycle outside the core Surface
    |-- Input/geometry callbacks -> Surface
    |-- performAction() <- titles, notifications, scrollbar and UI changes
    |-- Clipboard requests/completion and URL-opening services
    `-- rt_surface.close(confirm) -> host-driven Surface destruction
```

```
[Outside Surface: application and hos]
```

```
Exec backend (src/termio/Exec.zig)
|
|-- subprocess: owned Subprocess
|   |-- arena, cwd, env, args: command and shell-integration setup
|   |-- grid_size / screen_size: cached PTY geometry
|   |-- pty: ?Pty; process: ?Process
|   |   `-- Process: fork_exec Command or FlatpakHostCommand
|   `-- start() / stop(): child and PTY lifetime
|-- initTerminal(t): borrows Termio's terminal
|   `-- -> setPwd(cwd); initialize backend geometry from t.cols / t.rows
|-- threadEnter(io, td): starts subprocess and initializes caller's td
|   `-- -> td.backend.exec: Exec.ThreadData (owned in IO worker scope)
|       |-- process / process_wait_c: exit watcher
|       |   `-- Child exit -> Surface mailbox
|       |-- write_stream / write_queue / write_pool
|       |   `-- Write: stable request + 64-byte buffer until completion
|       |-- termios_timer / termios_mode: POSIX password-mode polling
|       `-- read_thread + quit pipe + read fd
|           |-- POSIX: ReadThread.threadMainPosix() owns Pipeline
|           |   |-- bufs: 4 x 64 KiB; head / tail / count / lens
|           |   |-- mutex + batch_ready / slot_free: bounded backpressure
|           |   |-- Gather worker borrows Pipeline -> fills PTY batches
|           |   `-- Parse stage -> io.processOutput(batch)
|           |       `-- Between batches -> renderer_state.yieldToDemand()
|           `-- Windows: separate blocking-read path, not this pipeline
`-- threadExit(td): stop subprocess, signal reader, join read_thread
    `-- Later ThreadData.deinit() frees write pool, watcher, stream and timer
```

```
[Exec backend (src/termio/Exec.zig)]
```

```
terminal: owned by Termio (src/terminal/Terminal.zig)
|
|-- screens: ScreenSet (src/terminal/ScreenSet.zig)
|   |-- all: EnumMap(Key, *Screen); owns initialized screens
|   |   |-- primary eager; alternate created by getInit() when needed
|   |   `-- Screen [expanded in screen diagram]
|   |       `-- pages: PageList [expanded in page-storage diagram]
|   |-- active_key / active: selector and borrowed alias into all
|   |-- generations: invalidate handles to removed/replaced storage
|   `-- deinit() -> Screen.deinit(), then destroy each allocated Screen
|-- modes / flags / colors / tabstops / scrolling_region
|-- rows / cols / width_px / height_px; title / pwd
|-- cursor: Terminal.Cursor; distinct from Screen.cursor
|   `-- is_default / default_style / default_blink; not page coordinates
|-- glyph_glossary; kitty_dnd: optional owned protocol state
|-- Editing, screen switching, scrolling and resize operations
|   `-- <- StreamHandler callbacks; Termio.resize(); Surface input actions
|-- Snapshot/search access: caller holds renderer.State.mutex
|   `-- -> RenderState snapshot and copied search data, not ownership
`-- compress(.incremental): delegates to screens.get(.primary).pages
    |-- Cold primary scrollback only; not alternate-screen storage
    `-- <- Surface.renderer_thread scheduler; no ownership transfer
```

```
[terminal: owned by Termio (src/termi]
```

```
Screen: owned by ScreenSet.all (src/terminal/Screen.zig)
|
|-- pages: PageList; owns this screen's rows and history
|   `-- Storage, tracked pins and compression -> page-storage diagram
|-- cursor: Cursor
|   |-- x / y / cursor_style / pending_wrap / protected
|   |-- style / style_id; hyperlink_id / hyperlink_implicit_id
|   |   `-- style_id / hyperlink_id index page tables; implicit ID seeds OSC8 links
|   |-- hyperlink: optional heap-owned Hyperlink
|   |   `-- Retained so a link can be recreated after changing pages
|   |-- semantic_content / semantic_content_clear_eol
|   `-- page_pin / page_row / page_cell: references into pages
|       `-- PageList tracks the pin; row/cell pointers require residency
|-- saved_cursor: ?SavedCursor; saved values, not a second page cursor
|   `-- x / y / style / protected / pending_wrap / origin / charset
|-- selection: ?Selection; tracked bounds in this screen's PageList
|   `-- select() -> track new bounds; untrack superseded pins; mark dirty
|-- charset: CharsetState
|   `-- charsets by slot; gl / gr / single_shift select character mapping
|-- kitty_keyboard: KeyFlagStack
|-- kitty_images: ImageStorage, only when graphics are compiled in
|-- protected_mode / semantic_prompt / dirty
|-- no_scrollback: disables history despite PageList minimum capacity
`-- deinit(): release images, cursor hyperlink and page storage
```

```
[Screen: owned by ScreenSet.all (src/]
```

```
PageList: owned by Screen.pages (src/terminal/PageList.zig)
|
|-- pages: doubly linked List; oldest history -> active bottom
|   `-- Node: owns one page representation and its backing allocation
|       |-- prev / next: list links; serial: storage generation
|       |-- owned: pool or heap provenance; independent of compression
|       |-- data: tagged union; exactly one representation at a time
|       |   |-- resident: page.Page [expanded in page-layout]
|       |   `-- compressed: compression.Page [expanded in compressed-page]
|       |       `-- Retains Page metadata; node still owns the virtual mapping
|       |-- page() -> restore(.preserve) when compressed
|       |   `-- Recommit mapping -> decode -> free encoded -> resident
|       `-- pagePreservingState(alloc): PreservedPage
|           |-- borrowed: *const Page when resident
|           |-- owned: decoded Page + alloc when compressed; node unchanged
|           `-- Exclusive access required; deinit() frees only an owned copy
|-- pool: MemoryPool; allocation infrastructure, not another content list
|   |-- nodes: NodePool; pages: PagePool for standard-sized backing blocks
|   `-- pins: PinPool; alloc: allocator also used for compressed bytes
|-- tracked_pins: PinSet; updates registered locations when storage moves
|   `-- <- Screen cursor and selection; other callers may register pins
|-- viewport: active / top / pin; viewport_pin + cached row offset
|-- cols / rows / total_rows / limits; page_size: logical raw mapping bytes
|   `-- Compression does not reduce page_size or the scrollback byte budget
|-- page_serial / page_serial_epoch: reject stale storage references
|-- grow_hints / recycle_node: capacity hints and in-progress reflow reuse
|-- page_compression: IncrementalCompressionState
|   `-- compress(.incremental): bounded cold-history scan with continuation
|       |-- <- Terminal.compress(): primary screen only; renderer schedules it
|       |-- Excludes viewport pages and the mixed history/active boundary page
|       `-- compressPage(node) -> compression.Page.init() -> strict decommit
|           `-- Publish compressed only after success; failure leaves resident
`-- deinit(): release encoded bytes and page backing according to provenance
    `-- Release tracked_pins and nodes, then deinit allocation pools
```

```
[PageList: owned by Screen.pages (src]
```

```
Page: self-contained storage unit (src/terminal/page.zig)
|
|-- memory: one contiguous, page-aligned backing block
|   |-- Row headers: packed Row(u64), in logical row order
|   |   |-- cells: Offset(Cell) -> this row's column-ordered cells
|   |   |-- wrap / wrap_continuation; dirty / blank
|   |   `-- grapheme / styled / hyperlink / semantic_prompt: summary flags
|   |-- Cell slots: packed Cell(u64); rows need not be contiguous in row order
|   |   |-- content_tag + content: codepoint or background palette/RGB
|   |   |-- style_id -> page-local styles; 0 means default
|   |   |-- wide: narrow / wide / spacer_tail / spacer_head
|   |   `-- protected / hyperlink / semantic_content
|   `-- Table entries and variable payloads for page-local managed data
|-- rows / cells: offsets into memory, not separate allocations
|-- styles: StyleSet; ref-counted styles addressed by Cell.style_id
|-- grapheme_map + grapheme_alloc: multi-codepoint cell data
|   `-- Cell offset -> extra codepoints; bitmap allocator uses 4-codepoint chunks
|-- hyperlink_map + hyperlink_set + string_alloc
|   |-- Cell offset -> hyperlink ID -> ref-counted hyperlink entry
|   `-- Entry strings (OSC8 IDs and URIs) use page-local string storage
|-- size / capacity / dirty: live dimensions, fixed layout, full-page dirty flag
|   `-- Complete Page metadata also includes allocator/set bookkeeping
|-- layout(capacity) + initBuf(): establish offset-based views of supplied memory
|   `-- PageList owns this backing; initBuf pages must not free it independently
`-- cloneBuf(buffer): copy bytes and metadata; rebase memory to caller's buffer
    `-- Offsets remain valid; compression must preserve metadata as well as bytes
```

```
[Page: self-contained storage unit (s]
```

```
compression.Page: Node.data.compressed (src/terminal/compress/Page.zig)
|
|-- page: complete page.Page value, not just a byte snapshot
|   |-- Offsets, dimensions, dirty state and allocator/set bookkeeping
|   `-- memory aliases node-owned mapping; contents inaccessible until restored
|-- encoded: owned exact-sized raw LZ4 block of Page.memory
|-- alloc: allocator handle used to release encoded; backing must outlive it
|-- init(alloc, source, scratch, table): builds a candidate without changing source
|   |-- Borrow scratch buffer and LZ4 hash table for this call only
|   |-- Keep encoding only if bytes plus representation overhead save memory
|   `-- -> PageList.compressPage(): strict decommit, then publish candidate
|       `-- If decommit fails, free candidate; leave resident page unchanged
|-- restore(): decode encoded into the retained mapping; return Page metadata
|   `-- <- Node.restore(): recommit first, then free encoded and install resident
|-- cloneBuf(memory): decode into caller-supplied aligned memory
|   |-- Copy Page metadata and rebase memory; original stays compressed
|   `-- <- Node.pagePreservingState(): returned PreservedPage owns this copy
`-- deinit(): frees encoded only, never the retained virtual mapping
    `-- VM reclamation and backing lifetime belong to PageList, not this codec
```

```
[compression.Page: Node.data.compress]
```
