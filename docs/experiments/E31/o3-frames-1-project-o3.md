# Ghostty · step 4 canvas · Terminal state to GPU frames · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 4 · Project all six candidates · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/305d0789-f421-4963-aa62-96473d4c67f2.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## Terminal state to GPU frames · sample 1

```
Terminal State to GPU Frames
|
|-- Surface: selected rendering members                 owns per-session pipeline
|   |-- renderer_state / renderer_thread -> [A]          shared access and scheduling
|   |-- renderer: GenericRenderer(GraphicsAPI)           owns frame preparation
|   |   |-- terminal_state / font_shaper / cells -> [B]   owns reusable cpu data
|   |   |-- api / shaders / swap_chain / images -> [C]    owns per-surface gpu resources
|   |   |-- updateFrame(state) -> [E]                    captures under terminal lock
|   |   |   `-- rebuildCells() -> [F]                    shapes after terminal unlock
|   |   `-- drawFrame(sync) -> [G]                       uploads and submits buffers
|   `-- draw() -> renderer.drawFrame(true)               host-driven draw only
|
|-- Termio.processOutput(bytes) -> [D]                   output-triggered frame entry
|   `-- renderer_state: borrowed *State                  same terminal mutex
|
`-- dependencies: borrowed                              ownership stays outside scope
    |-- terminal -> io: terminal                        authoritative emulator
    |-- font_grid -> services: App.font_grid_set         shared glyphs and atlases
    `-- api.device -> services: App.device               app-scoped graphics device

The CPU snapshot, CPU draw lists and GPU frame slots have distinct owners.
Only selected Surface rendering members and the output-to-frame path are expanded.
Source: src/Surface.zig
src/renderer/generic.zig
src/termio/Termio.zig
```

```
[Terminal State to GPU Frames]
```

```
[A] Surface rendering bridge and worker
|
|-- renderer_state: renderer.State                  owned by surface
|   |-- mutex: *std.Io.Mutex                        surface-allocated shared lock
|   |-- terminal: *Terminal                        borrowed authoritative state
|   |   `-- -> io: terminal                        outside snapshot ownership
|   |-- inspector: ?*Inspector                     borrowed inspection endpoint
|   |   `-- -> surface: inspector                  outside this projection
|   |-- preedit: ?Preedit / mouse: Mouse            shared rendering inputs
|   |   `-- preedit.codepoints: []const Codepoint   surface-managed heap data
|   `-- demand / handoff_gen: atomic u32            waiter scheduling hints
|       `-- handoff_timeout_ns: 1ms                 bounded parser handoff
|
|-- renderer_thread: renderer.Thread               owned by surface
|   |-- loop: xev.Loop                             worker-local event execution
|   |-- mailbox: *Mailbox                          owns allocated queue
|   |   `-- Mailbox: BlockingQueue(Message, 64)     pending renderer changes
|   |-- wakeup / draw_now: xev.Async                update versus draw signals
|   |-- render_h / cursor_h: xev.Timer              animation and blink clocks
|   |-- flags.visible / focused / cursor_blink_visible
|   `-- renderer / state: borrowed pointers         surface members outlive worker
|
`-- lockDemand() / unlockDemand() -> void           terminal access arbitration
    |-- lockDemand(): demand++ -> mutex.lock() -> demand--
    |-- unlockDemand(): mutex.unlock() -> handoff_gen++ -> futexWake()
    `-- yieldToDemand(): wait only without mutex    fairness rather than data ordering
        `-- <- exec: read_thread parse stage       outside producer scheduling

The shared mutex protects referenced terminal data, not the State container itself.
Demand counters are scheduling hints; the mutex establishes data synchronization.
Source: src/Surface.zig
src/renderer/State.zig
src/renderer/Thread.zig
src/termio/Exec.zig
```

```
[[A] Surface rendering bridge and wor]
```

```
[B] GenericRenderer CPU frame data
|
|-- terminal_state: terminal.RenderState                 owns reusable snapshot
|   |-- rows / cols / colors / cursor / screen            captured viewport metadata
|   |-- row_data: MultiArrayList(Row)                     owns captured rows
|   |   |-- Row.cells: MultiArrayList(Cell)               owns cell arrays
|   |   |   |-- raw: page.Cell                           copied packed cell
|   |   |   `-- grapheme / style                         copied managed content
|   |   |-- Row.arena: ArenaAllocator.State              owns grapheme allocations
|   |   |-- selection / highlights / dirty               row rebuild inputs
|   |   `-- pin / serial                                 identity, not owned page storage
|   |-- pending_styles / Row.applied_styles              owns style-run values
|   |   `-- StyleRun: y / start / end / style             deferred denormalization
|   |-- dirty: false | partial | full                    snapshot invalidation scope
|   `-- kitty: Kitty.Data                               owns placement results
|
|-- font_shaper / font_shaper_cache                      owns shaping state
|   |-- font_shaper: font.Shaper                         owns shaping workspace
|   |   `-- shape(run): []const font.shape.Cell           borrowed until next shape
|   `-- font_shaper_cache: font.ShaperCache               owns duplicated shaped runs
|       `-- map[run.hash]: []font.shape.Cell              reusable glyph positions
|
|-- cells: cell.Contents                                 owns cpu draw lists
|   |-- bg_cells: []CellBg                               flat grid backgrounds
|   `-- fg_rows: []ArrayList(CellText)                    glyph and decoration instances
|       `-- cursor lists / text rows                     retained per-row capacity
|-- uniforms / cells_rebuilt / images_rebuilt            draw inputs and invalidation
|
`-- font_grid: *font.SharedGrid                          borrowed across surfaces
    |-- -> services: App.font_grid_set                   owns referenced grid entries
    `-- grid.lock: RwLock                                shared cache synchronization

Copied raw cells do not authorize access to page-local managed storage.
Row pins may be compared, but must not be dereferenced after terminal unlock.
The render worker owns snapshot mutation; drawFrame consumes staged cells instead.
Source: src/renderer/generic.zig
src/terminal/render.zig
src/renderer/cell.zig
src/font/shaper/Cache.zig
src/font/SharedGrid.zig
```

```
[[B] GenericRenderer CPU frame data]
```

```
[C] GenericRenderer draw resources
|
|-- draw_mutex / api                               per-surface drawing machinery
|   |-- draw_mutex: std.Io.Mutex                    serializes cpu draw-state access
|   |   `-- guards cells / uniforms / images        shared with main-thread drawing
|   `-- api: Metal | OpenGL                         owned per-surface implementation
|       `-- device: *const Device                   borrowed app device
|           `-- -> services: App.device             outside resource ownership
|
|-- swap_chain: ?SwapChain                          owns frame slots
|   |-- frames: [GraphicsAPI.swap_chain_count]FrameState
|   |   |-- uniforms / cells / cells_bg             owns gpu buffers
|   |   |-- grayscale / color: Texture              owns atlas texture copies
|   |   |-- target: Target                          owns render destination
|   |   `-- bg_image_buffer / custom_shader_state?  owns optional pass resources
|   `-- frame_index / frame_sema                    available-slot accounting
|
|-- shaders: Shaders                               owns shader pipelines
|-- images: image.State                            owns image map and placements
|   `-- Image: pending | ready | replace | unload_* owned bytes or gpu texture
|-- bg_image: ?Image                                owns background resource
|
`-- latest_frame: LatestFrame                       owns queued export when supported
    |-- mutex / latest: ?ExportedFrame              single-slot latest-wins queue
    `-- takeFrame() -> ?ExportedFrame               transfers ownership to caller
        `-- -> services: apprt.runtime / host       outside composition boundary

GPU slots cannot be reused until completion releases their semaphore permit.
Image textures live in renderer image state, not in each FrameState.
The app device and shared font atlases are not freed by this renderer.
Source: src/renderer/generic.zig
src/renderer/image.zig
src/renderer/Metal.zig
src/renderer/OpenGL.zig
```

```
[[C] GenericRenderer draw resources]
```

```
[D] Output-triggered renderer wakeup
|
|-- Termio.processOutput(bytes) -> void             parsing entry
|   |-- mutex.lockUncancelable()                    acquire shared terminal lock
|   |-- processOutputLocked(bytes)
|   |   |-- StreamHandler.queueRender() -> wakeup.notify()
|   |   |-- Push reset_cursor_blink                 throttled to avoid flooding
|   |   |-- terminal_stream.nextSlice(bytes)        mutate authoritative terminal
|   |   |   `-- recordPtyRead() + next(byte)         inspector-only slow path
|   |   `-- mailbox.notify()                       flush protocol replies if queued
|   |       `-- -> io: mailbox                      outside outgoing io path
|   `-- mutex.unlock()                             release after parsing
|
|-- Thread.wakeupCallback() -> rearm                renderer event loop
|   |-- drainMailbox()                             apply pending renderer messages
|   `-- renderCallback()
|       |-- Check display_realized / visible       skip unavailable or hidden frame
|       |-- renderer.updateFrame(state, blink) -> [E]
|       |-- Thread.drawFrame(false)                draw unless vsync is running
|       |   `-- renderer.drawFrame(false) -> [G]
|       `-- armAnimationTimer()                    schedule next needed wake
|
`-- cursorTimerCallback() / animationTimerCallback() / drawNowCallback()
    |-- Toggle cursor_blink_visible -> wakeup.notify()
    |-- Dispatch animation .update -> renderCallback()
    |-- Dispatch animation .draw -> Thread.drawFrame(false)
    `-- Dispatch draw_now -> Thread.drawFrame(true)
        `-- renderer.drawFrame(false)              bypass vsync gating, not sync mode

The wake is sent before parsing while the terminal mutex is held.
The renderer must acquire that same mutex before reading the resulting terminal state.
Visibility gates updates and worker draws; display-link wakes can draw without updating.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/renderer/Thread.zig
```

```
[[D] Output-triggered renderer wakeup]
```

```
[E] updateFrame: capture then release the terminal
|
|-- updateFrame(state, cursor_blink_visible) -> Allocator.Error!void
|   |-- Create arena: ArenaAllocator                    owns per-update scratch
|   `-- Defer arena.deinit() / font_shaper.endFrame()    release transient work
|
|-- state.lockDemand()                                  acquire shared terminal mutex
|   |-- Check synchronized_output                       return without new snapshot
|   |-- Apply scroll-to-bottom / image animation tick   terminal-side preparation
|   |-- terminal_state.beginUpdate(alloc, terminal)
|   |   |-- Copy viewport metadata / changed rows       retain clean row allocations
|   |   |-- Copy graphemes / record StyleRun values      detach needed page content
|   |   `-- Consume terminal dirty flags                snapshot records invalidation
|   |-- Capture scrollbar / mouse / cloned preedit      arena owns preedit copy
|   |-- images.kittyRequiresUpdate()                    check image generations
|   |   `-- draw_mutex.lock() -> images.kittyUpdate()
|   |       |-- Copy image bytes / rebuild placements   renderer owns retained copies
|   |       `-- draw_mutex.unlock()                     terminal lock still held
|   |-- terminal_state.linkCells()                      resolve osc8 with live pages
|   |-- Copy inspector overlay features                 arena owns feature list
|   `-- state.unlockDemand()                            release shared terminal mutex
|
|-- terminal_state.endUpdate()                          no terminal lock held
|   |-- Fill changed per-cell styles                    only snapshot-owned memory
|   |-- renderCellMap() / updateHighlightsFlattened()    regex and highlight processing
|   |   `-- Read state.mouse.point / mods again          current unlocked hover reads
|   `-- rebuildOverlay()                                prepare optional overlay
|
`-- draw_mutex.lock()                                   acquire separate draw-state lock
    |-- rebuildCells(preedit, cursor, links) -> [F]      stage cpu draw data
    |-- Update uniforms / scrollbar / overlay images    retain renderer-owned values
    |-- draw_mutex.unlock()                             release draw-state lock
    `-- syncDisplayLink()                               schedule ready-frame drawing

The snapshot is incomplete until endUpdate; denormalized styles cannot be read earlier.
Kitty image extraction nests draw_mutex inside the terminal lock; shaping does not.
This revision rereads mouse point/modifiers outside the mutex during regex matching.
Source: src/renderer/generic.zig
src/terminal/render.zig
src/renderer/image.zig
```

```
[[E] updateFrame: capture then releas]
```

```
[F] rebuildCells: snapshot to CPU draw lists
|
|-- rebuildCells(preedit, cursor_style, links) -> Allocator.Error!void
|   |-- Require draw_mutex held                         exclude concurrent host drawing
|   `-- Read terminal_state                             completed renderer-owned snapshot
|
|-- Resize cells when grid dimensions differ             allocate retained cpu storage
|   |-- Reset all cells for full dirty / size change      invalidate whole draw list
|   `-- Clear only dirty rows otherwise                  preserve clean row instances
|
|-- rebuildRow(y, raw, cells, selection, highlights, links)
|   |-- font_shaper.runIterator(options)                 group snapshot text into runs
|   |-- font_shaper_cache.get(run)                       reuse owned shaped cells
|   |   `-- font_shaper.shape(run) on miss               borrow temporary shaper output
|   |       `-- font_shaper_cache.put(run, cells)         duplicate for later frames
|   |-- font_grid.renderGlyph(font_index, glyph_index)   resolve atlas location
|   |   |-- grid.lock shared -> cache lookup -> unlock
|   |   `-- grid.lock exclusive on miss -> rasterize -> unlock
|   |       `-- -> services: App.font_grid_set.SharedGrid
|   `-- Append CellText / write CellBg                   glyph positions and colors
|
`-- Rebuild cursor / preedit                             compose remaining cell instances
    |-- Set cells_rebuilt = true                         request subsequent draw
    `-- Return staged cells -> [G]                      upload happens during drawing

No terminal mutex is held here, but draw_mutex and short font-grid locks are used.
rebuildCells changes CPU memory only; it does not submit GPU work.
A row rebuild failure clears that row; initial resize failure leaves old buffers usable.
Source: src/renderer/generic.zig
src/renderer/cell.zig
src/font/SharedGrid.zig
src/font/shaper/Cache.zig
```

```
[[F] rebuildCells: snapshot to CPU dr]
```

```
[G] drawFrame: upload, submit and release a slot
|
|-- drawFrame(sync) -> !void                              serialize drawing entry
|   |-- Accept worker drawFrame(false)                   normal asynchronous request
|   |-- Accept Surface.draw() -> drawFrame(true)          host request, no snapshot update
|   |-- draw_mutex.lock()                                protect staged draw inputs
|   `-- drawFrameLocked(sync)
|
|-- Check surfaceSize() / display_realized               reject zero or unavailable target
|   |-- Recreate swap_chain if released                  own fresh gpu slots
|   `-- Check needs_redraw                               size, cells, images, animation, sync
|
|-- swap_chain.nextFrame() -> *FrameState                wait for reusable slot
|   |-- Resize target / refresh shader state             per-frame rendering resources
|   |-- images.upload() / uploadBackgroundImage()        bytes become owned textures
|   |-- frame.uniforms.sync() / frame.cells_bg.sync()     copy staged cpu inputs
|   |-- frame.cells.syncFromArrayLists(fg_rows)           flatten foreground draw instances
|   `-- Check atlas modified counters                    per-slot upload generations
|       `-- grid.lock shared -> syncAtlasTexture() -> unlock
|
|-- api.beginFrame(renderer, target) -> Frame             backend submission context
|   |-- renderPass() -> pass.step()                      issue ordered drawing steps
|   |   |-- Draw background / below-background images
|   |   |-- Draw cell backgrounds / below-text images
|   |   `-- Draw text / above-text images / overlay
|   |-- Run optional custom shader passes                ping-pong then final target
|   `-- frame_ctx.complete(sync)                         submit and arrange completion
|       |-- Metal: commit; waitUntilCompleted if sync
|       `-- OpenGL: present -> gl.finish() -> pushFrame()
|           `-- -> services: apprt.runtime / host        exported frame composition
|
|-- draw_mutex.unlock()                                  release cpu staging exclusion
|   `-- Resync display link when requested               outside draw-state lock
|
`-- frameCompleted(health) -> swap_chain.releaseFrame()   separate completion callback
    `-- Post frame_sema                                 completion may precede unlock

Drawing never acquires the shared terminal mutex or reads live terminal pages.
Metal async completion can follow return; OpenGL ignores sync and exports after gl.finish.
GPU completion, not draw_mutex release, makes a frame slot reusable.
Source: src/renderer/generic.zig
src/renderer/metal/Frame.zig
src/renderer/opengl/Frame.zig
```

```
[[G] drawFrame: upload, submit and re]
```
