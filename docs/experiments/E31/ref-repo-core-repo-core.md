# Ghostty · Discover the breadth-first core tree · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Discover the breadth-first core tree · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/3e584127-5e25-47b1-aef4-51f4738230cb.json) · Cell `aa99c302-b7f5-46de-80d5-f7224b19cc2b:1:alternative`

Pinned prompt **Breadth-first core discovery** (v1).

## Ghostty · Breadth-first core

```
Ghostty terminal-session core -- Surface (src/Surface.zig)
|
|-- Surface control and runtime boundary
|   |-- Public interface: init(), deinit(), handleMessage(), close(), *Callback()
|   |   `-- One terminal widget/session; window, tab and split layout belong to the host
|   |-- Retained state: id, focused, visible, readonly, child_exited, command_timer
|   |-- app, rt_app, rt_surface -- references, not owned application objects
|   |   |-- -> App tracks active surfaces and dispatches its mailbox (src/App.zig)
|   |   `-- -> apprt.runtime supplies native UI/services (src/apprt.zig)
|   |-- surfaceMailbox(), handleMessage() (src/Surface.zig; src/apprt/surface.zig)
|   |   |-- -> App.mailbox carries surface-addressed messages to the main thread
|   |   `-- -> rt_app.performAction(): titles, notifications, scrollbar and UI changes
|   `-- Lifecycle implementation: init(), deinit(), needsConfirmQuit(), close()
|       |-- init() -> constructs Termio and renderer; starts IO and renderer workers
|       |-- deinit() -> stops/joins search, renderer and IO before releasing shared state
|       `-- close() -> rt_surface.close(needsConfirmQuit()); host completes destruction
|
|-- Configuration, font selection and geometry (src/Surface.zig)
|   |-- config: DerivedConfig; config_conditional_state: ConditionalState
|   |   |-- Holds copied surface settings, bindings and font configuration
|   |   `-- updateConfig() -> replaces derived settings; messages Termio and renderer
|   |-- font_grid_key, font_size, font_metrics, font_size_adjusted
|   |   |-- setFontSize() -> App.font_grid_set.ref(); renderer accepts new grid
|   |   |-- -> App-owned font.SharedGridSet shares matching font configurations
|   |   |-- -> SharedGrid supplies resolver/fallbacks, glyph caches and color/grayscale atlases
|   |   |   (src/font/SharedGrid.zig; shared storage is not owned by this Surface)
|   |   `-- Surface retains a grid reference; replacement/shutdown releases the old reference
|   `-- size: renderer.Size -- screen, cell and padding geometry
|       |-- contentScaleCallback(), sizeCallback(), setCellSize(), resize()
|       |-- Font metrics + pixel dimensions + padding -> terminal grid dimensions
|       `-- resize() -> IO resize message and renderer resize message
|
|-- User interaction and terminal actions (src/Surface.zig)
|   |-- keyboard: Keyboard; pressed_key; last_binding_trigger
|   |   |-- Subparts: key-sequence tracking, queued input and active key-table stack
|   |   |-- keyCallback() -> maybeHandleBinding() -> performBindingAction()
|   |   |-- Unhandled bindings -> encodeKey() -> input.key_encode.encode()
|   |   `-- encodeKeyOpts() -> io.terminal modes; protocol state determines emitted bytes
|   |-- mouse: Mouse -- buttons, modifiers, links and SelectionGesture
|   |   |-- mouseButtonCallback(), cursorPosCallback(), scrollCallback(), mouseReport()
|   |   |-- -> io.terminal: selection, viewport movement and application mouse-report modes
|   |   `-- -> input.mouse_encode and runtime URL-opening services
|   |-- Text, IME and clipboard operations
|   |   |-- textCallback(), preeditCallback(), copySelectionToClipboards()
|   |   |-- startClipboardRequest(), completeClipboardRequest(), denyClipboardRequest()
|   |   |-- -> renderer_state.preedit for composition display
|   |   `-- -> runtime clipboard services; paste encoding depends on terminal modes
|   `-- queueIo() -- common outgoing-message gate
|       |-- -> io.queueMessage(): transfers message ownership to the IO mailbox
|       `-- readonly suppresses PTY writes, not selection, scrolling or copying
|
|-- Session IO and emulation: io, io_thread, io_thr
|   |-- io: termio.Termio (src/termio/Termio.zig)
|   |   |-- backend: termio.Backend.exec -- subprocess and PTY (src/termio/Exec.zig)
|   |   |   |-- Subparts: Subprocess, command/environment, shell integration, read worker
|   |   |   |-- threadEnter() -> starts child, watches exit and starts PTY reader
|   |   |   `-- PTY reader -> Termio.processOutput(); exit notification -> Surface
|   |   |-- terminal_stream: StreamHandler.Stream (src/termio/stream_handler.zig)
|   |   |   |-- Subparts: terminal.Stream parser, APC/DCS handlers, clipboard protocol state
|   |   |   |-- processOutput() -> nextSlice() -> StreamHandler -> terminal operations
|   |   |   |-- -> renderer_state.mutex protects terminal mutations
|   |   |   `-- Handler -> IO replies, Surface messages and renderer wakeups
|   |   |-- terminal: terminal.Terminal -- authoritative emulator state
|   |   |   |-- screens: ScreenSet -- primary/alternate Screen instances
|   |   |   |   `-- PageList grid/scrollback, cursor, selection, charset, Kitty images/keyboard
|   |   |   |-- Modes, colors, tabstops, scrolling region, title, working directory
|   |   |   |-- Implements text/grid editing, screen switching, scrolling and resize
|   |   |   `-- Sources: src/terminal/Terminal.zig, ScreenSet.zig, Screen.zig
|   |   `-- mailbox, DerivedConfig and resize()/changeConfig() operations
|   |       `-- resize() -> PTY resize + Terminal.resize() under the shared mutex
|   `-- io_thread: termio.Thread; io_thr: worker handle (src/termio/Thread.zig)
|       |-- Subparts: event loop, stop signal, resize-coalescing and selection-scroll timers
|       |-- Writer-side message handling -> backend writes and Termio operations
|       `-- Synchronized-output timeout -> resets a stalled rendering pause
|
|-- Presentation: renderer, renderer_state, renderer_thread, renderer_thr
|   |-- renderer_state: renderer.State (src/renderer/State.zig)
|   |   |-- Holds shared-access mutex, preedit text and render-facing mouse state
|   |   |-- terminal pointer -> io.terminal; inspector pointer -> optional Inspector
|   |   `-- lockDemand()/unlockDemand() coordinate frame snapshots with busy IO parsing
|   |-- renderer: GenericRenderer(GraphicsAPI) (src/renderer.zig; src/renderer/generic.zig)
|   |   |-- Subparts: terminal.RenderState snapshot, font.Shaper, GPU frames and shaders
|   |   |-- updateFrame() -> snapshots shared terminal state under renderer_state lock
|   |   |-- Snapshot + font grid + selection/search highlights -> renderable cells/images
|   |   |-- drawFrame() -> Metal or OpenGL graphics API
|   |   `-- -> borrows App.device and shared font grid; owns per-surface rendering resources
|   `-- renderer_thread: renderer.Thread; renderer_thr: worker handle
|       |-- Subparts: mailbox, event loop, wakeup/draw signals, blink/animation timers
|       |-- Also schedules incremental scrollback compression (src/renderer/Thread.zig)
|       |-- Wakeup -> renderer.updateFrame() -> drawFrame(); visibility gates work
|       `-- Surface.draw() -> renderer.drawFrame(true) for host-driven synchronous drawing
|
|-- Search: optional Surface.Search (src/Surface.zig)
|   |-- state: terminal.search.Thread; thread: worker handle
|   |   |-- Subparts: mailbox, refresh timer, TerminalSearch/ScreenSearch and match tracking
|   |   `-- -> io.terminal under shared locking; copies data to reduce lock duration
|   |-- searchCallback_() -> renderer mailbox with viewport/selected-match highlights
|   |-- searchCallback_() -> Surface mailbox with match count and selected index
|   `-- Search.deinit() stops and joins the worker (src/terminal/search/Thread.zig)
|
`-- Inspector: optional owned Inspector (src/inspector/Inspector.zig)
    |-- Subparts: GUI state, mouse inspection, keyboard event history and VT stream recording
    |-- activateInspector()/deactivateInspector() (src/Surface.zig)
    |   `-- -> renderer_state inspector reference; notifies renderer and IO workers
    |-- recordKeyEvent() receives input events and their encoded PTY bytes
    `-- Termio.processOutput() -> recordPtyRead(); byte-wise inspection is enabled only on demand
```

```
[Ghostty terminal-session core -- Sur]
```
