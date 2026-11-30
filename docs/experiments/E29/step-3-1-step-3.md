# Ghostty · step 3 canvas · Target style · Astra/high · sample 1

[E29 · Expand selected diagrams in place](../E29.md) · [Experiment overview](../README.md)

From step 3 canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/8bbbdd0d-8f3f-4e3c-9b4d-55266b6dd176.json) · Cell `970d01e5-6e61-4ec3-8612-5bea946d95f5:1:alternative`

Pinned prompt **Ghostty target-style expansion** (v1).

## Ghostty · from step 3 · sample 1

```
Surface: one terminal session
|
|-- app / rt_app / rt_surface: borrowed references
|   |-- surfaceMailbox(): address -> App.mailbox
|   `-- close() -> rt_surface.close(needsConfirmQuit())
|
|-- config: owns DerivedConfig -> [A]
|   |-- arena / font / keybind / clipboard / links
|   |-- config_conditional_state / id / focused / visible / readonly
|   |-- child_exited / command_timer
|   `-- font_grid_key / font_size / font_metrics / font_size_adjusted
|       `-- size: renderer.Size                  pixels, cells and padding
|
|-- keyboard / mouse: owns input state -> [B]
|   |-- keyboard: Keyboard
|   |   |-- sequence_set / table_stack: borrowed config bindings
|   |   `-- sequence_queued: owns WriteReq buffers; last_trigger
|   |-- pressed_key / last_binding_trigger: Surface fields
|   `-- mouse: Mouse
|       |-- click_state / mods / event_point / pending_scroll_x/y
|       `-- selection_gesture / pressure_stage / hidden / over_link / link_point
|
|-- renderer_state: owns renderer.State        shared access bridge
|   |-- mutex: Surface-allocated; demand / handoff_gen: atomics
|   |-- terminal: borrowed -> io.terminal; inspector: borrowed -> inspector
|   `-- preedit: owns codepoints; mouse: point / mods
|-- io / renderer: owns engines and worker controllers
|   |-- io: owns termio.Termio                 see io diagram
|   |-- io_thread: owns termio.Thread; io_thr: worker handle
|   |   `-- loop / stop / coalesce / scroll / sync_reset -> [C]
|   |-- renderer: owns GenericRenderer        see renderer diagram
|   `-- renderer_thread: owns renderer.Thread; renderer_thr: worker handle
|       `-- mailbox / loop / wakeup / draw_now / cursor timer / compression
|
`-- search / inspector: optional owned observers
    |-- search: Search
    |   |-- state: owns terminal.search.Thread; thread: worker handle
    |   |   `-- mailbox / refresh / search / notify_state / opts
    |   `-- searchCallback_() -> renderer highlights and Surface messages
    `-- inspector: Inspector
        |-- mouse: inspection state; gui: widgets.surface.Inspector
        `-- gui -> key history / VT recording / renderer information

Surface owns workers, not the App or host UI. Worker joins precede shared-state destruction.
Source: src/Surface.zig
src/renderer/State.zig
src/inspector/Inspector.zig
```

```
[Surface: one terminal session]
```

```
io: owned termio.Termio
|
|-- backend: owns Backend.exec -> Exec          see exec diagram
|   `-- initTerminal(): borrows terminal; threadEnter(): fills worker data
|-- terminal: owns terminal.Terminal           see terminal diagram
|   `-- screens / modes / colors / geometry    authoritative emulator
|
|-- terminal_stream: owns terminal.Stream(StreamHandler) -> [D]
|   |-- parser: Parser                        retained parsing state
|   `-- handler: owns StreamHandler
|       |-- apc / dcs: protocol state; tmux_viewer: optional owned viewer
|       |-- kitty_clipboard_grants / kitty_clipboard_write: owned state
|       |-- terminal / size / termio_mailbox: borrowed sibling pointers
|       |-- renderer_state / renderer_mailbox / renderer_wakeup: borrowed
|       `-- surface_mailbox / termio_messaged / seen_title
|
|-- mailbox / config / size: IO state
|   |-- mailbox: owns termio.Mailbox           Surface selects spsc mode
|   |   `-- queueMessage(msg, mutex) -> send() -> notify()
|   |-- config: owns DerivedConfig; size: renderer.Size
|   |   `-- colors / cursor defaults / image limits / protocol settings
|   `-- last_cursor_reset: optional timestamp
|
|-- thread_enter_state: optional owned ThreadEnterState
|   `-- arena / initial input                  released after startup attempt
`-- renderer_state / renderer_mailbox / renderer_wakeup / surface_mailbox
    `-- borrowed endpoints                     no extra Surface queue

Termio owns the emulator and stream; ThreadData belongs to the IO worker stack.
Terminal access is serialized by the borrowed renderer_state mutex.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/termio/Thread.zig
```

```
[io: owned termio.Termio]
```

```
renderer: GenericRenderer(GraphicsAPI)
|
|-- terminal_state: owns terminal.RenderState -> [G]
|   |-- terminal_state_frame_count            periodic capacity reset
|   `-- search_matches / search_selected_match: owns message arenas
|       `-- search_matches_dirty              rebuild highlight rows
|-- font_grid: borrowed SharedGrid; grid_metrics
|   |-- font_shaper / font_shaper_cache: owned
|   `-- setFontGrid(): replacement from renderer.Thread
|
|-- cells: owns cell.Contents                 reusable render data
|   |-- cells_rebuilt / images_rebuilt
|   `-- uniforms / custom_shader_uniforms / size / scrollbar
|-- images: owns ImageState; bg_image: optional owned image
|   |-- images map / kitty_placements / overlay_placements
|   `-- placement and storage generations / kitty_animation_next_ms
|
|-- api / draw_mutex: per-surface graphics state -> [F]
|   |-- api: owns GraphicsAPI; device: borrowed App-scoped dependency
|   |-- swap_chain: optional owned SwapChain; shaders: owned Shaders
|   |-- latest_frame / display_link / display_realized
|   |-- draw_mutex: owned mutex               update and draw exclusion
|   `-- health / presentation_health: atomics
|
`-- config: owns DerivedConfig; surface_mailbox: borrowed address
    |-- focused / visible / custom_shader_focused_changed
    `-- updateFrame() / drawFrame() / changeConfig() / deinit()

The snapshot is not the terminal. Rendering borrows a ref-counted font grid and App device.
The draw mutex is distinct from renderer.State.mutex.
Source: src/renderer/generic.zig
src/renderer/image.zig
src/renderer/Thread.zig
```

```
[renderer: GenericRenderer(GraphicsAP]
```

```
Outside Surface: application and host services
|
|-- App: borrowed by Surface -> [H]
|   |-- surfaces: owns registry of runtime surface pointers
|   |-- focused / focused_surface / first / config_conditional_state
|   |-- mailbox: owns application queue
|   |   `-- surface_message: Surface address + message
|   |-- font_grid_set: owns font.SharedGridSet
|   |   |-- map[key]: owns stable SharedGrid pointer + ref count
|   |   |-- font_lib / font_discover / lock
|   |   `-- SharedGrid: shared across matching surfaces
|   |       |-- resolver: owns fallback collection; metrics
|   |       |-- codepoints / glyphs: owns caches
|   |       `-- atlas_grayscale / atlas_color: owns atlases; lock: RwLock
|   `-- device: optional owned renderer.Device
|
`-- apprt.runtime / host
    |-- windows / tabs / splits                 outside core Surface
    |-- input / geometry callbacks -> Surface
    |-- performAction()                         titles, notifications, scrollbar
    |-- clipboard requests / completion / URL opening
    `-- rt_surface.close(confirm)               host destruction boundary

App owns shared services; Surface does not own native layout.
App shutdown deinitializes registered runtime surfaces before grids and device.
Source: src/App.zig
src/apprt.zig
src/font/SharedGridSet.zig
src/font/SharedGrid.zig
```

```
[Outside Surface: application and hos]
```

```
Exec backend: child and PTY resources
|
|-- subprocess: owns Subprocess -> [E]
|   |-- arena / cwd / env / args                command and integration setup
|   |-- grid_size / screen_size                cached pty geometry
|   `-- pty: ?Pty; process: ?Process
|       `-- fork_exec: Command | flatpak: FlatpakHostCommand
|
|-- initTerminal(t): borrowed Termio terminal
|   `-- setPwd(cwd); read t.cols / t.rows       initial geometry only
|
`-- threadEnter(io, td): borrowed worker-local ThreadData
    `-- td.backend.exec: owns Exec.ThreadData   not an Exec field
        |-- process / process_wait_c / start / exited
        |-- write_stream / write_queue / write_pool
        |   `-- Write: request + 64-byte buffer  stable until completion
        |-- termios_timer / termios_mode        password-mode polling
        `-- read_thread / read_thread_pipe / read_thread_fd
            `-- ReadThread.threadMainPosix(): owns local Pipeline
                |-- bufs: 4 x 64 KiB; head / tail / count / lens
                |-- mutex / batch_ready / slot_free
                |-- done / bridging / idle_read_fd / idle_write_fd
                `-- gather_thread: borrows Pipeline; reader parses batches

Subprocess owns the child and PTY; worker-local data owns asynchronous machinery.
The POSIX gather/parse pipeline is not the Windows blocking-read path.
Source: src/termio/Exec.zig
src/termio/Termio.zig
```

```
[Exec backend: child and PTY resource]
```

```
terminal: Termio-owned terminal.Terminal
|
|-- screens: owns ScreenSet -> [I]
|   |-- all: EnumMap(Key, *Screen)              owns initialized screens
|   |   |-- primary: eager; alternate: lazy
|   |   `-- Screen                             see screen diagram
|   |       `-- pages: PageList                see page-storage diagram
|   |-- active_key / active                    selector and borrowed alias
|   `-- generations[key]                      storage invalidation counters
|
|-- modes / flags / colors                    emulator policy and dirty state
|   |-- tabstops / scrolling_region
|   |-- rows / cols / width_px / height_px
|   `-- title / pwd: owned strings; previous_char
|-- cursor: Terminal.Cursor                   appearance defaults, not location
|   `-- is_default / default_style / default_blink
|
|-- glyph_glossary: owned; kitty_dnd: optional owned protocol state
|   `-- editing / scrolling / resize <- StreamHandler, Termio, Surface
`-- compress(mode) -> screens.get(.primary).pages.compress(mode)
    `-- compressionActivity()                  scheduler activity token

Screen owns page coordinates; Terminal.cursor owns appearance policy.
Parser, UI, IO and renderer mutations share the Surface lock; there is no single terminal writer.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
```

```
[terminal: Termio-owned terminal.Term]
```

```
Screen: owned by ScreenSet.all
|
|-- pages: owns PageList -> [J]                see page-storage diagram
|   `-- no_scrollback                         suppress history despite capacity
|
|-- cursor: Cursor
|   |-- x / y / cursor_style / pending_wrap / protected
|   |-- style / style_id                       current page style reference
|   |-- hyperlink_id / hyperlink_implicit_id
|   |   `-- hyperlink: optional owned Hyperlink
|   |-- semantic_content / semantic_content_clear_eol
|   `-- page_pin: tracked; page_row / page_cell: borrowed resident pointers
|-- saved_cursor: ?SavedCursor                 saved values, not live page pointers
|   `-- x / y / style / protected / pending_wrap / origin / charset
|
|-- selection: ?Selection                     owns tracked boundary registrations
|   `-- bounds -> pages.tracked_pins
|-- charset: CharsetState
|   `-- charsets / gl / gr / single_shift      character mapping selectors
|
`-- kitty_keyboard / kitty_images / semantic_prompt / protected_mode / dirty
    |-- kitty_keyboard: KeyFlagStack
    |-- kitty_images: owns ImageStorage        when graphics are compiled in
    `-- dirty.selection                       selection redraw state

Cursor style and hyperlink IDs are page-local. A tracked pin is not a permanent row pointer.
Source: src/terminal/Screen.zig
src/terminal/ScreenSet.zig
```

```
[Screen: owned by ScreenSet.all]
```

```
PageList: owned by Screen.pages
|
|-- pages: owns doubly linked List -> [K]
|   `-- Node: prev / next / serial / owned / data
|       |-- owned: pool | heap                 backing allocation provenance
|       `-- data: resident Page | compressed compression.Page -> [L]
|           |-- Page: owns contiguous page-aligned memory
|           |   |-- rows / cells               offsets into backing block
|           |   |-- styles / grapheme_map / grapheme_alloc
|           |   |-- hyperlink_map / hyperlink_set / string_alloc
|           |   `-- size / capacity / dirty
|           `-- compression.Page
|               |-- page: complete metadata + retained mapping
|               `-- encoded: owned LZ4 bytes; alloc: encoded-byte allocator
|
|-- pool: owns MemoryPool
|   `-- nodes / pages / pins                   allocation pools, not content lists
|-- tracked_pins: PinSet                       registered mutable locations
|   `-- cursor / selection / viewport / other registered callers
|-- viewport: active | top | pin
|   `-- viewport_pin / viewport_pin_row_offset
|
|-- cols / rows / total_rows / limits / page_size
|   |-- page_serial / page_serial_epoch        stale reference detection
|   `-- grow_hints / recycle_node              allocation and reflow reuse
`-- page_compression: IncrementalCompressionState
    |-- activity_serial / last_serial / next_serial
    `-- flags.did_compress / flags.verifying

List order is oldest history to active bottom. Node ownership covers the retained mapping in both states.
All content access needs exclusive access, even pagePreservingState() borrowing.
Source: src/terminal/PageList.zig
src/terminal/page.zig
src/terminal/compress/Page.zig
```

```
[PageList: owned by Screen.pages]
```

```
[A] Surface lifecycle and settings
|
|-- init(config, app, rt_app, rt_surface) -> !void
|   |-- Derive config; read content scale; SharedGridSet.ref(font, size)
|   |-- Compute size; lazily initialize app.device
|   |-- Construct renderer, shared mutex and worker controllers
|   |-- Install Surface fields; Termio.init() takes backend/config/mailbox
|   `-- Report cell size; resize(); spawn renderer then IO worker
|
|-- updateConfig(config) -> !void
|   |-- Apply conditional state; derive replacement before freeing old config
|   |-- Drop key sequence; deactivate tables borrowing old config
|   |-- setFontSize(): preserve manual size or use configured size
|   `-- Send owned config messages to IO/renderer; wake; notify runtime
|-- setFontSize(size) -> !void
|   |-- Store desired size; SharedGridSet.ref() acquires replacement
|   |-- setCellSize() updates geometry; send font_grid with old/new keys
|   `-- Store new key/metrics; wake renderer to install then deref old grid -> [G]
|-- sizeCallback() / scale changes -> resize(size) -> !void
|   |-- Store screen pixels; rebalance padding; compute grid
|   `-- queueIo(resize); send renderer resize; queueRender()
|
|-- close() -> void
|   `-- rt_surface.close(needsConfirmQuit()) -> host decides destruction
`-- deinit() -> void
    |-- Stop and join search, then renderer, then IO
    |-- Deinit renderer before renderer.Thread; deinit IO controller
    |-- Release selection gesture before Termio.deinit()
    `-- Free inspector/input state; deref grid; free preedit, mutex, config

The font-grid message keeps the previous grid alive until installation.
Close requests host action; it does not directly destroy Surface.
Source: src/Surface.zig
src/renderer/Thread.zig
```

```
[[A] Surface lifecycle and settings]
```

```
[B] Surface input and clipboard paths
|
|-- keyCallback(event) -> !InputEffect
|   |-- Track pressed key and modifiers; consult sequence/table/config bindings
|   |-- Execute matched action; consume or continue according to binding
|   |   `-- Queue sequence writes; flush or drop when sequence ends
|   |-- encodeKeyOpts(): lock terminal; copy mode-dependent encoding options
|   |-- input.key_encode.encode(): small buffer, then allocate on overflow
|   `-- Copy bytes for inspector before transferring WriteReq to queueIo()
|
|-- mouse callbacks -> selection / report / viewport / URL
|   |-- Update button/modifier/gesture state; map pixels to terminal coordinates
|   |-- Select reporting path from terminal modes and configuration
|   |   `-- Encode mouse report -> queueIo()
|   `-- Otherwise update selection/viewport under lock; request redraw
|       `-- Resolve clicked link -> runtime URL action
|
|-- preeditCallback(utf8?) -> !void
|   |-- Lock shared state; optionally clear selection; free old codepoints
|   `-- Decode replacement preedit; store renderer_state.preedit; queueRender()
|-- clipboard request / completion -> encoded paste
|   |-- Ask runtime for clipboard data; check permission/paste protection
|   |-- Read terminal modes; encode bracketed paste and newline handling
|   |-- textCallback(text) -> completeClipboardPaste(text, true)
|   `-- Transfer writes to queueIo(); copy selection uses runtime clipboard
|-- focusCallback() / occlusionCallback()
|   |-- Update Surface focus/visibility; mirror terminal state under shared lock
|   `-- Notify IO for mode reports and renderer for focus/visibility gating
|
`-- queueIo(msg, mutex) -> void
    |-- Drop and deinit write_small/write_stable/write_alloc if readonly
    `-- Otherwise io.queueMessage() -> IO worker -> backend write

Readonly blocks PTY writes, not selection, scrolling or copying.
Bindings borrow configuration; queued input owns its allocated bytes.
Source: src/Surface.zig
src/input/key_encode.zig
```

```
[[B] Surface input and clipboard path]
```

```
[C] Surface workers and observers
|
|-- io_thread.threadMain(&io) -> void
|   |-- Allocate callback-local ThreadData; io.threadEnter()
|   |-- Run event loop; drain Termio mailbox on wake
|   |   |-- Coalesce resize; run selection-scroll and synchronized-output timers
|   |   `-- Dispatch writes/config/scroll to Termio; wake renderer after drain
|   `-- Stop loop; io.threadExit(); ThreadData.deinit(); return to join
|
|-- renderer_thread.wakeupCallback() -> CallbackAction
|   |-- drainMailbox(): install configs, grids, sizes and search arenas
|   |-- renderCallback(): skip invisible; release GPU resources if unrealized
|   |-- renderer.updateFrame(); drawFrame(); arm animation timer -> [G]
|   `-- compression.wake(): postpone until terminal activity settles
|       `-- tryLock() -> Terminal.compress(.incremental); reschedule if pending
|-- Surface.draw() -> !void
|   `-- renderer.drawFrame(true)               host-driven synchronous draw
|-- renderer.State.lockDemand() / unlockDemand() / yieldToDemand()
|   |-- Increment demand before waiting; decrement after acquiring mutex
|   |-- Unlock; advance handoff_gen; wake parser waiting between batches
|   `-- yieldToDemand(): wait bounded time only when demanding waiters exist
|
|-- search.state.threadMain() -> void
|   |-- Drain needle/select messages; refresh timer invalidates searches
|   |-- TerminalSearch.tick(): search copied data outside terminal lock
|   |   `-- If blocked: lock; feedLocked(terminal); clear search_viewport_dirty
|   |-- searchCallback_(): clone highlights into renderer-owned message arenas
|   |   `-- Send total/selected index through Surface mailbox to runtime
|   `-- Stop -> publish quit; Search.deinit() joins then frees state
|
`-- activateInspector() / deactivateInspector()
    |-- Allocate Inspector; install shared pointer under mutex
    |-- Notify IO and renderer; recordKeyEvent() receives input/encoded bytes
    |-- Termio.processOutput() -> recordPtyRead() before each parsed byte
    `-- Clear shared pointer under mutex; notify; destroy Inspector

Worker controllers belong to Surface; search and inspector do not own the terminal.
Renderer compression is another locked terminal mutation, not a storage owner.
Source: src/Surface.zig
src/termio/Thread.zig
src/renderer/Thread.zig
src/terminal/search/Thread.zig
src/inspector/Inspector.zig
src/renderer/State.zig
```

```
[[C] Surface workers and observers]
```

```
[D] Termio startup, parsing and messages
|
|-- init() / threadEnter() -> !void
|   |-- Construct Terminal; backend.initTerminal(); wire StreamHandler siblings
|   |-- Prepare initial input; initialize worker-local ThreadData
|   `-- backend.threadEnter(); queue startup writes; release temporary input arena -> [E]
|
|-- processOutput(bytes) -> void
|   |-- Lock renderer_state.mutex; queue renderer wake and throttled blink reset
|   |-- terminal_stream.nextSlice(bytes)       normal parser path
|   |   `-- Dispatch StreamHandler callbacks -> mutate terminal and protocol state
|   |-- recordPtyRead(byte); terminal_stream.next(byte) if inspector active
|   `-- Notify IO mailbox if parser queued replies; unlock
|       `-- Surface messages -> App queue; renderer messages -> renderer worker
|
|-- queueMessage(msg, mutex) -> void
|   |-- Mailbox.send(): pass held mutex when necessary; notify consumer
|   |-- IO Thread drains messages; queueWrite() -> backend.queueWrite()
|   `-- Free transferred write/config payloads after consumption
|-- changeConfig(td, config) -> !void
|   |-- Lock shared state; replace DerivedConfig; update handler/backend settings
|   `-- Apply palette/colors/image limits; issue color report directly from IO worker
|
|-- resize(td, size) -> !void
|   |-- Cache size; lock shared terminal state
|   |-- backend.resize(): notify child only while parser is excluded
|   |-- terminal.resize(); send in-band size report if enabled; unlock -> [I]
|   `-- Send renderer resize message; notify renderer wakeup
`-- threadExit() / deinit() -> void
    |-- Stop backend workers before Termio destruction
    `-- Release backend, terminal, config, mailbox, stream and pending startup state

Stream parsing retains state across reads. Protocol sends may temporarily release the mutex to wait for queue space.
The IO worker consumes outgoing messages; the Exec reader parses incoming bytes.
Source: src/termio/Termio.zig
src/termio/Thread.zig
src/termio/stream_handler.zig
```

```
[[D] Termio startup, parsing and mess]
```

```
[E] Exec startup, transport and shutdown
|
|-- threadEnter(io, td) -> !void
|   |-- Subprocess.start(): open PTY; launch fork_exec or Flatpak command
|   |-- Create exit watcher, quit pipe, write stream and termios timer
|   `-- Spawn reader; install td.backend.exec; arm watcher and POSIX polling
|
|-- ReadThread.threadMainPosix(fd, io, quit) -> void
|   |-- Make fd nonblocking; create Pipeline and optional idle pipe
|   |-- Spawn gather worker borrowing Pipeline
|   |   |-- Wait for free slot; drain PTY; poll refill/quit readiness
|   |   `-- Publish length/head/count under mutex; signal batch_ready
|   |-- Wait for batch; borrow tail buffer without releasing its slot
|   |-- io.processOutput(batch) -> [D]         synchronized emulator parsing
|   |-- Advance tail/count; signal slot_free; interrupt bridge poll if idle
|   `-- renderer_state.yieldToDemand(); repeat until done and drained; join gather
|-- threadMainWindows() -> void
|   `-- Read blocking PTY data; processOutput(); yield between parse work
|
|-- queueWrite(bytes, linefeed) -> !void
|   |-- Copy chunks into pooled stable Write requests; enqueue asynchronous writes
|   `-- Return requests to write_pool on completion
|-- process exit / termios timer callbacks
|   |-- Publish child exit to Surface mailbox
|   `-- Poll canonical/no-echo heuristic -> password_input message to Surface
|
`-- threadExit(td) -> void
    |-- Mark external exit if observed; Subprocess.stop()
    |-- Signal quit pipe; interrupt Windows read if needed; join reader
    `-- Later ThreadData.deinit() releases watcher, stream, pool and timer

Gather owns FD monitoring; the reader owns parsing and Pipeline lifetime.
Ring slots stay unavailable to gather until parsing finishes; queued writes own stable copies.
Source: src/termio/Exec.zig
```

```
[[E] Exec startup, transport and shut]
```

```
[F] Renderer graphics resources
|
|-- api: GraphicsAPI                           owns surface-specific backend
|   |-- device: borrowed App dependency
|   `-- Metal | OpenGL                        selected implementation
|-- swap_chain: ?SwapChain                     owns buffered frame state
|   |-- frames: array of FrameState; frame_index / frame_sema
|   `-- FrameState
|       |-- uniforms / cells / cells_bg        owned GPU buffers
|       |-- grayscale / color                 owned atlas textures
|       |-- grayscale_modified / color_modified
|       |-- target / target_config_modified   per-frame render target
|       |-- bg_image_buffer / bg_image_buffer_modified
|       `-- custom_shader_state: optional owned buffers and targets
|
|-- shaders: Shaders                           owns pipelines
|   |-- pipelines: background / cells / image
|   `-- post_pipelines                        custom shader passes
|-- images / bg_image / overlay                per-surface image resources
|   `-- pending uploads / textures / placements / generation counters
|
`-- latest_frame / display_link / display_realized
    |-- latest_frame                           retained presentation frame
    |-- display_link                          optional paced draw callbacks
    `-- releaseGpuResources() / drawFrame() -> [G]  discard and rebuild GPU state

Frame semaphore prevents reuse while GPU work is outstanding.
Per-surface resource release never destroys the App-owned device.
Source: src/renderer/generic.zig
src/renderer/image.zig
src/renderer/DisplayLink.zig
```

```
[[F] Renderer graphics resources]
```

```
[G] Renderer snapshot, drawing and replacement
|
|-- updateFrame(state, blink) -> Allocator.Error!void
|   |-- Periodically reset snapshot capacity; create scratch arena
|   |-- state.lockDemand(); skip snapshot if synchronized_output is active
|   |   |-- Optionally scroll viewport on output; advance Kitty animation state
|   |   |-- terminal_state.beginUpdate(terminal); mark search viewport dirty
|   |   `-- Copy preedit/scrollbar/links; refresh image placements; unlockDemand()
|   |-- terminal_state.endUpdate(); compute regex links and search highlights
|   |-- Lock draw_mutex; rebuildCells() using shaper/cache/font grid
|   `-- Update uniforms, images and scrollbar cache; unlock; sync display link
|
|-- drawFrame(sync) -> !void
|   |-- Lock draw_mutex; api.drawFrameStart(); query surface size
|   |-- Skip zero-size/unrealized; rebuild missing swap chain; test needs_redraw
|   |-- Acquire next frame; refresh shaders/targets; upload images/cell buffers
|   |-- Sync changed font atlases under SharedGrid read lock
|   |-- Draw background -> image layers/cell backgrounds/text -> overlay
|   |-- Run custom shader passes; submit/present; completion releases frame slot
|   `-- Publish cached scrollbar; api.drawFrameEnd(); unlock
|
|-- setFontGrid(grid) -> void
|   |-- Lock draw_mutex; replace borrowed pointer and immutable metrics
|   |-- Reset atlas versions and shaper cache; update cell size/uniforms; markDirty()
|   `-- Return to renderer.Thread -> grid.set.deref(old_key)
|-- changeConfig(config) / setScreenSize(size)
|   |-- Replace settings/geometry under draw mutex; update uniforms and dirty state
|   `-- Refresh shaper/background/shader state as required
|
`-- deinit() -> void
    |-- Stop display link; release frame, shaders, images, snapshot and font shaper
    `-- Release per-surface graphics API and config; retain App device ownership

Only snapshot acquisition needs the terminal lock; CPU/GPU preparation uses renderer-owned state.
The renderer also mutates viewport and image-animation state while holding the terminal lock.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[[G] Renderer snapshot, drawing and r]
```

```
[H] App dispatch and shared font services
|
|-- App.tick(rt_app) -> !void
|   |-- drainMailbox(): pop application messages on main thread
|   |-- surfaceMessage(): check hasSurface() before Surface.handleMessage()
|   `-- Dispatch UI actions to runtime; quit short-circuits this drain
|-- addSurface(rt_surface) / deleteSurface(rt_surface)
|   |-- addSurface() -> Allocator.Error!void: append; stop quit timer
|   `-- deleteSurface() -> void: clear focus alias; remove; start timer if empty
|
|-- SharedGridSet.ref(config, size) -> !{Key, *SharedGrid}
|   |-- Build key; lock map; reuse existing entry and increment ref count
|   `-- Otherwise allocate grid; build resolver/collection; create metrics and atlases
|-- SharedGrid.getIndex() / renderGlyph()
|   |-- getIndex() -> !?Collection.Index: resolve fallback on cache miss
|   `-- renderGlyph() -> RenderGlyphError!Render: rasterize; cache; version atlas
|-- SharedGridSet.deref(key) -> void
|   `-- Lock map; decrement count; destroy grid/key and remove entry at zero
|
`-- rt_surface.close(confirm) / App.deinit()
    |-- rt_surface.close(confirm) -> host lifecycle
    |   `-- Host completes Surface destruction and registry removal
    `-- App.deinit() -> void
        |-- Deinit registered runtime surfaces; free registry
        `-- Assert grid set empty; deinit grids, then shared device

Deleting a registry entry alone never calls its destructor.
Grid replacement uses a new reference; shared grids are not resized in place.
Source: src/App.zig
src/Surface.zig
src/font/SharedGridSet.zig
src/font/SharedGrid.zig
```

```
[[H] App dispatch and shared font ser]
```

```
[I] Terminal editing, screen switching and resize
|
|-- StreamHandler callbacks -> Terminal editing
|   |-- print/printSlice(): map characters; handle width, wrap and graphemes
|   |-- Write active Screen cells with cursor style/link; mark dirty; advance cursor
|   `-- Apply movement/erase/scroll/mode/color operations to active emulator state
|
|-- switchScreen(key) -> !?*Screen
|   |-- Return null if already active; end old hyperlink
|   |-- ScreenSet.getInit(): lazily allocate target with current geometry
|   |-- Copy charset; clear target selection; invalidate grid/image redraw state
|   `-- ScreenSet.switchTo(): replace active alias/key; return old screen
|-- switchScreenMode(mode, enabled) -> !void
|   |-- Save cursor for 1049 entry; erase alternate on 1047 exit
|   |-- switchScreen(); copy cursor when needed without hyperlink
|   `-- Clear alternate on 1049 entry; restore primary cursor on 1049 exit
|
|-- resize(alloc, opts) -> ResizeError!void
|   |-- Reject zero dimensions; update pixels and clear synchronized_output
|   |-- Return if grid unchanged; prepare replacement tabstops
|   |-- Resize primary with wraparound-controlled reflow -> [J]
|   |-- Resize existing alternate without reflow
|   |   `-- On failure remove/recreate blank alternate or fall back to primary
|   `-- Commit tabstops/dimensions/scrolling region; mark clear dirty
|
|-- scrollViewport(behavior) -> void
|   `-- Scroll active Screen; notify dirty/search state through later snapshot
`-- compress(mode) -> CompressionResult
    `-- Delegate only to primary.pages; renderer scheduler calls incremental mode

Primary storage is eager and cannot be removed. Alternate replacement increments its generation.
A successful primary resize is not rolled back if alternate resize fails.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
```

```
[[I] Terminal editing, screen switchi]
```

```
[J] Screen cursor, selection and storage changes
|
|-- cursor: page-local edit paths
|   |-- cursorAbsolute(x, y) / cursorReload() -> void
|   |   |-- Locate tracked pin; update x/y; cursorChangePin() on page crossing
|   |   `-- Migrate style/link IDs; reload resident page_row/page_cell
|   `-- setAttributes() / startHyperlink() / appendGrapheme()
|       |-- Update cursor values and current page tables
|       `-- Grow/split capacity if needed; reload cursor after page replacement
|
|-- cursorDownScroll() / scrollClear() -> !void
|   |-- Grow PageList history, or erase/shift rows if no_scrollback
|   |-- Repair moved cursor pin; recreate style/link IDs if old page disappeared
|   `-- Mark image placements dirty; refresh cursor pointers
|-- resize(opts) -> !void
|   |-- Temporarily track saved cursor; retain style/link references; resize pages -> [K]
|   |-- Reload cursor; clear unwanted history; update saved cursor coordinates
|   `-- Recreate cursor style/link IDs; release temporary references; dirty images
|-- eraseHistory() / eraseActive() / clearRows()
|   |-- Remove affected image placements or release cleared cell references
|   `-- Mutate pages; reload cursor when storage moves; mark changed content dirty
|
|-- select(selection?) -> Allocator.Error!void
|   |-- Track new bounds if needed; preserve shared old/new boundary pins
|   |-- Untrack only superseded old bounds; store selection; set dirty.selection
|   |-- clearSelection(): untrack bounds and clear optional selection
|   `-- selectionString(alloc, opts) -> ![]const u8: copy helper
|       `-- Format selected cells, unwrap soft lines; return caller-owned text
|
`-- deinit() -> void
    `-- Release image storage, cursor hyperlink and PageList

PageList maintains registered locations; Screen repairs cached pointers and page-local IDs.
SavedCursor stores values; resize temporarily tracks its position.
Source: src/terminal/Screen.zig
```

```
[[J] Screen cursor, selection and sto]
```

```
[K] PageList growth, reflow and pins
|
|-- grow() -> Allocator.Error!?*Node
|   |-- Mark compression activity; expose zeroed row in last page if capacity exists
|   |-- Otherwise compute page layout; prune eligible oldest history for limits
|   |   `-- Relocate affected tracked pins; mark them garbage; fix viewport offset
|   |-- Reuse suitable pool backing or allocate pool/heap page; assign serial
|   `-- Append page; update total_rows/page_size; enforce history limits
|
|-- resize(opts) -> Allocator.Error!void
|   |-- Reset compression continuation -> [L]; mark activity; invalidate viewport offset
|   |-- Choose no-reflow path if disabled or columns unchanged
|   |-- Grow columns: reflow columns before adjusting rows
|   |-- Shrink columns: adjust rows/cursor position before column reflow
|   `-- Update pins and dimensions; fix active viewport; enforce line limit
|-- increaseCapacity() / split() / compact()
|   |-- Allocate/rearrange page backing; migrate content and registered locations
|   `-- Invalidate layout identity; release replaced backing by provenance
|
|-- trackPin(pin) / untrackPin(pin)
|   |-- trackPin() -> Allocator.Error!*Pin: allocate pool pin; register
|   `-- untrackPin() -> void: remove registration; return pin to pool
|-- scroll(behavior) -> void
|   `-- Select active/top/pin viewport; maintain cached offset and compression activity
|
`-- eraseHistory() / eraseActive() / deinit()
    |-- Remove rows/nodes; update counts and tracked locations before freeing storage
    `-- Release compressed bytes and mapping by provenance; deinit pins and pools

Tracked pins move with edits; untracked references require serial/generation validation.
Active rows impose minimum capacity even when explicit history limits are zero.
Source: src/terminal/PageList.zig
```

```
[[K] PageList growth, reflow and pins]
```

```
[L] Page residency and cold-history compression
|
|-- compress(.incremental) -> unsupported | pending | complete
|   |-- Reject unsupported strict reclamation; locate continuation by node serial
|   |-- Scan bounded candidates before active page; skip viewport page range
|   |-- Skip compressed nodes; attempt at most one resident-page compression
|   |-- Save continuation; return pending while traversal remains
|   `-- Repeat verification passes until a pass compresses nothing; reset and complete
|
|-- compressPage(node) -> bool
|   |-- Borrow/allocate bounded scratch; encode LZ4 candidate with complete Page metadata
|   |-- Reject non-saving result or allocation failure without changing node
|   |-- Decommit retained mapping; on failure free candidate and keep resident state
|   `-- Publish data.compressed only after encoded storage and decommit succeed
|
|-- Node.page() -> *Page
|   |-- Return resident pointer directly
|   `-- Otherwise restore retained mapping; decode; publish resident; free encoded bytes
|-- Node.pagePreservingState(alloc) -> Allocator.Error!PreservedPage
|   |-- Return borrowed resident Page without copying
|   `-- Otherwise allocate aligned buffer; decode independent Page; leave node compressed
|       `-- PreservedPage.deinit(): free only owned copy
|
`-- Terminal.compress() <- renderer.Thread compression timer
    |-- Try terminal mutex; defer if contended or activity token changed
    `-- Compress primary.pages only; schedule another step if pending

Compression excludes the mixed history/active page and all viewport pages.
Encoded bytes do not replace ownership of the retained virtual mapping; raw pointers require residency.
Source: src/terminal/PageList.zig
src/terminal/compress/Page.zig
src/terminal/Terminal.zig
src/renderer/Thread.zig
```

```
[[L] Page residency and cold-history ]
```
