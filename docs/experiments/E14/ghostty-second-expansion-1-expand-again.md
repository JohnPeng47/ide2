# Ghostty · Phase 2 sample 2 · Recursive expansion · sample 1

[E14 · Turn a core tree into a navigable canvas](../E14.md) · [Experiment overview](../README.md)

Phase 3 · Second expansion · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/af96d038-903f-459d-8072-31a8eb33eaca.json) · Cell `a46e491f-784a-4c4e-9b6e-a85356723da3:1:alternative`

Pinned prompt **Restructure core component into canvas** (v2).

## Ghostty · P3 sample 1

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
|-- backend: Backend (src/termio/backend.zig)
|   `-- exec: Exec -> owns Subprocess and its PTY [expanded]
|-- terminal_stream: terminal.Stream(StreamHandler)
|   |-- parser + UTF8Decoder: incremental byte interpretation
|   `-- handler: StreamHandler (src/termio/stream_handler.zig)
|       |-- Owned APC / DCS / clipboard transaction and grant state
|       |-- terminal reference -> &this Termio.terminal
|       |-- Protocol replies -> mailbox -> PTY write path
|       |-- surface_mailbox -> App.mailbox -> checked main-thread dispatch
|       `-- queueRender() -> renderer wakeup (no direct native UI calls)
|-- terminal: terminal.Terminal (src/terminal/Terminal.zig)
|   |-- Geometry + protocol/session state (modes / colors / title / pwd)
|   `-- screens: ScreenSet -> owned Screens -> PageLists [expanded]
|-- mailbox: input writes / protocol replies / control messages
|   `-- Surface.io_thread drains -> queueWrite -> Backend.queueWrite
|-- config: owned DerivedConfig; size: current renderer.Size
|-- renderer_state: borrowed Surface.renderer_state (not another Terminal)
|-- renderer_mailbox / renderer_wakeup / surface_mailbox: cross-thread routes
|-- thread_enter_state: temporary owned startup config
|-- processOutput(bytes), invoked by Exec reader
|   |-- Lock Surface.renderer_state.mutex
|   |-- Schedule queueRender while locked, then terminal_stream.nextSlice
|   `-- Unlock; reader yieldToDemand lets pending renderer snapshot proceed
|-- resize(size), invoked after io_thread coalescing
|   |-- size.grid(): reconcile pixels, cell metrics and padding
|   |-- Under same terminal mutex: Backend.resize then Terminal.resize
|   |   `-- Child redraw cannot be parsed with obsolete terminal dimensions
|   `-- -> renderer mailbox .resize + wakeup
`-- threadEnter / threadExit -> Backend lifecycle
    `-- Exec runtime handles live in Termio.ThreadData.backend.exec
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
Termio backend.exec: Exec (src/termio/Exec.zig)
|
|-- subprocess: Subprocess (owned)
|   |-- arena / cwd / env / args: launch configuration
|   |-- grid_size / screen_size
|   |-- pty: ?Pty; process: ?Process
|   |   `-- Process = Command (fork_exec) or Flatpak host command
|   |-- start() -> Pty.open + configured command launch
|   |-- resize() -> PTY geometry update
|   `-- stop() -> terminate/reap as needed; clear process
|-- threadEnter() -> start subprocess; initialize td.backend.exec
|   `-- Runtime state is held by I/O-thread Termio.ThreadData, not Exec
|       |-- write_stream + write_queue + pooled 64-byte write requests
|       |-- process watcher / start time / exited flag
|       |   `-- processExitCommon -> Surface mailbox .child_exited
|       |-- termios timer (POSIX) -> terminal password-input state
|       `-- read_thread handle + quit pipe + PTY read fd
|           |-- POSIX io-reader owns Pipeline and spawns/joins io-gather
|           |   |-- Pipeline: four 64-KiB rotating buffers
|           |   |-- Ring metadata mutex + batch_ready / slot_free conditions
|           |   |-- io-gather: PTY reads -> publish batches; bounded backpressure
|           |   `-- io-reader: batches -> Termio.processOutput -> terminal stream
|           |-- Windows: blocking read -> processOutput in one serial loop
|           `-- After parsing: renderer_state.yieldToDemand (terminal unlocked)
|-- queueWrite(data, linefeed)
|   |-- -> td write pool/queue -> PTY -> child; skip if exited
|   `-- Optional CR-to-CRLF conversion; completions recycle requests
`-- threadExit(td)
    |-- Record external exit if observed; stop subprocess first
    |-- Signal quit pipe; Windows also cancels blocking read
    `-- Join io-reader (which joins POSIX io-gather); td.deinit frees handles
```

```
[Termio backend.exec: Exec (src/termi]
```

```
Termio.terminal: Terminal (src/terminal/Terminal.zig)
|
|-- Geometry: rows / cols / pixel dimensions / scrolling_region / tabstops
|-- Protocol/session state: modes / colors / title / pwd / mouse flags
|-- Terminal-level cursor state (screen coordinates live in Screen.cursor)
|-- screens: ScreenSet (src/terminal/ScreenSet.zig)
|   |-- all: owned Screen pointers; primary eager, alternate lazy
|   |   `-- Screen (src/terminal/Screen.zig)
|   |       |-- cursor: coordinates / style / pending_wrap / hyperlink state
|   |       |   `-- page_pin / page_row / page_cell -> current page storage
|   |       |-- saved_cursor / selection
|   |       |-- charset / protected_mode / kitty_keyboard
|   |       |-- kitty_images / semantic_prompt / dirty
|   |       `-- pages: PageList (src/terminal/PageList.zig) [expanded]
|   |           `-- Linked nodes -> resident/compressed Page storage [expanded]
|   |-- active + active_key: alias into all, not a separately owned Screen
|   `-- generations: distinguish replaced screen storage
|-- resize() -> Screen/PageList geometry and reflow
|-- StreamHandler operations -> mutate this Terminal and its active Screen
|-- Renderer -> samples viewport/cells/dirty state under Surface mutex
`-- deinit() -> ScreenSet destroys Screens -> Screen releases PageList storage
```

```
[Termio.terminal: Terminal (src/termi]
```

```
Screen.pages: PageList (src/terminal/PageList.zig)
|
|-- pool: MemoryPool, held by this PageList
|   |-- nodes: reusable linked-list nodes
|   |-- pages: page-aligned standard backing buffers
|   `-- pins: allocated tracked Pin objects
|-- pages: ordered doubly linked list, history through active screen
|   `-- Node
|       |-- prev / next / serial: links and reference generation
|       |-- owned: pool or heap; determines backing-memory release
|       `-- data: tagged storage representation
|           |-- resident: Page -> directly accessible backing [expanded]
|           `-- compressed: compression.Page (compress/Page.zig)
|               |-- page: complete Page metadata + retained virtual mapping
|               `-- encoded: owned LZ4 bytes; alloc frees these, not mapping
|-- tracked_pins: set of maintained *Pin references
|   |-- Pin: node + x/y + garbage flag; allocated from pool.pins
|   `-- -> Cursor and selection refer here; page changes update tracked pins
|-- viewport: active / top / pin
|   `-- viewport_pin: preallocated tracked pin; cached row offset
|-- rows / cols / total_rows / limits: geometry and scrollback bounds
|-- page_serial / page_serial_epoch: reference validity bookkeeping
|-- page_compression / recycle_node / grow_hints: storage maintenance state
|-- resize() -> reflow/replace page storage and maintain tracked locations
|-- compress() -> encode eligible pages; discard physical backing, retain mapping
|-- Node.page() -> restore compressed data before returning accessible Page
|   `-- -> Recommit mapping, decode bytes, free encoded copy; become resident
`-- deinit() -> free tracking map; release pages/nodes, then destroy pools
```

```
[Screen.pages: PageList (src/terminal]
```

```
Node's terminal Page layout (src/terminal/page.zig)
|
|-- Page metadata: size / capacity / dirty + offsets and allocator state
|-- memory: one contiguous, page-aligned backing block
|   |-- Row array: logical top-to-bottom order
|   |   `-- Row: cells offset / wrap / content flags / dirty
|   |       `-- -> Locates this row's column-ordered Cell span
|   |-- Cell storage: spans need not be in row order
|   |   `-- Cell: content / style_id / width / protection / hyperlink flags
|   |-- StyleSet storage: page-local styles referenced by Cell.style_id
|   |-- Grapheme storage
|   |   |-- grapheme_map: cell offset -> grapheme allocation offset
|   |   `-- grapheme_alloc: additional codepoints for multi-codepoint cells
|   |-- Hyperlink storage
|   |   |-- hyperlink_map: cell offset -> hyperlink ID
|   |   `-- hyperlink_set: reference-counted links -> strings in string_alloc
|   `-- string_alloc storage: shared UTF-8 strings used by page metadata
|-- rows / cells / styles / maps / allocators: views into this block
|   `-- Offsets resolve against memory; not separately owned row/cell heaps
|-- initBuf() -> initializes metadata over caller-supplied zeroed backing
|   `-- PageList node's pool/heap tag controls release of that backing
|-- Compressed node -> retains this metadata and virtual range, not readable bytes
|   `-- Node.page() must restore before row/cell access
`-- Renderer snapshot -> copies live page-backed content under Surface mutex
```

```
[Node's terminal Page layout (src/ter]
```
