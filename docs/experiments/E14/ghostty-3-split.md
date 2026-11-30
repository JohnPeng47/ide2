# Ghostty · core → canvas seed · Vertical restructure · sample 3

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 1 · Core diagram → canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/ea82f24b-5842-4b75-a9fe-7e139b7b54b0.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:2:alternative`

Pinned prompt **Restructure core component into canvas** (v1).

## Restructure core component into canvas v1 · sample 2

```
Ghostty: Surface-centered sessions
|
|-- App (src/App.zig): coordination and shared resources
|   |-- surfaces: registry of *apprt.Surface (not owned core values)
|   |-- focused_surface: checked reference; mailbox: UI dispatch queue
|   |   `-- tick -> surfaceMessage -> live Surface.handleMessage()
|   |-- font_grid_set: shared, reference-counted font grids
|   |-- device: optional shared GPU Device; lazily initialized
|   `-- deinit: runtime surfaces first, then shared fonts and device
|
`-- Runtime host (src/apprt.zig): windows / tabs / splits / panes
    |-- apprt.App / apprt.Surface: native actions and session lifecycle
    `-- Surface (src/Surface.zig): runtime-managed terminal widget
        |-- app / rt_app / rt_surface: references, not owned services
        |-- keyboard / mouse / size / focused / visible / child_exited
        |-- config: owned DerivedConfig
        |   `-- updateConfig -> derived I/O and renderer settings
        |-- font_grid_key / metrics -> App.font_grid_set
        |-- io: termio.Termio [I/O + emulation detail]
        |-- io_thread: termio.Thread manager; io_thr: OS thread
        |   `-- drains io.mailbox -> io.queueWrite / resize / config
        |-- renderer_state: renderer.State (shared access bridge)
        |   |-- terminal -> &io.terminal (NOT another terminal)
        |   `-- mutex + demand handoff; preedit and render mouse state
        |-- renderer: GenericRenderer(GraphicsAPI) [frame detail]
        |   `-- borrows App.device and shared font grid
        |-- renderer_thread: manager/mailbox; renderer_thr: OS thread
        |   `-- wakeups -> renderer.updateFrame() / drawFrame()
        |-- optional search worker and terminal inspector
        |-- Input callbacks: key / text / mouse / paste
        |   |-- binding -> local operation OR rt_app.performAction()
        |   |-- encode -> io.terminal modes / keyboard / mouse protocols
        |   `-- queueIo owns messages -> io.mailbox; readonly drops writes
        |-- sizeCallback: pixels + cell metrics + padding -> Size.grid()
        |   |-- queueIo(.resize) -> coalesced Termio.resize()
        |   `-- also directly mails renderer .resize and wakes it
        |-- draw() -> renderer.drawFrame(true) on main thread
        `-- Session lifecycle
            |-- childExited: native UI or terminal text; records exit
            |   `-- normal exit: wait_after_command holds, otherwise close
            |-- close() -> rt_surface.close(needsConfirmQuit())
            `-- deinit: search, renderer, I/O workers stop and join
                |-- I/O exit -> Exec stops child and joins PTY reader
                |-- free renderer before its manager, then I/O resources
                `-- release font reference, preedit/mutex and config
```

```
[Ghostty: Surface-centered sessions]
```

```
Termio: per-Surface I/O and emulation (src/termio/Termio.zig)
|
|-- mailbox: incoming writes, resize and configuration
|   `-- Surface.io_thread drains -> queueWrite -> Backend.queueWrite
|-- backend: Backend.exec = Exec (src/termio/Exec.zig)
|   |-- Subprocess: PTY + configured shell/command; start opens/launches
|   |-- Read workers: POSIX io-gather -> bounded buffers -> io-reader
|   |   `-- Windows instead reads and processes serially
|   `-- reader -> processOutput(bytes); yieldToDemand between batches
|-- terminal_stream: terminal.Stream(StreamHandler)
|   |-- Parser: incremental VT byte interpretation
|   `-- StreamHandler (src/termio/stream_handler.zig)
|       |-- retained APC / DCS protocol state; terminal reference
|       |-- VT operations -> terminal below
|       |-- protocol replies -> termio mailbox -> PTY write path
|       `-- surface_mailbox -> App.mailbox -> live Surface.handleMessage
|-- terminal: Terminal (src/terminal/Terminal.zig); renderer-independent
|   |-- geometry / tabstops / modes / cursor style / colors / title / pwd
|   `-- screens: ScreenSet (src/terminal/ScreenSet.zig)
|       |-- primary Screen; alternate Screen created on demand
|       |   |-- cursor / saved_cursor / selection / charset
|       |   |-- kitty_keyboard / kitty_images / semantic_prompt / dirty
|       |   `-- pages: PageList (src/terminal/PageList.zig)
|       |       |-- ordered pages: scrollback through active screen
|       |       |   `-- rows / cells (src/terminal/page.zig)
|       |       `-- tracked pins: viewport / cursor / selection locations
|       `-- active: reference to selected Screen, not a third Screen
|-- processOutput: lock Surface.renderer_state.mutex
|   |-- queueRender -> renderer wakeup (scheduled while lock is held)
|   `-- terminal_stream.nextSlice(bytes) -> mutate terminal; unlock
`-- resize: coalesced by Surface.io_thread
    |-- under same terminal lock: Backend.resize then Terminal.resize
    |   `-- child redraw cannot be parsed with obsolete dimensions
    `-- renderer mailbox .resize + wakeup -> display geometry
```

```
[Termio: per-Surface I/O and emulatio]
```

```
Renderer: per-Surface frame production (src/renderer/generic.zig)
|
|-- GenericRenderer(GraphicsAPI): Metal or OpenGL at compile time
|   |-- terminal_state: terminal.RenderState (render cache, not emulator)
|   |-- font_shaper + GPU cell/image resources
|   |-- font_grid -> App.font_grid_set shared entry
|   `-- graphics resources -> borrowed App.device; target rt_surface
|-- updateFrame(), scheduled by Surface.renderer_thread
|   |-- Surface.renderer_state.lockDemand()
|   |-- terminal_state.beginUpdate(io.terminal): viewport / dirty state
|   |-- preedit / mouse snapshot; selection / cursor / Kitty image inputs
|   |-- unlockDemand(); terminal_state.endUpdate() outside shared lock
|   `-- RenderState + font grid + shaper -> glyphs / atlas-backed cells
|-- drawFrame() -> graphics API -> host surface presentation
|   `-- also called by Surface.draw() on main thread during resize
`-- Surface.renderer_thread (sibling manager, not owned by renderer)
    |-- wakeup / mailbox / timers -> frame scheduling
    `-- .resize -> renderer display geometry
```

```
[Renderer: per-Surface frame producti]
```
