# Ghostty · step 2 canvas · Target style · Astra/high · sample 1

[E29 · Expand selected diagrams in place](../E29.md) · [Experiment overview](../README.md)

From step 2 canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/f7a330c5-6af7-4d17-8487-e8c780bc97d6.json) · Cell `970d01e5-6e61-4ec3-8612-5bea946d95f5:1:alternative`

Pinned prompt **Ghostty target-style expansion** (v1).

## Ghostty · from step 2 · sample 1

```
Surface: one terminal session
|
|-- Surface: session and host boundary
|   |-- id / focused / visible / readonly         session identity and gates
|   |-- child_exited / command_timer              command lifecycle state
|   |-- app / rt_app / rt_surface: borrowed pointers
|   |-- init() / deinit() -> [A]                  owned session lifetime
|   `-- close() -> rt_surface.close(confirm)      host completes destruction
|
|-- Surface: settings and geometry -> [C]
|   |-- config: owns DerivedConfig
|   |   |-- arena / keybind / font / links        copied configuration storage
|   |   `-- clipboard / mouse / selection policies
|   |-- config_conditional_state                 per-surface theme conditions
|   |-- font_grid_key / font_size / font_metrics  shared grid reference token
|   |-- font_size_adjusted                       preserve manual font size
|   `-- size: renderer.Size                      screen cells and padding
|
|-- Surface: input state -> [B]
|   |-- keyboard: owns Keyboard
|   |   |-- sequence_set / last_trigger           borrowed binding and suppression state
|   |   `-- sequence_queued / table_stack         owns writes and borrowed-set stack
|   |-- pressed_key / last_binding_trigger       surface-level event tracking
|   `-- mouse: owns Mouse
|       |-- click_state / mods / event_point      button and report state
|       |-- selection_gesture: SelectionGesture   tracked selection gesture pins
|       `-- pending_scroll_x/y / link_point / hidden
|
|-- Surface: owned execution state
|   |-- io: owns termio.Termio                    see io spine
|   |-- io_thread / io_thr: owns worker           loop and join handle
|   |-- renderer_state: owns State -> [D]         shared access and auxiliaries
|   |   |-- mutex / demand / handoff_gen          allocated lock and scheduling counters
|   |   |-- terminal: borrowed -> io.terminal     authoritative emulator pointer
|   |   `-- preedit / mouse / inspector?          shared presentation inputs
|   |-- renderer: owns GenericRenderer           see renderer spine
|   `-- renderer_thread / renderer_thr           owns loop and worker handle
|
|-- Surface: owned optional auxiliaries
|   |-- search?: owns Search                     state plus worker handle
|   |   `-- state: terminal.search.Thread        query and match tracking
|   `-- inspector?: owns *Inspector              gui and event recording
|       `-- gui / mouse                          inspection and vt history
`-- Surface: routing adapters
    |-- surfaceMailbox(): address adapter        app mailbox main-thread dispatch
    `-- queueIo(msg): ownership gate              readonly discards writes only

Surface owns its workers and joins them before releasing shared state.
The host owns window/tab/split lifecycle; Surface borrows App services.
Source: src/Surface.zig
src/renderer/State.zig
```

```
[Surface: one terminal session]
```

```
io: owns termio.Termio
|
|-- backend / terminal: owned session machinery
|   |-- backend: owns Backend.exec               see exec spine
|   |   `-- initTerminal() / threadEnter(td)      initialize sibling and worker
|   `-- terminal: owns terminal.Terminal         see terminal spine
|
|-- terminal_stream: owns Stream -> [E]          parsing and protocol dispatch
|   |-- parser: Parser                           persistent escape sequence state
|   `-- handler: owns StreamHandler
|       |-- apc / dcs                            stateful protocol handlers
|       |-- kitty_clipboard_grants / kitty_clipboard_write?
|       |-- tmux_viewer?                         owned when compiled in
|       |-- terminal / size                      borrowed sibling state pointers
|       `-- termio_mailbox / termio_messaged      borrowed reply queue and notification
|
|-- mailbox: owns termio.Mailbox -> [F]           worker commands and replies
|   `-- spsc.queue / wakeup                      queued messages and notification
|-- config / size / thread_enter_state: session settings
|   |-- config: owns DerivedConfig
|   |   |-- colors / cursor / image limits       terminal default settings
|   |   `-- enquiry_response / clipboard policies
|   |-- size / last_cursor_reset                 cached geometry and blink throttle
|   `-- thread_enter_state?: owns temporary state
|       `-- arena / input                        startup strings and files
|
`-- renderer / Surface: borrowed endpoints
    |-- renderer_state: *State                   shared mutex and terminal alias
    |-- renderer_mailbox / renderer_wakeup       render worker endpoints
    `-- surface_mailbox: address adapter          app dispatch endpoint

Termio owns the emulator, not the renderer snapshot.
ThreadData lives in the IO worker's scope, not in Termio.
Source: src/termio/Termio.zig
src/termio/mailbox.zig
src/termio/stream_handler.zig
```

```
[io: owns termio.Termio]
```

```
renderer: GenericRenderer(GraphicsAPI)
|
|-- terminal_state / search: owned frame inputs
|   |-- terminal_state: owns RenderState -> [K]   frame snapshot acquisition
|   |   `-- row_data / colors / cursor / dirty    copied visible terminal state
|   |-- terminal_state_frame_count               periodic retained-memory reset
|   |-- search_matches / search_selected_match   owns received highlight arenas
|   `-- search_matches_dirty                     invalidates snapshot highlights
|
|-- font_grid / font_shaper: font dependencies
|   |-- font_grid: borrowed *SharedGrid           shared glyph caches and atlases
|   |-- grid_metrics / font_shaper                metrics and owned shaping engine
|   `-- font_shaper_cache: owns ShaperCache       cached shaping results
|-- cells / images / uniforms: owned draw data
|   |-- cells / images / bg_image? / overlay?     prepared rendering content
|   `-- uniforms / custom_shader_uniforms        cpu-side shader parameters
|
|-- api / swap_chain / shaders -> [L]            per-surface graphics and drawing
|   |-- api: GraphicsAPI                         owns per-surface api state
|   |   `-- device: borrowed App dependency       not a per-surface owner
|   |-- swap_chain?: owns SwapChain              reusable gpu frame resources
|   |   `-- frames: FrameState                   targets buffers and textures
|   `-- shaders: owns Shaders                    pipelines and shader programs
|-- config / size / draw_mutex: control state
|   |-- config: owns DerivedConfig               copied render settings
|   |-- size / focused / visible / display_realized
|   |-- draw_mutex / latest_frame / display_link? serialization and presentation scheduling
|   `-- health / presentation_health             atomic rendering health state
|
`-- surface_mailbox / dirty flags: output control
    |-- surface_mailbox: borrowed address         scrollbar and health reports
    |-- scrollbar / scrollbar_dirty              deferred ui notification state
    |-- cells_rebuilt / images_rebuilt            pending upload and redraw flags
    `-- setFontGrid(grid)                        replacement before old-key release

The snapshot is owned; the live terminal and App device are not.
Draw state is serialized separately from the terminal mutex.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[renderer: GenericRenderer(GraphicsAP]
```

```
Outside Surface: application and host services
|
|-- App: borrowed by Surface -> [M]              application dispatch and lifetime
|   |-- surfaces: owns runtime-pointer list       registered surfaces not layout
|   |-- focused_surface? / focused               application focus tracking
|   |-- mailbox: owns Mailbox.Queue              surface-addressed main-thread messages
|   |-- font_grid_set: owns SharedGridSet -> [N]  shared font resource lifetime
|   |   |-- map[Key]: ReffedGrid                  grid pointer and reference count
|   |   |-- font_lib / font_discover? / lock      library discovery and serialization
|   |   `-- SharedGrid: owns shared font data
|   |       |-- resolver / metrics               fallback collection and cell metrics
|   |       `-- codepoints / glyphs / atlases     glyph lookup and raster caches
|   `-- device?: owns *renderer.Device           lazily initialized graphics dependency
|
`-- apprt.runtime / host                         native ui outside core surface
    |-- windows / tabs / splits                  host-managed layout and lifetime
    |-- input / geometry callbacks               calls into Surface
    |-- performAction()                          titles notifications scrollbar and ui
    |-- clipboard / open_url                     host services and completions
    `-- rt_surface.close(confirm)                host-driven Surface destruction

App owns shared services; Surface only borrows them.
Registry removal does not destroy a surface; App shutdown does deinitialize remaining runtime surfaces.
Source: src/App.zig
src/apprt.zig
src/apprt/surface.zig
```

```
[Outside Surface: application and hos]
```

```
Exec backend
|
|-- subprocess: owns Subprocess -> [G]           child and pty lifetime
|   |-- arena / cwd / env / args                 command and integration setup
|   |-- grid_size / screen_size                  cached pty geometry
|   |-- pty?: Pty                                owned pseudo-terminal
|   `-- process?: fork_exec | flatpak            owned command representation
|-- initTerminal(t): borrowed terminal           initialize pwd and geometry
|
`-- td.backend.exec: worker-owned ThreadData     not an Exec field
    |-- start / exited                           child execution status
    |-- process? / process_wait_c / flatpak_wait_c
    |   `-- processExit()                        surface mailbox exit notification
    |-- write_stream / write_queue / write_pool -> [H]
    |   `-- Write: req / buf[64] / td             stable request until completion
    |-- termios_timer / termios_mode              password-mode polling state
    `-- read_thread / read_thread_pipe / read_thread_fd
        `-- Pipeline: owned by POSIX reader       gather and parse coordination
            |-- bufs[4][65536] / lens             bounded batch storage
            |-- head / tail / count / done        ring progress and completion
            |-- mutex / batch_ready / slot_free   metadata and backpressure
            `-- bridging / idle_read/write_fd    interruptible refill-gap polling

Exec owns Subprocess; the IO worker owns ThreadData.
The POSIX reader owns Pipeline and joins its borrowing gather worker; Windows uses a separate read path.
Source: src/termio/Exec.zig
src/termio/Thread.zig
```

```
[Exec backend]
```

```
terminal: owned by Termio
|
|-- screens: owns ScreenSet                      primary and alternate storage
|   |-- all: EnumMap(Key, *Screen)                owns allocated screens
|   |   `-- Screen: primary eager / alternate lazy
|   |       |-- pages: owns PageList -> [J]       resize and storage maintenance
|   |       |   |-- pages: linked Node list       oldest history to active bottom
|   |       |   |   `-- data: resident | compressed
|   |       |   |       `-- encoded / mapping     retained virtual address storage
|   |       |   |-- pool / Node.owned             pool versus heap allocation
|   |       |   |-- tracked_pins                  stable cursor and selection locations
|   |       |   |-- viewport / viewport_pin       visible window into stored rows
|   |       |   `-- page_compression / limits     incremental work and history limits
|   |       |-- cursor / saved_cursor?            position style hyperlink and pins
|   |       |-- selection? / charset / protected_mode
|   |       |-- kitty_keyboard / kitty_images     keyboard stack and optional graphics
|   |       `-- semantic_prompt / dirty           prompt metadata and redraw flags
|   |-- active_key / active: borrowed alias       selected screen not another owner
|   `-- generations                             replaced-storage identity checks
|
|-- Terminal: emulator state -> [I]              editing and screen changes
|   |-- modes / flags / colors / tabstops         protocol settings and defaults
|   |-- rows / cols / width_px / height_px        terminal geometry
|   |-- scrolling_region / cursor                margins and terminal cursor policy
|   `-- title / pwd                              owns terminal metadata buffers
`-- Terminal: protocols and consumers
    |-- glyph_glossary / kitty_dnd?               owned protocol state
    `-- RenderState / search consumers           synchronized snapshots and copied data

Terminal owns both screens; each Screen owns its page storage.
Callers serialize shared access with renderer.State.mutex.
This includes renderer-side viewport and animation changes.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/terminal/Screen.zig
src/terminal/PageList.zig
```

```
[terminal: owned by Termio]
```

```
[A] Surface construction and destruction
|
|-- Surface.init() -> !void
|   |-- Derive config with conditional state
|   |   `-- Read runtime scale/size -> acquire shared font grid
|   |-- Initialize App.device if absent -> Renderer.init()
|   |-- Allocate mutex -> initialize renderer and IO thread state
|   |   `-- Install self fields -> point shared state at io.terminal
|   |-- Build Exec / IO mailbox / IO config -> Termio.init()
|   |-- Report cell size and limits -> resize()
|   `-- Spawn renderer then IO workers -> report initial size/title
|
|-- Surface.close() -> void
|   `-- needsConfirmQuit() -> rt_surface.close(confirm)
|       `-- Defer actual destruction to host
|
`-- Surface.deinit() -> void
    |-- Stop/join search -> stop/join renderer -> stop/join IO
    |-- Deinit renderer before renderer_thread
    |   `-- Stop display-link callbacks before freeing draw handles
    |-- Deinit IO thread -> release selection gesture -> deinit Termio
    |-- Destroy inspector -> free queued keys and table stack
    `-- Deref font_grid_key -> free preedit/mutex/config

Owned resources outlive every worker that borrows them.
Close requests do not directly free Surface.
Source: src/Surface.zig
```

```
[[A] Surface construction and destruc]
```

```
[B] Surface input and clipboard routing
|
|-- keyCallback(event) -> binding or encoded input
|   |-- Update pressed/modifier state -> resolve active tables/sequences
|   |   |-- Match -> performBindingAction(); consume when appropriate
|   |   `-- Pending sequence -> retain encoded WriteReq; flush/drop on resolution
|   |-- encodeKeyOpts() -> lock terminal -> copy mode-aware options
|   |-- input.key_encode.encode() -> small buffer or allocated WriteReq
|   `-- Copy inspector bytes before queueIo() transfers ownership
|
|-- mouse callbacks -> selection or terminal mouse reporting
|   |-- Update buttons/mods/scroll accumulators -> map pixels to cells
|   |-- Check reporting/capture modes -> encode mouse report -> queueIo()
|   |-- Otherwise update SelectionGesture/selection or scroll viewport
|   `-- Resolve links -> runtime URL action; queue render for visible changes
|
|-- preeditCallback(text?) -> !void
|   |-- Lock shared state -> free old preedit -> mark terminal dirty
|   `-- Decode UTF-8 into owned codepoints -> install preedit -> queueRender()
|
|-- startClipboardRequest() -> runtime clipboard service
|   |-- Check access policy -> request text or paste-event MIME listing
|   |-- completeClipboardRequest() -> dispatch paste/read/write completion
|   |   |-- Paste -> read terminal options under lock -> enforce safety policy
|   |   `-- Encode bracketed/newline-aware text or protocol reply -> queueIo()
|   `-- textCallback(text) -> completeClipboardPaste(text, true)
|
`-- queueIo(msg) -> void
    |-- Check readonly -> deinit/drop write_small/write_stable/write_alloc
    `-- Otherwise Termio.queueMessage(msg) -> IO worker mailbox

Keyboard table pointers borrow copied config; pending writes own their bytes where allocated.
Readonly blocks outgoing Surface writes, not selection, scrolling or copying.
Source: src/Surface.zig
src/input/key_encode.zig
src/input/paste.zig
```

```
[[B] Surface input and clipboard rout]
```

```
[C] Surface settings and geometry updates
|
|-- updateConfig(original) -> !void
|   |-- Apply conditional state -> derive replacement settings
|   |   `-- Keep old config if derivation fails
|   |-- Replace config -> end key sequence -> deactivate borrowed key tables
|   |-- setFontSize() -> preserve manually adjusted size or use configured size
|   |-- Send owned renderer/IO config messages -> wake workers
|   `-- Report title/config changes through runtime.performAction()
|
|-- setFontSize(size) -> !void
|   |-- Store requested size -> SharedGridSet.ref() -> key/grid
|   |-- setCellSize() -> update cells/padding -> queue IO resize
|   |   `-- Recompute initial size -> report cell size to host
|   |-- Send font_grid message with grid/set/old_key/new_key
|   `-- Store new key/metrics -> queueRender()
|
|-- sizeCallback() / contentScaleCallback() -> !void
|   |-- Update screen pixels or DPI-dependent font/padding
|   `-- resize() -> store screen size -> rebalance padding
|       |-- queueIo(resize) even when cell counts are unchanged
|       `-- Push renderer resize -> queueRender()
|
`-- focusCallback() / occlusionCallback() -> !void
    |-- Update Surface/terminal flags -> notify renderer and IO
    `-- Apply focus/input reports and visibility-dependent rendering

The renderer installs a new grid before releasing the old reference.
Surface pixels and terminal cell counts are related but not identical.
Source: src/Surface.zig
src/renderer/Thread.zig
```

```
[[C] Surface settings and geometry up]
```

```
[D] Surface workers and shared-access bridge
|
|-- renderer_state: owns shared State
|   |-- mutex / demand / handoff_gen              protection and scheduling counters
|   |-- terminal / inspector?: borrowed pointers
|   `-- preedit: owned codepoints / mouse: point/mods
|-- io_thread / renderer_thread: owns loop state
|   |-- IO: stop / coalesce / scroll / sync_reset timers
|   `-- Renderer: mailbox / wakeup / draw_now / blink / animation / compression
|
|-- State.lockDemand() -> lock terminal mutex
|   |-- Increment demand -> acquire mutex -> decrement demand
|   `-- unlockDemand() -> unlock -> advance generation -> wake waiter
|       `-- yieldToDemand() between parse batches -> bounded wait without lock
|
|-- search?: owns state/thread
|   |-- state: mailbox / loop / refresh / search? / notify_state
|   |   `-- search: TerminalSearch -> ScreenSearch and copied match data
|   |-- Create state/spawn worker on first search -> send needle/select
|   |-- Receive needle/select -> tick search outside terminal lock
|   |   `-- Blocked -> lock terminal -> feed copied data -> continue ticks
|   |-- searchCallback_() -> renderer highlight messages
|   |   `-- Send count/selected index through Surface address to main thread
|   `-- Search.deinit() -> stop -> join -> deinit state
|
`-- inspector?: owns Inspector
    |-- gui / mouse                              key history and vt recording
    |-- activateInspector() -> allocate -> publish shared pointer under lock
    |   `-- Notify IO/renderer; record keys and parsed PTY bytes
    `-- deactivateInspector() -> clear pointer -> notify workers -> destroy

Workers borrow Surface-owned state; demand counters schedule access, the mutex protects it.
Search owns copies for scanning, never the live terminal.
Source: src/Surface.zig
src/renderer/State.zig
src/terminal/search/Thread.zig
src/inspector/Inspector.zig
```

```
[[D] Surface workers and shared-acces]
```

```
[E] Termio output parsing and protocol effects
|
|-- processOutput(bytes) -> void
|   |-- Lock renderer_state.mutex -> processOutputLocked()
|   |-- Queue render wakeup -> throttle cursor-blink reset messages
|   |-- Select parsing path
|   |   |-- Inspector active -> recordPtyRead(byte) -> stream.next(byte)
|   |   `-- Otherwise terminal_stream.nextSlice(bytes)
|   `-- Notify IO mailbox if handler.termio_messaged; clear flag -> unlock
|
|-- Stream(Parser, StreamHandler) -> ordered emulator effects
|   |-- Retain partial UTF-8/escape state between input batches
|   |-- Dispatch print/edit/mode callbacks -> terminal mutations -> [I]
|   |-- Accumulate APC/DCS -> graphics and query handlers
|   |-- Process OSC clipboard -> grants/write transaction or Surface request
|   `-- Dispatch tmux control data when compiled in
|
`-- StreamHandler replies -> external consumers
    |-- messageWriter(msg) -> borrowed Termio mailbox -> mark termio_messaged
    |   `-- IO worker sends protocol reply through backend writes
    |-- surfaceMessageWriter(msg) -> App mailbox -> Surface.handleMessage()
    |   `-- Release/reacquire terminal mutex if blocking enqueue is required
    `-- queueRender()/renderer messages -> wake render worker

Parser and protocol state persist inside Termio; terminal access is synchronized.
Backpressure-aware enqueue may temporarily release the terminal lock.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/terminal/stream.zig
```

```
[[E] Termio output parsing and protoc]
```

```
[F] Termio worker commands and state changes
|
|-- termio.Thread.threadMain_() -> !void
|   |-- Allocate CallbackData/ThreadData on worker stack
|   |-- Termio.threadEnter() -> prepare startup input -> backend.threadEnter()
|   |   `-- Queue initial strings/files -> destroy temporary startup state
|   `-- Arm mailbox/stop notifications -> run xev loop
|
|-- drainMailbox() -> !void
|   |-- Pop commands -> dispatch writes through Termio.queueWrite()
|   |   `-- Free transferred write_alloc buffers after backend copies data
|   |-- Apply scroll/clear/focus/report commands under appropriate lock
|   |-- Start/stop selection-scroll timer -> Surface selection-scroll ticks
|   |-- Arm synchronized-output timeout -> clear mode on expiry
|   `-- Wake renderer after drain; shutdown drain only deinitializes messages
|
|-- resize message -> coalesce_data.resize
|   |-- Arm coalesce timer unless active -> apply latest size on callback
|   |-- Termio.resize() -> cache size -> lock shared mutex
|   |   |-- backend.resize() -> terminal.resize() -> optional size report
|   |   `-- Prevent child redraw parsing against stale dimensions
|   `-- Unlock -> send renderer resize -> wake renderer
|
|-- changeConfig(config) -> !void
|   |-- Lock -> replace derived config -> update handler/backend settings
|   |-- Update palette/default colors/image limits -> dirty palette
|   `-- Send color-scheme report directly; do not enqueue to own mailbox
|
`-- Stop loop -> Termio.threadExit() -> backend.threadExit()
    `-- Deinit worker-local ThreadData after reader shutdown

The IO worker consumes Termio's queue and is the backend write caller.
Configuration reload does not restart the child command.
Source: src/termio/Thread.zig
src/termio/Termio.zig
```

```
[[F] Termio worker commands and state]
```

```
[G] Exec subprocess startup and shutdown
|
|-- Exec.init(cfg) -> !Exec
|   |-- Subprocess.init() -> own arena/env/args/cwd
|   |   `-- Prepare command and shell-integration environment without starting
|   `-- initTerminal(t) -> setPwd(cwd) -> cache initial grid/pixel size
|
|-- Exec.threadEnter(io, td) -> !void
|   |-- Subprocess.start() -> open/configure PTY -> launch command
|   |   `-- Select fork_exec or Flatpak host command -> read/write descriptors
|   |-- Create process watcher / quit pipe / write stream / termios timer
|   |-- Spawn read_thread -> initialize td.backend.exec
|   `-- Arm child-exit watcher and POSIX password-mode polling
|
|-- processExit() / termiosTimer() -> notifications
|   |-- Mark child exited -> report status/runtime through Surface mailbox
|   `-- Detect termios mode change -> report password-input state
|
`-- Exec.threadExit(td) -> void
    |-- Account for external child exit -> Subprocess.stop()
    |-- Signal read quit pipe; interrupt blocking Windows read if needed
    |-- Join read_thread before ThreadData.deinit()
    `-- Free write pool/watcher/stream/timer; later Exec.deinit() frees setup

Subprocess resources belong to Exec; asynchronous request state belongs to the IO worker.
Exec.init consumes the environment even on failure.
Source: src/termio/Exec.zig
```

```
[[G] Exec subprocess startup and shut]
```

```
[H] Exec PTY read and write paths
|
|-- ReadThread.threadMainPosix() -> void
|   |-- Set PTY nonblocking -> create Pipeline and optional idle pipe
|   |-- Spawn gatherMainPosix() borrowing Pipeline
|   |   |-- Wait for free slot -> poll/read PTY into bufs[head]
|   |   |-- Bridge short refill gaps within bounded gathering budget
|   |   `-- Publish lens/head/count under mutex -> signal batch_ready
|   |-- Wait for batch or done -> borrow tail bytes outside ring mutex
|   |-- io.processOutput(batch) -> synchronized parsing -> [E]
|   |-- Advance tail/count -> signal slot_free; interrupt idle bridge if needed
|   `-- yieldToDemand() -> repeat; drain on EOF/quit -> join gather worker
|
|-- ReadThread.threadMainWindows() -> void
|   `-- Read blocking PTY data -> processOutput(); quit interrupts pending read
|
`-- Exec.queueWrite(data, linefeed) -> !void
    |-- Skip writes after exited -> allocate pooled Write request
    |-- Copy chunks into buf[64]; expand CR to CRLF when requested
    |-- write_stream.queueWrite() -> retain request and bytes until completion
    `-- ttyWrite() -> return Write to pool; log asynchronous write errors

Each ring buffer is exclusively filled or consumed; the ring bounds backpressure.
Outgoing messages may be freed after copying, but pooled write requests remain stable until completion.
Source: src/termio/Exec.zig
```

```
[[H] Exec PTY read and write paths]
```

```
[I] Terminal editing and screen selection
|
|-- print/printSlice() -> !void
|   |-- Apply charset, width and terminal modes
|   |-- Handle pending wrap -> move/scroll cursor as needed
|   |-- Write active page cells with cursor style/hyperlink/grapheme data
|   `-- Advance cursor -> mark affected rows/content dirty
|
|-- Cursor/edit/scroll operations -> active Screen mutations
|   |-- Constrain cursor and insert/delete/erase work to applicable margins
|   |-- Shift/clear cells -> preserve wide-cell and protected-cell rules
|   |-- Scroll full-screen output -> grow/prune PageList history and move pins
|   `-- scrollViewport() -> Screen.scroll() -> viewport position, not new output
|
|-- switchScreen(key) -> !?*Screen
|   |-- Return null if unchanged; otherwise end old hyperlink
|   |-- getInit(key) -> allocate alternate lazily with zero scrollback
|   |-- Copy charset -> clear destination selection -> dirty images/grid
|   `-- ScreenSet.switchTo(key) -> change active alias -> return old screen
|
`-- switchScreenMode(mode, enabled) -> !void
    |-- Save cursor on 1049 entry; clear alternate on 1047 exit
    |-- switchScreen() -> copy cursor for 47/1047 when changed
    `-- Apply 1049 clear/cursor-copy on entry or restore primary cursor on exit

The active pointer aliases an owned screen; switching does not create another owner.
Stream callbacks and Surface actions share these mutations under the terminal lock.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
src/terminal/ScreenSet.zig
```

```
[[I] Terminal editing and screen sele]
```

```
[J] Terminal resize and scrollback storage
|
|-- Terminal.resize(opts) -> ResizeError!void
|   |-- Reject zero rows/cols before mutation
|   |-- Update pixels -> clear synchronized output; skip unchanged grid work
|   |-- Prepare new tabstops -> resize primary with mode-dependent reflow
|   |   `-- Screen/PageList resize -> remap rows, cursor and tracked locations
|   |-- Resize existing alternate without reflow
|   |   `-- On failure discard/recreate alternate or fall back to primary
|   `-- Commit tabstops/dimensions/margins -> mark full redraw
|
|-- Renderer compression scheduler -> Terminal.compress(.incremental)
|   |-- Observe compressionActivity() -> schedule work when storage changes
|   |-- Try terminal lock; postpone on contention -> visit primary cold history
|   |-- Bound incremental scan/compression work -> encode eligible page
|   |   `-- Discard physical backing; retain mapping and encoded copy
|   `-- Return unsupported/pending/complete -> scheduler decides next attempt
|
`-- Node.page() -> *Page
    |-- Return resident page directly
    `-- Restore compressed bytes into retained mapping -> free encoded copy
        `-- Preserve node identity and tracked pin references

Compression changes representation, not ownership or terminal contents.
Active/visible storage is excluded from cold-history compression; the scheduler is not a new owner.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
src/terminal/PageList.zig
src/renderer/Thread.zig
```

```
[[J] Terminal resize and scrollback s]
```

```
[K] Renderer wakeup and frame snapshot
|
|-- renderer.Thread.wakeupCallback() -> mailbox drain
|   |-- Apply resize/config/font/search/focus/visibility messages
|   |   |-- Install font grid -> deref old key
|   |   `-- Replace owned search arenas -> mark highlights dirty
|   |-- renderCallback() -> release GPU resources if unrealized
|   |   `-- Skip invisible updates; otherwise updateFrame() -> draw unless vsync-driven
|   `-- Wake compression scheduler; arm animation deadlines after rendering
|
|-- GenericRenderer.updateFrame(state) -> Allocator.Error!void
|   |-- Periodically reset retained snapshot -> create temporary arena
|   |-- state.lockDemand() -> inspect synchronized-output mode
|   |   |-- Skip snapshot while synchronized output is enabled
|   |   |-- Optionally scroll to bottom -> advance Kitty animations
|   |   |-- terminal_state.beginUpdate() -> copy visible emulator state
|   |   `-- Capture preedit/links/scrollbar/images/overlay -> unlockDemand()
|   |-- terminal_state.endUpdate() outside terminal lock
|   |-- Apply regex links and selected/general search highlights
|   `-- Lock draw_mutex -> rebuild cells/images/uniforms -> cache scrollbar
|
`-- Finish update -> sync display link -> drawFrame() -> [L]
    |-- Use font_shaper/font_shaper_cache with borrowed SharedGrid
    `-- Reset snapshot dirty state; end font-shaper frame even on failure

Snapshot acquisition can mutate viewport, animation and search-dirty state under the terminal lock.
Cell preparation continues after releasing that lock; drawing uses its own mutex.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[[K] Renderer wakeup and frame snapsh]
```

```
[L] Renderer GPU drawing and resource replacement
|
|-- SwapChain: owns reusable FrameState objects
|   |-- target / uniforms / cells / cells_bg      per-frame gpu buffers
|   |-- grayscale / color / modified counters    uploaded atlas textures
|   `-- custom_shader_state? / bg_image_buffer   optional effect and image data
|
|-- drawFrame(sync) -> !void
|   |-- Lock draw_mutex -> api.drawFrameStart() -> query surface size
|   |-- Skip zero-size/unrealized draw; rebuild released swap chain if needed
|   |-- Check dirty/resize/animation/sync -> acquire available frame
|   |-- Reinitialize shaders or resize frame targets when required
|   |-- Upload images/uniforms/cells -> sync changed atlases under grid lock
|   |-- api.beginFrame() -> background/image/text passes -> custom effects
|   `-- Complete frame(sync) -> report scrollbar -> release draw lock
|
|-- setFontGrid(grid) -> void
|   |-- Lock draw state -> replace borrowed pointer/metrics
|   `-- Invalidate atlas counters/shaper cache -> update cells/uniforms -> dirty
|
`-- changeConfig()/setScreenSize()/display lifecycle -> resource invalidation
    |-- Replace settings/geometry -> update uniforms and rebuild flags
    |-- Release GPU resources while unrealized or hidden as applicable
    `-- deinit() -> free snapshot/shaper/cells/images/shaders/frames/API state

Surface.draw() may call drawFrame(true) on the main thread without acquiring a new terminal snapshot.
Per-surface teardown never destroys the App-owned device or shared font grid.
Source: src/renderer/generic.zig
```

```
[[L] Renderer GPU drawing and resourc]
```

```
[M] Application mailbox and host lifecycle
|
|-- surface.Mailbox.push(msg) -> Queue.Size
|   |-- Wrap surface pointer/message -> App.Mailbox.push()
|   `-- Enqueue -> wake runtime event loop
|-- App.tick(rt_app) -> !void
|   |-- drainMailbox() -> dispatch application or surface-addressed message
|   |-- surfaceMessage() -> hasSurface() checks registry membership
|   |   `-- Registered -> Surface.handleMessage() -> runtime UI actions
|   `-- Ignore stale surface address; quit short-circuits remaining drain
|
|-- addSurface(rt_surface) -> Allocator.Error!void
|   `-- Append initialized runtime surface -> stop host quit timer
|-- deleteSurface(rt_surface) -> void
|   |-- Clear matching focused pointer -> remove registry entries
|   `-- Start host quit timer if empty; do not free surface memory
|
`-- closeSurface()/App.deinit() -> void
    |-- closeSurface() -> membership check -> Surface.close() -> host close
    |-- App.deinit() -> deinit remaining runtime surfaces -> free registry
    `-- Require zero font-grid references -> deinit set -> deinit device

Mailbox addresses do not own surfaces; membership, not focus, gates dispatch.
Host callbacks own UI lifetime, while App shutdown cleans remaining registered runtime surfaces.
Source: src/App.zig
src/apprt/surface.zig
```

```
[[M] Application mailbox and host lif]
```

```
[N] Shared font-grid service
|
|-- SharedGridSet: owns reference-counted grid entries
|   |-- map[Key]: grid / ref                      stable allocated grid pointers
|   |-- font_lib / font_discover?                application-lifetime font services
|   `-- lock                                     serializes entry lifetime changes
|-- ref(config, size) -> !{Key, *SharedGrid}
|   |-- Build key -> lock map -> lookup existing grid
|   |-- Hit -> discard temporary key -> increment ref
|   `-- Miss -> build collection/resolver -> initialize grid with ref = 1
|-- deref(key) -> void
|   `-- Lock -> decrement; last reference frees key/grid and removes entry
|
|-- SharedGrid: owns resolver/metrics/caches/atlases
|   |-- codepoints -> optional Collection.Index   caches fallback lookup results
|   |-- glyphs -> Render                         caches rasterized glyph metadata
|   `-- atlas_grayscale / atlas_color / lock     shared pixels and synchronization
`-- getIndex() / renderGlyph()
    |-- !?Collection.Index / RenderGlyphError!Render
    |-- Read cache -> resolve font or rasterize on miss
    |-- Insert cached result -> update atlas storage and modification counters
    `-- Renderer borrows results -> uploads changed atlas textures per frame

SharedGridSet owns entries; Surface holds a reference token and renderer borrows the pointer.
Metrics are fixed for a grid; caches and atlases are synchronized shared mutable state.
Source: src/font/SharedGridSet.zig
src/font/SharedGrid.zig
```

```
[[N] Shared font-grid service]
```
