# Ghostty · P1 sample 1 · Shared style · Astra/high · sample 3

[E23 · Branch from the same Ghostty canvas](../E23.md) · [Experiment overview](../README.md)

Expand canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/d33af46d-45e2-40d3-992d-900a9077a5e8.json) · Cell `5d0321a1-9d4d-4ca7-95ea-1d13cf6fab34:1:alternative`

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
|-- backend: owned Backend.exec -> Exec diagram
|   `-- initTerminal(&terminal); threadEnter()/threadExit() delegate lifecycle
|-- terminal_stream: owned terminal.Stream(StreamHandler)
|   |-- parser: Parser; utf8decoder: UTF8Decoder
|   `-- handler: StreamHandler (src/termio/stream_handler.zig)
|       |-- apc, dcs: protocol handlers; optional tmux_viewer
|       |-- kitty_clipboard_grants; optional kitty_clipboard_write
|       |-- terminal: borrowed pointer to sibling terminal, not a second emulator
|       `-- -> IO replies, Surface messages and renderer wakeups
|-- terminal: owned terminal.Terminal -> terminal diagram
|-- mailbox: owned termio.Mailbox; IO worker drains its SPSC queue
|-- config: owned DerivedConfig; size: cached renderer.Size
|-- thread_enter_state: optional owned arena + initial input
|   `-- threadEnter() consumes input setup and frees this temporary state
|-- processOutput(bytes): acquires borrowed renderer_state.mutex
|   |-- -> handler.queueRender(); normal path: terminal_stream.nextSlice(bytes)
|   |-- Inspector active -> recordPtyRead() and byte-wise terminal_stream.next()
|   `-- Protocol replies queued -> mailbox.notify() wakes the IO worker
|-- resize(): backend.resize() + terminal.resize() under the same mutex
|   `-- -> renderer mailbox resize message and wakeup
|-- threadEnter(thread, data): initializes caller-provided ThreadData
|   `-- -> IO-worker stack owns data; backend fills data.backend.exec
|-- deinit(): releases backend, terminal, config, mailbox and stream state
|   `-- Called after Surface stops workers; threadExit() first stops backend activity
`-- Borrowed connections: renderer_state, renderer mailbox/wakeup, Surface address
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
Exec backend: subprocess and run-scoped resources (src/termio/Exec.zig)
|
|-- subprocess: owned Subprocess
|   |-- arena, cwd, args, env: command and shell-integration setup
|   |-- grid_size, screen_size: cached PTY dimensions
|   |-- pty: ?Pty; process: ?Process
|   |   `-- Process = fork_exec Command or FlatpakHostCommand
|   `-- start()/stop()/deinit(): child and PTY lifecycle
|-- initTerminal(term): initializes sibling Terminal's pwd and backend size
|-- threadEnter(): starts subprocess; populates IO-worker-owned ThreadData
|   `-- -> CallbackData.data.backend.exec (not an Exec field)
|       |-- process watcher, start/exited state -> Surface child-exit message
|       |-- write_stream, write_queue, write_pool: queued PTY writes
|       |-- termios_timer + cached mode -> terminal password-input state
|       `-- read_thread handle + quit pipe + PTY read fd
|           `-- ReadThread.threadMainPosix(): parse-stage lifetime
|               |-- Pipeline: four 64 KiB buffers, head/tail/count, done
|               |   |-- mutex + batch_ready/slot_free conditions guard metadata
|               |   `-- Each buffer belongs to one stage; full ring backpressures reads
|               |-- gather_thread -> PTY batches; joined before parse stage exits
|               |-- -> Termio.processOutput(batch) updates sibling terminal via stream
|               `-- Batch boundary -> renderer_state.yieldToDemand()
|-- Windows reader: threadMainWindows(), rather than the POSIX gather pipeline
`-- threadExit(data): stops child, signals quit, joins read_thread
    `-- Then ThreadData.deinit() releases write pool, stream, watcher and timer
```

```
[Exec backend: subprocess and run-sco]
```

```
terminal: owned emulator state (src/terminal/Terminal.zig)
|
|-- screens: ScreenSet (src/terminal/ScreenSet.zig)
|   |-- all: EnumMap(Key, *Screen) owns initialized screens
|   |   |-- primary: allocated at init; alternate: lazy getInit()
|   |   `-- Each Screen (src/terminal/Screen.zig)
|   |       |-- pages: PageList (src/terminal/PageList.zig)
|   |       |   |-- pool: node/page/pin memory pools
|   |       |   |-- pages: linked list of page nodes, active grid + scrollback
|   |       |   |   `-- Resident Page or compressed storage retaining its mapping
|   |       |   |-- tracked_pins; viewport + viewport_pin: stable tracked positions
|   |       |   `-- limits, total_rows, page_serial, incremental compression state
|   |       |-- cursor: Cursor; saved_cursor: ?SavedCursor
|   |       |-- selection: ?Selection -> tracked pins in this screen's PageList
|   |       |-- charset, protected_mode, semantic_prompt, dirty flags
|   |       `-- kitty_keyboard: KeyFlagStack; kitty_images: ImageStorage when enabled
|   |-- active: borrowed alias into all; active_key identifies current screen
|   `-- generations: screen identity epochs; deinit() frees every owned Screen
|-- modes: ModeState; flags: input modes, visibility and dirty/search state
|-- colors: Colors; tabstops: Tabstops; scrolling_region; cell/pixel dimensions
|-- title, pwd: owned byte arrays; cursor: terminal-level cursor state
|-- glyph_glossary; optional kitty_dnd: per-session protocol registrations
|-- Editing, screen switching, scrolling and resize operations
|   `-- StreamHandler calls into this state under Surface.renderer_state.mutex
`-- Shared readers borrow this state; they do not own its screens
    |-- renderer.updateFrame() -> independent terminal.RenderState snapshot
    `-- Surface search worker copies data under the same shared mutex
```

```
[terminal: owned emulator state (src/]
```
