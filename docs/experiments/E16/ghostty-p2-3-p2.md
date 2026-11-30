# Ghostty · P1 sample 1 · P2 · Expand canvas · sample 3

[E16 · Name the subsystems before expanding them](../E16.md) · [Experiment overview](../README.md)

P2 · Expand canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/79c0cbd4-15f9-487e-aef5-992492257e6b.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Ghostty · P2 sample 3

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
|-- backend: owned Backend.exec -> Exec [expanded in io-exec]
|   |-- subprocess: command/environment, child and PTY
|   |-- initTerminal() -> seeds sibling terminal pwd; reads its dimensions
|   |-- threadEnter() -> starts child; initializes caller's worker-local ThreadData
|   `-- threadExit() -> stops child and joins reader
|-- terminal_stream: owned terminal.Stream(StreamHandler)
|   |-- parser: Parser; utf8decoder: UTF8Decoder
|   `-- handler: owned StreamHandler (src/termio/stream_handler.zig)
|       |-- APC/DCS handlers; optional tmux viewer
|       |-- Kitty clipboard grants and in-flight write transaction
|       |-- Borrowed terminal, size, shared state and message destinations
|       |-- -> operations on sibling terminal while shared mutex is held
|       `-- -> IO replies, Surface messages and renderer wakeups
|-- terminal: owned authoritative Terminal [expanded in io-terminal]
|   `-- -> renderer snapshots and search copies; not transferred to consumers
|-- mailbox: owned IO queue
|   `-- queueMessage() -> send/notify; Surface.io_thread drains this queue
|-- config: owned DerivedConfig; size: cached renderer.Size
|-- thread_enter_state: temporary startup-input/config state; freed after entry
|-- processOutput(): acquires Surface.renderer_state.mutex
|   |-- -> queue renderer wakeup and cursor-blink reset
|   |-- Normal path -> terminal_stream.nextSlice(bytes)
|   `-- Inspector active -> recordPtyRead() and byte-wise parsing
|-- resize(): under the same shared mutex
|   |-- -> backend.resize() then Terminal.resize(); optional size report
|   `-- -> renderer resize message and wakeup after unlocking
|-- queueWrite() -> backend write queue -> PTY
|-- deinit() -> frees backend, terminal, config, mailbox and stream state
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
backend.exec: Exec (src/termio/Exec.zig; owned by Termio)
|
|-- subprocess: owned Subprocess
|   |-- Arena, cwd, environment and argv; shell-integration setup
|   |-- Cached grid/pixel sizes and runtime fork/exec information
|   |-- pty: optional owned Pty
|   `-- process: optional Command or Flatpak host command
|-- initTerminal()
|   `-- -> sibling Terminal: seed pwd; read dimensions for subprocess
|-- threadEnter(alloc, io, td)
|   |-- -> subprocess.start(): create PTY and launch child
|   |-- -> initialize td.backend.exec (IO-worker stack, not an Exec field)
|   |   |-- write_stream, write_queue and pooled Write requests/buffers
|   |   |-- Process watcher/completions and start/exited state
|   |   |   `-- Exit -> Surface mailbox child_exited message
|   |   |-- Termios timer/state -> Surface password_input notifications
|   |   `-- Reader handle, PTY read fd and shutdown-pipe write end
|   `-- -> spawn ReadThread (POSIX parse worker)
|       |-- Stack-owned Pipeline
|       |   |-- Four 64 KiB buffers; ring metadata, mutex and conditions
|       |   `-- Idle pipe and completion flag; bounded backpressure
|       |-- Spawned gather worker -> PTY reads -> publishes batches
|       |-- Parse loop -> Termio.processOutput(batch) -> stream -> Terminal
|       `-- Between batches -> renderer_state.yieldToDemand()
|-- Windows reader -> direct blocking reads -> Termio.processOutput()
|-- queueWrite() -> td.backend.exec write queue -> PTY
|-- resize() -> subprocess.resize()
`-- threadExit()
    |-- Stop child, signal reader, join reader (which joins gather on POSIX)
    `-- Caller deinitializes ThreadData; Exec.deinit() frees subprocess
```

```
[backend.exec: Exec (src/termio/Exec.]
```

```
terminal: Terminal (src/terminal/Terminal.zig; owned by Termio)
|
|-- screens: owned ScreenSet (src/terminal/ScreenSet.zig)
|   |-- active_key / active: selector and alias, not another Screen
|   |-- generations: counters for detecting replaced screen storage
|   `-- all: owns initialized Screen pointers
|       `-- Screen (primary; alternate created on demand, no scrollback)
|           |-- pages: owned PageList (src/terminal/PageList.zig)
|           |   |-- pool: page/node/pin allocation
|           |   |-- pages: linked list of owned nodes
|           |   |   `-- data: resident Page or compressed page representation
|           |   |       `-- Rows/cells, styles, graphemes and hyperlink storage
|           |   |-- tracked_pins, viewport / viewport_pin
|           |   `-- Scrollback limits, dimensions and incremental compression state
|           |-- cursor: position, style, hyperlink state and page references
|           |-- saved_cursor, selection and charset
|           `-- Kitty keyboard stack/images; semantic-prompt and dirty state
|-- modes, colors and tabstops
|-- Geometry, scrolling region and terminal-level cursor
|-- title / pwd: owned strings
|-- Glyph glossary and optional Kitty drag-and-drop state
`-- Operations on owned state
    |-- StreamHandler -> editing, modes, screen switching and scrolling
    |-- Termio.resize() -> Terminal.resize() -> screens/pages reflow
    |-- renderer.updateFrame() -> locked RenderState snapshot (not ownership)
    |-- Search -> locked reads/copies; Surface -> selection/viewport operations
    `-- Renderer-thread compression scheduler -> PageList incremental compression
```

```
[terminal: Terminal (src/terminal/Ter]
```
