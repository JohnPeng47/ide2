# Ghostty · Phase 1 canvas · Recursive expansion · sample 1

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 2 · Expand canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/55bf4eb7-f1e9-4f36-aab2-ead60da799d4.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Restructure core component into canvas v2 · sample 1

```
Ghostty: Surface-centered session system
|
|-- Core App (src/App.zig)
|   |-- surfaces: registered *apprt.Surface; focused_surface: checked reference
|   |-- mailbox: worker-to-main-thread messages
|   |   `-- tick -> drainMailbox -> hasSurface -> Surface.handleMessage
|   |-- font_grid_set: shared, reference-counted font grids
|   |-- device: optional app-owned GPU device, borrowed by renderers
|   `-- deinit: runtime surface cleanup before shared fonts and device
|
`-- Runtime-managed surface hosts (apprt.Surface; src/apprt.zig)
    |-- Runtime chooses window/tab/split/pane; delivers events
    `-- Core Surface (src/Surface.zig): owns one terminal session
        |-- app / rt_app / rt_surface: borrowed references, not owned hosts
        |-- config: owned DerivedConfig
        |   `-- updateConfig -> derived settings to I/O and renderer mailboxes
        |-- keyboard / mouse / size / focused / visible / child_exited
        |-- keyCallback / textCallback / mouseButtonCallback
        |   |-- Binding action -> local operation or rt_app.performAction
        |   |-- Encode key/mouse/paste using io.terminal protocol state
        |   `-- queueIo -> io.queueMessage; takes ownership; readonly drops writes
        |-- sizeCallback -> resize: pixels + cell metrics + padding
        |   `-- -> queueIo(.resize) AND renderer mailbox .resize + wakeup
        |-- io: termio.Termio (src/termio/Termio.zig)
        |   |-- backend: Backend.exec -> Exec -> subprocess + PTY
        |   |-- terminal_stream: terminal.Stream(StreamHandler)
        |   |-- terminal: terminal.Terminal (the sole emulation state)
        |   `-- mailbox / derived config / current size
        |-- io_thread: termio.Thread manager; io_thr: OS thread
        |   `-- drainMailbox -> io.queueWrite; coalesces resize requests
        |-- renderer_state: renderer.State (src/renderer/State.zig)
        |   |-- terminal -> &io.terminal; NOT another owned terminal
        |   |-- mutex + preedit + renderer-facing mouse state
        |   `-- lockDemand / unlockDemand / yieldToDemand: fairness handoff
        |-- renderer: GenericRenderer(GraphicsAPI)
        |   `-- Own frame state; borrow App device and shared font grid
        |-- renderer_thread: renderer.Thread manager; renderer_thr: OS thread
        |   `-- Wakeups/timers -> renderer.updateFrame / drawFrame
        |-- draw() -> renderer.drawFrame(true), also from main thread
        |-- Optional search worker and inspector
        |-- childExited(): record exit; native UI or terminal text
        |   |-- Abnormally short run -> report and return, keep surface open
        |   `-- Normal exit: wait_after_command holds; otherwise close()
        |-- close() -> rt_surface.close(needsConfirmQuit())
        |   `-- Runtime close lifecycle -> Surface.deinit()
        `-- deinit(): ordered release
            |-- Stop/join search, then renderer thread, then I/O thread
            |-- I/O thread exit -> Exec stops child and joins PTY reader
            |-- Free renderer before renderer_thread, then I/O resources
            `-- Release input/preedit/mutex/config; deref App font grid
```

```
[Ghostty: Surface-centered session sy]
```

```
Termio: session I/O and emulation (src/termio/Termio.zig)
|
|-- backend: Backend.exec -> Exec (expanded separately)
|   |-- Owns Subprocess; threadEnter/threadExit manage reader lifetime
|   `-- -> Exec.queueWrite / resize; thread resources live in I/O thread
|-- terminal_stream: terminal.Stream(StreamHandler)
|   |-- VT parser -> handler operations
|   `-- StreamHandler (src/termio/stream_handler.zig)
|       |-- Owns multipart APC/DCS/clipboard protocol state
|       |-- terminal reference -> mutate this Termio's Terminal
|       |-- Protocol replies -> Termio mailbox -> PTY write path
|       |-- surface_mailbox -> App.mailbox -> checked main-thread dispatch
|       `-- queueRender() -> renderer wakeup (no direct native UI calls)
|-- terminal: terminal.Terminal (expanded separately)
|   |-- Geometry + protocol/session state: modes / colors / title / pwd
|   `-- screens: owns ScreenSet -> Screens -> PageLists
|-- config: owned DerivedConfig; size: current renderer.Size
|-- mailbox: input writes / protocol replies / control messages
|   `-- Surface's io_thread drains -> queueWrite -> Backend.queueWrite
|-- renderer_state / renderer_mailbox / wakeup: shared references and handles
|   `-- -> Surface terminal mutex and renderer scheduling; no second Terminal
|-- processOutput(bytes), invoked by Exec reader
|   |-- Lock Surface.renderer_state.mutex
|   |-- Schedule queueRender while locked, then terminal_stream.nextSlice
|   `-- Unlock; reader yieldToDemand lets pending renderer snapshot proceed
`-- resize(size), invoked after io_thread coalescing
    |-- size.grid(): reconcile pixels, cell metrics and padding
    |-- Under same terminal mutex: Backend.resize then Terminal.resize
    |   `-- Child redraw cannot be parsed with obsolete terminal dimensions
    `-- -> renderer mailbox .resize + wakeup
```

```
[Termio: session I/O and emulation (s]
```

```
Renderer: per-Surface frame preparation and presentation
|
|-- GenericRenderer(GraphicsAPI) (src/renderer/generic.zig)
|   |-- terminal_state: owned terminal.RenderState snapshot
|   |-- font_shaper / prepared cells / image and GPU resources
|   |-- font_grid: borrowed App shared grid (glyph atlas/cache)
|   |-- Graphics API uses borrowed App.device
|   |   `-- Compile-time Metal or OpenGL (src/renderer.zig)
|   |-- updateFrame(Surface.renderer_state)
|   |   |-- lockDemand() -> shared Terminal + viewport + dirty state
|   |   |-- May scroll viewport / advance Kitty animations while locked
|   |   |-- terminal_state.beginUpdate + copy preedit/mouse/image data
|   |   |-- unlockDemand() -> terminal_state.endUpdate() outside lock
|   |   `-- Snapshot + shaping + atlas -> cells, selection, cursor, images
|   `-- drawFrame() -> Graphics API -> runtime host surface
|
`-- Scheduling: sibling Surface.renderer_thread (src/renderer/Thread.zig)
    |-- Mailbox / wakeups / timers drive updateFrame and drawFrame
    |   `-- Incoming .resize updates display geometry
    |-- I/O queueRender -> wakeup; frame reads shared state under mutex
    |-- Surface.draw() -> drawFrame(true) can run on main thread
    `-- Teardown: join renderer thread, then free renderer before its manager
```

```
[Renderer: per-Surface frame preparat]
```

```
Exec implementation (src/termio/Exec.zig)
|
|-- backend.exec: Exec (owned by Termio)
|   |-- subprocess: Subprocess
|   |   |-- arena / cwd / env / args
|   |   |-- grid_size / screen_size
|   |   |-- pty: ?Pty; process: ?Process
|   |   |   `-- Command or FlatpakHostCommand
|   |   `-- start() -> Pty.open + command launch
|   |-- initTerminal(t) -> seed pwd; initialize backend geometry from t
|   |-- queueWrite(td) -> pooled async writes; skip after child exit
|   `-- threadExit(td) -> stop child, signal quit, join reader
|
`-- I/O-thread stack: CallbackData.data (NOT an Exec field)
    `-- Termio.ThreadData.backend.exec: Exec.ThreadData
        |-- process watcher / start / exited
        |   `-- processExitCommon -> surface_mailbox(.child_exited)
        |-- write_stream / write_queue / write_pool
        |   `-- Each Write owns stable request + buffer; completion recycles
        |-- termios_timer + cached terminal-driver mode
        `-- read_thread / quit pipe / PTY fd
            |-- POSIX io-reader stack
            |   |-- Pipeline: rotating buffers + lengths + head/tail/count
            |   |   `-- mutex / batch_ready / slot_free / idle pipe
            |   |-- io-gather -> read/poll PTY; fill pipeline; observe quit
            |   `-- consume batch -> Termio.processOutput; yieldToDemand
            |       `-- Reader joins gather thread before returning
            `-- Windows: blocking read -> processOutput; yieldToDemand
```

```
[Exec implementation (src/termio/Exec]
```

```
Terminal: owned emulation state (src/terminal/Terminal.zig)
|
|-- rows / cols / pixel dimensions / scrolling_region / tabstops
|-- modes / colors / title / pwd / dirty flags
|-- cursor: shared appearance defaults (not screen position)
`-- screens: ScreenSet (src/terminal/ScreenSet.zig)
    |-- active_key + active: alias into all, not another Screen
    |-- generations: detects removed/replaced screen storage
    `-- all: owned primary Screen (eager) + alternate Screen (lazy)
        `-- Screen (src/terminal/Screen.zig)
            |-- cursor / saved_cursor: screen position, pen, wrap state
            |   `-- cursor.page_pin / page_row / page_cell -> pages
            |-- selection: tracked endpoints -> pages.tracked_pins
            |-- charset / protected_mode / kitty_keyboard
            |-- kitty_images (when enabled) / semantic_prompt / dirty
            `-- pages: PageList (src/terminal/PageList.zig)
                |-- pool + limits + desired rows/cols + total_rows
                |-- viewport + viewport_pin; tracked_pins: PinSet
                |   `-- Cursor / selection / viewport locations track edits
                `-- pages: ordered doubly-linked nodes, history -> active
                    `-- Node: links / serial / allocation ownership
                        `-- data: resident Page OR compressed page
                            |-- Compressed: encoded copy; retains Page virtual mapping
                            `-- Page metadata/backing (src/terminal/page.zig)
                                |-- memory: contiguous page-aligned backing
                                |-- rows: ordered Row metadata -> cell offsets
                                |-- cells: column-ordered within each row
                                |-- grapheme allocator + cell-to-grapheme map
                                |-- styles + hyperlink map/set + string allocator
                                `-- size / capacity / dirty
```

```
[Terminal: owned emulation state (src]
```
