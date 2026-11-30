# Ghostty · step 1 canvas · Expand canvas to step 2 · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Expand canvas to step 2 · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/4f069454-951a-44e3-9858-38156d0a96d3.json) · Cell `5d0321a1-9d4d-4ca7-95ea-1d13cf6fab34:1:alternative`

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
|   |-- all: EnumMap(Key, *Screen); owns allocated screens
|   |   `-- Screen: primary eager; alternate lazy (src/terminal/Screen.zig)
|   |       |-- pages: PageList (src/terminal/PageList.zig)
|   |       |   |-- pages: linked list, oldest scrollback -> active bottom
|   |       |   |   `-- Node.data: resident Page or compressed representation
|   |       |   |       `-- Compressed: encoded copy + retained virtual mapping
|   |       |   |-- pool: page/node/pin allocation; Node.owned: pool or heap
|   |       |   |-- tracked_pins: stable locations for cursor and selection
|   |       |   |-- viewport / viewport_pin: visible position in stored rows
|   |       |   `-- page_compression: incremental compression bookkeeping
|   |       |-- cursor: position, style, hyperlink and tracked page references
|   |       |-- saved_cursor / selection / charset / protected_mode
|   |       |-- kitty_keyboard: KeyFlagStack; kitty_images if graphics enabled
|   |       `-- semantic_prompt / dirty: prompt metadata and redraw tracking
|   |-- active_key / active: selector and alias, not another owned Screen
|   `-- generations: detect removed or replaced screen storage
|-- modes / flags / colors / tabstops / scrolling_region
|-- rows / cols / width_px / height_px; title / pwd
|-- cursor: terminal-level cursor state, distinct from Screen.cursor
|-- glyph_glossary; kitty_dnd: optional protocol state
|-- Editing, screen switching, scrolling and resize operations
|   `-- <- StreamHandler callbacks; Termio.resize(); Surface input actions
|-- Snapshot/search access: callers synchronize via renderer.State.mutex
|   `-- -> terminal.RenderState snapshot and copied search data, not ownership
`-- compress(.incremental): works on screen page storage
    `-- <- Surface.renderer_thread compression scheduler, not a new owner
```

```
[terminal: owned by Termio (src/termi]
```
