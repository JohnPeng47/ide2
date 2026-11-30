# Ghostty · step 1 canvas · Target style · Astra/high · sample 2

[E29 · Expand selected diagrams in place](../E29.md) · [Experiment overview](../README.md)

From step 1 canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/634bf511-3191-4325-a40d-39c5d668e5f2.json) · Cell `970d01e5-6e61-4ec3-8612-5bea946d95f5:1:alternative`

Pinned prompt **Ghostty target-style expansion** (v1).

## Ghostty · from step 1 · sample 2

```
Surface: one terminal session (src/Surface.zig)
|
|-- session                                  lifecycle -> [A]
|   |-- id / focused / visible / readonly     owned session flags
|   |-- child_exited / command_timer / last_bell_time
|   `-- app / rt_app / rt_surface              borrowed host references
|
|-- settings                                 reconfiguration -> [B]
|   |-- config: DerivedConfig                 owns copied settings arena
|   |-- config_conditional_state
|   |-- font_grid_key                         owns shared grid reference
|   |-- font_size / font_metrics / font_size_adjusted
|   `-- size: renderer.Size                   screen / cell / padding
|
|-- input                                    callback state -> [C]
|   |-- keyboard: Keyboard                    owns queued writes and table stack
|   |-- pressed_key / last_binding_trigger
|   |-- mouse: Mouse                          owns selection gesture state
|   |-- text / preedit / clipboard            callback boundary -> [D]
|   `-- queueIo(msg, mutex)                   transfers outgoing messages
|
|-- io: termio.Termio                         owns emulator and backend
|   `-- io_thread / io_thr                    owns manager and worker -> [F]
|
|-- rendering                                per-session composition
|   |-- renderer_state: renderer.State        owns shared access bridge
|   |   |-- mutex / demand / handoff_gen
|   |   |-- terminal -> io.terminal            borrowed authoritative state
|   |   `-- preedit / mouse / inspector?       owned text, borrowed inspector
|   |-- renderer: GenericRenderer(GraphicsAPI) owns frame machinery
|   `-- renderer_thread / renderer_thr        owns manager and worker
|
`-- search? / inspector?                      owns optional tools -> [E]
    |-- Search.state / Search.thread          search manager and worker
    `-- Inspector.gui / Inspector.mouse       diagnostic state

Surface owns workers and their per-session state, not App or host UI.
The font key retains an App-owned grid; renderer_state pointers do not transfer ownership.
Source: src/Surface.zig
src/renderer/State.zig
```

```
[Surface: one terminal session (src/S]
```

```
[A] Surface lifetime and host close
|
|-- init(alloc, config, app, rt_app, rt_surface) -> !void
|   |-- Derive conditional config; read host scale and size
|   |-- SharedGridSet.ref() -> key / grid; initialize App device if absent
|   |-- Renderer.init() -> owned renderer; allocate shared mutex
|   |-- Thread.init() -> renderer manager / IO manager
|   |-- Assign self; bind renderer_state.terminal -> &self.io.terminal
|   |-- Exec.init() -> command / environment / shell integration
|   |   `-- Termio.init() <- backend / mailbox / copied config
|   `-- resize(); spawn renderer then IO; publish initial size/title
|
|-- close() -> void
|   |-- needsConfirmQuit() -> bool
|   |   |-- Return true for readonly; false for exited child
|   |   `-- Apply close policy; inspect prompt under shared mutex
|   `-- rt_surface.close(confirm) -> host close request
|
|-- childExited(info) -> void
|   |-- Set child_exited; evaluate exit status and elapsed runtime
|   `-- Hold or close surface; report abnormal exit when appropriate
|
`-- deinit() -> void
    |-- Search.deinit() -> stop / join / release search state
    |-- Notify renderer stop; join renderer_thr
    |-- Notify IO stop; join io_thr
    |-- Renderer.deinit(); renderer_thread.deinit(); io_thread.deinit()
    |-- Release selection gesture before Termio.deinit()
    |-- Destroy inspector; free queued keys and table stack
    `-- Deref font key; free preedit / mutex / config arena

close() requests destruction; it does not free Surface itself.
All workers stop before shared resources are released; renderer teardown precedes its manager.
Source: src/Surface.zig
```

```
[[A] Surface lifetime and host close]
```

```
[B] Surface configuration, fonts and geometry
|
|-- updateConfig(original) -> !void
|   |-- Apply config_conditional_state; derive replacement settings
|   |-- Replace config arena; end key sequence; deactivate key tables
|   |-- setFontSize() <- preserved manual size or new configured size
|   |-- Enqueue renderer and Termio derived-config replacements
|   `-- Wake renderer; performAction(config_change / set_title)
|
|-- setFontSize(size) -> !void
|   |-- Store font_size; app.font_grid_set.ref() -> key / grid
|   |-- setCellSize(grid.metrics) -> size.cell / balanced padding
|   |   `-- queueIo(resize); recompute initial size; report cell size
|   |-- Push font_grid(grid, old_key, new_key) -> renderer mailbox
|   `-- Store new key / metrics; queueRender()
|
|-- sizeCallback(size) / contentScaleCallback(scale) -> !void
|   |-- Skip unchanged dimensions; recalculate font dpi for scale changes
|   |-- resize(screen) -> size.screen; balancePaddingIfNeeded()
|   |-- queueIo(resize) -> IO worker coalescing
|   `-- Push renderer resize; queueRender()
|
`-- focusCallback(focused) / occlusionCallback(visible) -> !void
    |-- Update Surface flags; release remembered key on focus loss
    |-- Send renderer focus / visibility; queue terminal reports
    `-- Wake renderer; synchronize host-visible cursor state as needed

Key-table pointers refer into the copied config and cannot survive replacement.
Font-grid replacement transfers old-reference release to the renderer worker.
Source: src/Surface.zig
```

```
[[B] Surface configuration, fonts and]
```

```
[C] Surface keyboard and pointer input
|
|-- keyboard: Keyboard                       owns queued writes
|   |-- sequence_set: ?*Binding.Set           borrowed config bindings
|   |-- sequence_queued: ArrayList(WriteReq)
|   |-- table_stack: ArrayList               borrowed sets / once flags
|   `-- last_trigger                         suppresses handled releases
|
|-- keyCallback(event) -> !InputEffect
|   |-- Remap modifiers; prepare optional inspector event
|   |-- maybeHandleBinding() -> sequence / active table / default bindings
|   |   |-- Queue incomplete sequence; execute matched binding action
|   |   `-- endKeySequence() -> flush or drop queued writes
|   |-- Stop if consumed/closed or permitted keyboard-disable mode applies
|   |-- Update mouse modifiers / cursor; remember Surface.pressed_key
|   |-- encodeKeyOpts() -> snapshot terminal modes under shared mutex
|   |   `-- input.key_encode.encode() -> small or allocated WriteReq
|   |-- Close exited child surface on encoded input; otherwise queueIo()
|   `-- Clear selection / scroll bottom if configured; queueRender()
|
|-- mouse: Mouse                             owns gesture bookkeeping
|   |-- click_state / mods / pressure_stage / hidden
|   |-- event_point / link_point / over_link
|   |-- pending_scroll_x / pending_scroll_y
|   `-- selection_gesture: SelectionGesture  tracks terminal pins
|
|-- mouseButtonCallback() / cursorPosCallback() / mousePressureCallback()
|   |-- Track buttons / modifiers / positions; convert pixels to cells
|   |-- Choose application mouse reporting or local selection handling
|   |   |-- mouseReport() -> mode-dependent bytes -> queueIo()
|   |   `-- Update gesture and terminal selection under shared mutex
|   |-- setSelectionAndCopy() -> optional copy-on-select
|   `-- processLinks() / openUrl() -> runtime URL action; queueRender()
|
|-- scrollCallback(x, y, mods) -> !void
|   |-- Accumulate fractional scroll; compute whole-cell movement
|   |-- Route mouse reports or alternate-screen cursor-key emulation
|   `-- Scroll native viewport otherwise; redraw selection / viewport
|
`-- queueIo(msg, mutex_state) -> void
    |-- Drop and deinit write messages when readonly is set
    `-- Termio.queueMessage(msg, mutex_state) -> transfer all other messages

Bindings run before key encoding; queued WriteReq values must be sent or freed.
Selection belongs to the terminal Screen, not to Mouse; readonly blocks writes, not local selection.
Source: src/Surface.zig
```

```
[[C] Surface keyboard and pointer inp]
```

```
[D] Surface text, IME and clipboard paths
|
|-- preeditCallback(utf8?) -> !void
|   |-- Lock renderer_state.mutex; clear selection if configured
|   |-- Free old preedit; mark terminal preedit dirty
|   `-- Decode owned codepoints or clear preedit; queueRender()
|
|-- startClipboardRequest(location, request) -> !apprt.ClipboardReadResult
|   |-- Snapshot paste-event mode; choose text request or MIME listing
|   |-- Enforce protocol access policy
|   `-- rt_surface.clipboardRequest() -> asynchronous host completion
|
|-- completeClipboardPaste(data, allow_unsafe) -> !void
|   |-- Lock terminal; snapshot input.paste.Options
|   |-- Reject unsafe paste pending confirmation; scrollToBottom()
|   |-- Unlock; input.paste.encode() -> framed / normalized vectors
|   |   `-- Duplicate mutable bytes only when encoding requires mutation
|   `-- Message.writeReq(vec) -> queueIo() for each nonempty vector
|
|-- textCallback(text) -> !void
|   `-- completeClipboardPaste(text, true) -> same mode-aware text path
|
|-- completeClipboardRequest() -> !void
|   |-- Route normal paste, OSC 52, or Kitty clipboard completion
|   |-- Encode protocol reply or MIME paste event -> queueIo()
|   `-- Enforce read/write confirmation and record permitted session grants
|
`-- copySelectionToClipboards() -> !void
    |-- Read selected terminal cells under shared mutex; format text
    `-- clipboardWrite() -> runtime clipboard contents

The host owns clipboard interaction and IME composition lifetime.
Surface owns preedit allocations and transfers encoded outgoing messages to queueIo().
Source: src/Surface.zig
src/apprt/structs.zig
```

```
[[D] Surface text, IME and clipboard ]
```

```
[E] Surface search and inspector
|
|-- search: ?Search                          owns worker and state
|   |-- state: terminal.search.Thread
|   |   |-- mailbox / loop / wakeup / stop / refresh timer
|   |   |-- search: ?TerminalSearch          primary/alternate searches
|   |   `-- notify_state / opts              borrowed terminal and mutex
|   `-- thread: std.Thread
|
|-- performBindingAction(search / navigate_search / end_search)
|   |-- Start UI only for start_search; spawn worker on first nonempty needle
|   |-- Push change_needle or select; wake worker
|   |-- Tick TerminalSearch; feed copied terminal data under shared mutex
|   |   `-- Interleave loop messages and refresh timer with search progress
|   |-- searchCallback_() -> clone viewport / selected highlights into arenas
|   |   |-- Push renderer highlights; wake renderer
|   |   `-- Push Surface match count / selected index through App mailbox
|   `-- Stop and join on empty needle/end; quit callback clears highlights
|
|-- inspector: ?*Inspector                   owns diagnostic state
|   |-- mouse: widgets.surface.Mouse
|   `-- gui: widgets.surface.Inspector
|       |-- key_stream.events                owned bounded event history
|       `-- vt_stream / renderer_info        recording and overlay controls
|
`-- activateInspector() / deactivateInspector()
    |-- Allocate inspector; publish pointer under renderer_state.mutex
    |-- Notify IO and renderer of inspector activation
    |-- recordKeyEvent() <- event and copied encoded bytes
    |-- recordPtyRead() <- Termio byte before parsing
    `-- Clear shared pointer under mutex; notify workers; free on deactivate

Search callbacks run on the search thread and publish owned copies, not borrowed matches.
Inspector activation collects data; runtime UI visibility is separate.
Source: src/Surface.zig
src/terminal/search/Thread.zig
src/inspector/Inspector.zig
```

```
[[E] Surface search and inspector]
```

```
[F] Surface workers and shared-state arbitration
|
|-- renderer_state: renderer.State           owned bridge, shared access
|   |-- mutex: *Mutex                        surface-allocated lock
|   |-- terminal / inspector?                borrowed state pointers
|   |-- preedit? / mouse                     composition and hover data
|   `-- demand / handoff_gen                 atomic scheduling hints
|
|-- lockDemand() / unlockDemand() / yieldToDemand()
|   |-- Increment demand before acquiring shared mutex; decrement after
|   |-- Unlock; increment handoff_gen; wake waiting parse stage
|   `-- Yield between parse batches until handoff or bounded timeout
|
|-- io_thread: termio.Thread                 owns event-loop manager
|   |-- loop / stop / scroll / coalesce / sync_reset
|   |-- coalesce_data.resize / flags         pending size and mode state
|   `-- threadMain(io) -> backend enter; drain io.mailbox; backend exit
|       |-- Coalesce resize timer -> Termio.resize(latest)
|       |-- Selection-scroll timer -> Surface mailbox tick
|       `-- Sync-reset timer -> clear synchronized_output; wake renderer
|
|-- renderer_thread: renderer.Thread         owns event-loop manager
|   |-- mailbox / loop / wakeup / stop / draw_now
|   |-- render_h / cursor_h / flags / config
|   |-- renderer / state / surface           borrowed dependencies
|   `-- wakeupCallback() -> drainMailbox(); renderCallback()
|       |-- Gate update/draw by visibility and display realization
|       `-- Blink/animation timers -> update or draw; rearm when needed
|
`-- compression: renderer.Thread.Compression
    |-- timer / completion / activity        owned idle scheduler
    |-- wake() -> check terminal compression activity; schedule idle work
    `-- step() -> tryLock shared mutex; Terminal.compress(.incremental)
        `-- Reschedule on contention/activity or remaining compression work

The mutex protects terminal-associated values; demand counters only prevent starvation.
Terminal has multiple serialized mutators: parsing, IO control, Surface, rendering and compression.
Source: src/renderer/State.zig
src/renderer/Thread.zig
src/termio/Thread.zig
```

```
[[F] Surface workers and shared-state]
```

```
io: termio.Termio (src/termio/Termio.zig)
|
|-- backend: Backend.exec                    owns process backend -> [G]
|   `-- subprocess: Subprocess               owns command and PTY lifecycle
|
|-- terminal_stream: Stream(StreamHandler)   owns persistent parser
|   |-- parser                               escape-sequence state
|   `-- handler: StreamHandler
|       |-- apc / dcs                        owned protocol handlers
|       |-- kitty_clipboard_grants / kitty_clipboard_write?
|       |-- terminal / size                  borrowed sibling state
|       `-- termio_messaged / seen_title      protocol delivery flags
|
|-- terminal: terminal.Terminal              owns authoritative emulator -> [H]
|   `-- screens: ScreenSet                   primary and alternate screens
|
|-- mailbox: termio.Mailbox                  owns outgoing/control queue -> [I]
|
|-- configuration / startup                  owned supporting state
|   |-- config: DerivedConfig                owns arena and terminal defaults
|   |-- size / last_cursor_reset             cached geometry and timing
|   `-- thread_enter_state?                  owns startup input until enter
|
`-- renderer_state / renderer_mailbox        borrowed shared bridge and queue
    |-- renderer_wakeup                      renderer notification handle
    `-- surface_mailbox                      borrowed App routing address

The parser and emulator live in Termio; worker managers live in Surface.
Backend thread data is initialized for the IO worker lifetime, not another Surface-owned backend.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
```

```
[io: termio.Termio (src/termio/Termio]
```

```
[G] Exec subprocess and PTY transport
|
|-- subprocess: Subprocess                   owns launch state
|   |-- arena / cwd / env / args
|   |-- grid_size / screen_size
|   `-- pty? / process?                      command or host process
|
|-- ThreadData.backend.exec                  owns active transport state
|   |-- start / exited / process / process_wait_c
|   |-- write_stream / write_queue / write_pool
|   |   `-- Write.req / Write.buf            stable asynchronous writes
|   |-- read_thread / read_thread_pipe / read_thread_fd
|   `-- termios_timer / termios_mode         terminal mode polling
|
|-- threadEnter() -> !void
|   |-- Subprocess.start() -> child and PTY descriptors
|   |-- Initialize exit watcher / write stream / quit pipe / termios timer
|   `-- Spawn ReadThread; register exit and mode-change callbacks
|
|-- ReadThread.threadMainPosix() -> void
|   |-- Allocate Pipeline; spawn gather stage
|   |   |-- bufs / lens / head / tail / count  four bounded batch slots
|   |   `-- mutex / batch_ready / slot_free / done / idle pipe
|   |-- Gather PTY bytes; publish batches; block when slots are full
|   |-- Consume batch -> Termio.processOutput() -> [I]
|   `-- Release slot; yieldToDemand(); drain published bytes before exit
|
`-- processExitCommon() / threadExit()
    |-- Mark exit; send child_exited -> Surface mailbox
    |-- Stop subprocess; signal reader quit pipe
    `-- Join reader; release thread data during IO teardown

The bounded gather/parse pipeline is POSIX-specific; Windows uses its own reader loop.
Each pipeline buffer belongs to only one stage at a time; queued writes own stable copied bytes.
Source: src/termio/Exec.zig
src/termio/Termio.zig
```

```
[[G] Exec subprocess and PTY transpor]
```

```
[H] Terminal, screens and mutable grid
|
|-- Terminal                                owns emulator state
|   |-- rows / cols / width_px / height_px
|   |-- modes / colors / tabstops / scrolling_region
|   |-- title / pwd / previous_char / cursor
|   `-- flags                               dirty, mouse and search state
|
|-- screens: ScreenSet                       owns Screen pointers
|   |-- all[primary|alternate] / generations
|   |-- active_key / active                  borrowed active screen alias
|   `-- Screen
|       |-- cursor / saved_cursor / selection?
|       |-- charset / protected_mode / semantic_prompt
|       |-- kitty_keyboard / kitty_images    per-screen protocol state
|       `-- pages: PageList                  owns grid and history
|           |-- pages / pool / limits / total_rows
|           |-- cols / rows / viewport / viewport_pin / tracked_pins
|           `-- page_compression / page_serial
|
|-- StreamHandler callbacks -> Terminal operations
|   |-- Print/edit -> mutate active cells, styles and cursor
|   |-- Scroll -> grow/prune PageList; preserve tracked coordinates
|   |-- Switch screens -> change active alias; save/restore state as requested
|   `-- Set modes/colors/title/pwd -> update state and protocol/UI effects
|
`-- Terminal.resize(alloc, options) -> !void
    |-- Reject zero dimensions; update pixels; reset synchronized_output
    |-- Skip grid work if unchanged; prepare replacement tabstops
    |-- Resize primary with wrap-mode reflow; resize alternate without reflow
    |-- Update dimensions / cursor / scrolling region / tabstops
    `-- Mark changed state for renderer snapshot and search refresh

Screen owns selection and image storage; PageList owns grid/history and tracked pins.
The active Screen pointer aliases owned storage; it is not a third screen.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/Screen.zig
src/terminal/PageList.zig
```

```
[[H] Terminal, screens and mutable gr]
```

```
[I] Termio parse, write and control paths
|
|-- processOutput(bytes) -> void
|   |-- Lock renderer_state.mutex; queue renderer wake and throttled blink reset
|   |-- terminal_stream.nextSlice(bytes) -> persistent parser / StreamHandler
|   |   |-- Dispatch terminal mutations -> [H]
|   |   `-- Enqueue IO replies, Surface messages and renderer notifications
|   |-- recordPtyRead(); next(byte) instead when inspector is active
|   `-- Notify IO mailbox if handler queued replies; unlock
|
|-- queueMessage(msg, mutex_state) -> void
|   |-- Mailbox.send() -> transfer message; notify consumer
|   |   `-- Release/reacquire caller mutex if a full queue would block
|   |-- Thread.drainMailbox() -> dispatch writes and controls
|   |-- queueWrite() -> Exec.queueWrite(data, linefeed)
|   |   |-- Skip exited process; copy into pooled stable chunks
|   |   `-- Expand carriage returns if needed; submit asynchronous PTY writes
|   `-- Free allocated message data after backend copies; wake renderer
|
|-- resize(size) -> !void
|   |-- Cache size; compute grid dimensions; lock shared mutex
|   |-- Backend.resize() -> PTY size; Terminal.resize() -> emulator grid
|   |-- Send in-band size report if enabled; unlock
|   `-- Push renderer resize; wake renderer
|
|-- changeConfig(config) -> !void
|   |-- Lock; replace config; update StreamHandler and backend settings
|   |-- Update palette defaults / colors / image limits; mark palette dirty
|   `-- Write color report directly on consumer thread; unlock
|
`-- clearScreen() / scrollViewport() / jumpToPrompt()
    |-- Lock terminal before mutating selection, history or viewport
    |-- Ignore clear on alternate screen; clear primary selection/history
    |-- Clear active display or rows above cursor; unlock
    `-- Send form-feed for prompt redraw when needed; notify rendering

The readonly gate is Surface.queueIo(), not a blanket ban on protocol replies.
PTY resize and emulator resize share one lock so child redraws see the new dimensions.
Source: src/termio/Termio.zig
src/termio/Thread.zig
src/termio/Exec.zig
```

```
[[I] Termio parse, write and control ]
```

```
renderer: GenericRenderer(GraphicsAPI)
|
|-- terminal_state: terminal.RenderState     owns reusable snapshot -> [J]
|   `-- terminal_state_frame_count           periodic retained-memory reset
|
|-- fonts                                    shaping dependencies
|   |-- font_grid: *SharedGrid                borrowed shared cache
|   |-- grid_metrics                         copied immutable metrics
|   `-- font_shaper / font_shaper_cache       owned shaping state
|
|-- cells / images / bg_image? / overlay?    owns renderable content
|-- search_matches / search_selected_match   owns published highlight arenas
|   `-- search_matches_dirty                 pending highlight refresh
|
|-- graphics                                 per-surface resources
|   |-- api: GraphicsAPI                     owns graphics implementation state
|   |   `-- device                           borrowed App-scoped dependency
|   |-- swap_chain?: SwapChain               owns buffered FrameState values
|   |   `-- targets / buffers / atlas textures / custom shader state
|   |-- shaders / uniforms / custom_shader_uniforms
|   `-- latest_frame / display_link?         presentation handoff and pacing
|
`-- draw_mutex / config / size              owns drawing coordination
    |-- focused / visible / display_realized / health
    |-- scrollbar / scrollbar_dirty / last_bottom_node / last_bottom_y
    |-- cells_rebuilt / images_rebuilt / reinitialize_shaders
    |-- kitty_animation_clock / kitty_animation_next_ms
    `-- surface_mailbox                      borrowed App routing address

RenderState is a snapshot, not the authoritative Terminal.
The graphics implementation borrows App's device and owns its per-surface resources.
Source: src/renderer/generic.zig
src/renderer/Metal.zig
src/renderer/OpenGL.zig
```

```
[renderer: GenericRenderer(GraphicsAP]
```

```
[J] Renderer snapshot, draw and replacement
|
|-- updateFrame(shared_state, cursor_blink_visible) -> !void
|   |-- lockDemand(); skip snapshot while synchronized_output is enabled
|   |-- Apply configured scroll-to-bottom; advance Kitty image animations
|   |-- terminal_state.beginUpdate(terminal) -> copy visible terminal state
|   |-- Clone preedit / links / scrollbar; update image placements
|   |-- Mark search viewport dirty if changed; unlockDemand()
|   |-- terminal_state.endUpdate() -> finish snapshot outside shared lock
|   |-- Apply validated search highlights and regex links
|   `-- Rebuild cells / shape glyphs / prepare images; font_shaper.endFrame()
|
|-- drawFrame(sync) -> !void                  Surface.draw() passes true
|   |-- Lock draw_mutex; enter graphics API frame context
|   |-- Skip zero-size/unrealized target; rebuild released swap chain if needed
|   |-- Skip unchanged frame unless sync or animation requires drawing
|   |-- Acquire FrameState; resize targets; refresh shaders if invalidated
|   |-- Sync atlas textures from shared font grid -> [K]
|   |-- Upload cells / images / uniforms; execute graphics render passes
|   |-- Present or export frame; release completed frame for reuse
|   `-- Send scrollbar update; unlock; synchronize display pacing as needed
|
|-- Thread.drainMailbox(font_grid) -> setFontGrid(grid)
|   |-- Lock draw_mutex; install borrowed grid and copied metrics
|   |-- Reset shaping cache / atlas generations; update cell uniforms
|   `-- Mark full rebuild; unlock; SharedGridSet.deref(old_key)
|
|-- Thread.drainMailbox(resize / change_config / search_*)
|   |-- Set size/uniforms; replace config-derived rendering settings
|   |-- Replace owned highlight arenas; mark search highlights dirty
|   `-- Rebuild affected resources on subsequent update/draw
|
`-- displayUnrealized() / setVisible() / deinit()
    |-- Release swap chain when hidden; release shaders too when unrealized
    |-- Recreate released targets on next permitted draw
    `-- Stop display link; free snapshot / shaper / images / GPU state on teardown

The terminal mutex guards snapshots and limited terminal mutations, not GPU drawing.
draw_mutex serializes drawing with resource updates, including host Surface.draw().
Source: src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[[J] Renderer snapshot, draw and repl]
```

```
Outside Surface: application and host services
|
|-- App                                     borrowed by Surface -> [L]
|   |-- surfaces: SurfaceList                owns registry, not layout
|   |-- mailbox: Mailbox.Queue               owns main-thread queue
|   |-- focused / focused_surface?           application focus bookkeeping
|   |-- font_grid_set: SharedGridSet          owns shared font entries -> [K]
|   |   `-- map / font_lib / font_discover? / lock
|   `-- device: ?*renderer.Device            owns lazy graphics device
|
`-- apprt.runtime / host                    outside core Surface
    |-- runtime.App / runtime.Surface       native UI and session wrapper
    |-- windows / tabs / splits             host-owned layout and lifetime
    |-- performAction()                     title, notification, scrollbar, UI
    |-- clipboardRequest() / open_url       clipboard and URL services
    `-- rt_surface.close(confirm)           host-driven destruction boundary

App's registry identifies live runtime surfaces; it is not the UI layout tree.
Runtime choice is compile-time; host callbacks and actions cross the core boundary.
Source: src/App.zig
src/apprt.zig
src/apprt/embedded.zig
```

```
[Outside Surface: application and hos]
```

```
[K] SharedGridSet and SharedGrid services
|
|-- SharedGridSet                            App-owned shared collection
|   |-- map[Key]: ReffedGrid                 owns stable grid pointer / ref count
|   |-- Key                                 owned font config and desired size
|   `-- font_lib / font_discover? / lock     library and lookup coordination
|
|-- SharedGrid                              owns reusable font data
|   |-- resolver.collection                  owned faces and fallback collection
|   |-- resolver.discover                    borrowed set-level discovery
|   |-- metrics                              immutable cell metrics
|   |-- codepoints / glyphs                  resolution and raster caches
|   `-- atlas_grayscale / atlas_color / lock shared pixels and synchronization
|
|-- ref(config, size) -> !{Key, *SharedGrid}
|   |-- Build key; lock set; look up matching entry
|   |-- Increment existing reference or construct resolver/collection/grid
|   `-- Return stable key / grid; unlock
|
|-- getIndex(alloc, cp, style, presentation) -> !?Collection.Index
|   `-- Check cache under grid lock; resolve/load fallback face on miss
|
|-- renderGlyph(alloc, index, glyph, options) -> RenderGlyphError!Render
|   `-- Rasterize missing glyph; cache atlas location under grid lock
|
`-- deref(key) -> void
    |-- Lock set; decrement outstanding reference
    `-- Destroy key / grid / caches / atlases and remove entry at final release

Surface retains the current key; renderer borrows the grid while that reference is live.
SharedGridSet outlives all per-surface references and owns font discovery.
Source: src/font/SharedGridSet.zig
src/font/SharedGrid.zig
```

```
[[K] SharedGridSet and SharedGrid ser]
```

```
[L] App dispatch and runtime boundary
|
|-- surfaceMailbox().push(message) -> Queue.Size
|   |-- Wrap Surface address and message in App.Message.surface_message
|   |-- App.Mailbox.push() -> App.mailbox
|   `-- rt_app.wakeup() -> schedule main-thread tick
|
|-- App.tick() -> !void
|   |-- drainMailbox() -> route application or surface-addressed message
|   |-- surfaceMessage() -> hasSurface() registry check
|   |   |-- Call Surface.handleMessage() only for registered core pointer
|   |   `-- Ignore stale surface address after removal
|   `-- Surface.handleMessage() -> runtime performAction() or core state update
|
|-- runtime.Surface callbacks -> core Surface
|   |-- Forward keyboard / mouse / text / IME events
|   |-- Forward size / scale / focus / visibility changes
|   `-- Complete clipboard request -> Surface.completeClipboardRequest()
|
|-- performAction(target, action, value) -> !bool
|   |-- Route titles / notifications / scrollbar / UI changes to host
|   `-- Handle clipboard contents and open_url through runtime services
|
`-- rt_surface.close(confirm) -> void
    |-- Ask host to close or confirm; leave core alive until destruction
    |-- Remove runtime surface from App registry during host teardown
    `-- Surface.deinit() -> join workers and release per-session state

App dispatch checks registration, not keyboard focus, before addressing a Surface.
Embedded runtime demonstrates host-owned destruction; core close is not self-destruction.
Source: src/App.zig
src/apprt/surface.zig
src/apprt/embedded.zig
```

```
[[L] App dispatch and runtime boundar]
```
