# Ghostty · step 4 canvas · Importance first · Astra/high · sample 3

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/2660fb53-879d-441e-9958-ef9b96335ad6.json) · Cell `a1b59284-870e-4f1b-a60f-dff9d2dbdd2c:1:alternative`

Pinned prompt **Ghostty candidate A · Importance first** (v1).

## Saved report

````
# Candidate A's

Four candidates separate output ingestion, keyboard writes, glyph rendering, and scrollback compression. Output ingestion ranks first because it connects the main data path with the threading and snapshot boundaries needed to understand responsiveness. Verified against the pinned checkout without modifying it. Important refinements: renderer snapshot acquisition is not strictly read-only—updateFrame() can scroll the viewport and advance image animations under the shared mutex. Compression scheduling follows PageList activity, not every renderer wake. No ownership reversal was found in the selected parts.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY output to frame snapshots | `exec`: L18 read_thread + quit pipe + read fd<br>`io`: L6 terminal_stream: terminal.Stream(StreamHandler); L16 terminal: terminal.Terminal [screen storage expanded below]; L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge; L36 Mailbox, event loop, wakeup/draw signals, blink/animation timers; L37 Wakeup -> renderer.updateFrame()/drawFrame(); visibility gates work<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L9 lockDemand() -> snapshot io.terminal -> unlockDemand() |
| 2 | A2 | Keyboard dispatch to PTY writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L27 io_thread: owned termio.Thread; io_thr: worker handle<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 3 | A3 | Shared fonts to GPU cells | `surface`: L12 font_grid_key, font_size, font_metrics, font_size_adjusted<br>`renderer`: L4 font_shaper: owned font.Shaper; L5 Per-surface GPU frames, shaders, cells and images; L7 font_grid: borrowed SharedGrid pointer; device: App-scoped dependency; L10 Snapshot + font grid + selection/search -> renderable cells/images; L11 drawFrame() -> selected Metal or OpenGL graphics implementation; L12 setFontGrid() <- renderer.Thread handles replacement message<br>`services`: L7 font_grid_set: owned font.SharedGridSet; L11 device: owned, lazily initialized renderer.Device |
| 4 | A4 | Cold scrollback compression lifecycle | `surface`: L38 Compression scheduler -> io.terminal incremental scrollback compression<br>`terminal`: L20 compress(.incremental): delegates to screens.get(.primary).pages<br>`page-storage`: L3 pages: doubly linked List; oldest history -> active bottom; L17 pool: MemoryPool; allocation infrastructure, not another content list; L22 viewport: active / top / pin; viewport_pin + cached row offset; L23 cols / rows / total_rows / limits; page_size: logical raw mapping bytes; L25 page_serial / page_serial_epoch: reject stale storage references; L27 page_compression: IncrementalCompressionState; L33 deinit(): release encoded bytes and page backing according to provenance<br>`compressed-page` (whole) |

## 1. A1 · PTY output to frame snapshots

**Rationale.** Expand the path from PTY batches through stateful parsing to a renderer-owned snapshot. Exec.zig confirms a reader-local Pipeline, exclusive buffer handoff, bounded backpressure, and yieldToDemand() between batches. Termio.processOutput() holds the shared mutex while parsing and notifying reply consumers. renderer/State.zig and generic.zig expose the demand/handoff protocol and snapshot critical section. These connected parts distinguish gather, parse, and renderer workers without expanding the entire Surface. Optional protocol handlers can remain summaries.

**Left out.** Subprocess construction and exit handling, outgoing write execution, font shaping, GPU drawing internals, search, and compression. They are consumers or neighboring paths rather than necessary steps in output ingestion and snapshot acquisition.

## 2. A2 · Keyboard dispatch to PTY writes

**Rationale.** Follow binding precedence, sequence buffering, mode-aware encoding, and ownership transfer through the outgoing queue. Surface.zig confirms that sequence completion flushes or frees queued WriteReq values, while readonly rejection also frees owned writes. termio/Thread.zig drains the Termio-owned mailbox; Exec.queueWrite() copies bytes into pooled requests that survive until completion. This is Surface-centered but includes the downstream ownership boundaries needed to explain why event buffers, queued messages, and asynchronous write buffers have different lifetimes.

**Left out.** Mouse encoding, clipboard and IME entry points, incoming PTY parsing, and subprocess startup. Terminal modes remain an external encoding dependency; individual binding actions and IO timers remain summaries rather than separate expansions.

## 3. A3 · Shared fonts to GPU cells

**Rationale.** Explain how shared font resolution, glyph caches, and atlases feed per-renderer shaping and GPU cell generation. The connected replacement path is especially valuable: Surface.setFontSize() acquires a grid reference, renderer.Thread installs it before dereferencing the previous grid, and GenericRenderer.setFontGrid() invalidates shaping, texture synchronization, and cached rows. SharedGridSet.zig and SharedGrid.zig confirm set-owned ref-counted grids; generic.zig confirms renderer-local shaping caches and frame resources. This balances renderer locality with the application-owned resources it actually depends on.

**Left out.** PTY ingestion and snapshot acquisition, renderer wake scheduling, native window lifecycle, and search computation. Selection/search inputs and image rendering stay secondary summaries within the selected cell-building and GPU-resource branches.

## 4. A4 · Cold scrollback compression lifecycle

**Rationale.** Turn the existing representation overview into a coherent lifecycle: activity-driven idle scheduling, cold-page eligibility, bounded continuation, candidate encoding, strict decommit, restoration, and state-preserving inspection. renderer/Thread.zig confirms nonblocking lock attempts and activity-token scheduling. PageList.zig confirms serial-based continuation, viewport exclusion, and publication only after successful decommit. compress/Page.zig owns encoded bytes but never the retained mapping. Most expansion stays around PageList, with scheduling and Terminal delegation providing the complete entry path.

**Left out.** Screen editing, resize/reflow, tracked-pin relocation algorithms, detailed row/cell payload formats, and search-worker behavior. These affect storage or consume it but are not needed to explain compression ownership and state transitions. Pool and cleanup details unrelated to compressed backing remain summaries.

## Raw selection

```json
{
  "explanation": "Four candidates separate output ingestion, keyboard writes, glyph rendering, and scrollback compression. Output ingestion ranks first because it connects the main data path with the threading and snapshot boundaries needed to understand responsiveness. Verified against the pinned checkout without modifying it. Important refinements: renderer snapshot acquisition is not strictly read-only—updateFrame() can scroll the viewport and advance image animations under the shared mutex. Compression scheduling follows PageList activity, not every renderer wake. No ownership reversal was found in the selected parts.",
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
            36,
            37
          ]
        },
        {
          "diagram": "renderer",
          "whole": false,
          "lines": [
            3,
            9
          ]
        }
      ],
      "rationale": "Expand the path from PTY batches through stateful parsing to a renderer-owned snapshot. Exec.zig confirms a reader-local Pipeline, exclusive buffer handoff, bounded backpressure, and yieldToDemand() between batches. Termio.processOutput() holds the shared mutex while parsing and notifying reply consumers. renderer/State.zig and generic.zig expose the demand/handoff protocol and snapshot critical section. These connected parts distinguish gather, parse, and renderer workers without expanding the entire Surface. Optional protocol handlers can remain summaries.",
      "leftOut": "Subprocess construction and exit handling, outgoing write execution, font shaping, GPU drawing internals, search, and compression. They are consumers or neighboring paths rather than necessary steps in output ingestion and snapshot acquisition."
    },
    {
      "id": "A2",
      "title": "Keyboard dispatch to PTY writes",
      "rank": 2,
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
      "rationale": "Follow binding precedence, sequence buffering, mode-aware encoding, and ownership transfer through the outgoing queue. Surface.zig confirms that sequence completion flushes or frees queued WriteReq values, while readonly rejection also frees owned writes. termio/Thread.zig drains the Termio-owned mailbox; Exec.queueWrite() copies bytes into pooled requests that survive until completion. This is Surface-centered but includes the downstream ownership boundaries needed to explain why event buffers, queued messages, and asynchronous write buffers have different lifetimes.",
      "leftOut": "Mouse encoding, clipboard and IME entry points, incoming PTY parsing, and subprocess startup. Terminal modes remain an external encoding dependency; individual binding actions and IO timers remain summaries rather than separate expansions."
    },
    {
      "id": "A3",
      "title": "Shared fonts to GPU cells",
      "rank": 3,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            12
          ]
        },
        {
          "diagram": "renderer",
          "whole": false,
          "lines": [
            4,
            5,
            7,
            10,
            11,
            12
          ]
        },
        {
          "diagram": "services",
          "whole": false,
          "lines": [
            7,
            11
          ]
        }
      ],
      "rationale": "Explain how shared font resolution, glyph caches, and atlases feed per-renderer shaping and GPU cell generation. The connected replacement path is especially valuable: Surface.setFontSize() acquires a grid reference, renderer.Thread installs it before dereferencing the previous grid, and GenericRenderer.setFontGrid() invalidates shaping, texture synchronization, and cached rows. SharedGridSet.zig and SharedGrid.zig confirm set-owned ref-counted grids; generic.zig confirms renderer-local shaping caches and frame resources. This balances renderer locality with the application-owned resources it actually depends on.",
      "leftOut": "PTY ingestion and snapshot acquisition, renderer wake scheduling, native window lifecycle, and search computation. Selection/search inputs and image rendering stay secondary summaries within the selected cell-building and GPU-resource branches."
    },
    {
      "id": "A4",
      "title": "Cold scrollback compression lifecycle",
      "rank": 4,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            38
          ]
        },
        {
          "diagram": "terminal",
          "whole": false,
          "lines": [
            20
          ]
        },
        {
          "diagram": "page-storage",
          "whole": false,
          "lines": [
            3,
            17,
            22,
            23,
            25,
            27,
            33
          ]
        },
        {
          "diagram": "compressed-page",
          "whole": true,
          "lines": []
        }
      ],
      "rationale": "Turn the existing representation overview into a coherent lifecycle: activity-driven idle scheduling, cold-page eligibility, bounded continuation, candidate encoding, strict decommit, restoration, and state-preserving inspection. renderer/Thread.zig confirms nonblocking lock attempts and activity-token scheduling. PageList.zig confirms serial-based continuation, viewport exclusion, and publication only after successful decommit. compress/Page.zig owns encoded bytes but never the retained mapping. Most expansion stays around PageList, with scheduling and Terminal delegation providing the complete entry path.",
      "leftOut": "Screen editing, resize/reflow, tracked-pin relocation algorithms, detailed row/cell payload formats, and search-worker behavior. These affect storage or consume it but are not needed to explain compression ownership and state transitions. Pool and cleanup details unrelated to compressed backing remain summaries."
    }
  ]
}
```
````
