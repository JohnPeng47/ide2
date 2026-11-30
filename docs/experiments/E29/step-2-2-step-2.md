# Ghostty · step 2 canvas · Target style · Astra/high · sample 2

[E29 · Expand selected diagrams in place](../E29.md) · [Experiment overview](../README.md)

From step 2 canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/a9fc2ca3-e807-44da-a613-c3d6ee761e11.json) · Cell `970d01e5-6e61-4ec3-8612-5bea946d95f5:1:alternative`

Pinned prompt **Ghostty target-style expansion** (v1).

## Ghostty · from step 2 · sample 2

```
Surface: one terminal session (src/Surface.zig)
|
|-- session: Surface                              owns session lifetime -> [A]
|   |-- id / focused / visible / readonly / child_exited
|   |-- command_timer / last_bell_time / selection_scroll_active
|   |-- config: DerivedConfig                     owns copied settings
|   |   `-- arena / keybind / font / clipboard / mouse / padding
|   |-- config_conditional_state / font_size_adjusted
|   `-- font_grid_key / font_size / font_metrics / size: renderer.Size
|
|-- app / rt_app / rt_surface                     borrowed host references
|   |-- surfaceMailbox(): apprt.surface.Mailbox    address adapter only
|   |   `-- app.mailbox -> handleMessage()         main thread dispatch
|   `-- close() -> rt_surface.close(confirm)      host completes destruction
|
|-- keyboard: Keyboard / mouse: Mouse             owns input state -> [B]
|   |-- sequence_set / table_stack[].set          borrowed config bindings
|   |-- sequence_queued: ArrayList(WriteReq)       owns deferred input
|   |-- table_stack[].once / last_trigger / pressed_key / last_binding_trigger
|   |-- click_state / mods / event_point / pressure_stage
|   |-- selection_gesture: SelectionGesture       owns tracked gesture pins
|   `-- pending_scroll_x/y / hidden / over_link / link_point
|
|-- io / io_thread / io_thr                       IO state and execution
|   |-- io: termio.Termio                         owns emulator and backend
|   |-- queueIo(msg, mutex)                       transfers outgoing messages
|   `-- io_thread: termio.Thread / io_thr: Thread  owns worker and handle
|       |-- loop / stop / wakeup_c                worker event machinery
|       `-- scroll / coalesce / sync_reset / flags
|
|-- renderer_state: renderer.State                shared access bridge
|   |-- mutex: *Mutex                             allocated by surface
|   |-- terminal: *Terminal -> io.terminal         borrowed emulator
|   |-- inspector: ?*Inspector                    borrowed optional tool
|   |-- preedit: ?Preedit                         owns codepoint slice
|   `-- mouse / demand / handoff_gen              input and lock scheduling
|
`-- renderer / renderer_thread / search / inspector
    |-- renderer: GenericRenderer(GraphicsAPI)     owns frame resources
    |-- renderer_thread / renderer_thr            owns worker and handle -> [C]
    |   |-- mailbox / loop / wakeup / stop / draw_now
    |   |-- render_h / cursor_h / compression / flags / config
    |   `-- renderer / state / surface            borrowed worker endpoints
    |-- draw() -> renderer.drawFrame(true)         host synchronous draw
    |-- search: ?Search                           owns optional worker
    |   |-- state: terminal.search.Thread         owns loop and search state
    |   `-- thread: std.Thread                    joined before state cleanup
    `-- inspector: ?*Inspector                    owns optional allocation
        `-- gui / mouse                           inspection and recording

Surface owns both workers, not the App or native layout.
Renderer, search and inspector are Surface-owned siblings.
Source: src/Surface.zig
src/renderer/State.zig
src/renderer/Thread.zig
src/termio/Thread.zig
```

```
[Surface: one terminal session (src/S]
```

```
io: owned termio.Termio (src/termio/Termio.zig)
|
|-- backend: Backend.exec                         owns Exec
|   |-- initTerminal(&terminal)                   initial pwd and geometry
|   `-- threadEnter(td)                           worker local backend state
|
|-- terminal_stream: Stream(StreamHandler)        owns persistent parser -> [D]
|   |-- parser: Parser / utf8decoder: UTF8Decoder  retained decoding state
|   `-- handler: StreamHandler                    owns protocol state
|       |-- apc / dcs / kitty_clipboard_grants / kitty_clipboard_write
|       |-- tmux_viewer?                           compiled control mode state
|       |-- terminal / size / enquiry_response    borrowed sibling data
|       |-- termio_mailbox                        borrowed reply destination
|       `-- surface_mailbox / renderer_mailbox / renderer_wakeup
|
|-- terminal: terminal.Terminal                   owns authoritative emulator
|   `-- screens / modes / colors / geometry       expanded in terminal diagram
|
|-- mailbox: termio.Mailbox                       owns outgoing queue -> [E]
|   `-- spsc: { queue: *Queue, wakeup: Async }
|       `-- Queue: BlockingQueue(Message, 64)     consumed by Surface.io_thread
|
|-- config: DerivedConfig                         owns arena and settings
|   |-- palette / colors / cursor / image_storage_limit
|   `-- clipboard limits / enquiry_response / conditional_state
|
`-- size / last_cursor_reset / thread_enter_state / renderer_state
    |-- thread_enter_state: *ThreadEnterState     owns temporary arena and input
    `-- renderer_state / renderer_mailbox / renderer_wakeup / surface_mailbox
        `-- processOutput(bytes)                  borrowed shared mutex

Worker shutdown precedes Termio.deinit(). ThreadData lives in the IO worker.
The stream borrows terminal; neither renderer nor parser owns it separately.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/termio/mailbox.zig
```

```
[io: owned termio.Termio (src/termio/]
```

```
renderer: GenericRenderer(GraphicsAPI) (src/renderer/generic.zig)
|
|-- terminal_state / search_matches / scrollbar    frame preparation state -> [J]
|   |-- terminal_state: terminal.RenderState       owns snapshot
|   |   `-- row_data / rows / cols / colors / cursor / dirty
|   |-- terminal_state_frame_count                bounds retained snapshot memory
|   |-- search_matches / search_selected_match    owns message arenas
|   `-- search_matches_dirty / scrollbar / last_bottom_node/y
|
|-- font_shaper / font_shaper_cache / font_grid     font dependencies
|   |-- font_shaper / font_shaper_cache            owns shaping state
|   |-- font_grid: *SharedGrid                     borrowed shared font cache
|   `-- grid_metrics                              copied immutable font metrics
|
|-- cells / images / bg_image / overlay?           owns renderable data
|   |-- cells_rebuilt / images_rebuilt / bg_image_changed
|   `-- uniforms / custom_shader_uniforms / bg_image_buffer
|
|-- api / swap_chain / shaders                    per surface graphics -> [K]
|   |-- api: GraphicsAPI                          owns API instance
|   |   `-- device                                borrowed App scoped dependency
|   |-- swap_chain: ?SwapChain                     owns buffered GPU frames
|   |   |-- frames[]: FrameState                   targets buffers atlas textures
|   |   `-- frame_index / frame_sema               in flight frame accounting
|   |-- shaders / reinitialize_shaders / target_config_modified
|   `-- latest_frame / display_link?              exported frame and pacing
|
`-- draw_mutex / config / size / focused / visible / display_realized
    |-- health / presentation_health              atomic status reporting
    |-- first_frame_time / last_frame_time / kitty_animation_clock
    |-- kitty_animation_next_ms                   next animation deadline
    |-- surface_mailbox                           borrowed UI address
    `-- setFontGrid(grid)                          replacement from renderer.Thread
        `-- SharedGridSet.deref(old_key)           thread releases previous reference

Renderer owns snapshots and per-surface resources, not terminal or device.
The draw mutex differs from the shared terminal mutex.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
src/renderer.zig
src/terminal/render.zig
```

```
[renderer: GenericRenderer(GraphicsAP]
```

```
Outside Surface: application and host services
|
|-- app: App                                      borrowed by Surface -> [L]
|   |-- surfaces: SurfaceList                     owns runtime surface registry
|   |-- focused / focused_surface / first / config_conditional_state
|   |-- mailbox: Mailbox.Queue                    owns application message queue
|   |   `-- surface_message: { surface, message }  addressed main thread delivery
|   |-- font_grid_set: SharedGridSet               owns shared entries -> [M]
|   |   `-- map[Key]: { ref, grid: *SharedGrid }    counted font grid references
|   |-- device: ?*renderer.Device                 owns lazy graphics device
|   `-- last_notification_time / last_notification_digest
|
`-- apprt.runtime / host                          selected at compile time
    |-- native windows / tabs / splits            host layout and lifecycle
    |-- input / geometry callbacks -> Surface     borrowed core entry points
    |-- performAction(target, action, value)       titles notifications scrollbar UI
    |-- clipboardRequest() / setClipboard()       asynchronous host services
    |-- open_url action                           host URL opening
    `-- rt_surface.close(confirm)                 host driven Surface destruction

Shared grids and device outlive all borrowing renderers.
Removing a registry entry does not destroy its runtime surface.
Source: src/App.zig
src/apprt.zig
src/apprt/surface.zig
src/apprt/embedded.zig
```

```
[Outside Surface: application and hos]
```

```
Exec backend (src/termio/Exec.zig)
|
|-- subprocess: Subprocess                        owns child configuration -> [F]
|   |-- arena / cwd / env / args                   command and shell integration
|   |-- grid_size / screen_size                    cached PTY geometry
|   |-- pty: ?Pty                                  owns terminal device
|   |-- process: ?Process                          owns child handle
|   |   `-- fork_exec: Command | flatpak: FlatpakHostCommand
|   `-- rt_pre_exec_info / rt_post_fork_info        host launch settings
|
|-- initTerminal(t: *Terminal)                     borrows Termio sibling
|   `-- setPwd(cwd); resize(t.cols, t.rows, pixels)
|
`-- threadEnter(io, td)                            fills caller owned ThreadData
    `-- td.backend.exec: Exec.ThreadData           IO worker scope, not Exec field
        |-- start / exited / process / process_wait_c / flatpak_wait_c
        |-- write_stream / write_queue / write_pool
        |   `-- Write: { td, req, buf: [64]u8 }     stable through completion
        |-- termios_timer / termios_mode           POSIX password mode polling
        `-- read_thread / read_thread_pipe / read_thread_fd
            `-- ReadThread                        platform read paths -> [G]
                |-- threadMainPosix()              owns Pipeline and gather worker
                `-- threadMainWindows()            separate blocking read path

Exec owns Subprocess; the IO worker owns Exec.ThreadData.
The reader borrows Termio and must finish before Termio is destroyed.
Source: src/termio/Exec.zig
src/termio/Thread.zig
```

```
[Exec backend (src/termio/Exec.zig)]
```

```
terminal: owned by Termio (src/terminal/Terminal.zig)
|
|-- screens: ScreenSet                            owns screen allocations -> [H]
|   |-- all: EnumMap(Key, *Screen)                 primary eager, alternate lazy
|   |   `-- Screen                                owns per screen state
|   |       |-- pages: PageList                    owns page storage -> [I]
|   |       |   |-- pages: List                    oldest history to active bottom
|   |       |   |   `-- Node: prev / next / serial / owned: pool | heap
|   |       |   |       `-- data: resident Page | compressed compression.Page
|   |       |   |           `-- Page.memory retained; compressed owns encoded copy
|   |       |   |-- pool / limits / page_size / total_rows / cols / rows
|   |       |   |-- tracked_pins / viewport / viewport_pin
|   |       |   |-- page_serial / page_serial_epoch / page_compression
|   |       |   `-- Page: rows / cells / styles / grapheme_map / hyperlink_set
|   |       |-- cursor: Cursor                    tracked location and pen
|   |       |   `-- x/y / pending_wrap / style / hyperlink_id / page references
|   |       |-- saved_cursor / selection          tracked screen coordinates
|   |       |-- charset / protected_mode / no_scrollback
|   |       `-- kitty_keyboard / kitty_images / semantic_prompt / dirty
|   |-- active_key / active: *Screen              selector and borrowed alias
|   `-- generations: EnumMap(Key, usize)           invalidates removed screen handles
|
|-- modes / flags / colors / tabstops / scrolling_region
|   |-- rows / cols / width_px / height_px         terminal geometry
|   |-- title / pwd                               owns string buffers
|   `-- cursor: Cursor                            terminal level cursor state
|
|-- glyph_glossary / kitty_dnd?                    owns optional protocol data
|
`-- StreamHandler / Termio / Surface / RenderState / search
    |-- renderer.State.mutex                      borrowed synchronization boundary
    `-- compress(.incremental)                    primary screen history only

ScreenSet owns screens; active never owns another Screen.
Pins are maintained through edits; untracked references require validation.
Terminal is not single-writer: IO, Surface and renderer synchronize access.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/Screen.zig
src/terminal/PageList.zig
src/terminal/page.zig
```

```
[terminal: owned by Termio (src/termi]
```

```
[A] Surface lifetime and reconfiguration
|
|-- init(alloc, config, app, rt_app, rt_surface) -> !void
|   |-- Derive config; acquire SharedGridSet.ref() -> [M]
|   |-- Compute font metrics, padding and initial renderer.Size
|   |-- Initialize App.device if absent; construct renderer and shared mutex
|   |-- Initialize renderer_thread and io_thread; install stable self pointers
|   |-- Construct Exec, Mailbox and Termio; bind renderer_state.terminal
|   `-- resize() -> spawn renderer worker -> spawn IO worker -> host size/title
|
|-- updateConfig(original) -> !void
|   |-- Apply conditional state; derive replacement or retain old on failure
|   |-- Replace config; drop key sequence and active table pointers
|   |-- setFontSize() -> ref grid; setCellSize() -> resize()
|   |   `-- Send font_grid with old/new keys; store new key and metrics
|   `-- Send derived configs to IO and renderer; wake renderer; notify host
|
|-- sizeCallback() / contentScaleCallback() / setCellSize() -> !void
|   |-- Update pixels, scale or cell metrics; balance padding
|   `-- resize() -> queueIo(.resize) + renderer mailbox .resize + wakeup
|
|-- childExited(info) / close() -> void
|   |-- Set child_exited; report native error or locked terminal message
|   |-- Retain surface for abnormal exit or wait_after_command as applicable
|   `-- close() -> needsConfirmQuit() -> rt_surface.close(confirm)
|       `-- Check readonly, exited, policy and locked cursorIsAtPrompt()
|
|-- handleMessage(.start_command | .stop_command) -> !void
|   |-- Store start timestamp; on stop clear timer and compute elapsed time
|   `-- Notify runtime .command_finished(exit_code, duration)
|
`-- deinit() -> void
    |-- Stop and join search -> renderer -> IO
    |-- Deinit renderer before renderer_thread; deinit io_thread
    |-- Release gesture pins before io.deinit(); destroy inspector
    |-- Free keyboard queues and tables; deref current font_grid_key
    `-- Free preedit and shared mutex; deinit copied config

Close requests host action; it does not synchronously destroy core state itself.
Workers stop before shared resources; renderer closes display link before draw_now dies.
Source: src/Surface.zig
```

```
[[A] Surface lifetime and reconfigura]
```

```
[B] Surface input and clipboard paths
|
|-- keyCallback(event) -> !InputEffect
|   |-- Remap modifiers; copy optional inspector event
|   |-- maybeHandleBinding() -> search sequence and active key tables
|   |   |-- Queue sequence bytes; consume or flush on sequence resolution
|   |   `-- performBindingAction() -> local state or runtime actions
|   |-- Check keyboard-disable mode; update modifiers and pressed_key
|   |-- encodeKeyOpts() -> lock terminal -> copy mode dependent options
|   |-- input.key_encode.encode() -> small buffer or owned allocation
|   |-- Close instead of writing if child_exited and encoding produced bytes
|   `-- queueIo() -> clear selection / scroll viewport under lock as configured
|
|-- mouseButtonCallback() / cursorPosCallback() / scrollCallback() -> !void
|   |-- Update buttons, modifiers, fractional scroll and link position
|   |-- Test mouse capture/reporting -> encode coordinates -> queueIo()
|   |-- Otherwise update SelectionGesture and Screen selection under lock
|   |   `-- Queue viewport scroll / selection-scroll timer; copy on select
|   `-- processLinks() -> openUrl() -> runtime open_url
|
|-- preeditCallback(text?) -> !void
|   |-- Lock shared state; clear prior preedit and optional selection
|   |-- Decode UTF-8 -> owned codepoints with width; mark dirty.preedit
|   `-- queueRender() -> renderer reads preedit, not PTY input
|
|-- textCallback() / completeClipboardRequest() -> !void
|   |-- Request or complete runtime clipboard read; enforce access/confirmation
|   |-- Route OSC52 / Kitty clipboard replies or ordinary paste
|   |-- completeClipboardPaste() -> lock modes; reject unsafe unconfirmed text
|   |-- Scroll bottom; input.paste.encode() -> framing and newline conversion
|   `-- queueIo(writeReq) for encoded slices; release temporary copies
|
|-- queueIo(msg, mutex) -> void
|   |-- Drop and deinit write_small / write_stable / write_alloc if readonly
|   `-- Otherwise io.queueMessage() transfers message to Termio mailbox
|
`-- focusCallback() / occlusionCallback() -> !void
    |-- Update flags; send focus/visibility to renderer and IO
    `-- Release tracked pressed key on focus loss; queue redraw as needed

Readonly gates Surface writes, not selection, scrolling or copying.
Committed text uses paste encoding; preedit stays renderer-side.
Source: src/Surface.zig
```

```
[[B] Surface input and clipboard path]
```

```
[C] Surface workers and optional consumers
|
|-- renderer_thread: renderer.Thread               owns scheduler state
|   |-- wakeupCallback() -> drainMailbox() -> renderCallback()
|   |   |-- Install config, size, font grid and search messages
|   |   |-- Gate unrealized/invisible work; renderer.updateFrame() -> [J]
|   |   `-- drawFrame(false); arm animation timer; wake compression scheduler
|   |-- cursorTimerCallback() -> toggle blink -> render wakeup
|   `-- compression.step() -> tryLock shared terminal
|       |-- Defer if busy or compressionActivity changed
|       `-- Terminal.compress(.incremental); reschedule pending work
|
|-- search: ?Surface.Search                        owns state and worker handle
|   |-- state: terminal.search.Thread
|   |   |-- mailbox / loop / wakeup / stop / refresh
|   |   `-- search: ?TerminalSearch / notify_state / opts
|   |       `-- ScreenSearch / matches             copied searchable data
|   |-- performBindingAction(.search) -> lazily init and spawn on nonempty text
|   |-- Send change_needle or select; wake search event loop
|   |   `-- select() -> lock terminal; select match and scroll it into view
|   |-- Tick TerminalSearch outside lock; feedLocked() when blocked
|   |   `-- Copy terminal data; refresh stale viewport/screen periodically
|   |-- searchCallback_() -> clone flattened highlights into message arenas
|   |   |-- Send viewport/selected highlights -> renderer mailbox
|   |   `-- Send total/selected index -> Surface mailbox -> host UI
|   `-- End search -> stop + join -> clear highlights and counts -> deinit
|
`-- inspector: ?*Inspector                         owns GUI and recordings
    |-- gui: widgets.surface.Inspector / mouse
    |   `-- key_stream.events / vt_stream / renderer_info
    |-- activateInspector() -> allocate -> publish shared pointer under lock
    |   `-- Notify IO and renderer flags; host separately shows GUI
    |-- recordKeyEvent() -> bounded history with copied encoded bytes
    |-- Termio.processOutput() -> recordPtyRead() before each parsed byte
    `-- deactivateInspector() -> clear pointer under lock -> notify -> destroy

Worker pointers borrow Surface state; search stops before terminal teardown.
Search callbacks publish messages rather than invoking mutable UI directly.
Source: src/Surface.zig
src/renderer/Thread.zig
src/terminal/search/Thread.zig
src/inspector/Inspector.zig
```

```
[[C] Surface workers and optional con]
```

```
[D] Termio output parsing
|
|-- terminal_stream: Stream(StreamHandler)         owns state across batches
|   |-- parser / utf8decoder                       escape and UTF-8 decoding
|   |-- handler.apc / handler.dcs                  partial protocol transactions
|   `-- handler.kitty_clipboard_write / grants / tmux_viewer?
|
|-- processOutput(bytes) -> void
|   |-- Lock renderer_state.mutex
|   |-- processOutputLocked() -> handler.queueRender()
|   |-- Throttle reset_cursor_blink messages using last_cursor_reset
|   |-- Parse bytes in stream order
|   |   |-- Without inspector -> terminal_stream.nextSlice(bytes)
|   |   `-- With inspector -> recordPtyRead(byte) -> terminal_stream.next(byte)
|   |-- Dispatch parser actions -> StreamHandler callbacks
|   |   |-- Mutate terminal modes, cells, screens and protocol state
|   |   |-- Queue protocol replies through termio_mailbox
|   |   `-- Send title/clipboard/UI messages to Surface; wake renderer
|   |-- Notify mailbox if handler.termio_messaged; clear flag
|   `-- Unlock shared state; return batch to Exec reader
|
`-- StreamHandler.messageWriter() / surfaceMessageWriter()
    |-- Try immediate enqueue under shared lock
    |-- Release shared lock if blocking delivery is necessary
    `-- Enqueue with backpressure; reacquire before further terminal access

Stream state persists between reads; chunk boundaries are not protocol boundaries.
Callbacks mutate borrowed terminal state; message recipients own transferred payloads.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/terminal/stream.zig
```

```
[[D] Termio output parsing]
```

```
[E] Termio worker dispatch and mutation
|
|-- Thread.threadMain_(io) -> !void                 Surface owns worker
|   |-- Allocate CallbackData.data: ThreadData in worker stack
|   |-- Termio.threadEnter() -> prepare initial input -> backend.threadEnter()
|   |-- Write startup input; destroy temporary arena even on failure
|   `-- Arm mailbox/stop events -> run loop -> threadExit() -> data.deinit()
|
|-- queueMessage(msg, mutex) -> void
|   |-- Mailbox.send() -> immediate enqueue or notify and wait for room
|   |   `-- Temporarily release supplied locked mutex on blocking path
|   `-- Mailbox.notify() -> Thread.wakeupCallback() -> drainMailbox()
|
|-- drainMailbox() -> !void
|   |-- write_* -> Termio.queueWrite() -> Exec.queueWrite()
|   |-- resize -> coalesce latest size -> coalesceCallback() -> resize()
|   |-- change_config -> changeConfig(); inspector -> worker flag
|   |-- clear_screen / scroll_viewport / jump_to_prompt -> locked terminal edits
|   |-- focused / reports / grants -> Termio handlers and protocol writes
|   `-- Wake renderer once after drain; free consumed owned payloads
|
|-- resize(td, size) / changeConfig(td, config) -> !void
|   |-- resize() -> cache size -> lock shared state
|   |   |-- backend.resize() -> terminal.resize() -> optional size report
|   |   `-- Unlock -> renderer resize message and wakeup
|   `-- changeConfig() -> lock -> replace arena and handler/backend settings
|       `-- Update colors and image limits; write color report directly
|
`-- Timer callbacks -> void
    |-- syncResetCallback() -> clear synchronized_output -> wake renderer
    |-- selectionScrollCallback() -> Surface.selection_scroll_tick message
    `-- stopCallback() -> stop loop; shutdown backend before freeing ThreadData

Only the IO worker queues backend writes; it must not block enqueueing to itself.
PTY resize and emulator resize hold the parse mutex to order child redraws.
Source: src/termio/Thread.zig
src/termio/Termio.zig
src/termio/mailbox.zig
```

```
[[E] Termio worker dispatch and mutat]
```

```
[F] Exec launch, write and shutdown
|
|-- Exec.init() -> !Exec
|   |-- Subprocess.init() -> own arena, cwd, args and environment
|   `-- Prepare command and shell integration; defer actual child launch
|
|-- threadEnter(io, td) -> !void
|   |-- subprocess.start() -> create PTY -> launch fork_exec or Flatpak command
|   |-- Install exit watcher, write stream, quit pipe and termios timer
|   |-- Spawn read_thread -> platform read path -> [G]
|   `-- Store td.backend.exec; arm exit watcher and POSIX termios polling
|
|-- queueWrite(data, linefeed) -> !void
|   |-- Return without writing if td.backend.exec.exited
|   |-- Allocate pooled Write; copy chunks into stable 64-byte buffers
|   |   `-- Expand CR to CRLF when linefeed_mode is enabled
|   |-- write_stream.queueWrite() -> event loop completion
|   `-- ttyWrite() -> return Write to pool; log write failure if any
|
|-- processExitCommon() / termiosTimer()            event callbacks
|   |-- Mark exited; publish exit code/runtime -> Surface mailbox
|   `-- Compare termios mode; publish password_input changes -> Surface
|
`-- threadExit(td) -> void
    |-- Account for external exit; subprocess.stop()
    |-- Signal quit pipe; cancel blocking Windows read if needed
    |-- Join read_thread; reader joins its POSIX gather worker
    `-- ThreadData.deinit() -> release stream, write pool, watcher and timer

Subprocess.start(), not Exec.init(), starts the child.
Write requests and buffers stay pointer-stable until completion.
Source: src/termio/Exec.zig
src/termio/Termio.zig
```

```
[[F] Exec launch, write and shutdown]
```

```
[G] Exec PTY read pipeline
|
|-- ReadThread.threadMainPosix()                    owns local Pipeline
|   |-- bufs: [4][65536]u8 / lens: [4]usize         bounded batch storage
|   |-- head / tail / count / done                ring publication state
|   |-- mutex / batch_ready / slot_free            pipeline synchronization
|   `-- bridging / idle_read_fd / idle_write_fd    refill gap interruption
|
|-- threadMainPosix(fd, io, quit) -> void
|   |-- Set PTY nonblocking; create optional idle pipe; spawn gather worker
|   |-- Wait for published tail batch or done with empty ring
|   |-- Borrow batch outside pipeline mutex -> io.processOutput(batch) -> [D]
|   |-- Advance tail, decrement count; signal slot_free
|   |-- Interrupt bridge poll when parse becomes idle
|   `-- renderer_state.yieldToDemand() -> repeat until drained; join gather
|
|-- gatherMainPosix(fd, quit, pipeline) -> void
|   |-- Wait for free ring slot; poll PTY and quit descriptors
|   |-- Drain bytes into head buffer; bridge short gaps while parser is busy
|   |-- Publish length/head/count under mutex; signal batch_ready
|   `-- Mark done on quit, EOF or error; wake parser to drain remaining batches
|
`-- threadMainWindows(fd, io, quit) -> void
    |-- Read through separate blocking path; feed Termio.processOutput()
    `-- Exit when read ends or shutdown interrupts it

Gather never parses terminal state; parse retains a slot until processOutput returns.
The pipeline mutex protects batches; renderer_state.mutex protects the emulator.
Source: src/termio/Exec.zig
src/renderer/State.zig
```

```
[[G] Exec PTY read pipeline]
```

```
[H] Terminal editing and screen selection
|
|-- printSlice() / print() -> !void
|   |-- Resolve active Screen and current cursor pen/modes
|   |-- Decode width/charset and handle pending wrap; index() when needed
|   |-- Write page cells, graphemes, styles and hyperlink references
|   `-- Advance cursor and pending_wrap; mark changed rows for snapshots
|
|-- cursor*() / setAttributes() / erase*() / insert*() / delete*()
|   |-- Apply margins, origin/protection modes and requested counts
|   |-- Move cursor or edit active rows; repair wide-cell boundaries as needed
|   `-- Maintain page references, selection validity and dirty state
|
|-- index() / scrollUp() / scrollDown() -> terminal mutation
|   |-- Move cursor inside region or scroll when reaching its edge
|   |-- Grow retained history for eligible top-anchored full-width scrolling
|   |   `-- Screen.cursorDownScroll() -> PageList growth and history limits
|   `-- Otherwise shift region in place; update cursor and image placements
|
|-- switchScreenMode(mode, enabled) -> !void
|   |-- Apply mode-specific cursor save or alternate clear rules
|   |-- switchScreen(key) -> end old hyperlink; lazily initialize target
|   |-- Copy charset; clear target selection; dirty images and full redraw
|   |-- ScreenSet.switchTo() -> update active_key and active alias
|   `-- Copy/restore cursor or clear target according to mode 47/1047/1049
|
`-- scrollViewport(behavior) / Screen.select(selection) -> state update
    |-- Move viewport in PageList without editing output text
    |-- Track selection endpoints; mark selection and viewport redraw state
    `-- Expose synchronized data to RenderState snapshot and search copies

StreamHandler, IO actions and Surface are callers, not additional owners.
ScreenSet.remove() increments generation; stale external screen handles must be rejected.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
src/terminal/ScreenSet.zig
src/terminal/PageList.zig
```

```
[[H] Terminal editing and screen sele]
```

```
[I] Terminal resize and cold page storage
|
|-- Terminal.resize(alloc, opts) -> ResizeError!void
|   |-- Reject zero rows/cols before mutation
|   |-- Update pixel geometry; clear synchronized_output
|   |-- Return if cell dimensions match; otherwise stage replacement tabstops
|   |-- Resize primary with wraparound-dependent reflow
|   |-- Resize existing alternate without reflow
|   |   `-- On failure remove/recreate alternate or fall back to primary
|   `-- Commit tabstops, rows/cols and full scrolling region; dirty full screen
|
|-- PageList.resize() / grow() / scroll() -> storage updates
|   |-- Reflow or extend pages; move tracked pins with stored content
|   |-- Maintain viewport, logical row/byte accounting and history limits
|   `-- Update node serials and compression activity as storage changes
|
|-- Terminal.compress(.incremental) -> CompressionResult
|   |-- Select primary.pages; reject unsupported physical memory reclaim
|   |-- Resume serial-based traversal of cold historical prefix
|   |-- Bound candidate inspection; attempt resident-page compression
|   |   |-- Encode candidate without changing live node
|   |   `-- Commit compressed copy and discard physical backing on success
|   `-- Return pending for continuation/verification, otherwise complete
|
`-- Node.page() / pagePreservingState(alloc) -> page access
    |-- page() -> restore compressed bytes into retained virtual mapping
    `-- pagePreservingState() -> borrow resident page or own decoded copy
        `-- PreservedPage.deinit() -> free only the temporary owned copy

Compression retains page identity and virtual mapping; failure leaves a resident page.
Compression targets primary cold history, not both screens or active rows.
Source: src/terminal/Terminal.zig
src/terminal/PageList.zig
```

```
[[I] Terminal resize and cold page st]
```

```
[J] Renderer snapshot and cell preparation
|
|-- updateFrame(state, cursor_blink_visible) -> Allocator.Error!void
|   |-- Periodically reset retained snapshot; create temporary frame arena
|   |-- state.lockDemand() -> announce waiter and acquire terminal mutex
|   |-- Return early while synchronized_output is set
|   |-- Apply configured scroll-to-bottom; tick Kitty image animations
|   |-- terminal_state.beginUpdate(terminal) -> copy dirty viewport state
|   |   |-- Mark search_viewport_dirty when snapshot changed
|   |   `-- Capture scrollbar, preedit clone, links and inspector overlay input
|   |-- Update Kitty placements with draw_mutex while terminal is locked
|   `-- state.unlockDemand() -> unlock and wake yielding parse thread
|
|-- terminal_state.endUpdate() -> finish snapshot outside terminal lock
|   |-- Resolve styles and regex links from copied state
|   |-- Clear stale search highlights; apply selected match before other matches
|   `-- Rebuild inspector overlay from captured feature data
|
`-- rebuildCells() -> renderable frame data
    |-- Acquire draw_mutex; shape dirty rows with font_shaper and cache
    |-- Resolve glyphs in shared font_grid; build cell backgrounds/foregrounds
    |-- Include selection, search, links, cursor and preedit
    |-- Update scrollbar cache, images and shader uniforms
    `-- Release draw_mutex; sync display link; draw prepared frame -> [K]

Snapshotting also advances viewport/animation state under the shared mutex.
Cell building and GPU drawing use the separate draw mutex, not the terminal lock.
Source: src/renderer/generic.zig
src/renderer/State.zig
```

```
[[J] Renderer snapshot and cell prepa]
```

```
[K] Renderer drawing and resource replacement
|
|-- drawFrame(sync) -> !void
|   |-- Lock draw_mutex; query GraphicsAPI.surfaceSize()
|   |-- Skip zero-size/unrealized output; rebuild missing swap_chain if drawable
|   |-- Skip unchanged async frame; otherwise acquire next frame permit
|   |-- Refresh shaders/targets as needed; upload images, cells and uniforms
|   |-- Sync changed grayscale/color atlases under SharedGrid read lock
|   |-- api.beginFrame() -> background -> layered images and text
|   |-- Run optional custom shader passes; frame_ctx.complete(sync)
|   `-- Publish dirty scrollbar; unlock; adjust display-link pacing if needed
|
|-- setFontGrid(grid) -> void
|   |-- Lock draw_mutex; replace borrowed grid and metrics
|   |-- Reset atlas sync counters and shaper cache; update cell size/uniforms
|   `-- Mark all rows dirty; renderer.Thread then deref(old_key)
|
|-- changeConfig(config) / setScreenSize(size) -> renderer state update
|   |-- Replace derived settings or geometry; update uniforms and dirty state
|   `-- Defer GPU target/shader rebuilds until drawing permits allocation
|
`-- threadExit() / deinit() -> void
    |-- Release GPU resources on renderer thread with appropriate API context
    |-- Close display link before Surface frees renderer_thread.draw_now
    `-- Free CPU snapshot, search arenas, shaper/cache, cells and API state

Surface.draw(true) uses the same draw mutex for host-driven synchronous drawing.
Resource teardown does not destroy the App-owned graphics device or shared font grid.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[[K] Renderer drawing and resource re]
```

```
[L] App and host dispatch
|
|-- surfaceMailbox().push(msg) -> Queue.Size
|   |-- Wrap { surface, message } as App.Message.surface_message
|   |-- App.Mailbox.push() -> bounded queue -> rt_app.wakeup()
|   `-- Host tick -> App.tick() -> drainMailbox()
|       |-- Check hasSurface() against runtime surfaces' core pointers
|       `-- Deliver Surface.handleMessage() only if still registered
|
|-- Surface.handleMessage() -> !void
|   |-- Apply core state changes or forward performAction() to runtime
|   |-- Publish title, notification, scrollbar and search UI updates
|   `-- Request clipboard/URL services; runtime completes clipboard callbacks
|
|-- addSurface() / deleteSurface() -> registry update
|   |-- Append runtime pointer and stop optional quit timer on add
|   |-- Clear focused pointer and remove matching entries on delete
|   `-- Start optional quit timer when registry becomes empty
|
`-- Surface.close() / App.deinit() -> lifetime boundary
    |-- Forward close confirmation to rt_surface.close(); host chooses destruction
    |-- App.deinit() -> deinit remaining runtime surfaces and registry
    |-- Assert shared grid references drained; deinit font_grid_set
    `-- Deinit App.device after all borrowing renderers are gone

App owns registry storage, not Surface-local layout; host handles windows/tabs/splits.
Queued surface messages do not extend a Surface lifetime.
Source: src/App.zig
src/apprt/surface.zig
src/Surface.zig
src/apprt/embedded.zig
```

```
[[L] App and host dispatch]
```

```
[M] Shared font grids and glyph caches
|
|-- SharedGridSet                                  App owns set
|   |-- map: Key -> { ref, grid: *SharedGrid }      stable grid allocations
|   `-- font_lib / font_discover? / lock            shared font services
|
|-- SharedGrid                                     set owns allocation
|   |-- resolver: CodepointResolver                owns fallback collection
|   |-- metrics / codepoints / glyphs              immutable metrics, mutable caches
|   |-- atlas_grayscale / atlas_color              owns raster storage
|   `-- lock: RwLock                               shared cache synchronization
|
|-- SharedGridSet.ref(config, size) -> !{ Key, *SharedGrid }
|   |-- Build key; lock set; look up entry
|   |-- Increment existing ref or construct collection/resolver/grid with ref=1
|   `-- Return key and shared pointer to Surface; renderer borrows grid
|
|-- getIndex(cp, style, presentation) -> !?Collection.Index
|   |-- Probe codepoint cache under read lock
|   `-- On miss take write lock, recheck, resolve fallback and cache even misses
|
|-- renderGlyph(index, glyph, opts) -> RenderGlyphError!Render
|   |-- Probe glyph cache; write-lock and recheck on miss
|   |-- Rasterize into grayscale/color atlas; grow atlas if full
|   `-- Cache glyph placement -> renderer copies changed atlas data to GPU
|
`-- SharedGridSet.deref(key) -> void
    |-- Lock set; decrement reference if other users remain
    `-- Otherwise free key, grid caches, resolver and atlases; remove entry

Surface holds the current key; renderer thread releases the old key after replacement.
Set lifetime covers font discovery; borrowed grids remain valid while referenced.
Source: src/font/SharedGridSet.zig
src/font/SharedGrid.zig
src/Surface.zig
src/renderer/Thread.zig
```

```
[[M] Shared font grids and glyph cach]
```
