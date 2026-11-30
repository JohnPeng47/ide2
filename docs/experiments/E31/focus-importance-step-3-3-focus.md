# Ghostty · step 3 canvas · Importance first · Astra/high · sample 3

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/5cbf721d-24b7-46be-b812-3f498413ed80.json) · Cell `a1b59284-870e-4f1b-a60f-dff9d2dbdd2c:1:alternative`

Pinned prompt **Ghostty candidate A · Importance first** (v1).

## Saved report

````
# Candidate A's

Verified the pinned checkout and relevant ownership and call paths without modifying files. The candidates cover output synchronization, screen storage, outgoing keyboard input, and shared fonts. Rank 1 connects the central PTY-to-frame path and exposes its otherwise hidden thread and snapshot boundaries. Source checks support the selected containment, with important refinements: demand counters provide scheduling fairness, not synchronization; PageList retains page mappings while compression.Page owns encoded bytes; readonly filtering applies at Surface.queueIo(), not to every backend write.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY output to frame snapshots | `exec`: L18 read_thread + quit pipe + read fd<br>`io`: L6 terminal_stream: terminal.Stream(StreamHandler); L16 terminal: terminal.Terminal [screen storage expanded below]; L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge; L37 Wakeup -> renderer.updateFrame()/drawFrame(); visibility gates work<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L8 updateFrame(shared renderer.State); L11 drawFrame() -> selected Metal or OpenGL graphics implementation |
| 2 | A2 | Screen storage and stable locations | `terminal`: L3 screens: ScreenSet (src/terminal/ScreenSet.zig); L20 compress(.incremental): delegates to screens.get(.primary).pages<br>`screen`: L3 pages: PageList; owns this screen's rows and history; L5 cursor: Cursor; L14 saved_cursor: ?SavedCursor; saved values, not a second page cursor; L16 selection: ?Selection; tracked bounds in this screen's PageList; L23 no_scrollback: disables history despite PageList minimum capacity<br>`page-storage` (whole) |
| 3 | A3 | Keyboard input to PTY writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L27 io_thread: owned termio.Thread; io_thr: worker handle<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 4 | A4 | Shared fonts and grid replacement | `surface`: L12 font_grid_key, font_size, font_metrics, font_size_adjusted<br>`services`: L7 font_grid_set: owned font.SharedGridSet<br>`renderer`: L4 font_shaper: owned font.Shaper; L7 font_grid: borrowed SharedGrid pointer; device: App-scoped dependency; L12 setFontGrid() <- renderer.Thread handles replacement message |

## 1. A1 · PTY output to frame snapshots

**Rationale.** Explains how bounded PTY batches become emulator mutations and then independent rendering snapshots. src/termio/Exec.zig separates POSIX gathering from parsing, retains each batch until consumed, and yields between batches. src/termio/Termio.zig parses under the shared mutex and schedules rendering. src/renderer/State.zig provides bounded demand handoff; src/renderer/generic.zig performs RenderState.beginUpdate() under that lock and endUpdate() afterward. These connected selections expose backpressure, synchronized-output gating, snapshot ownership and drawing without selecting whole worker subsystems. Protocol-specific handlers can remain summaries.

**Left out.** Subprocess launch, outgoing writes, detailed screen storage, font management, search and GPU resource internals. They are dependencies or adjacent paths, not necessary to explain output-to-frame synchronization.

## 2. A2 · Screen storage and stable locations

**Rationale.** Centers on the ownership chain ScreenSet -> Screen -> PageList and the cursor, selection and viewport references into it. src/terminal/ScreenSet.zig confirms lazy alternate-screen allocation and generation tracking. Screen.zig and PageList.zig connect tracked locations to storage changes, resizing and reflow. PageList.zig and compress/Page.zig distinguish resident access, restoration and independently owned decoded copies; Terminal.zig restricts compression to primary-screen cold history. This mostly local candidate can explain both storage structure and its mutation/compression lifecycle, including why retained addresses do not permit reading nonresident bytes.

**Left out.** Parsing, rendering snapshots, the renderer's compression scheduler, graphics protocols and charset handling. Compression invocation remains an outside reference; its storage semantics stay inside this scope.

## 3. A3 · Keyboard input to PTY writes

**Rationale.** Follows one outgoing path across binding decisions, mode-aware encoding, message ownership and asynchronous writes. src/Surface.zig shows bindings before encoding, buffered sequence flush/drop behavior and readonly disposal. src/termio/Termio.zig queues messages; Thread.zig drains them and releases allocated payloads after queueWrite(). Exec.zig copies bytes into pooled write requests that survive until completion, applying linefeed conversion when requested. The selections compose around a single data flow while allowing unrelated IO-worker responsibilities to remain summaries.

**Left out.** Mouse encoding, clipboard and IME entry points, protocol replies, subprocess startup and incoming PTY reads. Terminal modes and shared locking remain named external dependencies rather than expanding the emulator.

## 4. A4 · Shared fonts and grid replacement

**Rationale.** Explains the boundary between application-owned font caches and per-surface shaping state. src/font/SharedGridSet.zig keys, shares and reference-counts grids; SharedGrid.zig owns the resolver, glyph caches and atlases. Surface.setFontSize() acquires a replacement and sends it to the renderer thread. Thread.zig installs it before dereferencing the previous grid, while generic.zig invalidates shaping caches, texture synchronization and cached rows. This compact cross-diagram scope reveals why font changes replace shared grids instead of mutating their configuration.

**Left out.** Full resize propagation, terminal snapshots, GPU drawing internals and application lifecycle. Cell-size changes are boundary calls; the App-scoped device bundled into the selected renderer node remains an opaque dependency.

## Raw selection

```json
{
  "explanation": "Verified the pinned checkout and relevant ownership and call paths without modifying files. The candidates cover output synchronization, screen storage, outgoing keyboard input, and shared fonts. Rank 1 connects the central PTY-to-frame path and exposes its otherwise hidden thread and snapshot boundaries. Source checks support the selected containment, with important refinements: demand counters provide scheduling fairness, not synchronization; PageList retains page mappings while compression.Page owns encoded bytes; readonly filtering applies at Surface.queueIo(), not to every backend write.",
  "candidates": [
    {
      "id": "A1",
      "title": "PTY output to frame snapshots",
      "rank": 1,
      "parts": [
        {
          "diagram": "exec",
          "whole": false,
          "lines": [
            18
          ]
        },
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            6,
            16,
            23
          ]
        },
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            30,
            37
          ]
        },
        {
          "diagram": "renderer",
          "whole": false,
          "lines": [
            3,
            8,
            11
          ]
        }
      ],
      "rationale": "Explains how bounded PTY batches become emulator mutations and then independent rendering snapshots. src/termio/Exec.zig separates POSIX gathering from parsing, retains each batch until consumed, and yields between batches. src/termio/Termio.zig parses under the shared mutex and schedules rendering. src/renderer/State.zig provides bounded demand handoff; src/renderer/generic.zig performs RenderState.beginUpdate() under that lock and endUpdate() afterward. These connected selections expose backpressure, synchronized-output gating, snapshot ownership and drawing without selecting whole worker subsystems. Protocol-specific handlers can remain summaries.",
      "leftOut": "Subprocess launch, outgoing writes, detailed screen storage, font management, search and GPU resource internals. They are dependencies or adjacent paths, not necessary to explain output-to-frame synchronization."
    },
    {
      "id": "A2",
      "title": "Screen storage and stable locations",
      "rank": 2,
      "parts": [
        {
          "diagram": "terminal",
          "whole": false,
          "lines": [
            3,
            20
          ]
        },
        {
          "diagram": "screen",
          "whole": false,
          "lines": [
            3,
            5,
            14,
            16,
            23
          ]
        },
        {
          "diagram": "page-storage",
          "whole": true,
          "lines": []
        }
      ],
      "rationale": "Centers on the ownership chain ScreenSet -> Screen -> PageList and the cursor, selection and viewport references into it. src/terminal/ScreenSet.zig confirms lazy alternate-screen allocation and generation tracking. Screen.zig and PageList.zig connect tracked locations to storage changes, resizing and reflow. PageList.zig and compress/Page.zig distinguish resident access, restoration and independently owned decoded copies; Terminal.zig restricts compression to primary-screen cold history. This mostly local candidate can explain both storage structure and its mutation/compression lifecycle, including why retained addresses do not permit reading nonresident bytes.",
      "leftOut": "Parsing, rendering snapshots, the renderer's compression scheduler, graphics protocols and charset handling. Compression invocation remains an outside reference; its storage semantics stay inside this scope."
    },
    {
      "id": "A3",
      "title": "Keyboard input to PTY writes",
      "rank": 3,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            16,
            24,
            27
          ]
        },
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            18
          ]
        },
        {
          "diagram": "exec",
          "whole": false,
          "lines": [
            15
          ]
        }
      ],
      "rationale": "Follows one outgoing path across binding decisions, mode-aware encoding, message ownership and asynchronous writes. src/Surface.zig shows bindings before encoding, buffered sequence flush/drop behavior and readonly disposal. src/termio/Termio.zig queues messages; Thread.zig drains them and releases allocated payloads after queueWrite(). Exec.zig copies bytes into pooled write requests that survive until completion, applying linefeed conversion when requested. The selections compose around a single data flow while allowing unrelated IO-worker responsibilities to remain summaries.",
      "leftOut": "Mouse encoding, clipboard and IME entry points, protocol replies, subprocess startup and incoming PTY reads. Terminal modes and shared locking remain named external dependencies rather than expanding the emulator."
    },
    {
      "id": "A4",
      "title": "Shared fonts and grid replacement",
      "rank": 4,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            12
          ]
        },
        {
          "diagram": "services",
          "whole": false,
          "lines": [
            7
          ]
        },
        {
          "diagram": "renderer",
          "whole": false,
          "lines": [
            4,
            7,
            12
          ]
        }
      ],
      "rationale": "Explains the boundary between application-owned font caches and per-surface shaping state. src/font/SharedGridSet.zig keys, shares and reference-counts grids; SharedGrid.zig owns the resolver, glyph caches and atlases. Surface.setFontSize() acquires a replacement and sends it to the renderer thread. Thread.zig installs it before dereferencing the previous grid, while generic.zig invalidates shaping caches, texture synchronization and cached rows. This compact cross-diagram scope reveals why font changes replace shared grids instead of mutating their configuration.",
      "leftOut": "Full resize propagation, terminal snapshots, GPU drawing internals and application lifecycle. Cell-size changes are boundary calls; the App-scoped device bundled into the selected renderer node remains an opaque dependency."
    }
  ]
}
```
````
