# Ghostty · Phase 1 canvas · Recursive expansion · sample 3

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 2 · Expand canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/55bf4eb7-f1e9-4f36-aab2-ead60da799d4.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:3:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Restructure core component into canvas v2 · sample 3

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
Termio: Surface-owned session engine (src/termio/Termio.zig)
|
|-- backend: Backend.exec -> owned Exec (src/termio/Exec.zig)
|   |-- subprocess: Subprocess
|   |   |-- PTY + configured shell/command
|   |   `-- start() -> Pty.open + launch
|   |-- threadEnter/threadExit -> manage reader lifetime
|   |   |-- POSIX: io-gather -> bounded rotating buffers -> io-reader
|   |   `-- Windows: blocking read + processing in one loop
|   `-- queueWrite() -> PTY -> child input
|-- terminal_stream: owned terminal.Stream(StreamHandler)
|   `-- nextSlice(bytes) -> handler -> this Termio's Terminal
|-- terminal: owned terminal.Terminal (sole session emulation state)
|   `-- screens: ScreenSet -> owned Screens -> PageLists -> pages
|-- mailbox: owned input / protocol replies / control queue
|   `-- Surface.io_thread drains -> queueWrite -> Backend.queueWrite
|-- config: owned DerivedConfig; size: current renderer.Size
|-- borrowed links: Surface.renderer_state + renderer/surface mailboxes
|   `-- renderer_state.terminal -> &terminal (not a second terminal)
|-- processOutput(bytes): called by Exec reader
|   |-- Lock Surface.renderer_state.mutex
|   |-- handler.queueRender() while locked -> renderer wakeup
|   |-- terminal_stream.nextSlice -> mutate terminal
|   |-- Notify mailbox if handler queued protocol replies
|   `-- Unlock; reader yieldToDemand -> pending renderer snapshot
|-- resize(size): called after Surface.io_thread coalesces requests
|   |-- size.grid(): pixels + cell metrics + padding
|   |-- Under same mutex: Backend.resize then Terminal.resize
|   |   `-- Child redraw cannot be parsed at obsolete dimensions
|   `-- -> renderer mailbox .resize + wakeup
`-- deinit(): backend / terminal / config / mailbox / stream resources
```

```
[Termio: Surface-owned session engine]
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
terminal_stream: Termio-owned Stream(StreamHandler)
|
|-- parser: terminal.Parser (src/terminal/Parser.zig)
|   |-- VT state + parameters/intermediates
|   `-- osc_parser: OSC parsing and payload state
|-- utf8decoder: incremental UTF-8 decode state
|-- handler: owned StreamHandler (src/termio/stream_handler.zig)
|   |-- apc: multipart handler (Kitty graphics)
|   |-- dcs: multipart handler (e.g. XTGETTCAP)
|   |-- kitty_clipboard_grants + optional in-flight write transaction
|   |-- Optional tmux_viewer (compile-time gated)
|   |-- terminal: borrowed &Termio.terminal
|   |   `-- Handler actions -> mutate modes / Screens / pages
|   |-- termio_mailbox: borrowed queue + termio_messaged flag
|   |   `-- Protocol replies -> Termio mailbox -> PTY write path
|   |-- surface_mailbox: routing handle, not an owned Surface
|   |   `-- -> App.mailbox -> hasSurface -> main-thread Surface.handleMessage
|   |-- renderer_state / renderer_mailbox / renderer_wakeup: shared links
|   |   `-- queueRender() -> renderer wakeup; no direct native UI calls
|   `-- size + configuration references/settings
|-- nextSlice(bytes) (src/terminal/stream.zig)
|   `-- UTF-8 / VT decoding -> handler actions
`-- deinit(): parser + handler deinit; release multipart/clipboard state
```

```
[terminal_stream: Termio-owned Stream]
```

```
terminal: Termio-owned Terminal (src/terminal/Terminal.zig)
|
|-- Geometry: rows / cols / pixel size / scrolling_region / tabstops
|-- Protocol/session state: modes / cursor / colors / title / pwd
|   `-- -> Surface input encoding reads negotiated state
`-- screens: ScreenSet (src/terminal/ScreenSet.zig)
    |-- active_key + active: reference into all, not another Screen
    |-- generations: distinguish removed/replaced screen storage
    `-- all: owned Screens; primary eager, alternate lazy
        `-- Each Screen (src/terminal/Screen.zig)
            |-- cursor: position/style + references into pages
            |   `-- page_pin / page_row / page_cell -> PageList storage
            |-- saved_cursor / selection / charset / kitty_keyboard
            |-- kitty_images / semantic_prompt / dirty
            `-- pages: owned PageList (src/terminal/PageList.zig)
                |-- pool: page / node / pin allocation pools
                |-- pages: ordered linked list, history -> active screen
                |   `-- Node: ownership tag + serial + page representation
                |       |-- resident: Page (src/terminal/page.zig)
                |       |   |-- Backing memory: row + cell storage
                |       |   |   `-- Row offsets locate column-ordered cells
                |       |   |-- Styles + grapheme storage/map
                |       |   `-- String allocator + hyperlink map/set
                |       `-- compressed: encoded page + retained virtual mapping
                |           `-- page() restores resident storage on demand
                |-- tracked_pins: maintained locations across page changes
                |   `-- Viewport / cursor / selection pins refer into pages
                |-- viewport + viewport_pin: view over same page list
                `-- Dimensions / scrollback limits / compression progress
```

```
[terminal: Termio-owned Terminal (src]
```
