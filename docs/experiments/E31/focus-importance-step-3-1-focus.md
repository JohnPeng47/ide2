# Ghostty · step 3 canvas · Importance first · Astra/high · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/962ebeec-e24b-492b-b0cb-d9f4baa85437.json) · Cell `a1b59284-870e-4f1b-a60f-dff9d2dbdd2c:1:alternative`

Pinned prompt **Ghostty candidate A · Importance first** (v1).

## Saved report

````
# Candidate A's

Verified the selected relationships against checkout ea8b12a8a9894b5259c441eadd8f6f0c65e215af, without modifying it. The candidates cover output/snapshot concurrency, screen storage, keyboard writes, and font/geometry replacement. A1 ranks first because it connects incoming bytes to renderable state while exposing the thread, buffer and locking boundaries that govern responsiveness. Source correction for A2: Screen.cursor.hyperlink_implicit_id is a counter for generating implicit hyperlink identifiers, not an index into a page table (src/terminal/Screen.zig). A1 should also make explicit that updateFrame() can mutate terminal state under the shared mutex; it is not exclusively a read operation.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY output and snapshot handoff | `exec`: L18 read_thread + quit pipe + read fd<br>`io`: L6 terminal_stream: terminal.Stream(StreamHandler); L16 terminal: terminal.Terminal [screen storage expanded below]; L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge; L37 Wakeup -> renderer.updateFrame()/drawFrame(); visibility gates work<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Screen storage and stable locations | `terminal`: L3 screens: ScreenSet (src/terminal/ScreenSet.zig); L20 compress(.incremental): delegates to screens.get(.primary).pages<br>`screen`: L3 pages: PageList; owns this screen's rows and history; L5 cursor: Cursor; L14 saved_cursor: ?SavedCursor; saved values, not a second page cursor; L16 selection: ?Selection; tracked bounds in this screen's PageList; L23 no_scrollback: disables history despite PageList minimum capacity<br>`page-storage` (whole) |
| 3 | A3 | Keyboard input to PTY writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L27 io_thread: owned termio.Thread; io_thr: worker handle<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 4 | A4 | Font replacement and geometry propagation | `surface`: L12 font_grid_key, font_size, font_metrics, font_size_adjusted; L14 size: renderer.Size (screen pixels, cells, padding)<br>`services`: L7 font_grid_set: owned font.SharedGridSet<br>`renderer`: L4 font_shaper: owned font.Shaper; L7 font_grid: borrowed SharedGrid pointer; device: App-scoped dependency; L12 setFontGrid() <- renderer.Thread handles replacement message<br>`io`: L27 resize(): under the same shared mutex |

## 1. A1 · PTY output and snapshot handoff

**Rationale.** Follow PTY gathering through bounded batch ownership, processOutput(), persistent StreamHandler state, renderer wakeup and snapshot acquisition. Exec.zig and renderer/State.zig expose backpressure and demand-based handoff; renderer/generic.zig separates beginUpdate() under the mutex from endUpdate() outside it and gates updates during synchronized output. This deliberately crosses components, but every selected part belongs to one connected output-to-snapshot path; protocol-specific handlers and Windows differences can remain summaries.

**Left out.** Subprocess launch, outgoing writes, screen-storage internals, font ownership and GPU drawing internals. These are adjacent producers, consumers or dependencies, not the concurrency boundary being explained. Search and inspector implementations remain external references.

## 2. A2 · Screen storage and stable locations

**Rationale.** Expand the ScreenSet ownership chain into PageList allocation, cursor and selection tracking, reflow, and resident/compressed transitions. Screen.select() preserves shared replacement pins; PageList.pagePreservingState() distinguishes borrowed resident data from owned decoded copies, while Terminal.compress() selects primary-screen history. This is the most local candidate: three adjacent containment layers explain how content moves without confusing tracked positions, page-local identifiers and raw resident pointers.

**Left out.** VT parsing, renderer scheduling, search algorithms, graphics storage, character mapping and keyboard protocol state. Compression scheduling remains an external caller; the selected scope covers storage eligibility, continuation and restoration rather than its timers.

## 3. A3 · Keyboard input to PTY writes

**Rationale.** Connect key-table and sequence state to binding consumption, mode-aware encoding, queued-sequence flush/drop, readonly filtering and mailbox delivery. Surface.zig, termio/Thread.zig and termio/Exec.zig establish the ownership transitions: allocated messages are released after dispatch, while asynchronous writes use pooled stable buffers until completion. The Surface-centered selection extends only through the queue and backend resources required to explain where encoded bytes go; unrelated IO-thread duties can remain summaries.

**Left out.** Mouse encoding, text/IME and clipboard entry points, incoming PTY parsing, process startup and detailed action implementations. Terminal modes are an externally referenced encoding dependency rather than a separate emulator expansion.

## 4. A4 · Font replacement and geometry propagation

**Rationale.** Trace SharedGridSet.ref() reuse/allocation, Surface.setFontSize() and setCellSize(), renderer mailbox replacement, cache invalidation and eventual deref(old_key). SharedGrid.zig confirms that grids are replaced rather than resized in place; Termio.resize() holds the parsing mutex across backend and terminal geometry changes. This narrower cross-component operation explains how shared font resources coexist with per-surface shaping and dimensions without implying an atomic switch across workers.

**Left out.** General configuration replacement, full glyph-shaping and GPU submission pipelines, App device creation, native window lifecycle and PageList reflow internals. The selected borrowed device remains a dependency summary; terminal resizing is followed only to its external emulator boundary.

## Raw selection

```json
{
  "explanation": "Verified the selected relationships against checkout ea8b12a8a9894b5259c441eadd8f6f0c65e215af, without modifying it. The candidates cover output/snapshot concurrency, screen storage, keyboard writes, and font/geometry replacement. A1 ranks first because it connects incoming bytes to renderable state while exposing the thread, buffer and locking boundaries that govern responsiveness. Source correction for A2: Screen.cursor.hyperlink_implicit_id is a counter for generating implicit hyperlink identifiers, not an index into a page table (src/terminal/Screen.zig). A1 should also make explicit that updateFrame() can mutate terminal state under the shared mutex; it is not exclusively a read operation.",
  "candidates": [
    {
      "id": "A1",
      "title": "PTY output and snapshot handoff",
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
            8
          ]
        }
      ],
      "rationale": "Follow PTY gathering through bounded batch ownership, processOutput(), persistent StreamHandler state, renderer wakeup and snapshot acquisition. Exec.zig and renderer/State.zig expose backpressure and demand-based handoff; renderer/generic.zig separates beginUpdate() under the mutex from endUpdate() outside it and gates updates during synchronized output. This deliberately crosses components, but every selected part belongs to one connected output-to-snapshot path; protocol-specific handlers and Windows differences can remain summaries.",
      "leftOut": "Subprocess launch, outgoing writes, screen-storage internals, font ownership and GPU drawing internals. These are adjacent producers, consumers or dependencies, not the concurrency boundary being explained. Search and inspector implementations remain external references."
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
      "rationale": "Expand the ScreenSet ownership chain into PageList allocation, cursor and selection tracking, reflow, and resident/compressed transitions. Screen.select() preserves shared replacement pins; PageList.pagePreservingState() distinguishes borrowed resident data from owned decoded copies, while Terminal.compress() selects primary-screen history. This is the most local candidate: three adjacent containment layers explain how content moves without confusing tracked positions, page-local identifiers and raw resident pointers.",
      "leftOut": "VT parsing, renderer scheduling, search algorithms, graphics storage, character mapping and keyboard protocol state. Compression scheduling remains an external caller; the selected scope covers storage eligibility, continuation and restoration rather than its timers."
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
      "rationale": "Connect key-table and sequence state to binding consumption, mode-aware encoding, queued-sequence flush/drop, readonly filtering and mailbox delivery. Surface.zig, termio/Thread.zig and termio/Exec.zig establish the ownership transitions: allocated messages are released after dispatch, while asynchronous writes use pooled stable buffers until completion. The Surface-centered selection extends only through the queue and backend resources required to explain where encoded bytes go; unrelated IO-thread duties can remain summaries.",
      "leftOut": "Mouse encoding, text/IME and clipboard entry points, incoming PTY parsing, process startup and detailed action implementations. Terminal modes are an externally referenced encoding dependency rather than a separate emulator expansion."
    },
    {
      "id": "A4",
      "title": "Font replacement and geometry propagation",
      "rank": 4,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            12,
            14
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
        },
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            27
          ]
        }
      ],
      "rationale": "Trace SharedGridSet.ref() reuse/allocation, Surface.setFontSize() and setCellSize(), renderer mailbox replacement, cache invalidation and eventual deref(old_key). SharedGrid.zig confirms that grids are replaced rather than resized in place; Termio.resize() holds the parsing mutex across backend and terminal geometry changes. This narrower cross-component operation explains how shared font resources coexist with per-surface shaping and dimensions without implying an atomic switch across workers.",
      "leftOut": "General configuration replacement, full glyph-shaping and GPU submission pipelines, App device creation, native window lifecycle and PageList reflow internals. The selected borrowed device remains a dependency summary; terminal resizing is followed only to its external emulator boundary."
    }
  ]
}
```
````
