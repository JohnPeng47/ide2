# Ghostty · step 3 canvas · Target style · Astra/high · sample 2

[E29 · Expand selected diagrams in place](../E29.md) · [Experiment overview](../README.md)

From step 3 canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/6fa1e7ba-9305-44ca-953a-cc3fd9ae08bd.json) · Cell `970d01e5-6e61-4ec3-8612-5bea946d95f5:1:alternative`

Pinned prompt **Ghostty target-style expansion** (v1).

## Ghostty · from step 3 · sample 2

```
Surface: one terminal session
|
|-- session / runtime                                      -> [A]
|   |-- id / focused / visible / readonly / child_exited
|   |-- command_timer / config_conditional_state
|   |-- app: *App; rt_app / rt_surface                      borrowed host endpoints
|   `-- surfaceMailbox(): Mailbox                          address into app queue
|
|-- config / geometry                                      -> [A]
|   |-- config: DerivedConfig                              owns copied settings
|   |-- font_grid_key / font_size / font_metrics / font_size_adjusted
|   `-- size: renderer.Size                                screen, cell and padding
|
|-- input                                                  -> [B]
|   |-- keyboard: Keyboard                                 owns queued writes
|   |   |-- sequence_set / table_stack[].set                borrowed config bindings
|   |   `-- sequence_queued / table_stack[].once / last_trigger
|   |-- pressed_key / last_binding_trigger
|   `-- mouse: Mouse                                       owns selection gesture
|       `-- click_state / mods / event_point / pending_scroll_x / pending_scroll_y
|           `-- hidden / over_link / link_point / pressure_stage
|
|-- termio state / worker                                  owned surface siblings
|   |-- io: termio.Termio                                  owns emulator and backend
|   `-- io_thread: termio.Thread; io_thr: std.Thread         owns worker control
|       `-- loop / stop / coalesce / scroll / sync_reset
|
|-- rendering state / worker                               owned surface siblings
|   |-- renderer: GenericRenderer(GraphicsAPI)              owns per-surface rendering
|   |-- renderer_state: renderer.State                     shared access bridge
|   |   |-- mutex / demand / handoff_gen                    owns lock and arbitration
|   |   |-- terminal -> io.terminal; inspector -> inspector borrowed aliases
|   |   `-- preedit / mouse                                owns composition state
|   `-- renderer_thread: renderer.Thread; renderer_thr      owns worker control
|       |-- mailbox / loop / wakeup / draw_now / stop
|       `-- cursor blink / animation / compression timers
|
`-- search: ?Search; inspector: ?*Inspector                  owns optional helpers -> [C]
    |-- Search.state: terminal.search.Thread; thread: std.Thread
    `-- Inspector.gui / mouse                              owns inspection state

Workers stop before shared resources are freed.
Surface owns no window layout or separate surface queue.
Source: src/Surface.zig
src/renderer/State.zig
src/renderer/Thread.zig
src/termio/Thread.zig
```

```
[Surface: one terminal session]
```

```
io: owned termio.Termio
|
|-- backend: Backend.exec -> Exec                           owns subprocess backend
|   `-- initTerminal(terminal)                              borrows sibling emulator
|
|-- terminal_stream: terminal.Stream(StreamHandler)         owns persistent parser
|   |-- parser: Parser                                     retains sequence state
|   `-- handler: StreamHandler                             owns protocol state
|       |-- apc / dcs / tmux_viewer?                        conditional tmux support
|       |-- kitty_clipboard_grants / kitty_clipboard_write?
|       |-- terminal / size / termio_mailbox                borrowed sibling pointers
|       `-- surface_mailbox / renderer_mailbox / renderer_wakeup
|
|-- terminal: terminal.Terminal                             owns authoritative emulator
|   `-- screens / modes / colors / geometry                 expanded in terminal diagram
|
|-- mailbox: termio.Mailbox                                 owns outgoing queue
|   `-- queueMessage() / processOutput() / resize()          -> [D]
|
`-- config: DerivedConfig; size: renderer.Size              owns cached settings
    |-- thread_enter_state?: arena / initial input          owns startup temporaries
    |-- last_cursor_reset                                  throttles blink resets
    `-- renderer_state / renderer_mailbox / renderer_wakeup / surface_mailbox

Endpoints are borrowed.
ThreadData lives in Surface.io_thread's worker stack, not in Termio.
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
|-- snapshot / highlights                                  owns copied display state
|   |-- terminal_state: terminal.RenderState                owns reusable snapshot
|   |-- terminal_state_frame_count                          bounds retained memory
|   `-- search_matches / search_selected_match / search_matches_dirty
|
|-- fonts                                                  per-renderer shaping
|   |-- font_grid: *font.SharedGrid                         borrowed shared grid
|   |-- grid_metrics                                       cached immutable metrics
|   `-- font_shaper / font_shaper_cache                     owns shaping state
|
|-- graphics output                                        owns per-surface resources
|   |-- api: GraphicsAPI                                   per-surface graphics state
|   |-- device dependency                                  app-scoped, not owned here
|   |-- swap_chain?: SwapChain                             owns buffered gpu frames
|   |   `-- frames[] / frame_index / frame_sema
|   |-- cells / images / bg_image? / shaders                owns drawable resources
|   `-- uniforms / custom_shader_uniforms / latest_frame    owns frame delivery state
|
|-- draw_mutex / config / size / focused / visible
|   |-- cells_rebuilt / images_rebuilt / display_realized
|   |-- scrollbar / scrollbar_dirty / last_bottom_node / last_bottom_y
|   `-- display_link? / kitty_animation_clock / kitty_animation_next_ms
|
`-- updateFrame() / drawFrame() / setFontGrid()              -> [E]
    |-- surface_mailbox                                    borrowed app address
    `-- deinit()                                           releases per-surface state

The snapshot is not the emulator.
draw_mutex protects state shared with host-driven drawing.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[renderer: GenericRenderer(GraphicsAP]
```

```
Outside Surface: application and host services
|
|-- App                                                    borrowed by surface
|   |-- surfaces: SurfaceList                              owns runtime registry
|   |-- mailbox: Mailbox.Queue                             owns application queue
|   |-- focused_surface? / focused / first / config_conditional_state
|   |-- font_grid_set: font.SharedGridSet                   owns shared font cache
|   |   |-- map: Key -> ReffedGrid                          owns keys and grid entries
|   |   |   `-- ref: usize; grid: *SharedGrid
|   |   |-- font_lib / font_discover? / lock
|   |   `-- SharedGrid                                     owns resolved font state
|   |       |-- resolver.collection / metrics / lock
|   |       `-- codepoints / glyphs / atlas_grayscale / atlas_color
|   `-- device: ?*renderer.Device                          owns lazy graphics device
|
|-- apprt.runtime / host                                   outside core surface
|   |-- windows / tabs / splits                            owns native ui lifecycle
|   |-- performAction()                                    applies core ui requests
|   |-- clipboard requests / completion / URL opening
|   `-- rt_surface.close(confirm)                          arranges core destruction
|
`-- App.tick() / SharedGridSet.ref() / deref()               -> [F]
    `-- Surface callbacks                                  borrowed core entry points

The registry is not a core layout tree.
Shared grids outlive each renderer borrowing a live reference.
Source: src/App.zig
src/apprt.zig
src/font/SharedGridSet.zig
src/font/SharedGrid.zig
```

```
[Outside Surface: application and hos]
```

```
Exec backend
|
|-- subprocess: Subprocess                                 owns child configuration
|   |-- arena / cwd / env / args                           owns startup data
|   |-- grid_size / screen_size                            cached pty geometry
|   `-- pty: ?Pty; process: ?Process                        owns started child resources
|       `-- fork_exec Command | FlatpakHostCommand
|
|-- initTerminal(t)                                        borrowed termio terminal
|   `-- threadEnter(io, td) / threadExit(td)                 -> [G]
|
`-- td.backend.exec: Exec.ThreadData                        owned in io worker scope
    |-- start / exited / process? / process_wait_c / flatpak_wait_c
    |-- write_stream / write_queue / write_pool
    |   `-- Write: td / req / buf: [64]u8                   stable until completion
    |-- termios_timer / termios_mode                        password-mode polling
    `-- read_thread / read_thread_pipe / read_thread_fd
        `-- ReadThread.threadMainPosix(): Pipeline          owned in reader scope
            |-- bufs: 4 x 64 KiB; lens / head / tail / count
            |-- mutex / batch_ready / slot_free / done
            `-- bridging / idle_read_fd / idle_write_fd     interrupt refill waiting

Worker state is not an Exec field.
Windows uses its own blocking reader, not Pipeline.
Source: src/termio/Exec.zig
src/termio/Thread.zig
```

```
[Exec backend]
```

```
terminal: owned by Termio
|
|-- screens: ScreenSet                                     owns initialized screens
|   |-- all: EnumMap(Key, *Screen)
|   |   |-- primary: *Screen                               eager history screen
|   |   `-- alternate?: *Screen                            lazy no-history screen
|   |-- active_key / active: *Screen                       borrowed active alias
|   |-- generations                                        invalidates removed screens
|   `-- Screen.pages: PageList                             owns rows and history
|
|-- modes / flags / colors / tabstops / scrolling_region
|   |-- rows / cols / width_px / height_px
|   |-- title / pwd                                        owns string buffers
|   `-- cursor: Terminal.Cursor                            defaults, not page position
|       `-- is_default / default_style / default_blink
|
|-- glyph_glossary / kitty_dnd?                             owns protocol state
|   `-- print / edit / scroll / reset                       -> [H]
|
`-- resize() / switchScreenMode()                           -> [I]
    |-- snapshot / search readers                          borrowed locked access
    `-- compress(.incremental) -> primary.pages             renderer-thread scheduler

Screen owns its positional cursor.
Rendering and searching copy data; neither takes ownership of screens.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
```

```
[terminal: owned by Termio]
```

```
Screen: owned by ScreenSet.all
|
|-- storage                                                owned screen state
|   |-- pages: PageList                                    owns row and history storage
|   `-- no_scrollback                                      suppresses retained history
|
|-- cursor: Cursor                                         owns active cursor state
|   |-- x / y / cursor_style / pending_wrap / protected
|   |-- style / style_id / hyperlink_id / hyperlink_implicit_id
|   |-- hyperlink?: Hyperlink                              owns recreatable link value
|   |-- semantic_content / semantic_content_clear_eol
|   `-- page_pin / page_row / page_cell                     tracked pin, borrowed pointers
|
|-- saved_cursor?: SavedCursor                             owns saved values
|   `-- x / y / style / protected / pending_wrap / origin / charset
|
|-- selection?: Selection                                  owns tracked bounds
|   `-- select() / clearSelection() / selectionString()      -> [J]
|
`-- charset / kitty_keyboard / kitty_images                 owns screen protocol state
    |-- charsets / gl / gr / single_shift; KeyFlagStack
    |-- ImageStorage                                       graphics builds only
    `-- protected_mode / semantic_prompt / dirty

Style and hyperlink IDs are page-local.
Cached row/cell pointers require residency and refresh after relocation.
Source: src/terminal/Screen.zig
```

```
[Screen: owned by ScreenSet.all]
```

```
PageList: owned by Screen.pages
|
|-- pages: List                                            owns ordered page nodes
|   `-- Node: prev / next / serial / owned / data
|       |-- owned: pool | heap                             backing allocation provenance
|       `-- data: resident Page | compressed compression.Page
|           |-- Page.memory                                owns aligned contiguous block
|           |   |-- rows / cells                           offsets, not separate owners
|           |   |-- styles / grapheme_map / grapheme_alloc
|           |   |-- hyperlink_map / hyperlink_set / string_alloc
|           |   `-- size / capacity / dirty
|           `-- compression.Page                           encoded bytes and retained mapping
|               `-- page: Page; encoded: []u8; alloc: Allocator
|
|-- allocation / indexing                                  owned pagelist state
|   |-- pool: MemoryPool                                   owns nodes, pages and pins pools
|   |-- tracked_pins: PinSet                                registered movable locations
|   `-- viewport: active | top | pin                       visible origin selector
|       `-- viewport_pin / viewport_pin_row_offset          tracked origin and cache
|
|-- cols / rows / total_rows / limits / page_size
|   |-- page_serial / page_serial_epoch                     stale reference detection
|   |-- grow_hints / recycle_node                           reflow allocation reuse
|   `-- grow() / resize() / scroll()                        -> [K]
|
`-- page_compression: IncrementalCompressionState           -> [L]
    |-- last_serial / next_serial / activity_serial / flags
    `-- Node.page() / pagePreservingState()                  restore or decode separately

List order is oldest history to active bottom.
PageList owns mappings even while compression owns encoded bytes.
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
|-- init(...) -> !void
|   |-- Derive conditional config; read host scale and size
|   |-- SharedGridSet.ref() -> font_grid_key / font metrics
|   |-- Initialize App.device if absent; construct renderer
|   |-- Allocate mutex; initialize renderer and IO thread controls
|   |-- Install renderer_state.terminal -> self.io.terminal
|   |-- Exec.init(); Mailbox.initSPSC(); Termio.init()
|   |-- Report cell size and limits; resize() -> worker mailboxes
|   `-- Spawn renderer, then IO; report initial size/title
|
|-- updateConfig(original) -> !void
|   |-- Apply conditional state; derive replacement before freeing old config
|   |-- Drop key sequence; deactivate tables borrowing old bindings
|   |-- setFontSize() -> preserve manual size or use configured size
|   |   |-- SharedGridSet.ref(); setCellSize() -> resize()
|   |   |-- Send font_grid with old_key / new_key to renderer worker
|   |   `-- Replace Surface key and metrics; wake renderer
|   `-- Send derived configs to IO and renderer; notify host
|
|-- sizeCallback() / contentScaleCallback() -> !void
|   |-- Recalculate screen size or font dpi and padding
|   `-- resize() -> cache size / balance padding / calculate grid
|       `-- queueIo(.resize); renderer mailbox .resize; queueRender()
|
`-- close() / deinit() -> void
    |-- close() -> rt_surface.close(needsConfirmQuit())
    |   `-- Return to host; do not destroy immediately
    `-- deinit() <- host destruction
        |-- Stop/join search, renderer, then IO
        |-- Deinit renderer before renderer_thread; deinit io_thread
        |-- Release selection gesture before io.deinit()
        |-- Free inspector and queued keyboard/table state
        `-- Deref current grid; free preedit, mutex and config

Font replacement transfers old-reference release responsibility to the renderer worker.
Shutdown joins precede teardown.
Source: src/Surface.zig
src/renderer/Thread.zig
```

```
[[A] Surface lifecycle and settings]
```

```
[B] Surface input and outgoing data
|
|-- keyCallback(event) -> !InputEffect
|   |-- Apply modifier remaps; prepare optional inspector record
|   |-- maybeHandleBinding() -> sequence/table lookup -> performBindingAction()
|   |   `-- Consume binding releases; retain or flush queued sequence writes
|   |-- Check keyboard-disable mode; update mouse modifiers and pressed_key
|   |-- encodeKeyOpts() -> lock / copy terminal modes / unlock
|   |-- input.key_encode.encode() -> small or allocated WriteReq
|   |   `-- Copy encoded bytes to inspector before transferring request
|   `-- queueIo(write) -> IO mailbox; close instead if child already exited
|       `-- Clear selection / scroll viewport per config; queueRender()
|
|-- textCallback() / completeClipboardRequest() -> !void
|   |-- Route text/paste to completeClipboardPaste()
|   |-- Read terminal paste modes under lock; reject unsafe unconfirmed paste
|   |-- Scroll to bottom; input.paste.encode() -> bracketed or normalized vectors
|   `-- Copy vectors into write requests -> queueIo()
|       `-- Route protocol reads/writes through runtime clipboard permission path
|
|-- mouseButtonCallback() / cursorPosCallback() / scrollCallback() -> !void
|   |-- Update buttons, modifiers and fractional scroll state
|   |-- Choose captured reporting or local selection/viewport handling
|   |   |-- mouseReport() -> encoded mouse bytes -> queueIo()
|   |   `-- SelectionGesture / Screen.select() -> locked screen state
|   `-- Refresh links and render; openUrl() -> runtime service when activated
|
|-- preeditCallback(preedit?) -> !void
|   |-- Decode composition text; replace renderer_state.preedit under lock
|   `-- Free previous codepoints; queueRender() -> composition overlay
|
`-- queueIo(msg, mutex) -> void
    |-- Drop and deinit write_small / write_stable / write_alloc if readonly
    `-- Termio.queueMessage(msg, mutex) -> transfer ownership -> [D]

Readonly gates Surface writes, not selection, scrolling or copying.
Surface mailbox dispatch is on App's main-thread path.
Source: src/Surface.zig
src/input/key_encode.zig
src/input/paste.zig
```

```
[[B] Surface input and outgoing data]
```

```
[C] Surface search and inspector
|
|-- Search.state: terminal.search.Thread                    owns search execution
|   |-- mailbox / loop / wakeup / stop / refresh
|   |-- search?: TerminalSearch; notify_state
|   `-- opts.terminal / opts.mutex                          borrowed emulator access
|
|-- performBindingAction(.search) -> !bool
|   |-- Initialize stable Search state and spawn worker when absent
|   |-- Send needle/select requests; wake search loop
|   |-- Thread.tick() -> advance copied-data matching outside terminal lock
|   |   `-- Feed blocked searches under mutex; refresh dirty viewport data
|   `-- searchCallback_() -> publish progress
|       |-- Send viewport/selected-match highlights -> renderer mailbox
|       `-- Send total/selected index -> Surface mailbox -> host UI
|
|-- Search.deinit() -> void
|   |-- Signal stop; join worker; release state
|   `-- Handle quit event -> clear highlights and reported counts
|
|-- activateInspector() -> !void
|   |-- Allocate Inspector.gui / mouse
|   |-- Publish renderer_state.inspector under shared lock
|   `-- Notify IO and renderer mailboxes
|
`-- recordKeyEvent() / recordPtyRead() / deactivateInspector()
    |-- Record input event and copied bytes from Surface
    |-- Record PTY bytes before parsing in Termio
    `-- Clear shared pointer under lock; notify workers; free Inspector

Search copies terminal data; it does not own screen storage.
Inspector publication/removal is protected by the terminal mutex.
Source: src/Surface.zig
src/terminal/search/Thread.zig
src/inspector/Inspector.zig
```

```
[[C] Surface search and inspector]
```

```
[D] Termio parsing and worker dispatch
|
|-- threadEnter(thread, td) -> !void
|   |-- Prepare initial input; fill worker-local ThreadData endpoints
|   |-- Backend.threadEnter() -> start child and reader
|   `-- Queue initial input; release temporary arena and input resources
|
|-- processOutput(bytes) -> void
|   |-- Lock renderer_state.mutex; queue renderer wake and throttled blink reset
|   |-- terminal_stream.nextSlice(bytes) -> parser -> StreamHandler callbacks
|   |   |-- Mutate Terminal / APC / DCS / clipboard protocol state
|   |   |-- Queue replies into termio_mailbox
|   |   `-- Send UI messages -> Surface address; wake renderer as needed
|   |-- Record each byte then next(byte) instead when inspector is active
|   `-- Notify IO mailbox if handler queued messages; unlock terminal
|
|-- queueMessage(msg, mutex) -> void
|   |-- mailbox.send() -> pass held terminal mutex when applicable
|   |-- mailbox.notify() -> IO thread wakeup -> drainMailbox()
|   |-- Dispatch writes -> queueWrite() -> backend queueWrite()
|   |   `-- Free write_alloc payload after backend has copied it
|   |-- Dispatch scroll/clear/focus/config/report messages -> Termio methods
|   |   `-- changeConfig() -> lock, replace settings, update handler/palette/backend
|   `-- Wake renderer after drain; deinit discarded messages during shutdown
|
|-- resize(td, size) -> !void
|   |-- Coalesce requests in termio.Thread; cache size and compute grid
|   |-- Lock terminal before backend.resize() can trigger child redraw
|   |-- Terminal.resize() -> [I]; emit in-band size report if enabled
|   `-- Unlock; send renderer resize message and wakeup
|
`-- Thread timers / shutdown
    |-- Reset synchronized_output after timeout; wake rendering
    |-- Send selection-scroll ticks to Surface while active
    `-- threadExit(td) -> backend stop/join; td.deinit() -> worker resources

Parsing, resize and config updates serialize on the shared terminal mutex.
In normal threaded operation, the IO mailbox thread alone queues backend writes.
Source: src/termio/Termio.zig
src/termio/Thread.zig
src/termio/stream_handler.zig
```

```
[[D] Termio parsing and worker dispat]
```

```
[E] Renderer snapshot to presentation
|
|-- Thread.wakeup -> drainMailbox()
|   |-- Install search data / config / focus / visibility / size
|   |-- setFontGrid(grid) -> lock draw_mutex; replace borrowed grid
|   |   |-- Reset atlas synchronization and shaper cache; update metrics/uniforms
|   |   `-- Mark cells dirty; unlock; SharedGridSet.deref(old_key)
|   `-- Schedule update/draw and animation work; skip frame work while invisible
|
|-- updateFrame(shared_state, blink) -> Allocator.Error!void
|   |-- Reset oversized retained snapshot periodically; create temporary arena
|   |-- lockDemand() -> increment demand, acquire mutex, decrement demand
|   |-- Return without update during synchronized_output
|   |-- Scroll to bottom if configured; advance Kitty image animations
|   |-- RenderState.beginUpdate(terminal) -> copy viewport data
|   |   `-- Copy preedit/mouse/links/scrollbar; update image placements
|   |-- unlockDemand() -> release mutex, advance handoff_gen, wake parser waiter
|   |-- RenderState.endUpdate(); validate/apply search highlights
|   `-- Lock draw_mutex; rebuild cells via shaping and shared glyph atlases
|       `-- Update images/uniforms/scrollbar cache; unlock; sync display link
|
|-- drawFrame(sync) -> !void
|   |-- Lock draw_mutex; begin GraphicsAPI draw bookkeeping
|   |-- Check nonzero surface size and realized context; recreate swap chain if needed
|   |-- Skip unchanged async frames; acquire available buffered frame
|   |-- Synchronize buffers/textures; encode cell/image/shader render passes
|   `-- Submit/present or export frame; publish scrollbar; unlock
|       `-- Wait for completion/presentation when sync; completion releases frame slot
|
`-- changeConfig() / setScreenSize() / deinit()
    |-- Update cached settings/uniforms; invalidate affected render resources
    |-- Release GPU resources when hidden/unrealized; rebuild on later drawing
    `-- Stop display link and free per-surface snapshots, shaping and GPU state

Host Surface.draw() calls drawFrame(true), not updateFrame().
Frame acquisition briefly locks the emulator; draw state has a separate mutex.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[[E] Renderer snapshot to presentatio]
```

```
[F] Application dispatch and shared resources
|
|-- App.tick(rt_app) -> !void
|   |-- drainMailbox() -> pop app messages
|   |-- surfaceMessage(surface, msg) -> hasSurface() registry check
|   |   |-- Dispatch live target -> Surface.handleMessage()
|   |   `-- Ignore target no longer registered
|   `-- Route actions -> runtime.performAction(); host handles native UI
|
|-- SharedGridSet.ref(config, size) -> !{Key, *SharedGrid}
|   |-- Build configuration key; lock map
|   |-- Increment ref on hit; free redundant temporary key
|   |-- Allocate stable grid on miss; resolve font collection/fallbacks
|   |   `-- Initialize metrics, codepoint/glyph caches and two atlases
|   `-- Unlock; return key and shared grid pointer
|
|-- SharedGrid.getIndex() / renderGlyph() -> cached font/glyph results
|   |-- Look up codepoint/font or rendered glyph under grid synchronization
|   `-- Resolve/rasterize misses -> update glyph cache and appropriate atlas
|
|-- SharedGridSet.deref(key) -> void
|   |-- Lock map; decrement reference count
|   `-- Free key, resolver, caches, atlases and grid at last reference
|
`-- Surface.init() / close() -> host lifetime boundary
    |-- Initialize missing App.device from runtime renderDeviceOptions()
    |-- Borrow device for per-surface renderer construction
    |-- rt_surface.close(confirm) -> host confirmation and eventual destruction
    `-- App.deinit() -> deinit surfaces first, then grid set and device

Main-thread dispatch checks membership, not focus.
Neither the device nor grid ownership transfers to a renderer.
Source: src/App.zig
src/Surface.zig
src/font/SharedGridSet.zig
src/font/SharedGrid.zig
```

```
[[F] Application dispatch and shared ]
```

```
[G] Exec startup, PTY transport and shutdown
|
|-- initTerminal(t) -> void
|   |-- Set terminal pwd from configured cwd
|   `-- Cache initial grid/pixel geometry; do not start child
|
|-- threadEnter(io, td) -> !void
|   |-- Subprocess.start() -> allocate PTY and launch command
|   |-- Create exit watcher, quit pipe, write stream and termios timer
|   |-- Spawn platform reader; install td.backend.exec
|   `-- Arm process wait and termios polling -> Surface exit/password messages
|
|-- ReadThread.threadMainPosix() -> void
|   |-- Create Pipeline; spawn gather worker borrowing it
|   |-- Gather PTY reads into ring slots; wait on slot_free if full
|   |   `-- Publish lens/head/count under mutex; signal batch_ready
|   |-- Wait for batch or done; release pipeline mutex before parsing
|   |-- Termio.processOutput(batch) -> locked emulator mutation -> [D]
|   |-- Retire slot; signal slot_free; yieldToDemand() outside terminal lock
|   `-- Drain final batches after EOF/quit; join gather before releasing Pipeline
|
|-- queueWrite(td, data, linefeed) -> !void
|   |-- Ignore writes after exit; obtain pooled Write objects
|   |-- Copy chunks into 64-byte buffers; expand CR to CRLF if requested
|   `-- Queue stream writes; return Write to pool on completion
|
`-- threadExit(td) -> void
    |-- Mark external exit if observed; Subprocess.stop()
    |-- Signal reader quit pipe; cancel Windows blocking read when needed
    |-- Join reader before ThreadData.deinit()
    `-- Free write pool and close pipe, watcher, stream and timer

Pipeline is bounded and reader-local; gather never mutates Terminal.
Windows feeds processOutput through a separate blocking-read path.
Source: src/termio/Exec.zig
src/termio/Thread.zig
src/renderer/State.zig
```

```
[[G] Exec startup, PTY transport and ]
```

```
[H] Terminal editing and scroll flow
|
|-- printSlice() / printSliceAscii() -> !void
|   |-- Batch compatible runs into page rows
|   `-- Fall back to print() for mode, width or boundary handling
|
|-- print(codepoint) -> !void
|   |-- Ignore unsupported status display; consume single-shift charset
|   |-- Resolve charset and width; attach combining/grapheme data if applicable
|   |-- Handle pending wrap and wide-cell boundary rules
|   |-- printWrap() -> mark soft wrap at full-screen edge
|   |   `-- index(); move to left margin; preserve semantic continuation
|   |-- writeCell() -> repair overwritten wide-cell neighbors
|   |   `-- Write codepoint/style/hyperlink references; mark row written/dirty
|   `-- Advance cursor or set pending_wrap at right boundary
|
|-- index() / insertLines() / deleteLines() / eraseDisplay()
|   |-- Respect scrolling region, protection and active screen
|   |-- Shift/clear cells and release page-local auxiliary references
|   `-- Grow full-screen history or rotate bounded region through Screen helpers
|       `-- Keep cursor pins, row wrap state and dirty flags coherent
|
|-- scrollViewport(behavior) -> void
|   |-- Delegate to active Screen.pages.scroll()
|   `-- Mark viewport dirty for new snapshots/search refresh
|
`-- fullReset() / saveCursor() / restoreCursor()
    |-- Reset modes, palette, margins and screens; remove alternate on full reset
    |-- Save positional/style/charset values in active Screen.saved_cursor
    `-- Restore through Screen cursor operations, not stale page pointers

StreamHandler supplies parsed operations; Surface and IO also edit under the shared mutex.
The renderer consumes dirty state through its snapshot.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
```

```
[[H] Terminal editing and scroll flow]
```

```
[I] Terminal resize and screen switching
|
|-- resize(alloc, opts) -> ResizeError!void
|   |-- Reject zero rows/cols before mutation
|   |-- Update pixel geometry; clear synchronized_output even for same-grid resize
|   |-- Stage new tabstops if columns change
|   |-- Resize primary Screen with wraparound-controlled reflow -> [J]
|   |-- Resize initialized alternate without reflow
|   |   |-- Remove inactive alternate on failure
|   |   `-- Replace failed active alternate blank, or fall back to primary
|   `-- Commit tabstops / rows / cols; reset margins; mark full redraw
|
|-- switchScreen(key) -> !?*Screen
|   |-- Return null if already active; end old screen hyperlink
|   |-- ScreenSet.getInit() -> lazily allocate destination if absent
|   |-- Copy charset; clear destination selection; invalidate image/grid rendering
|   `-- ScreenSet.switchTo() -> active_key / active; return previous screen
|
|-- switchScreenMode(mode, enabled) -> !void
|   |-- Save cursor before enabling 1049; clear alternate before disabling 1047
|   |-- switchScreen(enabled ? alternate : primary)
|   |-- Copy cursor for 47/1047 when screen changes
|   `-- Clear alternate/copy cursor on 1049 entry; restore primary cursor on exit
|
`-- ScreenSet.remove() / deinit() -> void
    |-- Increment generation on removed alternate; deinit and destroy it
    `-- Deinit/destroy all owned screens at terminal teardown

Primary resize cannot be losslessly rolled back after success; alternate failure has recovery.
ScreenSet.active is only an alias into all.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
```

```
[[I] Terminal resize and screen switc]
```

```
[J] Screen cursor, selection and resize
|
|-- cursorAbsolute(x, y) / cursorReload() -> void
|   |-- Derive position from tracked pin or requested active coordinates
|   |-- cursorChangePin() -> migrate page-local style/hyperlink references
|   `-- Refresh page_row / page_cell; reload out-of-active cursor at top-left
|
|-- setAttributes() / startHyperlink() / appendGrapheme()
|   |-- Intern style/link or allocate grapheme data in current page
|   |-- Increase/split page capacity if required; repair cursor references
|   `-- Retain cursor hyperlink value for migration between pages
|
|-- select(sel?) -> Allocator.Error!void
|   |-- clearSelection() if null; otherwise track untracked bounds
|   |-- Untrack old bounds except pins shared with replacement
|   `-- Install selection; mark dirty.selection
|       `-- selectionString(alloc, opts) -> ![]const u8 owned by caller
|
|-- resize(opts) -> Allocator.Error!void
|   |-- Track saved cursor temporarily; retain extra style/hyperlink references
|   |-- Detach page-local cursor IDs; PageList.resize() -> [K]
|   |-- Mark image geometry dirty; erase history if no_scrollback
|   |-- cursorReload(); normalize pending_wrap; restore style/link in new page
|   `-- Update saved cursor position; release temporary pins/references
|
`-- reset() / deinit() -> void
    |-- Reset cursor, selection, charset and protocol state with screen contents
    `-- Release images, cursor hyperlink and PageList storage on deinit

Selection pins belong to this screen's PageList.
SavedCursor stores values, not a second resident page cursor.
Source: src/terminal/Screen.zig
```

```
[[J] Screen cursor, selection and res]
```

```
[K] PageList growth, reflow and viewport
|
|-- grow() -> Allocator.Error!?*List.Node
|   |-- Mark compression activity; expose zeroed row if last page has capacity
|   |-- Otherwise compute page capacity/layout and allocate or reuse oldest page
|   |   `-- Enforce byte limit without dropping required active rows
|   |-- Update list, row/byte accounting and affected tracked pins
|   `-- Enforce line limit; retain reusable pool memory where appropriate
|
|-- resize(opts) -> Allocator.Error!void
|   |-- Reset compression continuation; invalidate viewport row-offset cache
|   |-- Resize without reflow when disabled or column count is unchanged
|   |-- Grow columns -> reflow columns before row growth
|   |-- Shrink columns -> resize rows first, adjust cursor origin, then reflow
|   |   `-- Repack wrapped rows; move tracked pins with content
|   `-- Fix viewport now in active area; enforce history line limit
|
|-- scroll(behavior) -> void
|   |-- Select active/top/pinned viewport from requested movement
|   `-- Update tracked viewport origin and cached offset
|
|-- trackPin(p) -> Allocator.Error!*Pin
|   |-- Allocate registered pin from pool; include it in relocation updates
|   `-- untrackPin(p) -> remove registration and return pin to pool
|
`-- eraseHistory() / eraseActive() / deinit()
    |-- Erase requested rows; relocate or mark affected pins as garbage
    |-- Release removed nodes using explicit pool/heap provenance
    `-- Free encoded data and mappings, then pins and pools at teardown

Limits preserve minimum active capacity.
Raw pointers are not relocation handles; registered pins follow storage changes.
Source: src/terminal/PageList.zig
```

```
[[K] PageList growth, reflow and view]
```

```
[L] Cold history compression and restoration
|
|-- renderer.Thread.Compression.wake() / step()
|   |-- Compare Terminal.compressionActivity(); arm idle timer on activity
|   |-- Try terminal mutex without waiting; postpone if busy or activity changed
|   `-- Terminal.compress(.incremental) -> primary.pages.compress()
|       `-- Reschedule pending work; stop on complete or unsupported
|
|-- PageList.compressIncremental() -> IncrementalCompressionResult
|   |-- Require strict retained-mapping reclamation support
|   |-- Find serial continuation in cold history; restart if invalidated
|   |-- Exclude viewport pages and mixed history/active boundary page
|   |-- Bound candidates inspected; attempt at most one resident compression
|   |-- compressPage(node) -> encode LZ4 candidate below break-even size
|   |   |-- Keep source resident until encoded allocation and decommit succeed
|   |   `-- Publish compressed state; leave source unchanged on failure
|   `-- Verify again after successes; reset continuation on completion
|
|-- Node.page() -> *Page
|   |-- Return resident page directly, or recommit retained mapping
|   `-- Decode bytes; publish resident Page; free encoded allocation
|
|-- Node.pagePreservingState(alloc) -> Allocator.Error!PreservedPage
|   |-- Borrow resident Page, or allocate aligned independent decode buffer
|   |-- Clone metadata and decode compressed bytes without restoring node
|   `-- PreservedPage.deinit() -> free only independently owned buffer
|
`-- PageList.deinit() -> void
    |-- Free encoded bytes without decoding pages just to destroy them
    `-- Release retained mapping via node's pool/heap provenance

Compression never transfers page ownership to the renderer.
Even state-preserving reads require exclusive PageList access.
Source: src/terminal/PageList.zig
src/terminal/compress/Page.zig
src/renderer/Thread.zig
```

```
[[L] Cold history compression and res]
```
