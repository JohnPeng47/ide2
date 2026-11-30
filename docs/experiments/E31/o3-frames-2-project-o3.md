# Ghostty · step 4 canvas · Terminal state to GPU frames · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 4 · Project all six candidates · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/0994b406-9052-4eae-83c4-558e8cc6369a.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## Terminal state to GPU frames · sample 2

```
Terminal State to GPU Frames
|
|-- Surface                                      owns rendering components
|   |-- renderer_state: renderer.State -> [A]     shared terminal access bridge
|   |-- renderer_thread: renderer.Thread
|   |   |-- renderer / state: borrowed pointers
|   |   `-- mailbox / loop / signals -> [B]       output driven scheduling
|   `-- draw() -> renderer.drawFrame(true)       host driven draw request
|
|-- io: Termio                                   outside owner boundary
|   `-- processOutput(bytes)                     borrowed bridge; locked parsing
|
`-- renderer: GenericRenderer(GraphicsAPI)       owns per surface rendering
    |-- terminal_state / font_shaper -> [C]      owned cpu snapshot machinery
    |-- updateFrame(shared_state) -> [D]         snapshot then rebuild cells
    |-- cells / images / swap_chain -> [E]       owned draw resources
    |-- drawFrame(sync) -> [F]                   upload submit and complete
    `-- font_grid / api.device                  borrowed application resources
        |-- -> services: App.font_grid_set      shared caches and atlases
        `-- -> services: App.device             application scoped device

The terminal remains owned by io: terminal, outside this projection.
Snapshot memory, CPU draw buffers and GPU frame slots have distinct lifetimes.
Source: src/Surface.zig
src/termio/Termio.zig
src/renderer/generic.zig
```

```
[Terminal State to GPU Frames]
```

```
[A] renderer.State -- shared access bridge
|
|-- mutex: *std.Io.Mutex                         shared access boundary
|   |-- Surface allocation                      owns mutex storage
|   `-- Termio / renderer                       borrow same mutex
|
|-- terminal / inspector: borrowed pointers
|   |-- terminal -> io: terminal                authoritative emulator outside scope
|   `-- inspector? -> surface: inspector        optional inspection state
|
|-- preedit? / mouse                             shared rendering inputs
|   |-- preedit: Preedit                        owns codepoint slice
|   |   `-- clone(arena)                        frame local independent copy
|   `-- mouse: Mouse                            viewport point and modifiers
|
`-- demand / handoff_gen: atomic u32             scheduling hints only
    |-- lockDemand()                            announce waiter then lock
    |   `-- demand.fetchSub()                    withdraw acquired waiter
    |-- unlockDemand()                          unlock then advance generation
    |   `-- futexWake()                          notify yielding parser
    `-- yieldToDemand()                         wait without holding mutex
        `-- timeout: 1 ms                       bounded fairness handoff

The mutex orders protected terminal access; the atomics do not replace it.
The State value is Surface-owned; its terminal and inspector are borrowed.
Source: src/renderer/State.zig
src/Surface.zig
```

```
[[A] renderer.State -- shared access ]
```

```
[B] Output to renderer-worker dispatch
|
|-- renderer.Thread                             owns scheduling infrastructure
|   |-- loop / wakeup / draw_now: xev           event loop and async signals
|   |-- mailbox: *Mailbox                       owns allocated bounded queue
|   |-- cursor_h / render_h: Timer              blink and animation scheduling
|   `-- renderer / state: borrowed pointers     surface owned targets
|
|-- Termio.processOutput(bytes)
|   |-- Lock renderer_state.mutex               terminal lock begins
|   |-- queueRender() -> wakeup.notify()         signal before parsing
|   |-- Push reset_cursor_blink                  at most every half second
|   |-- terminal_stream.nextSlice(bytes)         mutate terminal under lock
|   |   `-- Record and parse bytewise            when inspector is active
|   |-- Notify protocol replies                 -> io: mailbox
|   `-- Unlock renderer_state.mutex              terminal lock ends
|
|-- Thread.wakeupCallback()
|   |-- drainMailbox()                          apply pending renderer messages
|   `-- renderCallback()
|       |-- Release GPU resources and return    when display is unrealized
|       |-- Return if invisible                 defer snapshot and rebuild
|       |-- updateFrame(state, blink) -> [D]     acquire snapshot and build
|       |-- Thread.drawFrame(false) -> [F]       request asynchronous draw
|       |   `-- Skip if renderer.hasVsync()      display link drives drawing
|       `-- armAnimationTimer()                 schedule next required work
|
`-- Dispatch alternate triggers
    |-- cursorTimerCallback()                   toggle blink then notify wakeup
    |-- animationTimerCallback()                choose update or draw only
    |   `-- Return if invisible                 pause animation work
    |-- drawNowCallback() -> drawFrame(true)     bypass worker vsync gate
    |   `-- renderer.drawFrame(false)            still asynchronous backend request
    `-- Surface.draw() -> drawFrame(true)        bypass worker; request sync

A wakeup is not a completed snapshot: parsing still holds the terminal mutex.
Worker visibility gates differ from the direct Surface.draw entry.
Source: src/termio/Termio.zig
src/termio/stream_handler.zig
src/renderer/Thread.zig
src/Surface.zig
```

```
[[B] Output to renderer-worker dispat]
```

```
[C] Renderer CPU state -- snapshot and shaping ownership
|
|-- terminal_state: terminal.RenderState         renderer owns retained snapshot
|   |-- rows / cols / colors / cursor           copied viewport state
|   |-- dirty: false | partial | full           pending rebuild scope
|   |-- row_data: MultiArrayList(Row)            owns captured row storage
|   |   |-- raw / selection / dirty             copied row and selection
|   |   |-- cells: MultiArrayList(Cell)          owns reusable cell arrays
|   |   |   |-- raw: page.Cell                  copied packed cell value
|   |   |   `-- grapheme / style                 detached managed cell data
|   |   |-- arena: ArenaAllocator.State         owns per row payload storage
|   |   |-- highlights / placeholders           row arena backed lists
|   |   `-- pin / serial                        copied storage identity only
|   |-- pending_styles: ArrayList(StyleRun)      owns deferred style values
|   |   `-- row.applied_styles                   owns retained style run cache
|   `-- kitty: Kitty.Data                       captured placement metadata
|
|-- font_shaper: font.Shaper                     renderer owns shaping engine
|   |-- shape(run) -> []const shape.Cell         shaper owned temporary result
|   |   `-- next shape()                        invalidates previous result
|   `-- endFrame()                              releases frame deferred objects
|
|-- font_shaper_cache: font.ShaperCache          owns reusable shaping results
|   `-- get(run) / put(run, cells)              avoids repeated shaping work
|
`-- updateFrame arena: ArenaAllocator           owns one update's temporaries
    |-- preedit clone / link cell set           survives terminal unlock
    `-- overlay features                        discarded after update returns

Snapshot payloads are independent of terminal page backing.
Copied pins and raw cell offsets do not authorize unlocked page dereferences.
Cell styles are incomplete until endUpdate finishes; snapshot capacity is reused.
Source: src/terminal/render.zig
src/renderer/generic.zig
```

```
[[C] Renderer CPU state -- snapshot a]
```

```
[D] updateFrame -- locked capture to shaped draw buffers
|
|-- Begin updateFrame(state, cursor_blink_visible)
|   |-- Allocate temporary arena                per update scratch ownership
|   `-- Defer arena.deinit() / shaper.endFrame() release on every exit
|
|-- state.lockDemand()                          terminal lock begins
|   |-- Return if synchronized_output           preserve previous frame data
|   |-- Apply scroll-to-bottom if configured    before viewport capture
|   |-- Advance Kitty animations                under terminal protection
|   |-- terminal_state.beginUpdate() -> [C]     copy changed viewport data
|   |   |-- Consume terminal dirty flags        retain unchanged snapshot rows
|   |   `-- Capture style runs                  defer per cell style expansion
|   |-- Copy preedit / scrollbar / mouse        extract frame inputs
|   |-- Gather OSC8 cells / overlay features    temporary arena allocations
|   |-- images.kittyRequiresUpdate()            check placement and image versions
|   |   `-- Lock draw_mutex                     nested inside terminal lock
|   |       |-- images.kittyUpdate()            copy pixels and placements
|   |       `-- Unlock draw_mutex               finish image preparation
|   `-- state.unlockDemand()                    terminal lock ends
|
|-- terminal_state.endUpdate()                  no terminal lock held
|   |-- Expand pending styles into cells        snapshot owned memory only
|   `-- Reuse identical applied style runs      avoid redundant style fills
|
|-- Update links / highlights / overlay         no draw mutex yet
|   |-- renderCellMap(snapshot, state.mouse)     regex matching rereads shared mouse
|   `-- Apply supplied search highlights        -> surface: search
|
|-- Lock draw_mutex                             draw state lock begins
|   |-- rebuildCells() -> [E]                   rebuild owned cpu draw buffers
|   |   |-- Resize/reset on full dirty          rebuild every row when needed
|   |   |-- Skip clean rows; clear dirty rows   preserve unchanged row geometry
|   |   `-- rebuildRow(copied cells)
|   |       |-- font_shaper.runIterator()       split font and style runs
|   |       |-- cache.get(run) or shape(run)    reuse or produce glyph positions
|   |       |   `-- cache.put(run, cells)       retain independent cached result
|   |       |-- font_grid.renderGlyph()         shared grid internally locks
|   |       |   `-- Resolve atlas coordinates   cache hit or rasterize glyph
|   |       `-- Append glyphs / decorations     backgrounds and foreground rows
|   |-- Rebuild cursor / preedit                use copied cursor and input
|   |-- Set cells_rebuilt / uniforms            publish drawable cpu state
|   |-- Update scrollbar / overlay images       persist beyond temporary arena
|   `-- Unlock draw_mutex                       draw state lock ends
|
`-- syncDisplayLink(null, null)                 signal frame readiness
    `-- Clear snapshot dirty on exit            mark update consumed

Shaping is outside the terminal lock, not outside all locks.
Image preparation takes terminal then draw locks; drawing never takes terminal.
Resize allocation failure retains prior cell buffers; row failures clear that row.
Source: src/renderer/generic.zig
src/terminal/render.zig
src/font/SharedGrid.zig
src/renderer/image.zig
```

```
[[D] updateFrame -- locked capture to]
```

```
[E] GenericRenderer -- draw buffer ownership
|
|-- draw_mutex: std.Io.Mutex                     renderer owns draw serialization
|   |-- updateFrame cell rebuilds               protected cpu writes
|   `-- drawFrame / host draws                  protected reads and uploads
|
|-- cells: cell.Contents                         owns persistent cpu geometry
|   |-- bg_cells: []CellBg                      flat grid background array
|   `-- fg_rows: []ArrayList(CellText)           glyph and decoration lists
|       `-- extra cursor lists                  before and after text rows
|
|-- images / bg_image?                          owns renderable image resources
|   |-- pending pixels | ready textures         upload state and gpu lifetime
|   `-- kitty_placements / overlay_placements   owns ordered draw placement lists
|
|-- shaders / uniforms / api                    owns per surface rendering state
|   |-- shaders: Shaders                        compiled graphics pipelines
|   |-- api: Metal | OpenGL                     backend instance and context
|   `-- api.device: borrowed *Device            -> services: App.device
|
|-- swap_chain?: SwapChain                      owns reusable gpu frame slots
|   |-- frames: [3]FrameState                   three slots in both backends
|   |   |-- uniforms / cells / cells_bg         owns typed gpu buffers
|   |   |-- grayscale / color                   owns atlas texture copies
|   |   |-- target / bg_image_buffer            owns render target and buffer
|   |   `-- custom_shader_state?                owns ping pong textures and uniforms
|   `-- frame_index / frame_sema                controls slot reuse
|
`-- font_grid: borrowed *SharedGrid             shared cpu glyph resources
    |-- lock: RwLock                            shared grid internal protection
    |-- glyph cache / grayscale / color        -> services: SharedGrid entries
    `-- frame.*_modified                        tracks each gpu atlas copy

CPU cell buffers are not GPU frame-slot buffers; drawing uploads between them.
A frame slot cannot be reused before backend completion releases its permit.
Image textures and shader pipelines are renderer-wide, not duplicated per slot.
Source: src/renderer/generic.zig
src/renderer/cell.zig
src/renderer/image.zig
src/renderer/Metal.zig
src/renderer/OpenGL.zig
```

```
[[E] GenericRenderer -- draw buffer o]
```

```
[F] drawFrame -- upload, submit and complete
|
|-- Enter renderer.drawFrame(sync)
|   |-- Lock draw_mutex                         no terminal lock acquisition
|   `-- drawFrameLocked(sync)                   serialize host and worker draws
|
|-- api.drawFrameStart()                        establish backend drawing context
|   |-- Read surfaceSize()                      current host pixel dimensions
|   |-- Return if zero size or unrealized       no usable rendering target
|   |-- Recreate swap_chain if absent           resources may have been released
|   `-- Skip unchanged frame unless sync        consider size cells images animations
|
|-- swap_chain.nextFrame() -> [E]               wait for reusable gpu slot
|   |-- Acquire frame_sema permit               reserve slot until completion
|   |-- Refresh shaders / resize target         when configuration or size changed
|   |-- images.upload()                         pending pixels become textures
|   |-- frame.uniforms.sync()                   copy cpu uniforms into gpu buffer
|   |-- frame.cells_bg.sync(bg_cells)           upload background geometry
|   |-- frame.cells.syncFromArrayLists()        flatten and upload foreground lists
|   `-- Sync changed atlas textures             compare per slot modification counters
|       |-- Lock font_grid.lock shared          draw mutex remains held
|       |-- syncAtlasTexture()                  upload grayscale or color atlas
|       `-- Unlock font_grid.lock               end shared atlas access
|
|-- api.beginFrame(renderer, target)            backend frame context
|   |-- Draw background color or image         establish base layer
|   |-- Draw below-background Kitty images     then cell backgrounds
|   |-- Draw below-text Kitty images           then glyphs using atlas textures
|   |-- Draw above-text images / overlay       finish terminal layers
|   `-- Run optional post_pipelines             ping pong then final target
|
|-- frame_ctx.complete(sync)                    submit through selected backend
|   |-- Metal: commit command buffer           completion handler for async draws
|   |   `-- Wait when sync=true                 invoke completion directly
|   |-- OpenGL: present / gl.finish()           sync parameter is ignored
|   |   `-- pushFrame() / request redraw        -> services: apprt.runtime / host
|   `-- renderer.frameCompleted()               release frame_sema permit
|
`-- api.drawFrameEnd(); unlock draw_mutex       leave backend and draw boundary
    `-- syncDisplayLink() if requested          only after mutex release

Surface.draw requests sync but does not acquire a fresh terminal snapshot.
OpenGL completes GPU work before export; host presentation happens separately.
Backend completion may occur after drawFrame returns on asynchronous Metal draws.
Source: src/renderer/generic.zig
src/renderer/metal/Frame.zig
src/renderer/opengl/Frame.zig
src/Surface.zig
```

```
[[F] drawFrame -- upload, submit and ]
```
