# Ghostty · step 4 canvas · Target style · Astra/high · sample 1

[E29 · Expand selected diagrams in place](../E29.md) · [Experiment overview](../README.md)

From step 4 canvas · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/b4b0f3a3-0685-49d2-850b-6621693faa85.json) · Cell `970d01e5-6e61-4ec3-8612-5bea946d95f5:1:alternative`

Pinned prompt **Ghostty target-style expansion** (v1).

## Ghostty · from step 4 · sample 1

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
|-- terminal_state / search_matches / search_selected_match: owns
|   |-- terminal_state: RenderState               independent terminal snapshot
|   |-- search payloads: optional arenas          asynchronous highlight replacement
|   `-- updateFrame(shared State) -> [A]          snapshot and cell preparation
|
|-- font_shaper / font_shaper_cache: owns         per surface shaping state
|-- font_grid: *SharedGrid; borrowed              shared glyphs and metrics
|   `-- grid_metrics / size: cached values        cell and surface geometry
|
|-- api / cells / images: owned per-surface draw state
|   |-- api: GraphicsAPI; borrows App.device      metal or opengl wrapper
|   |-- cells / images / bg_image? / overlay?     reusable draw inputs
|   |-- uniforms / custom_shader_uniforms        prepared shader parameters
|   |-- swap_chain: ?SwapChain; owns
|   |   |-- frames[]: FrameState; frame_index / frame_sema
|   |   |   |-- target / uniforms / cells / cells_bg: owns gpu resources
|   |   |   `-- grayscale / color / custom_shader_state?: owns textures
|   |   `-- drawFrame(sync) -> [B]                upload and presentation
|   `-- shaders / latest_frame: owns             pipelines and exported frame slot
|
`-- config / draw_mutex / display_link?: owns
    |-- focused / visible / display_realized     drawing eligibility state
    |-- cells_rebuilt / images_rebuilt / search_matches_dirty / scrollbar_dirty
    |-- health / presentation_health; animation clocks
    |-- surface_mailbox: borrowed address        main thread notifications
    `-- init() / replacement / teardown -> [C]   resource lifecycle and invalidation

Surface owns this renderer; App owns its device; SharedGridSet owns its font grid.
The terminal snapshot is separate from Termio's authoritative terminal.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
```

```
[renderer: GenericRenderer(GraphicsAP]
```

```
Outside Surface: application and host services
|
|-- App: borrowed by Surface; owns application state
|   |-- surfaces: ArrayList(*apprt.Surface)       runtime surface registry
|   |-- focused / focused_surface? / first       application focus and lifetime
|   |-- mailbox: BlockingQueue(Message, 64); owns
|   |   `-- tick() / surfaceMessage() -> [E]      main thread dispatch
|   |-- font_grid_set: SharedGridSet; owns -> [D]
|   |   `-- map[Key]: ReffedGrid                  shared font entries
|   |-- device: ?*renderer.Device; owns          lazy application graphics device
|   `-- config_conditional_state                 app level configuration conditions
|
`-- apprt.runtime / host; outside core Surface -> [F]
    |-- App / Surface: compile-time selected     native lifecycle and services
    |-- callbacks -> core Surface               input and geometry delivery
    |-- performAction()                         titles and other ui updates
    |-- clipboardRequest() / setClipboard()      clipboard request boundary
    `-- rt_surface.close(confirm)               host driven destruction request

The registry owns its list, not window/tab/split layout.
App.deinit also deinitializes remaining runtime surfaces.
Shared fonts and the graphics device outlive borrowing renderers.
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
|-- screens: ScreenSet (src/terminal/ScreenSet.zig)
|   |-- all: EnumMap(Key, *Screen); owns initialized screens
|   |   |-- primary eager; alternate created by getInit() when needed
|   |   `-- Screen [expanded in screen diagram]
|   |       `-- pages: PageList [expanded in page-storage diagram]
|   |-- active_key / active: selector and borrowed alias into all
|   |-- generations: invalidate handles to removed/replaced storage
|   `-- deinit() -> Screen.deinit(), then destroy each allocated Screen
|-- modes / flags / colors / tabstops / scrolling_region
|-- rows / cols / width_px / height_px; title / pwd
|-- cursor: Terminal.Cursor; distinct from Screen.cursor
|   `-- is_default / default_style / default_blink; not page coordinates
|-- glyph_glossary; kitty_dnd: optional owned protocol state
|-- Editing, screen switching, scrolling and resize operations
|   `-- <- StreamHandler callbacks; Termio.resize(); Surface input actions
|-- Snapshot/search access: caller holds renderer.State.mutex
|   `-- -> RenderState snapshot and copied search data, not ownership
`-- compress(.incremental): delegates to screens.get(.primary).pages
    |-- Cold primary scrollback only; not alternate-screen storage
    `-- <- Surface.renderer_thread scheduler; no ownership transfer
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
[A] GenericRenderer.updateFrame
|
|-- updateFrame(state, cursor_blink_visible) -> Allocator.Error!void
|   |-- Reset terminal_state periodically; create temporary arena
|   `-- Defer font_shaper.endFrame() / arena.deinit()
|
|-- state.lockDemand()                           borrow terminal exclusively
|   |-- Return if modes.synchronized_output      freeze frame preparation
|   |-- scrollViewport(.bottom) if output moved and configured
|   |-- animationTick() -> next animation deadline
|   |-- terminal_state.beginUpdate(alloc, state.terminal)
|   |   `-- Set search_viewport_dirty if snapshot changed
|   |-- Copy scrollbar / preedit / mouse / links / inspector features
|   |-- images.kittyUpdate() if changed          copy placement and image data
|   |   `-- Lock draw_mutex; set images_rebuilt
|   `-- state.unlockDemand()                     release emulator access
|
|-- terminal_state.endUpdate()                   finish snapshot outside lock
|   |-- config.links.renderCellMap()             add regex link highlights
|   |-- Clear obsolete row highlights when dirty
|   |   `-- updateHighlightsFlattened()          selected match before other matches
|   `-- rebuildOverlay()                         prepare inspector overlay
|
`-- draw_mutex.lock()                            serialize prepared draw state
    |-- rebuildCells(preedit, cursorStyle(), links)
    |   |-- Resize cell buffers; rebuild dirty rows
    |   |-- rebuildRow() -> font_shaper_cache.get(run)
    |   |   `-- Shape misses; cache glyph positions
    |   |-- SharedGrid.renderGlyph() -> [D] -> atlas coordinates
    |   `-- Emit backgrounds / glyphs / decorations / cursor / preedit
    |-- Update scrollbar cache / bg_color / overlay images / shader uniforms
    |-- draw_mutex.unlock()
    `-- syncDisplayLink() -> renderer.Thread draw wake -> [B]

Shared State protects emulator reads and the small viewport/animation mutations above.
Shaping and most cell preparation use the owned snapshot after unlocking the emulator.
Snapshot dirty state clears on return after successful preparation.
Source: src/renderer/generic.zig
src/renderer/State.zig
```

```
[[A] GenericRenderer.updateFrame]
```

```
[B] GenericRenderer.drawFrame
|
|-- drawFrame(sync) -> !void                      worker or host synchronous draw
|   |-- Lock draw_mutex -> drawFrameLocked(sync)
|   |-- api.drawFrameStart(); query api.surfaceSize()
|   |-- Return for zero dimensions or unrealized display
|   `-- Rebuild missing swap_chain; skip unchanged asynchronous frames
|
|-- swap_chain.nextFrame()                       reserve available frame slot
|   |-- Wait frame_sema; rotate frame_index
|   |-- Reinitialize shaders / custom shader state when required
|   |-- Update screen uniforms; resize target when size/config changed
|   |-- Upload image changes / background image
|   |-- Sync uniforms / background cells / foreground rows
|   `-- Sync modified font atlases under SharedGrid.lock shared
|
|-- api.beginFrame(renderer, target) -> frame_ctx
|   |-- renderPass() -> background image or background color
|   |-- images.draw(.kitty_below_bg) -> cell backgrounds
|   |-- images.draw(.kitty_below_text) -> text glyphs
|   |-- images.draw(.kitty_above_text) -> overlay
|   |-- Run custom shader passes through alternating textures
|   `-- frame_ctx.complete(sync)                 submit and optionally wait
|
`-- Complete draw and presentation handoffs
    |-- api.drawFrameEnd(); push dirty scrollbar -> Surface mailbox
    |-- Unlock draw_mutex; resync display link on skipped redraw
    |-- frameCompleted(health) -> void           graphics completion callback
    |   |-- Notify Surface if renderer health changed
    |   `-- swap_chain.releaseFrame()            return semaphore permit
    `-- pushFrame(frame) -> void; takeFrame() -> ?ExportedFrame
        |-- Replace and release older exported frame under slot mutex
        `-- Transfer latest frame to host when exporting is supported

GPU completion returns frame slots; teardown waits for all in-flight draws.
The host owns a frame returned by takeFrame; the renderer owns queued frames.
Source: src/renderer/generic.zig
```

```
[[B] GenericRenderer.drawFrame]
```

```
[C] GenericRenderer lifecycle and updates
|
|-- init(alloc, options) -> !Self
|   |-- GraphicsAPI.init(options.device); initialize shaper and cache
|   |-- Borrow font_grid; copy metrics under grid shared lock
|   `-- Install config; initialize uniforms; prepare background image
|
|-- renderer.Thread.drainMailbox()               install replacement state
|   |-- font_grid -> setFontGrid(grid) -> void
|   |   |-- Lock draw_mutex; replace borrowed grid and metrics
|   |   |-- Reset atlas sync counters / shaper cache / cell size / uniforms
|   |   `-- markDirty(); unlock; SharedGridSet.deref(old_key)
|   |-- search_viewport_matches | search_selected_match
|   |   `-- Free old arena; take new payload; set search_matches_dirty
|   |-- changeConfig(config) -> !void
|   |   |-- Lock draw_mutex; replace shaper/cache; update uniforms
|   |   |-- Free old config; take new config; prepare changed background
|   |   `-- markDirty(); invalidate shader/target config as needed; unlock
|   `-- setScreenSize(size) -> void
|       `-- Lock; install size; update uniforms and api viewport; unlock
|
|-- setFocus(focus) -> !void / setVisible(visible) -> void
|   |-- Update flags; syncDisplayLink()            request main thread pacing changes
|   `-- releaseGpuResources() when hidden         under draw mutex
|       `-- Wait in-flight frames; free swap_chain; retain images
|-- displayUnrealized() -> void / displayRealized() -> !void
|   |-- Clear display_realized under draw mutex; worker releases gpu state
|   `-- Set display_realized; invalidate shaders/targets for next draw
|
`-- threadExit() -> void                         renderer worker teardown
    |-- Lock draw_mutex; mark unrealized; releaseGpuResources()
    |   `-- Free swap_chain and shaders; then images and background image
    |-- Unlock; api.threadExit() if supported
    `-- deinit() -> void                         after Surface joins workers
        |-- Free snapshot / search arenas / overlay / latest exported frame
        |-- Close display link before renderer.Thread frees draw_now
        `-- Free cells / shaper / cache / config; api.deinit()

The renderer never releases the final Surface font-grid reference itself.
GPU teardown precedes context exit; CPU teardown happens after worker shutdown.
Source: src/renderer/generic.zig
src/renderer/Thread.zig
src/Surface.zig
```

```
[[C] GenericRenderer lifecycle and up]
```

```
[D] SharedGridSet and SharedGrid
|
|-- SharedGridSet; owned by App
|   |-- map[Key]: {grid: *SharedGrid, ref: usize}; owns keys and grids
|   |-- font_lib / font_discover?: owns           library and lazy discovery
|   `-- lock: Mutex                              map mutation protection
|-- SharedGrid; owned by set, shared by surfaces
|   |-- resolver: CodepointResolver; owns         font collection and fallback
|   |-- metrics / lock: RwLock                    stable metrics and cache protection
|   |-- codepoints[codepoint,style,presentation]: ?Collection.Index
|   `-- glyphs[index,glyph,opts] / atlas_grayscale / atlas_color: owns
|
|-- ref(config, size) -> !{Key, *SharedGrid}
|   |-- Build key; lock set; look up entry
|   |-- Increment existing ref; discard duplicate key
|   `-- Create missing grid with ref=1; build resolver and initial atlases
|-- deref(key) -> void
|   |-- Lock set; decrement reference if still shared
|   `-- Free key / grid / resolver / caches / atlases when final ref ends
|
`-- getIndex() -> !?Collection.Index / renderGlyph() -> !Render
    |-- Read cache under shared lock; return hit
    |-- Lock exclusively on miss; recheck cache
    |-- getIndex(): resolve fallback; cache misses too; load resolved face
    |-- renderGlyph(): select grayscale or color atlas; render glyph
    |   `-- Grow full atlas and retry; cache glyph coordinates
    `-- Return to renderer shaping and texture upload

Surface acquires references; renderer replacement releases the old reference after installation.
ref is documented non-thread-safe; cache methods synchronize their own mutable state.
Source: src/font/SharedGridSet.zig
src/font/SharedGrid.zig
```

```
[[D] SharedGridSet and SharedGrid]
```

```
[E] App dispatch and shared-resource lifetime
|
|-- Mailbox.push(msg, timeout) -> Queue.Size
|   |-- Enqueue in App.mailbox; rt_app.wakeup()
|   `-- surface.Mailbox.push() wraps {surface, message}
|-- App.tick(rt_app) -> !void
|   |-- drainMailbox(): pop messages in order
|   |-- surfaceMessage(): hasSurface(surface) -> Surface.handleMessage()
|   |   `-- Drop delivery when surface is no longer registered
|   |-- closeSurface(): validate registration -> Surface.close()
|   `-- Dispatch app actions; stop drain immediately after quit request
|
|-- addSurface(rt_surface) -> Allocator.Error!void
|   |-- Append runtime pointer; request quit timer stop
|   `-- deleteSurface(rt_surface) -> void
|       |-- Clear matching focused_surface; swap-remove registry entries
|       `-- Start quit timer if empty; do not destroy the surface
|-- updateConfig(rt_app, config) -> !void
|   |-- Surface.handleMessage(.change_config) for every registered surface
|   `-- Apply app conditional state; performAction(.config_change)
|
`-- App.init() -> CreateError!void                initialize shared services
    |-- Initialize font_grid_set; empty registry/mailbox; set device=null
    |-- Surface.init(): reuse App.device or renderer.Device.init()
    |   `-- Store newly created device in App; lend to surface renderer
    `-- App.deinit() -> void                     application shutdown
        |-- Deinitialize remaining runtime surfaces; free registry storage
        |-- Assert font_grid_set.count()==0; deinit set
        `-- Deinitialize device after all surface renderers are gone

Main-thread dispatch checks registry membership, not whether a surface has keyboard focus.
Runtime surfaces control their own destruction; deleting a registry entry does not free one.
Source: src/App.zig
src/apprt/surface.zig
src/Surface.zig
```

```
[[E] App dispatch and shared-resource]
```

```
[F] apprt runtime boundary
|
|-- runtime: compile-time selected implementation
|   |-- App / Surface                            platform service endpoints
|   `-- Host UI                                  owns window tab split lifecycle
|
|-- performAction(target, action, value) -> !bool
|   |-- Receive core title / notification / scrollbar / ui request
|   `-- Dispatch platform action; embedded runtime calls host action callback
|-- Surface callbacks -> core Surface            input and geometry ingress
|   |-- keyCallback() / mouse callbacks / text callbacks
|   `-- sizeCallback() / contentScaleCallback() -> resize and worker messages
|
|-- clipboardRequest(clipboard, state) -> !ClipboardReadResult
|   |-- Request platform clipboard data or report unavailable/unsupported
|   |-- Complete or deny asynchronous request -> core Surface
|   `-- completeClipboardRequest() -> mode-aware paste or protocol reply
|-- setClipboard(...) -> !void / performAction(.open_url, ...) -> !bool
|   `-- Dispatch clipboard writes or external url opening to host
|
`-- rt_surface.close(confirm) -> void
    |-- Request host close/confirmation; do not directly destroy core here
    |-- Host completes accepted close -> runtime Surface.deinit()
    `-- core Surface.deinit() -> join workers and free session state

The concrete host controls UI policy and asynchronous completion; interfaces vary by runtime.
The embedded close callback may be absent, in which case close only logs and returns.
Source: src/apprt.zig
src/apprt/embedded.zig
src/Surface.zig
```

```
[[F] apprt runtime boundary]
```
