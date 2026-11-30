# Step 4 canvas · Terminal state to GPU frames · projection\_def · v3 · Astra/high · sample 1

[E32 · Revisit five topics with a pinned definition](../E32.md) · [Experiment overview](../README.md)

Project five A's with projection\_def (v3) · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/23fd34e5-9959-427d-bc5d-b2ef163e0894.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v3).

## Terminal state to GPU frames · v3 sample 1

```
Terminal State to GPU Frames
|
|-- Surface.renderer_state: renderer.State (owns) -> [A]
|   |-- mutex / demand / handoff_gen              shared access boundary
|   `-- terminal: borrowed -> io: terminal       authoritative emulator outside
|
|-- Surface.renderer_thread: renderer.Thread (owns)
|   |-- loop / mailbox / wakeup / draw_now / timers
|   `-- Termio.processOutput() -> wakeup -> [B]   output driven scheduling
|
|-- Surface.renderer: GenericRenderer(GraphicsAPI) (owns)
|   |-- terminal_state: RenderState -> [C]       retained cpu snapshot
|   |-- updateFrame(state) -> [D]                snapshot then prepare cells
|   |-- font_shaper / cells / images / swap_chain -> [E]
|   `-- font_grid / api.device: borrowed         shared application dependencies
|
`-- drawFrame(sync) -> [F]                       consume prepared draw state
    |-- Thread.drawFrame(false)                 normal worker draw route
    `-- Surface.draw() -> drawFrame(true)        host driven draw route

The terminal, CPU snapshot, CPU draw buffers and GPU frame slots have distinct owners.
Drawing does not acquire a fresh terminal snapshot.
Source:
src/Surface.zig
src/termio/Termio.zig
src/renderer/Thread.zig
src/renderer/generic.zig
```

```
[Terminal State to GPU Frames]
```

```
[A] renderer.State: shared-access bridge
|
|-- Surface.renderer_state: State (owns)         stable surface member
|   |-- mutex: *std.Io.Mutex                     surface allocated and freed
|   |   `-- terminal / inspector / preedit / mouse values
|   |-- terminal: *Terminal (borrowed)
|   |   `-- -> io: terminal                      emulator ownership stays outside
|   `-- inspector: ?*Inspector (borrowed)
|       `-- -> surface: inspector                optional recording and overlays
|
|-- preedit: ?Preedit                           surface managed text
|   |-- codepoints: []const Codepoint            owned allocation when present
|   `-- Codepoint.codepoint / wide              composition text and width
|-- mouse: Mouse                                rendering relevant input
|   `-- point? / mods                           viewport position and modifiers
|
|-- demand / handoff_gen: atomic u32             scheduling hints only
|   |-- lockDemand() -> void
|   |   `-- Increment demand; lock mutex; decrement demand
|   |-- unlockDemand() -> void
|   |   `-- Unlock mutex; advance generation; wake waiter
|   `-- yieldToDemand() -> void                  requires mutex not held
|       |-- Wait for handoff when demand exists; bound wait to 1 ms
|       `-- <- exec: parse stage between batches
|
`-- Termio / renderer.Thread: borrowed *State    shared access endpoints
    |-- processOutput(): mutex.lockUncancelable()
    `-- updateFrame(): lockDemand() / unlockDemand()

The mutex orders protected values; the atomics only encourage fair handoff.
State itself is not a generally thread-safe container, and its pointers do not transfer ownership.
Source:
src/renderer/State.zig
src/Surface.zig
src/termio/Termio.zig
src/renderer/generic.zig
```

```
[[A] renderer.State: shared-access br]
```

```
[B] Output-triggered frame scheduling
|
|-- Termio.processOutput(bytes) -> void          borrowed output slice
|   |-- Lock renderer_state.mutex
|   |-- processOutputLocked(bytes)
|   |   |-- queueRender() -> renderer_wakeup.notify()
|   |   |   `-- Signal before parsing; mutex still excludes snapshots
|   |   |-- Push reset_cursor_blink at most every 500 ms
|   |   |-- terminal_stream.nextSlice(bytes)
|   |   |   `-- Mutate -> io: terminal through StreamHandler
|   |   |-- recordPtyRead() + next(byte), if inspector active
|   |   |   `-- Replace bulk parse with byte-wise recording and parsing
|   |   `-- mailbox.notify(), if protocol replies were queued
|   `-- Unlock renderer_state.mutex on return
|
|-- Thread.wakeupCallback() -> rearm             renderer worker entry
|   |-- drainMailbox()                          apply queued renderer changes
|   `-- renderCallback()
|       |-- Release GPU resources and return, if display unrealized
|       |-- Return, if flags.visible is false
|       |-- renderer.updateFrame(state, blink) -> [D]
|       |-- Thread.drawFrame(false)
|       |   `-- Skip if invisible or renderer-managed vsync is active
|       `-- armAnimationTimer()                 schedule next needed update
|
|-- Thread.draw_now / timers                    alternate event sources
|   |-- drawNowCallback() -> Thread.drawFrame(true)
|   |   `-- Force scheduling, but call renderer.drawFrame(false)
|   |-- cursorTimerCallback() -> toggle blink -> wakeup.notify()
|   `-- animationTimerCallback()
|       |-- update -> renderCallback()
|       `-- draw -> Thread.drawFrame(false) -> armAnimationTimer()
|
`-- renderer.drawFrame(sync) -> [F]              shared drawing endpoint
    |-- Thread: sync=false                      ordinary worker submission
    `-- Surface.draw(): sync=true               host thread; no updateFrame

Thread owns its loop, mailbox, async handles and timers; it borrows renderer and State.
Waking schedules work, not one guaranteed frame per output batch.
Source:
src/termio/Termio.zig
src/termio/stream_handler.zig
src/renderer/Thread.zig
src/Surface.zig
```

```
[[B] Output-triggered frame schedulin]
```

```
[C] terminal.RenderState: retained CPU snapshot
|
|-- renderer.terminal_state: RenderState (owns)  reused across updates
|   |-- rows / cols / screen                     captured viewport identity
|   |-- colors / cursor                         copied rendering state
|   `-- dirty: false | partial | full           rebuild scope marker
|
|-- row_data: MultiArrayList(Row) (owns)         retained row and cell capacity
|   |-- Row.arena                               owns per-row payload memory
|   |-- Row.cells: MultiArrayList(Cell)          separately allocated cell arrays
|   |   |-- raw: page.Cell                      copied packed cell value
|   |   |-- grapheme: []const u21                copied into row-owned memory
|   |   `-- style: Style                        materialized after endUpdate
|   |-- Row.raw / dirty / selection?            copied metadata and row range
|   |-- Row.highlights / placeholders           row-owned rendering annotations
|   `-- Row.pin / serial                        comparison and validation tokens
|       `-- pin.node: borrowed identity          unsafe to dereference unlocked
|
|-- pending_styles: ArrayList(StyleRun) (owns)   deferred style expansion
|   |-- StyleRun.y / start / end / style         copied ranges and style values
|   `-- Row.applied_styles (owns)                persistent style-run cache
|-- kitty: Kitty.Data (owns)                    positioned image metadata
|   `-- imagePlacementIterator()                placements, not pixel ownership
|
`-- beginUpdate() / endUpdate()                 two-phase snapshot contract
    |-- beginUpdate(alloc, terminal) -> Allocator.Error!void
    |   |-- Read protected terminal; copy changed rows and style runs
    |   `-- Consume terminal dirty flags; retain unaffected snapshot data
    `-- endUpdate() -> void
        `-- Expand styles using snapshot-owned memory; no terminal lock

Raw cells and pins do not make terminal page storage safe to access after unlocking.
Complete deferred styles before ordinary cell consumers run; the renderer frees this snapshot.
Source:
src/terminal/render.zig
src/renderer/generic.zig
```

```
[[C] terminal.RenderState: retained C]
```

```
[D] updateFrame(): capture, complete, shape
|
|-- updateFrame(state, blink) -> Allocator.Error!void
|   |-- Create temporary arena; defer arena.deinit() and font_shaper.endFrame()
|   `-- Reset retained RenderState periodically to release excess capacity
|
|-- state.lockDemand()                          acquire terminal mutex
|   |-- Return if synchronized_output is enabled; unlock on exit
|   |-- Scroll viewport if configured; advance Kitty image animation
|   |-- terminal_state.beginUpdate(alloc, terminal) -> [C]
|   |-- Capture scrollbar; clone preedit into temporary arena
|   |-- images.kittyRequiresUpdate(), if image generations changed
|   |   |-- Lock draw_mutex while terminal mutex remains held
|   |   |-- images.kittyUpdate(): copy needed pixels and rebuild placements
|   |   `-- Set images_rebuilt; unlock draw_mutex
|   |-- Capture OSC8 links / mouse / inspector overlay features
|   `-- state.unlockDemand()                    release terminal mutex
|
|-- terminal_state.endUpdate()                  complete copied styles unlocked
|   |-- renderCellMap() -> regex links           no terminal mutex held
|   |   `-- Read state.mouse.point / mods directly in this checkout
|   |-- Apply selection/search rendering inputs; refresh dirty highlights
|   |   `-- <- renderer: search match/highlight data, outside this projection
|   `-- rebuildOverlay()                        prepare debug image unlocked
|
|-- Lock draw_mutex                             protect prepared draw buffers
|   |-- rebuildCells(preedit, cursor_style, links) -> [E]
|   |   |-- Resize cells if grid dimensions changed
|   |   |-- Reset all cells on full dirty; otherwise clear only dirty rows
|   |   |-- rebuildRow() for each required row
|   |   |   |-- runIterator(): partition copied cells into shaping runs
|   |   |   |-- font_shaper_cache.get(run), else font_shaper.shape(run)
|   |   |   |   `-- Consume borrowed result before next shape call
|   |   |   |-- addGlyph() -> font_grid.renderGlyph()
|   |   |   |   `-- Use SharedGrid's own locks; resolve cached atlas coordinates
|   |   |   `-- Append glyphs / backgrounds / decorations into owned cells
|   |   |-- Rebuild cursor and preedit cells; preserve unchanged rows
|   |   `-- Set cells_rebuilt                   next draw uploads prepared cells
|   |-- Update scrollbar cache / uniforms / overlay image state
|   `-- Unlock draw_mutex
|
`-- Clear snapshot dirty state; syncDisplayLink(); release temporary arena
    `-- Retain snapshot, shaper cache, cells and images for subsequent frames

Shaping is unlocked from the terminal, not from draw_mutex.
Kitty preparation nests draw_mutex inside the terminal mutex; drawFrame never takes the latter.
A synchronized-output return skips updating, not necessarily drawing existing buffers.
Source:
src/renderer/generic.zig
src/terminal/render.zig
src/renderer/image.zig
src/font/SharedGrid.zig
```

```
[[D] updateFrame(): capture, complete]
```

```
[E] GenericRenderer: shaping and draw storage
|
|-- font_shaper: font.Shaper (owns)              per-renderer shaping workspace
|   |-- shape(run) -> []const font.shape.Cell    shaper-owned temporary result
|   |   `-- Valid until next shape call          consumed into persistent cells
|   `-- font_shaper_cache: ShaperCache (owns)     retained shaping results
|
|-- cells: cell.Contents (owns)                  cpu-side drawing records
|   |-- bg_cells: []CellBg                       flat row-major backgrounds
|   |-- fg_rows: []CellTextRow                   reusable per-row glyph lists
|   |   `-- Extra first/last lists               cursor draw ordering
|   `-- uniforms / cells_rebuilt / images_rebuilt
|       `-- draw_mutex: Mutex (owns)             serializes updates and drawing
|
|-- images: ImageState (owns)                    placements and image resources
|   |-- Pending pixel copies / ready GPU textures
|   |-- Kitty placements / overlay              renderer-owned draw descriptions
|   `-- bg_image? / bg_image_buffer              background texture and geometry
|
|-- swap_chain: ?SwapChain (owns)                reusable in-flight gpu slots
|   |-- frames: array of FrameState (owns)
|   |   |-- uniforms / cells / cells_bg          per-slot gpu buffers
|   |   |-- grayscale / color                    per-slot atlas texture copies
|   |   |-- target / bg_image_buffer             render target and geometry
|   |   `-- custom_shader_state?                 uniforms and ping-pong textures
|   |-- frame_index / frame_sema                 slot selection and availability
|   `-- shaders: Shaders belongs to renderer    pipelines shared across its slots
|
`-- api: Metal | OpenGL (owns)                   per-surface graphics implementation
    |-- api.device: *const Device (borrowed)
    |   `-- -> services: App.device              application-owned device lifetime
    |-- font_grid: *SharedGrid (borrowed by renderer)
    |   |-- -> services: App.font_grid_set       shared cache and atlas owner
    |   `-- SharedGrid.lock                      independent font data boundary
    `-- latest_frame: LatestFrame (owns)         exported frame handoff slot
        `-- -> services: host composition       runtime consumes exported frames

CPU cell records are not GPU buffers; each acquired frame slot receives its own copies.
font_grid is a renderer field, not API-owned storage; shared services outlive borrowing renderers.
Swap-chain teardown waits for all in-flight slots before freeing their resources.
Source:
src/renderer/generic.zig
src/renderer/cell.zig
src/renderer/image.zig
src/renderer/Metal.zig
src/renderer/OpenGL.zig
src/font/SharedGrid.zig
```

```
[[E] GenericRenderer: shaping and dra]
```

```
[F] drawFrame(): prepared buffers to presentation
|
|-- drawFrame(sync) -> !void                     worker or host entry
|   |-- Lock draw_mutex; defer unlock
|   `-- drawFrameLocked(sync) -> !bool           no terminal mutex or snapshot
|
|-- api.drawFrameStart() -> surfaceSize()        establish graphics context
|   |-- Return if zero-sized or display unrealized
|   |-- Rebuild absent swap_chain under valid graphics context
|   |-- Check size / cells / images / animation / sync for redraw
|   `-- Return if unchanged; request display-link resync after unlocking
|
|-- swap_chain.nextFrame() -> *FrameState        wait for available gpu slot
|   |-- Reinitialize shaders and resize targets when required
|   |-- images.upload(); uploadBackgroundImage()
|   |-- frame.uniforms.sync(); frame.cells_bg.sync()
|   |-- frame.cells.syncFromArrayLists(cells.fg_rows)
|   |-- Sync changed background geometry
|   `-- Sync modified grayscale/color atlas textures
|       |-- Lock font_grid.lock shared; copy into slot-owned texture
|       `-- Unlock font_grid.lock                draw_mutex remains held
|
|-- api.beginFrame(renderer, target) -> Frame    begin graphics submission
|   |-- renderPass() -> pass.step()              issue ordered drawing commands
|   |   |-- Draw background image/color, then Kitty below backgrounds
|   |   |-- Draw cell backgrounds, then Kitty below text
|   |   `-- Draw text, Kitty above text, then overlay
|   |-- Run custom shader passes, if present    ping-pong through textures
|   `-- frame_ctx.complete(sync)                submit and finish by backend
|       |-- Metal: commit; sync waits, otherwise completion callback
|       `-- OpenGL: ignore sync; gl.finish(); push exported frame
|           `-- -> services: host composition   presentation happens outside renderer
|
`-- frameCompleted(health) -> releaseFrame()     return semaphore permit
    |-- Report health changes -> surface: surfaceMailbox()
    |-- Finish api.drawFrameEnd(); emit cached scrollbar update
    `-- Unlock draw_mutex; resync display link if requested

GPU completion can occur after drawFrame returns; the slot remains reserved until completion.
The completion callback and CPU draw cleanup are distinct, not a guaranteed serial sequence.
Source:
src/renderer/generic.zig
src/renderer/metal/Frame.zig
src/renderer/opengl/Frame.zig
```

```
[[F] drawFrame(): prepared buffers to]
```
