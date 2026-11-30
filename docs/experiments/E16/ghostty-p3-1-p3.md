# Ghostty · P2 sample 2 · Recursive expansion · sample 1

[E16 · Name the subsystems before expanding them](../E16.md) · [Experiment overview](../README.md)

P3 · Second expansion · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/2a9824e5-fb5c-4c37-8c0c-52f22b128f43.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Ghostty · P3 sample 1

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
io: termio.Termio (src/termio/Termio.zig)
|
|-- backend: owned Backend.exec / Exec [expanded in io-exec]
|   |-- initTerminal() -> initializes sibling terminal's pwd and backend size
|   `-- threadEnter()/threadExit() -> worker-local execution state, not an Exec field
|-- terminal_stream: owned terminal.Stream(StreamHandler)
|   |-- Parser state
|   `-- handler: StreamHandler (src/termio/stream_handler.zig)
|       |-- APC/DCS handlers; Kitty clipboard grants and pending write
|       |-- Optional tmux viewer (when compiled in)
|       |-- terminal pointer -> sibling terminal; mutations under shared mutex
|       `-- -> IO replies, Surface messages and renderer wakeups
|-- terminal: owned authoritative terminal.Terminal [expanded in io-terminal]
|-- mailbox: owned IO queue
|   `-- Surface.io_thread drains messages -> backend writes / terminal operations
|-- config: owned DerivedConfig; size: cached renderer.Size
|-- thread_enter_state: optional owned arena and initial input; freed on entry
|-- processOutput(bytes): called by backend reader
|   |-- Acquires borrowed Surface.renderer_state.mutex
|   |-- Normal path -> terminal_stream.nextSlice(bytes)
|   |-- Inspector active -> recordPtyRead() and byte-wise parsing
|   `-- Schedules render; notifies IO mailbox if handler queued replies
|-- resize(): PTY resize + Terminal.resize() under the same mutex
|   `-- -> renderer resize message and wakeup
|-- threadEnter(thread, data): initializes caller-held Termio.ThreadData
|   |-- Stored on Surface.io_thread's worker stack, not inside Termio
|   `-- backend.exec: Exec.ThreadData -> read/write/watch resources [io-exec]
|-- deinit(): releases backend, terminal, config, mailbox and stream state
`-- Borrowed renderer_state, renderer mailbox/wakeup and Surface address
```

```
[io: termio.Termio (src/termio/Termio]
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
backend: Backend.exec / Exec (src/termio/Exec.zig)
|
|-- subprocess: owned Subprocess
|   |-- Arena, command arguments, environment, cwd and shell-integration setup
|   |-- Cached grid/pixel size; runtime pre-exec/post-fork information
|   |-- pty: optional owned Pty
|   `-- process: optional fork/exec Command or Flatpak host command
|-- initTerminal(terminal) -> set pwd; initialize cached backend dimensions
|-- threadEnter(io, td): starts subprocess and initializes caller-held state
|   `-- -> td.backend.exec: Exec.ThreadData (on IO worker stack)
|       |-- Exit watcher/completions; start time and exited flag
|       |   `-- Child exit -> Surface mailbox
|       |-- write_stream, write_queue and pooled Write requests/buffers
|       |   `-- queueWrite() -> PTY bytes; completion returns pooled requests
|       |-- termios timer/completion and cached mode (polling on POSIX)
|       `-- read_thread handle, PTY read fd and quit-pipe write end
|           `-- -> ReadThread entry (borrows Termio; joined on threadExit)
|               |-- POSIX reader's stack: Pipeline and gather worker handle
|               |   |-- Pipeline: four 64 KiB buffers, ring metadata, conditions
|               |   |   `-- Gather/parse exchange slots; bounded backpressure
|               |   |-- Gather worker -> read/poll PTY, publish batches
|               |   `-- Parse stage -> Termio.processOutput(batch)
|               |       `-- Batch boundary -> renderer_state.yieldToDemand()
|               `-- Windows: serial blocking read -> Termio.processOutput()
|-- resize() -> PTY size; caller Termio also resizes sibling terminal
|-- threadExit(td): stops child, signals reader, joins it (reader joins gather)
|   `-- Caller then deinitializes ThreadData: stream, watcher, pool, timer, pipe
`-- deinit() -> Subprocess.deinit(); no ownership of terminal or renderer
```

```
[backend: Backend.exec / Exec (src/te]
```

```
terminal: terminal.Terminal (src/terminal/Terminal.zig)
|
|-- screens: owned ScreenSet (src/terminal/ScreenSet.zig)
|   |-- all: EnumMap owning allocated Screen pointers
|   |   `-- Screen: per initialized entry [expanded in terminal-screen]
|   |       |-- Primary always initialized; alternate lazy, without scrollback
|   |       `-- pages: owned PageList [expanded in terminal-pages]
|   |-- active_key and active: alias one owned Screen, not another instance
|   `-- generations: advance on removal; replacement removes then initializes
|-- modes, colors, tabstops and scrolling_region
|-- Grid/pixel dimensions; title and pwd buffers; terminal-level cursor state
|-- Glyph registrations; optional Kitty drag/drop state; mouse/dirty flags
|-- Editing, scrolling, screen switching and resize operations
|   `-- Mutate owned screens/pages; caller provides synchronization
|-- compress() and compressionActivity(): primary-screen storage only
|   `-- -> screens.get(.primary).pages; no ownership of compression scheduler
|-- deinit(): releases terminal-owned resources
|   `-- ScreenSet.deinit() -> deinit and destroy every initialized Screen
`-- External access (no transfer of ownership)
    |-- StreamHandler -> terminal operations under Surface shared mutex
    |-- Renderer -> RenderState snapshot under lockDemand()/unlockDemand()
    |-- Search -> reads/copies terminal data under shared lock
    `-- Renderer thread -> compress(.incremental) under shared lock
```

```
[terminal: terminal.Terminal (src/ter]
```

```
Screen: owned ScreenSet entry (src/terminal/Screen.zig)
|
|-- pages: owned PageList [expanded in terminal-pages]
|-- no_scrollback: policy flag; alternate screen sets this via zero scrollback
|-- cursor: Cursor
|   |-- x/y, visual style, pending_wrap and protection state
|   |-- Current text style and page-specific style_id / hyperlink_id
|   |-- Optional owned hyperlink allocation, recreated across page changes
|   |-- Semantic content applied to newly written cells
|   `-- page_pin: tracked pin; page_row/page_cell: pointers into resident page
|       `-- -> pages.trackPin(); PageList owns pin allocation and updates location
|-- saved_cursor: optional value snapshot, not another live page cursor
|   `-- Position, text style, protection, wrap, origin and charset state
|-- selection: optional owned tracked Selection
|   |-- Bounds reference start/end pins allocated by PageList
|   `-- select() -> track new bounds; untrack old pins not shared with replacement
|-- charset and protected_mode: per-screen state
|-- kitty_keyboard: KeyFlagStack
|-- kitty_images: owned ImageStorage when graphics are compiled in
|-- semantic_prompt: seen flag and click behavior
|-- dirty: selection and hyperlink-hover flags
|-- Editing / scrolling / resize operations
|   `-- -> pages mutate storage; cursor and selection refer into that storage
`-- deinit() -> image storage, cursor hyperlink allocation, then pages
    `-- PageList releases backing pages and pooled pins
```

```
[Screen: owned ScreenSet entry (src/t]
```

```
PageList: Screen-owned storage (src/terminal/PageList.zig)
|
|-- pages: ordered intrusive linked list, oldest history through active screen
|   `-- Node: prev/next, serial and pool-or-heap backing ownership tag
|       `-- data: resident Page OR compressed compression.Page
|           |-- Resident Page (src/terminal/page.zig)
|           |   |-- Aligned contiguous memory; row/cell offsets into this block
|           |   |-- Rows map to cell runs; cells hold content and style IDs
|           |   |-- Page-local styles, grapheme allocator/map, string allocator
|           |   |-- Hyperlink map/set; hyperlink strings use string allocator
|           |   `-- Size, capacity and dirty state
|           `-- Compressed page: Page metadata + retained mapping + encoded bytes
|               `-- Physical backing discarded; Node.page() restores in place
|-- pool: owned MemoryPool
|   |-- nodes: node pool
|   |-- pages: standard backing-buffer pool; nonstandard buffers use heap path
|   `-- pins: PinPool; supplies cursor, selection and viewport pin allocations
|-- tracked_pins: set of pin pointers maintained across page mutations
|   `-- -> Screen-held cursor/selection references follow moved content
|-- viewport: active / top / pin
|   `-- viewport_pin: preallocated tracked pin; cached row offset
|-- cols/rows, total_rows and limits: grid and scrollback accounting
|-- page_size: logical raw-mapping bytes, not compressed resident memory usage
|-- page_serial and page_serial_epoch: reference validity across reuse/reset
|-- grow_hints and recycle_node: allocation/reflow reuse state
|-- page_compression: owned IncrementalCompressionState
|   |-- Activity token, traversal serials and verification-pass flags
|   `-- compress() <- Terminal targets primary pages; renderer schedules calls
|       `-- Only complete history pages outside viewport; bounded incremental work
|-- pagePreservingState(): read without changing node representation
|   `-- Resident: borrowed Page; compressed: caller-owned decoded copy
`-- deinit() -> release tracked-pin set, nodes/pages, then memory pools
```

```
[PageList: Screen-owned storage (src/]
```
