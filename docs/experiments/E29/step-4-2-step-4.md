# Ghostty · step 4 canvas · Target style · Astra/high · sample 2

[E29 · Expand selected diagrams in place](../E29.md) · [Experiment overview](../README.md)

From step 4 canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/a77e6789-68f9-44b3-89f9-e94358f4b91d.json) · Cell `970d01e5-6e61-4ec3-8612-5bea946d95f5:1:alternative`

Pinned prompt **Ghostty target-style expansion** (v1).

## Ghostty · from step 4 · sample 2

```
Surface: one terminal session (src/Surface.zig)
|
|-- Session flags: id, focused, visible, readonly, child_exited, command_timer
|-- app, rt_app, rt_surface: borrowed application/runtime references
|-- init() -> constructs owned state; starts renderer and IO workers
|-- deinit() -> joins search, renderer, IO; then frees resources and grid ref
|-- close() -> rt_surface.close(needsConfirmQuit()); host completes destruction
|-- surfaceMailbox(): address adapter, not a separate owned queue
|   `-- -> App.mailbox -> main-thread handleMessage() -> runtime UI actions
|-- config: copied DerivedConfig; config_conditional_state
|   `-- updateConfig() -> replaces settings; messages IO and renderer
|-- font_grid_key, font_size, font_metrics, font_size_adjusted
|   `-- setFontSize() -> SharedGridSet.ref(); sends grid replacement to renderer
|-- size: renderer.Size (screen pixels, cells, padding)
|   `-- scale/size callbacks -> resize() -> IO and renderer resize messages
|-- keyboard: Keyboard; pressed_key; last_binding_trigger
|   |-- Key sequences, queued input, active key-table stack
|   `-- keyCallback() -> bindings/actions, otherwise encodeKey()
|       `-- -> input.key_encode using io.terminal modes -> queueIo()
|-- mouse: Mouse (buttons, modifiers, links, SelectionGesture)
|   `-- Callbacks -> terminal selection/viewport; mouse encoding; runtime URLs
|-- Text, IME and clipboard callbacks
|   `-- -> renderer_state.preedit; runtime clipboard; mode-aware paste encoding
|-- queueIo(): ownership-transferring outgoing message gate
|   `-- -> io.queueMessage(); readonly drops writes, not selection/scroll/copy
|-- io: owned termio.Termio [expanded in IO diagram]
|-- io_thread: owned termio.Thread; io_thr: worker handle
|   |-- Event loop, stop signal, resize coalescing, selection-scroll timers
|   `-- -> drains io.mailbox; backend writes; synchronized-output timeout
|-- renderer_state: owned renderer.State shared-access bridge
|   |-- Surface-allocated mutex, demand/handoff counters, preedit, mouse state
|   |-- terminal pointer -> io.terminal; inspector pointer -> owned inspector
|   `-- lockDemand()/unlockDemand() arbitrate snapshots with busy IO parsing
|-- renderer: owned GenericRenderer(GraphicsAPI) [expanded in renderer diagram]
|-- renderer_thread: owned renderer.Thread; renderer_thr: worker handle
|   |-- Mailbox, event loop, wakeup/draw signals, blink/animation timers
|   |-- Wakeup -> renderer.updateFrame()/drawFrame(); visibility gates work
|   `-- Compression scheduler -> io.terminal incremental scrollback compression
|-- draw() -> renderer.drawFrame(true), for host-driven synchronous drawing
|-- search: optional owned Surface.Search
|   |-- state: terminal.search.Thread
|   |   |-- Mailbox, refresh timer, TerminalSearch/ScreenSearch, match tracking
|   |   `-- -> io.terminal under shared lock; copies data for searching
|   |-- thread: worker handle; Search.deinit() stops and joins it
|   `-- searchCallback_()
|       |-- -> renderer mailbox: viewport and selected-match highlights
|       `-- -> Surface mailbox: match count and selected index
`-- inspector: optional owned Inspector (src/inspector/Inspector.zig)
    |-- GUI state, mouse inspection, key history and VT recording
    |-- activate/deactivate -> shared pointer; notifies IO and renderer
    `-- recordKeyEvent() <- input events/bytes; recordPtyRead() <- Termio
```

```
[Surface: one terminal session (src/S]
```

```
io: owned termio.Termio (src/termio/Termio.zig)
|
|-- backend: Backend.exec -> Exec [expanded beside this diagram]
|   |-- initTerminal() -> sibling terminal: initial pwd and geometry
|   `-- threadEnter(td) -> starts child; fills worker-local td.backend.exec
|-- terminal_stream: terminal.Stream(StreamHandler)
|   |-- parser: Parser; retains escape-sequence parsing state
|   `-- handler: StreamHandler (src/termio/stream_handler.zig)
|       |-- apc / dcs: stateful protocol handlers
|       |-- kitty_clipboard_grants / kitty_clipboard_write
|       |-- tmux_viewer: optional, when tmux control mode is compiled in
|       |-- terminal: borrowed pointer to sibling terminal
|       |   `-- Parser callbacks -> mutate emulator under shared mutex
|       |-- termio_mailbox: borrowed pointer -> queue protocol replies
|       `-- Surface messages and renderer wakeups -> external consumers
|-- terminal: terminal.Terminal [screen storage expanded below]
|   `-- Authoritative emulator, not renderer-owned frame data
|-- mailbox: owned termio.Mailbox
|   `-- queueMessage() -> Surface.io_thread drains messages; backend writes
|-- config: DerivedConfig; size: cached renderer.Size
|-- thread_enter_state: optional arena + initial input
|   `-- threadEnter() attempts startup input, then destroys temporary state
|-- processOutput(bytes): lock borrowed renderer_state.mutex
|   |-- Normal path -> terminal_stream.nextSlice(bytes)
|   |-- Inspector active -> recordPtyRead() + byte-wise parsing
|   `-- Replies queued during parsing -> mailbox.notify()
|-- resize(): under the same shared mutex
|   |-- backend.resize() + terminal.resize(): coordinate PTY and grid
|   `-- -> renderer resize message and wakeup
|-- Borrowed endpoints: renderer_state, renderer mailbox/wakeup, Surface address
`-- deinit(): releases backend, terminal, config, mailbox and stream state
    `-- Worker shutdown precedes this; ThreadData is worker-local, not a field
```

```
[io: owned termio.Termio (src/termio/]
```

```
renderer: GenericRenderer(GraphicsAPI) (src/renderer/generic.zig)
|
|-- terminal_state: RenderState; owns snapshot -> [B]
|   `-- row_data / rows / cols / cursor / colors / dirty
|
|-- search_matches? / search_selected_match?; owns message arenas
|   `-- renderer.Thread -> replacement and old-arena release
|
|-- font_grid / font_shaper / font_shaper_cache
|   |-- font_grid: *SharedGrid; borrowed from services.font_grid_set
|   `-- font_shaper: Shaper / font_shaper_cache: ShaperCache; owns
|
|-- cells / images / bg_image? / overlay?; owns prepared data
|   `-- uniforms / custom_shader_uniforms / cells_rebuilt / images_rebuilt
|
|-- api / swap_chain? / shaders / latest_frame; owns -> [A]
|   |-- api: GraphicsAPI; borrows App.device
|   `-- draw_mutex: Mutex; guards draw data -> [C]
|
`-- config / size / grid_metrics / control state -> [D]
    |-- config: DerivedConfig; owns settings
    |-- focused / visible / display_realized / health / presentation_health
    |-- display_link? / kitty_animation_clock? / kitty_animation_next_ms?
    `-- surface_mailbox: Mailbox; borrowed address

Surface owns this renderer, not the terminal or the shared font grid.
GPU resources are released separately from CPU deinit; App retains the device.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[renderer: GenericRenderer(GraphicsAP]
```

```
Outside Surface: application and host services
|
|-- app: App; borrowed by Surface
|   |-- surfaces: SurfaceList; owns registry storage -> [E]
|   |   `-- items: *apprt.Surface; runtime objects, not core layout
|   |-- mailbox: Mailbox.Queue; owns application queue
|   |   `-- Mailbox: rt_app / mailbox; borrowed dispatch adapter
|   |-- font_grid_set: SharedGridSet; owns -> [F]
|   |   |-- map[Key]: ReffedGrid; owns shared font resources
|   |   `-- SharedGrid caches and atlases -> [G]
|   `-- device: ?*renderer.Device; owns, shared by renderers
|       `-- Surface.init() -> initialize once; App.deinit() -> release last
|
`-- apprt.runtime: build-selected host implementation -> [H]
    |-- App / Surface: runtime types; outside core Surface
    |   `-- native windows / tabs / splits / event loop
    |-- performAction(): runtime UI boundary
    |-- clipboardRequest() / setClipboard(): clipboard boundary
    `-- close(confirm): request host destruction

App owns shared services; Surface holds borrowed references to them.
Deleting a registry entry does not destroy a surface; App shutdown deinitializes remaining ones.
Source: src/App.zig
src/Surface.zig
src/apprt.zig
```

```
[Outside Surface: application and hos]
```

```
Exec backend (src/termio/Exec.zig)
|
|-- subprocess: owned Subprocess
|   |-- arena, cwd, env, args: command and shell-integration setup
|   |-- grid_size / screen_size: cached PTY geometry
|   |-- pty: ?Pty; process: ?Process
|   |   `-- Process: fork_exec Command or FlatpakHostCommand
|   `-- start() / stop(): child and PTY lifetime
|-- initTerminal(t): borrows Termio's terminal
|   `-- -> setPwd(cwd); initialize backend geometry from t.cols / t.rows
|-- threadEnter(io, td): starts subprocess and initializes caller's td
|   `-- -> td.backend.exec: Exec.ThreadData (owned in IO worker scope)
|       |-- process / process_wait_c: exit watcher
|       |   `-- Child exit -> Surface mailbox
|       |-- write_stream / write_queue / write_pool
|       |   `-- Write: stable request + 64-byte buffer until completion
|       |-- termios_timer / termios_mode: POSIX password-mode polling
|       `-- read_thread + quit pipe + read fd
|           |-- POSIX: ReadThread.threadMainPosix() owns Pipeline
|           |   |-- bufs: 4 x 64 KiB; head / tail / count / lens
|           |   |-- mutex + batch_ready / slot_free: bounded backpressure
|           |   |-- Gather worker borrows Pipeline -> fills PTY batches
|           |   `-- Parse stage -> io.processOutput(batch)
|           |       `-- Between batches -> renderer_state.yieldToDemand()
|           `-- Windows: separate blocking-read path, not this pipeline
`-- threadExit(td): stop subprocess, signal reader, join read_thread
    `-- Later ThreadData.deinit() frees write pool, watcher, stream and timer
```

```
[Exec backend (src/termio/Exec.zig)]
```

```
terminal: owned by Termio (src/terminal/Terminal.zig)
|
|-- screens: ScreenSet; owns initialized screens -> [J]
|   |-- all: EnumMap(Key, *Screen)
|   |   |-- primary eager; alternate created by getInit() when needed
|   |   `-- Screen; owns cursor / selection / images / charset (screen diagram)
|   |       `-- pages: PageList (page-storage diagram)
|   |-- active_key / active: selector and borrowed alias -> [I]
|   |-- generations: invalidate handles to removed/replaced storage
|   `-- deinit() -> Screen.deinit(), then destroy each allocated Screen
|
|-- modes: ModeState / flags: packed struct
|   |-- wraparound / insert / origin / synchronized_output
|   `-- dirty / search_viewport_dirty / mouse_event / mouse_format / password_input
|
|-- rows / cols / width_px / height_px / scrolling_region
|   |-- scrolling_region: top / bottom / left / right
|   `-- tabstops: Tabstops; owns tab positions
|
|-- colors: Colors / cursor: Terminal.Cursor
|   |-- colors: background / foreground / cursor / palette
|   `-- cursor: is_default / default_style / default_blink
|       `-- distinct from Screen.cursor page coordinates
|
|-- title / pwd / glyph_glossary / kitty_dnd?; owns
|   |-- title / pwd: ArrayList(u8); protocol objects retain session state
|   `-- deinit() -> release screens / tabstops / strings / protocol state
|
`-- screens.get(.primary).pages: borrowed compression target
    |-- compress(.incremental) <- Surface.renderer_thread scheduler
    `-- Cold history only; storage algorithm in page-storage diagram

Termio owns the emulator; callers serialize shared access with renderer.State.mutex.
Renderer snapshots and search copies do not acquire terminal ownership.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
```

```
[terminal: owned by Termio (src/termi]
```

```
Screen: owned by ScreenSet.all (src/terminal/Screen.zig)
|
|-- pages: PageList; owns this screen's rows and history
|   `-- Storage, tracked pins and compression -> page-storage diagram
|-- cursor: Cursor
|   |-- x / y / cursor_style / pending_wrap / protected
|   |-- style / style_id; hyperlink_id / hyperlink_implicit_id
|   |   `-- style_id / hyperlink_id index page tables; implicit ID seeds OSC8 links
|   |-- hyperlink: optional heap-owned Hyperlink
|   |   `-- Retained so a link can be recreated after changing pages
|   |-- semantic_content / semantic_content_clear_eol
|   `-- page_pin / page_row / page_cell: references into pages
|       `-- PageList tracks the pin; row/cell pointers require residency
|-- saved_cursor: ?SavedCursor; saved values, not a second page cursor
|   `-- x / y / style / protected / pending_wrap / origin / charset
|-- selection: ?Selection; tracked bounds in this screen's PageList
|   `-- select() -> track new bounds; untrack superseded pins; mark dirty
|-- charset: CharsetState
|   `-- charsets by slot; gl / gr / single_shift select character mapping
|-- kitty_keyboard: KeyFlagStack
|-- kitty_images: ImageStorage, only when graphics are compiled in
|-- protected_mode / semantic_prompt / dirty
|-- no_scrollback: disables history despite PageList minimum capacity
`-- deinit(): release images, cursor hyperlink and page storage
```

```
[Screen: owned by ScreenSet.all (src/]
```

```
PageList: owned by Screen.pages (src/terminal/PageList.zig)
|
|-- pages: doubly linked List; oldest history -> active bottom
|   `-- Node: owns one page representation and its backing allocation
|       |-- prev / next: list links; serial: storage generation
|       |-- owned: pool or heap provenance; independent of compression
|       |-- data: tagged union; exactly one representation at a time
|       |   |-- resident: page.Page [expanded in page-layout]
|       |   `-- compressed: compression.Page [expanded in compressed-page]
|       |       `-- Retains Page metadata; node still owns the virtual mapping
|       |-- page() -> restore(.preserve) when compressed
|       |   `-- Recommit mapping -> decode -> free encoded -> resident
|       `-- pagePreservingState(alloc): PreservedPage
|           |-- borrowed: *const Page when resident
|           |-- owned: decoded Page + alloc when compressed; node unchanged
|           `-- Exclusive access required; deinit() frees only an owned copy
|-- pool: MemoryPool; allocation infrastructure, not another content list
|   |-- nodes: NodePool; pages: PagePool for standard-sized backing blocks
|   `-- pins: PinPool; alloc: allocator also used for compressed bytes
|-- tracked_pins: PinSet; updates registered locations when storage moves
|   `-- <- Screen cursor and selection; other callers may register pins
|-- viewport: active / top / pin; viewport_pin + cached row offset
|-- cols / rows / total_rows / limits; page_size: logical raw mapping bytes
|   `-- Compression does not reduce page_size or the scrollback byte budget
|-- page_serial / page_serial_epoch: reject stale storage references
|-- grow_hints / recycle_node: capacity hints and in-progress reflow reuse
|-- page_compression: IncrementalCompressionState
|   `-- compress(.incremental): bounded cold-history scan with continuation
|       |-- <- Terminal.compress(): primary screen only; renderer schedules it
|       |-- Excludes viewport pages and the mixed history/active boundary page
|       `-- compressPage(node) -> compression.Page.init() -> strict decommit
|           `-- Publish compressed only after success; failure leaves resident
`-- deinit(): release encoded bytes and page backing according to provenance
    `-- Release tracked_pins and nodes, then deinit allocation pools
```

```
[PageList: owned by Screen.pages (src]
```

```
Page: self-contained storage unit (src/terminal/page.zig)
|
|-- memory: one contiguous, page-aligned backing block
|   |-- Row headers: packed Row(u64), in logical row order
|   |   |-- cells: Offset(Cell) -> this row's column-ordered cells
|   |   |-- wrap / wrap_continuation; dirty / blank
|   |   `-- grapheme / styled / hyperlink / semantic_prompt: summary flags
|   |-- Cell slots: packed Cell(u64); rows need not be contiguous in row order
|   |   |-- content_tag + content: codepoint or background palette/RGB
|   |   |-- style_id -> page-local styles; 0 means default
|   |   |-- wide: narrow / wide / spacer_tail / spacer_head
|   |   `-- protected / hyperlink / semantic_content
|   `-- Table entries and variable payloads for page-local managed data
|-- rows / cells: offsets into memory, not separate allocations
|-- styles: StyleSet; ref-counted styles addressed by Cell.style_id
|-- grapheme_map + grapheme_alloc: multi-codepoint cell data
|   `-- Cell offset -> extra codepoints; bitmap allocator uses 4-codepoint chunks
|-- hyperlink_map + hyperlink_set + string_alloc
|   |-- Cell offset -> hyperlink ID -> ref-counted hyperlink entry
|   `-- Entry strings (OSC8 IDs and URIs) use page-local string storage
|-- size / capacity / dirty: live dimensions, fixed layout, full-page dirty flag
|   `-- Complete Page metadata also includes allocator/set bookkeeping
|-- layout(capacity) + initBuf(): establish offset-based views of supplied memory
|   `-- PageList owns this backing; initBuf pages must not free it independently
`-- cloneBuf(buffer): copy bytes and metadata; rebase memory to caller's buffer
    `-- Offsets remain valid; compression must preserve metadata as well as bytes
```

```
[Page: self-contained storage unit (s]
```

```
compression.Page: Node.data.compressed (src/terminal/compress/Page.zig)
|
|-- page: complete page.Page value, not just a byte snapshot
|   |-- Offsets, dimensions, dirty state and allocator/set bookkeeping
|   `-- memory aliases node-owned mapping; contents inaccessible until restored
|-- encoded: owned exact-sized raw LZ4 block of Page.memory
|-- alloc: allocator handle used to release encoded; backing must outlive it
|-- init(alloc, source, scratch, table): builds a candidate without changing source
|   |-- Borrow scratch buffer and LZ4 hash table for this call only
|   |-- Keep encoding only if bytes plus representation overhead save memory
|   `-- -> PageList.compressPage(): strict decommit, then publish candidate
|       `-- If decommit fails, free candidate; leave resident page unchanged
|-- restore(): decode encoded into the retained mapping; return Page metadata
|   `-- <- Node.restore(): recommit first, then free encoded and install resident
|-- cloneBuf(memory): decode into caller-supplied aligned memory
|   |-- Copy Page metadata and rebase memory; original stays compressed
|   `-- <- Node.pagePreservingState(): returned PreservedPage owns this copy
`-- deinit(): frees encoded only, never the retained virtual mapping
    `-- VM reclamation and backing lifetime belong to PageList, not this codec
```

```
[compression.Page: Node.data.compress]
```

```
[A] Renderer GPU and presentation state
|
|-- swap_chain: ?SwapChain; owns                 reusable gpu frames
|   |-- frames: [GraphicsAPI.swap_chain_count]FrameState
|   |   |-- uniforms / cells / cells_bg: Buffer; owns
|   |   |-- grayscale / color: Texture; owns
|   |   |   `-- grayscale_modified / color_modified: usize
|   |   |-- target: Target / bg_image_buffer: Buffer; owns
|   |   |   `-- target_config_modified / bg_image_buffer_modified
|   |   `-- custom_shader_state: ?CustomShaderState; owns
|   |       `-- uniforms / front_texture / back_texture / sampler
|   `-- frame_index / frame_sema                 prevent in-flight reuse
|
|-- shaders: Shaders; owns                     drawing and postprocessing
|   `-- pipelines / post_pipelines
|
|-- images: ImageState; owns                   retained image resources
|   |-- images: ImageMap / kitty_placements / overlay_placements
|   |-- kitty_bg_end / kitty_text_end           layer boundaries
|   `-- kitty_placements_generation / kitty_storage_generation
|
`-- latest_frame: LatestFrame; owns            optional compositor handoff
    |-- mutex / latest: ?ExportedFrame
    |-- pushFrame(frame) -> latest_frame.push() -> replace and release old frame
    `-- takeFrame() -> latest_frame.take() -> transfer frame to runtime

Frame semaphore permits prevent CPU mutation while the GPU uses a frame.
SharedGrid atlases are borrowed CPU data; each FrameState owns its texture copies.
Source: src/renderer/generic.zig
src/renderer/image.zig
```

```
[[A] Renderer GPU and presentation st]
```

```
[B] Renderer snapshot and cell preparation
|
|-- updateFrame(state, cursor_blink_visible) -> Allocator.Error!void
|   |-- Reset terminal_state periodically; create temporary arena
|   |-- state.lockDemand()                     acquire terminal access
|   |   |-- Return if synchronized_output mode is set
|   |   |-- Scroll viewport to bottom if configured and bottom pin changed
|   |   |-- animationTick() -> kitty_animation_next_ms
|   |   |-- terminal_state.beginUpdate(terminal) -> copy viewport state
|   |   |-- Mark search_viewport_dirty when snapshot changed
|   |   `-- Capture scrollbar / preedit clone / links / mouse / inspector features
|   |       `-- images.kittyUpdate() under draw_mutex when placements changed
|   `-- state.unlockDemand() -> terminal_state.endUpdate()
|       `-- Finish snapshot processing outside terminal lock
|
|-- Rebuild links and highlights               snapshot-local decoration
|   |-- config.links.renderCellMap() -> regex links
|   |-- Clear stale highlights when snapshot or search data changed
|   `-- updateHighlightsFlattened() -> selected match, then other matches
|
|-- rebuildOverlay() -> lock draw_mutex        prepare drawable state
|   |-- rebuildCells(preedit, cursorStyle(), links)
|   |   |-- Resize cell buffers; rebuild all rows or only dirty rows
|   |   |-- font_shaper.runIterator() -> shape/cache runs
|   |   |-- font_grid.renderGlyph() -> atlas coordinates -> [G]
|   |   `-- Append background/text/cursor/preedit cells with selection highlights
|   |-- Cache scrollbar; update background and custom shader uniforms
|   `-- images.overlayUpdate() -> unlock draw_mutex
|
`-- syncDisplayLink() -> schedule drawing -> [C]
    `-- Reset snapshot dirty state; release arena; font_shaper.endFrame() on exit

The terminal remains Termio-owned; snapshot and draw buffers are renderer-owned.
Renderer also scrolls and advances image animation under the terminal lock.
Source: src/renderer/generic.zig
src/renderer/State.zig
```

```
[[B] Renderer snapshot and cell prepa]
```

```
[C] Renderer draw and completion
|
|-- drawFrame(sync) -> !void                    worker or host entry
|   |-- Lock draw_mutex -> drawFrameLocked(sync)
|   |-- api.drawFrameStart() -> api.surfaceSize()
|   |   `-- Return for zero size or unrealized display
|   |-- Rebuild missing swap_chain
|   `-- Test size / rebuilt cells or images / animation / sync
|       `-- Return without redraw if unchanged; resync display link after unlock
|
|-- swap_chain.nextFrame()                     wait for reusable frame
|   |-- Reinitialize shaders if flagged; configure optional shader state
|   |-- Update screen uniforms; resize target on geometry/config change
|   |-- images.upload(); uploadBackgroundImage()
|   |-- Sync uniforms / cell buffers / background vertex buffer
|   `-- Sync modified font atlases under SharedGrid shared lock
|
|-- api.beginFrame() -> renderPass()           submit ordered layers
|   |-- Draw background image or background color
|   |-- Draw kitty_below_bg -> cell backgrounds -> kitty_below_text
|   |-- Draw text -> kitty_above_text -> overlay
|   `-- Draw custom post-passes through front/back textures to target
|
`-- Complete pass -> frame_ctx.complete(sync)  submit or wait synchronously
    |-- api.drawFrameEnd(); publish dirty scrollbar via surface_mailbox
    |-- Unlock draw_mutex                     allow next preparation
    `-- frameCompleted(health)                graphics completion callback
        |-- Publish renderer_health if changed
        `-- swap_chain.releaseFrame() -> post semaphore permit

Drawing consumes prepared buffers, not the live terminal.
Frame completion releases the permit; teardown waits for in-flight frames.
Source: src/renderer/generic.zig
```

```
[[C] Renderer draw and completion]
```

```
[D] Renderer lifecycle and invalidation
|
|-- init(alloc, options) -> !Self               surface construction
|   |-- GraphicsAPI.init(device, options); create font shaper and cache
|   |-- Adopt DerivedConfig; borrow grid; copy metrics; initialize uniforms
|   `-- Prepare background image; defer shaders and swap chain until draw
|
|-- renderer.Thread mailbox -> apply updates   worker-side control
|   |-- setFontGrid(grid) -> void
|   |   |-- Lock draw_mutex; install borrowed grid; invalidate atlas versions
|   |   |-- Reset shape cache; update metrics / cell size / uniforms; markDirty()
|   |   `-- Unlock -> Thread calls SharedGridSet.deref(old_key) -> [F]
|   |-- changeConfig(config) -> !void
|   |   |-- Lock draw_mutex; replace shaper/cache; update color/contrast uniforms
|   |   |-- Deinit old config; adopt new config; refresh background image state
|   |   `-- Mark dirty; flag shader/target rebuild if needed; unlock
|   |-- setScreenSize(size) -> void
|   |   `-- Lock; store size; update uniforms and API viewport; unlock
|   `-- Replace search message -> free prior arena; adopt new data; mark dirty
|
|-- setFocus(focus) / setVisible(visible)        pace or suspend drawing
|   |-- Update flags -> syncDisplayLink()
|   |   `-- Request main-thread link state; callback wakes renderer.Thread
|   `-- Lock draw_mutex if hidden -> releaseGpuResources() -> unlock
|       `-- Wait for frames; free swap chain; retain images
|
`-- displayUnrealized() / displayRealized()     context and shutdown paths
    |-- Lock draw_mutex; clear/set display_realized; unlock
    |   `-- Realize flags lazy shader/target rebuild -> [C]
    |-- threadExit() -> mark unrealized; releaseGpuResources() under draw_mutex
    |   `-- Free shaders / images / background image; api.threadExit()
    `-- Surface joins worker -> deinit()        release cpu-side ownership
        |-- Free snapshot / search arenas / latest frame / overlay
        |-- Close display link before renderer.Thread frees callback handle
        `-- Free cells / shaper / cache / config; api.deinit()

Font replacement installs the new borrow before releasing the old grid reference.
App device survives renderer teardown; GPU cleanup is not done by CPU deinit alone.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
src/Surface.zig
```

```
[[D] Renderer lifecycle and invalidat]
```

```
[E] App dispatch and surface registration
|
|-- App state                                  main-thread coordination
|   |-- surfaces.items: *apprt.Surface          active runtime registry
|   |-- mailbox: BlockingQueue(Message, 64)     owns queued messages
|   `-- focused_surface? / focused / first / config_conditional_state
|
|-- Surface.surfaceMailbox().push(message)     cross-thread entry
|   |-- Wrap surface pointer and message -> App.Mailbox.push()
|   |-- Enqueue in App.mailbox -> rt_app.wakeup()
|   `-- Runtime loop -> App.tick() -> drainMailbox()
|       |-- Pop surface_message -> hasSurface(pointer)
|       |   |-- Found -> Surface.handleMessage() -> runtime UI actions
|       |   `-- Missing -> ignore stale destination
|       `-- Pop close -> closeSurface() -> hasSurface() -> Surface.close()
|
|-- addSurface(rt_surface) -> Allocator.Error!void
|   `-- Append registry entry -> runtime quit_timer.stop
|
|-- deleteSurface(rt_surface) -> void
|   |-- Clear matching focused_surface; swapRemove matching entries
|   `-- Request quit_timer.start if registry becomes empty
|
`-- App.init() / App.deinit()                   service lifetime bounds
    |-- Initialize empty registry/mailbox; create SharedGridSet; device = null
    |-- Surface.init() -> lazily create renderer.Device and store App.device
    `-- Deinitialize registered runtime surfaces; free registry storage
        |-- Assert font_grid_set.count() == 0 -> font_grid_set.deinit()
        `-- device.deinit() after all renderer borrowers are gone

Registry removal never frees the surface; runtime destruction is separate.
Mailbox addresses borrow App and runtime references, rather than owning queues.
Source: src/App.zig
src/Surface.zig
src/apprt/surface.zig
```

```
[[E] App dispatch and surface registr]
```

```
[F] SharedGridSet ownership and reference lifetime
|
|-- font_grid_set: SharedGridSet; App owns
|   |-- alloc / lock: Mutex
|   |-- font_lib: Library / font_discover: ?Discover; owns
|   `-- map[Key]: ReffedGrid; owns
|       |-- Key: font configuration / desired size; owns key data
|       `-- ref: usize / grid: *SharedGrid; owns stable allocation
|
|-- grid: SharedGrid; shared across surfaces
|   |-- resolver: CodepointResolver; owns font collection
|   |   `-- discover / codepoint_map: borrowed set/key resources
|   |-- metrics: Metrics                       immutable after initialization
|   |-- codepoints / glyphs: HashMapUnmanaged; owns caches
|   `-- atlas_grayscale / atlas_color / lock: RwLock -> [G]
|
|-- ref(config, font_size) -> !struct { Key, *SharedGrid }
|   |-- Build key -> lock set -> map.getOrPut(key)
|   |-- Reuse entry -> free candidate key; increment ref
|   `-- Create entry -> allocate grid; build font collection/resolver
|       `-- Initialize metrics and atlases; ref = 1; return stored key/grid
|
`-- deref(key) -> void                          end one grid lease
    |-- Lock set; find entry; decrement if ref > 1
    `-- Otherwise deinit key and grid; destroy grid; remove entry
        `-- Grid deinit frees caches / atlases / resolver collection

Returned key and grid remain set-owned; callers must not free them directly.
Surface holds the current lease; renderer.Thread releases the old lease after replacement.
Source: src/font/SharedGridSet.zig
src/font/SharedGrid.zig
src/renderer/Thread.zig
```

```
[[F] SharedGridSet ownership and refe]
```

```
[G] SharedGrid lookup and glyph rasterization
|
|-- getIndex(alloc, cp, style, presentation) -> !?Collection.Index
|   |-- Build CodepointKey -> shared-lock codepoints cache
|   |-- Return cached result on hit, including cached missing glyph
|   `-- Acquire exclusive lock on miss; recheck entry
|       |-- resolver.getIndex() -> choose font/fallback
|       `-- Load deferred face; cache index or null
|
|-- renderGlyph(alloc, index, glyph_index, opts) -> RenderGlyphError!Render
|   |-- Build GlyphKey -> shared-lock glyphs cache -> return hit
|   `-- Acquire exclusive lock on miss; recheck entry
|       |-- resolver.getPresentation() -> grayscale or color atlas
|       |-- Apply emoji sizing constraints if needed
|       `-- resolver.renderGlyph() -> atlas pixels and glyph coordinates
|           `-- Cache Render result; release lock
|
`-- Renderer.rebuildCells() -> consume glyph coordinates -> [B]
    |-- Retain atlas references in prepared text cells
    `-- Renderer.drawFrame() -> compare per-frame atlas versions -> [C]
        |-- Acquire SharedGrid shared lock for changed texture upload
        `-- Copy atlas pixels to owned FrameState textures -> draw text

Grid locks protect shared caches and atlas mutation across renderers.
GPU texture copies belong to each renderer; CPU glyph caches belong to the shared grid.
Source: src/font/SharedGrid.zig
src/renderer/generic.zig
```

```
[[G] SharedGrid lookup and glyph rast]
```

```
[H] Runtime UI and clipboard boundary
|
|-- apprt.App.performAction(target, action, value) -> !bool
|   |-- Route titles / notifications / scrollbar / URL / layout actions
|   `-- Embedded runtime -> host action callback; native runtime -> UI
|
|-- apprt.Surface.clipboardRequest(loc, req) -> !ClipboardReadResult
|   |-- Surface.startClipboardRequest() -> mode/policy checks -> runtime
|   |-- Runtime requests host data or confirmation; retains pending request
|   `-- Completion -> Surface.completeClipboardRequest() or denyClipboardRequest()
|       `-- Paste or protocol response -> Surface.queueIo(); host owns clipboard
|
|-- apprt.Surface.setClipboard(loc, contents, confirm) -> !void
|   `-- Forward content representations and confirmation policy to host
|
`-- apprt.Surface.close(confirm) -> void
    |-- Surface.close() supplies needsConfirmQuit(); request host close
    |-- Host confirms if needed; destroys runtime/core surface if accepted
    `-- Runtime input / geometry callbacks -> core Surface callbacks

Runtime selection is compile-time: GTK, embedded, browser or none.
UI layout and clipboard storage never become core Surface-owned state.
Source: src/apprt.zig
src/apprt/embedded.zig
src/Surface.zig
```

```
[[H] Runtime UI and clipboard boundar]
```

```
[I] Terminal printing, cursor movement and editing
|
|-- StreamHandler -> printSlice() / printSliceAscii() / print()
|   |-- Select batched path when modes/charset permit; otherwise scalar print()
|   |-- Resolve charset and width; attach combining codepoints when appropriate
|   |-- Honor pending wrap -> printWrap() -> index() -> left margin
|   |-- Shift cells for insert mode; write narrow/wide cells and spacers
|   `-- writeCell() -> active Screen page cell
|       |-- Update page-local style / grapheme / hyperlink references
|       `-- Mark written/dirty rows; advance cursor or set pending_wrap
|
|-- linefeed() -> index()                      advance or scroll content
|   |-- Clear pending_wrap; inspect cursor against scrolling_region
|   |-- Move down if not at scroll boundary
|   `-- Scroll at bottom boundary
|       |-- cursorScrollAbove() for top-aligned full-width history path
|       |-- Otherwise scroll rows/cells within margins; adjust image placements
|       `-- Apply semantic prompt continuation; linefeed mode may carriageReturn()
|
|-- cursorUp/Down/Left/Right() / carriageReturn()
|   |-- Clamp motion to applicable screen/margin bounds; reset pending wrap
|   `-- Screen cursor helpers -> coordinates and page_pin / page_row / page_cell
|
`-- insert/delete/erase operations              mutate active screen storage
    |-- Bound requested cells/rows by cursor and margins
    |-- Split wide-cell boundaries before shifting or clearing
    |-- Move cells/rows; clear vacated ranges with background style
    |   `-- Honor protection rules for applicable erase operations
    `-- Update wrap flags / dirty rows / tracked locations as required
        `-- Renderer snapshot and search consume changed screen data

All paths operate on ScreenSet.active; page-local references stay in that Screen.
Full-width history scrolling differs from in-place margin scrolling.
Source: src/terminal/Terminal.zig
src/terminal/Screen.zig
src/termio/stream_handler.zig
```

```
[[I] Terminal printing, cursor moveme]
```

```
[J] Terminal screen switching and resize
|
|-- StreamHandler.setMode(mode, enabled) -> !void
|   |-- Respect configured cursor-blink default; modes.set(mode, enabled)
|   `-- Apply side effects: origin cursor / margins / dirty colors / screen switch
|
|-- switchScreenMode(mode, enabled) -> !void
|   |-- Apply pre-switch policy: 1047 clear on exit; 1049 save cursor on entry
|   |-- switchScreen(key) -> !?*Screen
|   |   |-- Return null if already active; otherwise end old hyperlink
|   |   |-- ScreenSet.getInit() if needed; alternate has no scrollback
|   |   |-- Copy charset; clear destination selection; dirty grid/images
|   |   `-- ScreenSet.switchTo(key) -> replace borrowed active alias; return old
|   `-- Apply post-switch policy
|       |-- 47/1047 copy cursor when changed; 1049 clear/copy on entry
|       `-- 1049 restore saved primary cursor on exit
|
|-- Termio.resize() -> Terminal.resize(alloc, opts) -> ResizeError!void
|   |-- Lock shared state before backend.resize(); then enter terminal resize
|   |-- Reject zero dimensions; update pixels; clear synchronized_output
|   |   `-- Return if grid unchanged; roll back pixels/mode on later error
|   |-- Prepare replacement tabstops for changed width
|   |-- Resize primary Screen: wraparound controls reflow
|   |   `-- Apply prompt_redraw / pull_scrollback policy
|   |-- Resize existing alternate without reflow
|   |   `-- On failure remove it; recreate active alternate or fall back to primary
|   `-- Commit tabstops / rows / cols; reset margins; mark dirty.clear
|       `-- Termio unlocks -> renderer resize message and wakeup -> [D]
|
`-- Surface input -> scrollViewport(behavior) -> void
    |-- Translate top / bottom / delta / row / delta_prompt
    `-- active.scroll() -> PageList viewport; content ownership unchanged

Primary resize commits before alternate recovery; failures do not imply total rollback.
Screen storage lives in ScreenSet; selection and cursor pins remain Screen/PageList concerns.
Source: src/terminal/Terminal.zig
src/terminal/ScreenSet.zig
src/termio/Termio.zig
src/termio/stream_handler.zig
```

```
[[J] Terminal screen switching and re]
```
