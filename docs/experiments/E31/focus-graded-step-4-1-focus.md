# Ghostty · step 4 canvas · Centrality vs gap · Astra/high · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/bbcf55a6-c283-4d9b-ace5-168264038273.json) · Cell `49732d2a-a0a9-4996-a62e-098f76ed993e:1:alternative`

Pinned prompt **Ghostty candidate A · Centrality vs gap** (v1).

## Saved report

````
# Candidate A's

Checked the selected paths against commit ea8b12a8a9894b5259c441eadd8f6f0c65e215af without changing the checkout. The candidates cover frame production, incoming terminal output, outgoing keyboard input, and asynchronous search. Frame production ranks first because the canvas establishes its ownership but largely hides the conversion from mutable terminal storage into drawable state. The inspected ownership relationships hold. One important refinement: renderer.updateFrame() is not purely observational; under the shared lock it can scroll the viewport, advance image animations, and mark search state dirty.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | Terminal State to GPU Frames | `surface`: L30 renderer_state: owned renderer.State shared-access bridge; L36 Mailbox, event loop, wakeup/draw signals, blink/animation timers; L37 Wakeup -> renderer.updateFrame()/drawFrame(); visibility gates work; L39 draw() -> renderer.drawFrame(true), for host-driven synchronous drawing<br>`io`: L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L4 font_shaper: owned font.Shaper; L5 Per-surface GPU frames, shaders, cells and images; L7 font_grid: borrowed SharedGrid pointer; device: App-scoped dependency; L8 updateFrame(shared renderer.State); L11 drawFrame() -> selected Metal or OpenGL graphics implementation |
| 2 | A2 | VT Parsing and Screen Mutation | `io`: L6 terminal_stream: terminal.Stream(StreamHandler); L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`terminal`: L3 screens: ScreenSet (src/terminal/ScreenSet.zig); L11 modes / flags / colors / tabstops / scrolling_region; L12 rows / cols / width_px / height_px; title / pwd; L16 Editing, screen switching, scrolling and resize operations<br>`screen`: L3 pages: PageList; owns this screen's rows and history; L5 cursor: Cursor; L14 saved_cursor: ?SavedCursor; saved values, not a second page cursor; L18 charset: CharsetState; L22 protected_mode / semantic_prompt / dirty |
| 3 | A3 | Keyboard Routing to PTY Writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L29 > drains io.mailbox; backend writes; synchronized-output timeout<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 4 | A4 | Asynchronous Search and Result Delivery | `surface`: L8 surfaceMailbox(): address adapter, not a separate owned queue; L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |

## 1. A1 · Terminal State to GPU Frames

**Rationale.** Expand the central but compressed frame-production boundary: output schedules a render, the worker applies visibility gates, updateFrame acquires demand-aware access, RenderState.beginUpdate copies terminal-dependent data, and endUpdate finishes deferred work outside the lock. Then explain dirty-state reuse, shaping, cell/image preparation, and drawing, including the separate draw mutex and host-driven draw entry. These parts form one connected pipeline centered on renderer rather than an inventory of graphics fields. Verified in src/termio/Termio.zig, src/renderer/State.zig, src/renderer/Thread.zig, src/renderer/generic.zig, and src/terminal/render.zig.

**Left out.** Compression scheduling, search-worker internals, font-grid replacement, and App-owned font/device construction remain outside boundaries. Their existing ownership summaries suffice; expanding them would distract from snapshot-to-frame conversion.

## 2. A2 · VT Parsing and Screen Mutation

**Rationale.** Explain how persistent stream/parser state turns arbitrary output chunks into printable runs and control actions, how StreamHandler dispatches those actions, and how Terminal applies modes, margins, wrapping, editing, scrolling, screen switching, and resize to Screen-owned state. Cursor coordinates, pending wrap, saved cursor values, charset selection, and page references make the mutation rules concrete. Protocol handlers and reply publication supply the complementary control path without requiring a protocol catalogue. This crosses three adjacent ownership layers to reveal the emulator behavior missing between the existing IO and storage diagrams. Verified in src/terminal/stream.zig, src/termio/stream_handler.zig, src/terminal/Terminal.zig, src/terminal/ScreenSet.zig, and src/terminal/Screen.zig.

**Left out.** PTY gathering, backend writes, renderer snapshots, selection gestures, and image-storage internals are external consumers or separate concerns. Detailed PageList allocation, compression, and packed page layout are already well explained and need only boundary references.

## 3. A3 · Keyboard Routing to PTY Writes

**Rationale.** Follow a key through binding precedence, key-table and sequence state, consumed-release suppression, mode-aware encoding, and queued WriteReq ownership. Then connect queueIo's readonly disposal to Termio mailbox consumption and Exec's copying into stable pooled write buffers until completion. The source clarifies that encodeKey returns an optional WriteReq; its caller decides whether to queue, retain, or discard it. This is a narrow end-to-end composition explaining both user-visible routing and cross-thread memory lifetime. Verified in src/Surface.zig, src/termio/Termio.zig, src/termio/Thread.zig, and src/termio/Exec.zig.

**Left out.** Mouse reporting, text/IME and clipboard paste, individual binding-action implementations, subprocess startup, and the PTY read pipeline are excluded. They share endpoints but are not needed to understand the keyboard write path.

## 4. A4 · Asynchronous Search and Result Delivery

**Rationale.** Expand the optional search subsystem as a localized lifecycle and dataflow: needle/select messages, incremental TerminalSearch progress, locked feeding versus searching copied data, refresh-driven invalidation, and selected-match navigation. Connect event diffing to Surface.searchCallback_, which clones highlight payloads into renderer messages and publishes counts/indexes through the Surface address adapter. Show stop/join cleanup and result clearing together with payload ownership. Verified in src/terminal/search/Thread.zig, src/Surface.zig, and src/renderer/generic.zig. This offers a smaller two-spine projection with a complete worker-to-consumer story.

**Left out.** General App dispatch, terminal storage implementation, renderer shaping/drawing, and unrelated Surface lifecycle are outside scope. They remain named boundaries; the projection focuses on search-owned state and its published results.

## Raw selection

```json
{
  "explanation": "Checked the selected paths against commit ea8b12a8a9894b5259c441eadd8f6f0c65e215af without changing the checkout. The candidates cover frame production, incoming terminal output, outgoing keyboard input, and asynchronous search. Frame production ranks first because the canvas establishes its ownership but largely hides the conversion from mutable terminal storage into drawable state. The inspected ownership relationships hold. One important refinement: renderer.updateFrame() is not purely observational; under the shared lock it can scroll the viewport, advance image animations, and mark search state dirty.",
  "candidates": [
    {
      "id": "A1",
      "title": "Terminal State to GPU Frames",
      "rank": 1,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            30,
            36,
            37,
            39
          ]
        },
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            23
          ]
        },
        {
          "diagram": "renderer",
          "whole": false,
          "lines": [
            3,
            4,
            5,
            7,
            8,
            11
          ]
        }
      ],
      "rationale": "Expand the central but compressed frame-production boundary: output schedules a render, the worker applies visibility gates, updateFrame acquires demand-aware access, RenderState.beginUpdate copies terminal-dependent data, and endUpdate finishes deferred work outside the lock. Then explain dirty-state reuse, shaping, cell/image preparation, and drawing, including the separate draw mutex and host-driven draw entry. These parts form one connected pipeline centered on renderer rather than an inventory of graphics fields. Verified in src/termio/Termio.zig, src/renderer/State.zig, src/renderer/Thread.zig, src/renderer/generic.zig, and src/terminal/render.zig.",
      "leftOut": "Compression scheduling, search-worker internals, font-grid replacement, and App-owned font/device construction remain outside boundaries. Their existing ownership summaries suffice; expanding them would distract from snapshot-to-frame conversion."
    },
    {
      "id": "A2",
      "title": "VT Parsing and Screen Mutation",
      "rank": 2,
      "parts": [
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            6,
            23
          ]
        },
        {
          "diagram": "terminal",
          "whole": false,
          "lines": [
            3,
            11,
            12,
            16
          ]
        },
        {
          "diagram": "screen",
          "whole": false,
          "lines": [
            3,
            5,
            14,
            18,
            22
          ]
        }
      ],
      "rationale": "Explain how persistent stream/parser state turns arbitrary output chunks into printable runs and control actions, how StreamHandler dispatches those actions, and how Terminal applies modes, margins, wrapping, editing, scrolling, screen switching, and resize to Screen-owned state. Cursor coordinates, pending wrap, saved cursor values, charset selection, and page references make the mutation rules concrete. Protocol handlers and reply publication supply the complementary control path without requiring a protocol catalogue. This crosses three adjacent ownership layers to reveal the emulator behavior missing between the existing IO and storage diagrams. Verified in src/terminal/stream.zig, src/termio/stream_handler.zig, src/terminal/Terminal.zig, src/terminal/ScreenSet.zig, and src/terminal/Screen.zig.",
      "leftOut": "PTY gathering, backend writes, renderer snapshots, selection gestures, and image-storage internals are external consumers or separate concerns. Detailed PageList allocation, compression, and packed page layout are already well explained and need only boundary references."
    },
    {
      "id": "A3",
      "title": "Keyboard Routing to PTY Writes",
      "rank": 3,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            16,
            24,
            29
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
      "rationale": "Follow a key through binding precedence, key-table and sequence state, consumed-release suppression, mode-aware encoding, and queued WriteReq ownership. Then connect queueIo's readonly disposal to Termio mailbox consumption and Exec's copying into stable pooled write buffers until completion. The source clarifies that encodeKey returns an optional WriteReq; its caller decides whether to queue, retain, or discard it. This is a narrow end-to-end composition explaining both user-visible routing and cross-thread memory lifetime. Verified in src/Surface.zig, src/termio/Termio.zig, src/termio/Thread.zig, and src/termio/Exec.zig.",
      "leftOut": "Mouse reporting, text/IME and clipboard paste, individual binding-action implementations, subprocess startup, and the PTY read pipeline are excluded. They share endpoints but are not needed to understand the keyboard write path."
    },
    {
      "id": "A4",
      "title": "Asynchronous Search and Result Delivery",
      "rank": 4,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            8,
            40
          ]
        },
        {
          "diagram": "renderer",
          "whole": false,
          "lines": [
            6
          ]
        }
      ],
      "rationale": "Expand the optional search subsystem as a localized lifecycle and dataflow: needle/select messages, incremental TerminalSearch progress, locked feeding versus searching copied data, refresh-driven invalidation, and selected-match navigation. Connect event diffing to Surface.searchCallback_, which clones highlight payloads into renderer messages and publishes counts/indexes through the Surface address adapter. Show stop/join cleanup and result clearing together with payload ownership. Verified in src/terminal/search/Thread.zig, src/Surface.zig, and src/renderer/generic.zig. This offers a smaller two-spine projection with a complete worker-to-consumer story.",
      "leftOut": "General App dispatch, terminal storage implementation, renderer shaping/drawing, and unrelated Surface lifecycle are outside scope. They remain named boundaries; the projection focuses on search-owned state and its published results."
    }
  ]
}
```
````
