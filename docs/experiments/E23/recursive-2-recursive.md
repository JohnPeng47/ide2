# Ghostty · P1 sample 1 · Shared style · Astra/high · sample 2

[E23 · Branch from the same Ghostty canvas](../E23.md) · [Experiment overview](../README.md)

Expand canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/b1a904ca-ee08-47a3-84ce-3b1609cc040d.json) · Cell `5d0321a1-9d4d-4ca7-95ea-1d13cf6fab34:1:alternative`

Pinned prompt **Ghostty recursive expansion** (v1).

## Ghostty · recursive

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
|-- backend: Backend (src/termio/backend.zig)
|   `-- exec: Exec; owns Subprocess / PTY [expanded in exec diagram]
|-- terminal_stream: terminal.Stream(StreamHandler)
|   |-- parser: Parser; persistent escape-sequence decoding state
|   `-- handler: StreamHandler (src/termio/stream_handler.zig)
|       |-- apc / dcs handlers; Kitty clipboard grants and write transaction
|       |-- tmux_viewer: optional, build-gated control-mode viewer
|       |-- terminal: borrowed pointer -> sibling terminal below
|       `-- -> IO replies, Surface messages and renderer wakeups
|-- terminal: owned terminal.Terminal [expanded in terminal diagram]
|   `-- Authoritative emulator state -> renderer's RenderState snapshot
|-- mailbox: owned termio.Mailbox; consumed by Surface.io_thread
|   `-- queueMessage() -> queued writes/control -> backend via IO worker
|-- config: DerivedConfig; size: cached renderer.Size
|-- thread_enter_state: optional arena-backed initial input
|   `-- threadEnter() prepares input, starts backend, queues input, frees state
|-- processOutput(bytes): acquires borrowed renderer_state.mutex
|   |-- -> handler.queueRender(); resets cursor blink at a limited rate
|   |-- Normal path -> terminal_stream.nextSlice(bytes)
|   |-- Inspector active -> recordPtyRead() and byte-wise parsing
|   `-- Handler queued IO replies -> mailbox.notify()
|-- resize(): coordinates backend and terminal, not ownership between them
|   |-- Under renderer_state.mutex: backend.resize() -> terminal.resize()
|   `-- -> renderer resize message and wakeup
|-- deinit(): releases backend, terminal, config, mailbox and stream state
`-- Borrowed bridges, not additional owned services
    |-- renderer_state; renderer_mailbox / renderer_wakeup
    |-- surface_mailbox: address through App.mailbox
    `-- threadEnter(thread, td) -> fills IO-worker-owned ThreadData
```

```
[io: termio.Termio (src/termio/Termio]
```

```
Exec: subprocess backend (src/termio/Exec.zig)
|
|-- subprocess: owned Subprocess
|   |-- arena, cwd, env, args; command and shell-integration setup
|   |-- grid_size / screen_size: cached geometry
|   |-- pty: ?Pty; process: ?Process
|   |   `-- Process = fork_exec Command or FlatpakHostCommand
|   |-- start() -> creates PTY and starts child; stop() -> tears them down
|   `-- resize() -> PTY.setSize(); called before Terminal.resize() by Termio
|-- threadEnter(io, td): starts subprocess and initializes execution state
|   `-- -> td.backend.exec: ThreadData, stored on the IO worker's stack
|       |-- process watcher, start timestamp / exited flag
|       |   `-- processExitCommon() -> Surface mailbox: child_exited
|       |-- write_stream, write_queue, write_pool
|       |   `-- queueWrite() -> pooled stable write request + byte buffer
|       |-- termios_timer / termios_mode: detect password-input mode
|       `-- read_thread handle, quit pipe and PTY read fd
|           `-- -> ReadThread execution below; not another Exec value field
|-- ReadThread.threadMainPosix(): reader-thread stack owns Pipeline
|   |-- Pipeline: bounded ring of four 64 KiB buffers
|   |   |-- head / tail / count / lens; one stage owns each buffer at a time
|   |   |-- mutex, batch_ready / slot_free conditions; full ring backpressures
|   |   `-- done flag and idle self-pipe for interrupting refill waits
|   |-- gather_thread: spawned here and joined before this function returns
|   |   `-- gatherMainPosix() -> read/poll PTY -> publish filled buffers
|   `-- Parse stage consumes buffers in order
|       |-- -> Termio.processOutput(batch) -> stream -> sibling terminal
|       `-- Release slot; renderer_state.yieldToDemand() at batch boundary
|-- ReadThread.threadMainWindows(): direct read -> Termio.processOutput()
`-- threadExit(td): stops child, signals reader, joins read_thread
    `-- IO worker then calls ThreadData.deinit(): releases execution resources
```

```
[Exec: subprocess backend (src/termio]
```

```
terminal: authoritative emulator (src/terminal/Terminal.zig)
|
|-- screens: owned ScreenSet (src/terminal/ScreenSet.zig)
|   |-- all: EnumMap(Key, *Screen); owns initialized screen allocations
|   |   `-- Screen (src/terminal/Screen.zig): primary eager; alternate lazy via getInit()
|   |       |-- pages: PageList (src/terminal/PageList.zig)
|   |       |   |-- pool: page/node/pin storage; limits: scrollback budget
|   |       |   |-- pages: linked list, oldest history -> bottom active page
|   |       |   |   `-- Node: serial / links / allocation kind; data union
|   |       |   |       |-- resident: Page (src/terminal/page.zig)
|   |       |   |       |   `-- memory: rows, cells, styles, graphemes, hyperlinks
|   |       |   |       `-- compressed: encoded page with retained virtual mapping
|   |       |   |           `-- Node.page() restores resident contents on demand
|   |       |   |-- viewport / viewport_pin; tracked_pins: stable tracked positions
|   |       |   `-- page_compression: incremental continuation state
|   |       |       `-- <- renderer.Thread schedules Terminal.compress(.incremental)
|   |       |-- cursor: position, style, page pin and current row/cell pointers
|   |       |-- saved_cursor; selection: tracked Selection; charset
|   |       `-- kitty_keyboard / kitty_images; semantic_prompt and dirty flags
|   |-- active_key / active: alias of one owned Screen, not a third screen
|   `-- generations: invalidate handles when screen storage changes
|-- modes: ModeState; colors: Colors; tabstops: Tabstops
|-- rows / cols / pixel dimensions; scrolling_region; terminal cursor state
|-- title / pwd: owned strings; glyph_glossary; optional kitty_dnd
|-- Editing, screen switching and scrolling methods operate on owned screens
|-- resize(): updates screens and geometry after the backend PTY resize
|   `-- Called by Termio under the shared renderer_state.mutex
`-- External users borrow this state, not its ownership
    |-- StreamHandler mutates it during Termio.processOutput()
    |-- Renderer snapshots it under lockDemand()/unlockDemand()
    `-- Search copies data under the shared lock; Surface handles selection
```

```
[terminal: authoritative emulator (sr]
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
