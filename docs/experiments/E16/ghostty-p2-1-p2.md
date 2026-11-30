# Ghostty · P1 sample 1 · P2 · Expand canvas · sample 1

[E16 · Name the subsystems before expanding them](../E16.md) · [Experiment overview](../README.md)

P2 · Expand canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/4869cd25-2d55-4bd1-96f2-8b4c06b1beac.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Ghostty · P2 sample 1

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
|-- backend: owned Backend.exec [expanded below]
|   |-- initTerminal() -> sibling terminal: initial pwd; cache initial size
|   `-- ReadThread -> processOutput(); child exit -> Surface mailbox
|-- terminal_stream: owned terminal.Stream(StreamHandler)
|   |-- parser: Parser; utf8decoder: UTF8Decoder
|   `-- handler: owned StreamHandler (src/termio/stream_handler.zig)
|       |-- apc: APC handler; dcs: DCS handler
|       |-- Kitty clipboard grants and in-flight write; optional tmux viewer
|       |-- terminal/size pointers -> sibling Termio fields (borrowed)
|       |-- VT callbacks -> terminal edits under shared mutex
|       |-- messageWriter() -> sibling mailbox: replies to child
|       `-- -> Surface messages and renderer mailbox/wakeup
|-- terminal: owned authoritative terminal.Terminal [expanded below]
|   `-- -> renderer RenderState snapshot; ownership remains here
|-- mailbox: owned IO queue; drained by Surface.io_thread
|-- config: owned DerivedConfig; size: cached renderer.Size
|-- thread_enter_state: optional initial-input arena; freed on threadEnter()
|-- processOutput(bytes): locks borrowed renderer_state.mutex
|   |-- -> terminal_stream.nextSlice(bytes)
|   |-- Inspector active -> recordPtyRead() + byte-wise parsing
|   `-- -> renderer wakeup; notify IO mailbox if handler queued replies
|-- resize(): under same mutex
|   |-- -> backend.resize() then terminal.resize()
|   `-- -> renderer resize message and wakeup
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
backend.exec: termio.Exec (src/termio/Exec.zig)
|
|-- subprocess: owned Subprocess
|   |-- arena, cwd, args, env: command and shell-integration setup
|   |-- cached grid_size and screen_size
|   |-- pty: optional Pty; released by Subprocess.deinit()
|   |-- process: optional fork_exec Command or FlatpakHostCommand
|   `-- start()/stop(): launch child with PTY / stop and reap child
|-- initTerminal(terminal): borrowed sibling
|   `-- -> set initial pwd; cache terminal dimensions for PTY startup
|-- threadEnter(io, td)
|   |-- -> subprocess.start()
|   |-- -> initializes td.backend.exec (not an Exec field)
|   |   |-- IO-thread stack: Termio.ThreadData inside Thread.CallbackData
|   |   |-- Exit watcher, start time and exited flag
|   |   |-- write_stream, write_queue and pooled Write requests/buffers
|   |   |-- termios_timer -> Surface password_input messages
|   |   `-- read_thread handle, quit pipe and read fd
|   `-- -> spawns ReadThread (io-reader)
|       |-- POSIX thread-local Pipeline: four 64 KiB buffers
|       |   |-- Ring metadata, mutex, conditions and idle pipe
|       |   `-- Gather worker -> PTY batches; bounded backpressure
|       |-- Parse loop -> Termio.processOutput() -> stream -> terminal
|       |   `-- Batch boundary -> renderer_state.yieldToDemand()
|       `-- Windows: serial blocking read/parse loop instead
|-- queueWrite(td, bytes) -> td.backend.exec write queue -> PTY
|-- processExitCommon(td) -> Surface mailbox child_exited
`-- threadExit(td)
    |-- -> subprocess.stop(); signal reader quit; join reader
    `-- Caller then deinitializes ThreadData; Exec.deinit() frees subprocess
```

```
[backend.exec: termio.Exec (src/termi]
```

```
terminal: terminal.Terminal (src/terminal/Terminal.zig)
|
|-- screens: owned ScreenSet (src/terminal/ScreenSet.zig)
|   |-- all: EnumMap(Key, *Screen); owns initialized screens
|   |   `-- Screen: primary always present; alternate lazy (src/terminal/Screen.zig)
|   |       |-- pages: owned PageList (src/terminal/PageList.zig)
|   |       |   |-- pages: ordered linked list, scrollback through active rows
|   |       |   |   `-- Node: resident Page or compressed page representation
|   |       |   |       `-- Page backing memory (src/terminal/page.zig)
|   |       |   |           |-- Rows and cells
|   |       |   |           `-- Styles, graphemes, strings and hyperlink metadata
|   |       |   |-- pool: allocation support for nodes/pages
|   |       |   |-- tracked_pins, viewport and viewport_pin
|   |       |   `-- Scrollback limits, row accounting and compression state
|   |       |-- cursor: position/style/page pin; optional saved_cursor
|   |       |-- selection: optional tracked Selection -> PageList pins
|   |       |-- charset and protected_mode
|   |       |-- kitty_keyboard stack; kitty_images storage when enabled
|   |       `-- semantic_prompt and screen dirty flags
|   `-- active_key, active pointer (alias into all), generations
|-- modes, colors, tabstops and scrolling_region
|-- rows/cols, pixel dimensions; terminal-level cursor state
|-- title and pwd: owned strings
|-- glyph_glossary; optional Kitty drag-and-drop state
|-- flags: mouse modes, focus/visibility, password and dirty state
|-- Editing / screen switching / scrolling / resize
|   `-- <- StreamHandler callbacks and Termio.resize(), under shared mutex
`-- Snapshot/search/compression access (no ownership transfer)
    |-- -> renderer.RenderState snapshot under renderer_state lock
    |-- -> search worker copies data under same lock
    `-- <- renderer.Thread compression scheduler -> PageList.compress()
```

```
[terminal: terminal.Terminal (src/ter]
```
