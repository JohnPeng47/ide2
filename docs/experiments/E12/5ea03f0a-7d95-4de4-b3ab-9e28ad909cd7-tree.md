# Ghostty · Ghostty · Astra/high v4 · sample 2

[E12 · Try the discovery prompt across repositories](../E12.md) · [Experiment overview](../README.md)

Phase 2 · Repository discovery · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/87b0635d-e644-43cd-856a-81c73fbc2af6.json) · Cell `0b3af2dd-ba89-4032-936a-40070a3e167e:1:alternative`

Pinned prompt **Core discovery · checkout directory** (v4).

## Ghostty core · Astra 2

```
Ghostty's Surface-centered terminal session -- input, process I/O, terminal state, and rendering
|
|-- [M] Surface is the integration boundary (src/Surface.zig)
|   |-- Exposes init(), keyCallback(), mouseButtonCallback(), sizeCallback(), draw()
|   |   `-- Native UI events enter here; platform-independent terminal behavior stays here
|   |-- apprt.runtime.App / Surface supply the platform boundary (src/apprt.zig)
|   |   |-- Compile-time runtime selection: GTK, embedded, browser, or none
|   |   `-- rt_app.performAction() delegates titles, clipboard/UI actions, and window operations
|   `-- App connects multiple sessions (src/App.zig)
|       |-- surfaces: ArrayList(*apprt.Surface); focused_surface identifies the active session
|       |-- font_grid_set: font.SharedGridSet; device: ?*renderer.Device
|       |   `-- Surfaces reference shared fonts and borrow the app-scoped graphics device
|       `-- tick() -> drainMailbox() -> surfaceMessage() -> Surface.handleMessage()
|           `-- Worker-originated surface messages return to the application thread
|
|-- [O] Surface.init() assembles one session (src/Surface.zig)
|   |-- io: termio.Termio; io_thread: termio.Thread; io_thr: std.Thread
|   |-- renderer: Renderer; renderer_thread: renderer.Thread; renderer_thr: std.Thread
|   |-- renderer_state: renderer.State
|   |   |-- terminal = &self.io.terminal -- shared reference, not another terminal model
|   |   `-- mutex protects referenced terminal state and shared presentation inputs
|   |-- mouse / keyboard / pressed_key / focused / visible / readonly
|   |   `-- Interaction state belongs to the session, independently of the child process
|   `-- config: DerivedConfig; size: renderer.Size; font_grid_key
|       `-- Derived configuration avoids retaining the caller's Config memory
|
|-- [C] User input -> bindings or terminal bytes (src/Surface.zig)
|   |-- keyCallback() first resolves configured keybindings and sequences
|   |   |-- Handled bindings perform actions rather than sending the key to the child
|   |   `-- encodeKey() -> input.key_encode.encode() for unconsumed input
|   |       `-- [D] KeyEvent + Options.fromTerminal() -> protocol-specific bytes
|   |           `-- Terminal modes and active-screen keyboard settings affect encoding
|   |-- Mouse / selection / paste paths
|   |   |-- input.mouse_encode: event + terminal reporting mode -> mouse protocol bytes
|   |   |-- Screen.select() retains a tracked selection for local interaction
|   |   `-- input.paste.encode(): paste contents + options -> terminal input sequences
|   `-- queueIo(.write_small / .write_stable / .write_alloc)
|       |-- readonly rejects writes while retaining local terminal interactions
|       `-- Termio.queueMessage() -> termio.Thread.drainMailbox() -> queueWrite()
|           `-- Exec.queueWrite() schedules bytes to the PTY (src/termio/Exec.zig)
|
|-- [C] Child output -> parsed terminal operations (src/termio/Termio.zig)
|   |-- backend: termio.Backend = .exec; Exec owns Subprocess
|   |   |-- Surface supplies command, environment, working directory, shell integration
|   |   `-- Exec.threadEnter() -> Subprocess.start(): create PTY and launch command
|   |       |-- Process watcher detects child exit
|   |       `-- ReadThread delivers output to Termio.processOutput()
|   |           |-- POSIX: io-gather batches PTY reads; io-reader parses batches
|   |           `-- Windows: one read loop reads and processes output
|   |-- processOutput() locks renderer_state.mutex
|   |   `-- processOutputLocked() -> terminal_stream.nextSlice(buf)
|   |       |-- terminal.Stream(StreamHandler) retains incremental parsing state
|   |       `-- StreamHandler.vt() / vtPrintAscii() dispatch terminal operations
|   |           `-- print, cursor movement, scrolling, modes, and attributes mutate Terminal
|   `-- StreamHandler bridges effects outside the grid (src/termio/stream_handler.zig)
|       |-- Terminal queries -> termio_mailbox -> reply bytes to the child
|       |-- Titles, bells, clipboard requests -> surface_mailbox -> runtime handling
|       `-- queueRender() / renderer_mailbox -> renderer wakeup and presentation updates
|
|-- [O] Termio.terminal is the authoritative emulator model (src/terminal/Terminal.zig)
|   |-- Exposes print(), cursor operations, resize(), scrollViewport(), and mode changes
|   |   `-- Renderer-agnostic state: no native window or GPU ownership
|   |-- screens: ScreenSet (src/terminal/ScreenSet.zig)
|   |   |-- primary screen exists initially; alternate screen initializes on demand
|   |   `-- active: *Screen chooses the current screen
|   |       |-- cursor / saved_cursor / selection / charset / kitty_keyboard
|   |       |-- kitty_images and semantic_prompt retain screen-specific protocol state
|   |       `-- pages: PageList (src/terminal/Screen.zig, src/terminal/PageList.zig)
|   |           |-- Ordered pages hold scrollback followed by the active screen
|   |           |-- Page rows/cells carry character and styling data
|   |           `-- Tracked pins keep cursor, viewport, and selection references meaningful
|   `-- rows / cols / scrolling_region / tabstops / modes / colors / title / pwd
|       `-- [D] Parsed output changes both visible contents and future input interpretation
|
|-- [C] Shared terminal state -> GPU presentation (src/renderer/Thread.zig)
|   |-- Wakeup -> drainMailbox() -> renderCallback() -> Renderer.updateFrame()
|   |-- Renderer = GenericRenderer(GraphicsAPI) (src/renderer.zig)
|   |   `-- GraphicsAPI is selected at compile time: Metal or OpenGL
|   |-- updateFrame() snapshots under State.lockDemand() / unlockDemand()
|   |   |-- terminal_state: terminal.RenderState retains renderer-side extracted state
|   |   |-- [D] Viewport cells + dirty state + selection + cursor + images
|   |   |   `-- Combined with fonts, colors, sizing, mouse state, and IME preedit
|   |   `-- synchronized_output mode defers frame updates
|   |-- font_shaper / font_shaper_cache + font_grid -> glyph and cell rendering data
|   |   `-- src/renderer/generic.zig keeps frame construction separate from terminal parsing
|   `-- drawFrame() -> GraphicsAPI rendering and presentation
|       |-- Renderer scheduling considers visibility and vsync
|       `-- Surface.draw() can request synchronous drawing during native UI activity
|
|-- [D] Resize and configuration coordinate all session parts
|   |-- Surface.sizeCallback() -> resize() (src/Surface.zig)
|   |   |-- Pixel dimensions + cell metrics + padding -> renderer.Size.grid()
|   |   `-- queueIo(.resize) and renderer mailbox carry the new size
|   |       `-- Termio.resize() (src/termio/Termio.zig)
|   |           |-- Under the terminal mutex: backend.resize() + Terminal.resize()
|   |           |   `-- Child redraw cannot be parsed against obsolete dimensions
|   |           `-- Notify renderer after emulator and PTY size changes
|   `-- App.updateConfig() -> Surface.handleMessage(.change_config)
|       `-- Surface, Termio, and Renderer maintain their own derived configuration
|
`-- [O] Session teardown follows resource dependencies (src/Surface.zig)
    |-- close() -> rt_surface.close(needsConfirmQuit()) -> runtime-driven destruction
    |-- deinit(): stop optional search, then stop/join renderer and I/O threads
    |   `-- Exec.threadExit() ends subprocess/read-thread activity (src/termio/Exec.zig)
    |-- Only after workers stop: deinit renderer, thread managers, and Termio
    |   `-- Renderer is destroyed before its thread manager to retire display-link callbacks
    |-- Release input allocations, font-grid reference, shared-state mutex, and config
    `-- App.deinit() destroys surfaces before shared fonts and graphics device
        `-- Shared resources outlive the session renderers that borrow them
```

```
[Ghostty's Surface-centered terminal ]
```
