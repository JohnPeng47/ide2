# Ghostty · core → canvas seed · Vertical restructure · sample 2

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 1 · Core diagram → canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/ea82f24b-5842-4b75-a9fe-7e139b7b54b0.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v1).

## Restructure core component into canvas v1 · sample 1

```
Ghostty: Surface-centered sessions
|-- App [src/App.zig] - shared session coordinator
|   |-- surfaces: registered *apprt.Surface; focused_surface: checked reference
|   |-- mailbox -> tick / drainMailbox / surfaceMessage
|   |   `-- validate registration -> Surface.handleMessage -> runtime UI actions
|   |-- font_grid_set: font.SharedGridSet - shared, reference-counted grids
|   |-- device: ?*renderer.Device - lazily created; borrowed by renderers
|   `-- deinit: runtime surfaces first, then shared fonts and GPU device
|-- apprt.App [src/apprt.zig] - native UI/action boundary
|   `-- Host determines windows, tabs, splits and panes; delivers callbacks
`-- apprt.Surface - runtime wrapper, holds/manages a core Surface
    `-- Surface [src/Surface.zig] - one terminal widget and PTY session
        |-- app / rt_app / rt_surface: references, not owned subcomponents
        |-- config: owned DerivedConfig
        |   `-- updateConfig -> derived settings to I/O and renderer
        |-- keyboard / mouse / size / focused / visible / child_exited / readonly
        |-- Input callbacks: keyCallback / textCallback / mouseButtonCallback
        |   |-- performBindingAction -> local operation or rt_app.performAction
        |   |-- encodeKey -> input.key_encode.encode, using terminal modes
        |   |-- Mouse reports / paste -> protocol-aware encoders
        |   `-- queueIo owns messages; readonly discards writes -> io.queueMessage
        |-- sizeCallback -> resize: pixels + cell metrics + padding -> Size.grid
        |   |-- queueIo(.resize) -> io_thread coalesces -> io.resize
        |   `-- ALSO renderer_thread mailbox .resize + wakeup (direct path)
        |-- io: termio.Termio - owns session state and transport [I/O detail]
        |   |-- terminal: terminal.Terminal [src/terminal/Terminal.zig]
        |   |   |-- Geometry / tabstops / modes / colors / title / pwd / cursor style
        |   |   `-- screens: ScreenSet [src/terminal/ScreenSet.zig]
        |   |       |-- primary Screen; alternate Screen allocated on demand
        |   |       |   |-- cursor / saved_cursor / selection / charset / kitty_keyboard
        |   |       |   |-- kitty_images / semantic_prompt / dirty
        |   |       |   `-- pages: PageList [src/terminal/PageList.zig]
        |   |       |       |-- Ordered pages: history through active screen
        |   |       |       |   `-- Rows and cells [src/terminal/page.zig]
        |   |       |       `-- Tracked pins: viewport, cursor and selection locations
        |   |       `-- active: *Screen -> selected owned screen (not another copy)
        |   |-- terminal_stream: Stream(StreamHandler) - parser and handler state
        |   |-- backend: Backend.exec -> Exec -> subprocess / PTY
        |   `-- mailbox + derived I/O config
        |-- io_thread: termio.Thread + io_thr: OS thread (Surface-owned peers of io)
        |   `-- drainMailbox -> io.queueWrite; coalesced resize -> io.resize
        |-- renderer_state: renderer.State [src/renderer/State.zig]
        |   |-- terminal: pointer to io.terminal, NOT another emulator
        |   |-- mutex protects referenced data, preedit and render-relevant mouse state
        |   `-- lockDemand / unlockDemand / yieldToDemand: anti-starvation handoff
        |-- renderer: GenericRenderer(GraphicsAPI) [renderer detail]
        |   |-- terminal_state: terminal.RenderState - render snapshot, not emulator
        |   `-- borrows App.device and font grid held via Surface.font_grid_key
        |-- renderer_thread: renderer.Thread + renderer_thr: OS thread
        |   `-- wakeups / timers -> renderer.updateFrame / drawFrame
        |-- draw -> renderer.drawFrame(true), also callable on main thread
        |-- Optional search worker and inspector
        `-- Lifecycle methods
            |-- init constructs resources, then starts renderer and I/O threads
            |-- childExited: native UI or terminal text; normal exit obeys wait_after_command
            |   `-- Abnormal short-lived exit reports error and holds instead of auto-close
            |-- close -> rt_surface.close(needsConfirmQuit()) -> runtime teardown
            `-- deinit: stop search; join renderer, then I/O (including PTY reader)
                `-- Free renderer before manager; free I/O, input, mutex, font ref, config
```

```
[Ghostty: Surface-centered sessions]
```

```
Termio session internals [src/termio/Termio.zig]
|-- terminal: owned Terminal -> see central containment tree
|-- terminal_stream: terminal.Stream(StreamHandler)
|   |-- Parser: bytes -> VT operations [src/terminal/stream.zig]
|   `-- StreamHandler [src/termio/stream_handler.zig]
|       |-- Stateful APC / DCS / multi-part protocol handling
|       |-- terminal pointer -> mutates the owned Terminal
|       |-- Protocol replies -> termio mailbox -> PTY write path
|       |-- surface_mailbox -> App.mailbox -> checked Surface.handleMessage
|       `-- queueRender -> renderer_thread wakeup (no direct worker UI calls)
|-- backend: Backend.exec -> Exec [src/termio/Exec.zig]
|   |-- subprocess: Subprocess; start -> open PTY and launch shell/command
|   |-- Read lifecycle: POSIX io-gather -> bounded buffers -> io-reader
|   |   |-- io-reader -> Termio.processOutput(bytes)
|   |   `-- Windows: read and process serially instead
|   `-- threadExit -> stop child; stop and join reader (which joins gather)
|-- mailbox: termio.Mailbox + owned DerivedConfig
|-- queueMessage(msg) -> mailbox send + notify
|   `-- Surface.io_thread drains -> queueWrite -> Backend.queueWrite -> PTY
|-- processOutput(bytes)
|   |-- Lock Surface.renderer_state.mutex
|   |-- Schedule render while locked; terminal_stream.nextSlice(bytes)
|   |-- Notify I/O mailbox if parser queued protocol replies
|   `-- Unlock; read loop yieldToDemand gives snapshot waiters a turn
`-- resize(size), called after Surface.io_thread coalesces requests
    |-- Under same terminal lock: Backend.resize THEN Terminal.resize
    |   `-- Child redraw cannot be parsed with obsolete dimensions
    `-- renderer_thread mailbox .resize + wakeup (second resize path)
```

```
[Termio session internals [src/termio]
```

```
Rendering: Surface-owned renderer and scheduler
|-- renderer: GenericRenderer(GraphicsAPI) [src/renderer/generic.zig]
|   |-- terminal_state: terminal.RenderState - derived snapshot
|   |-- font_shaper / shaping cache / image state / GPU frame resources
|   |-- font_grid reference -> App.font_grid_set (Surface holds grid reference)
|   |-- GraphicsAPI: compile-time Metal or OpenGL; borrows App.device
|   |-- updateFrame(Surface.renderer_state)
|   |   |-- lockDemand: read shared Terminal, viewport, dirty flags
|   |   |-- terminal_state.beginUpdate; copy preedit / mouse / image inputs
|   |   |-- unlockDemand; terminal_state.endUpdate outside shared lock
|   |   `-- Snapshot + font grid + shaper -> glyphs / atlas-backed cells
|   |       `-- Selection, cursor, preedit and Kitty placements contribute to frame
|   `-- drawFrame -> graphics API -> host surface presentation
|       `-- Surface.draw can call drawFrame(true) on the main thread
`-- renderer_thread: renderer.Thread [src/renderer/Thread.zig] - sibling of renderer
    |-- Owns mailbox / wakeup / timers; borrows renderer and shared State
    |-- I/O output wakeup -> updateFrame / drawFrame scheduling
    `-- .resize from Surface AND Termio -> display geometry update
```

```
[Rendering: Surface-owned renderer an]
```
