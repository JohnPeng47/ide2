# Ghostty · step 4 canvas · Candidate A's · Astra/high · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 1 · Select A's · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/74755e7e-2fbf-4c8b-a73c-05d8465561a8.json) · Cell `8a8aef8e-51b9-4f89-acad-083755b41e84:1:alternative`

Pinned prompt **Ghostty candidate A selection** (v1).

## Saved report

````
# Candidate A's

Verified the selected scopes against checkout ea8b12a8a9894b5259c441eadd8f6f0c65e215af without modifying it. The candidates cover rendering, incoming VT processing, outgoing keyboard input, and asynchronous search. Rendering ranks first because the canvas hides the central transformation from mutable terminal storage into independently drawable frame data. Two qualifications should survive projection: updateFrame() also mutates terminal bookkeeping under the shared lock; processOutput() acquires that lock, but handler mailbox sends can temporarily release it to avoid deadlock. The selected ownership relationships are supported by the source.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | Terminal Snapshot to GPU Frame | `surface`: L30 renderer_state: owned renderer.State shared-access bridge<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L4 font_shaper: owned font.Shaper; L5 Per-surface GPU frames, shaders, cells and images; L8 updateFrame(shared renderer.State); L11 drawFrame() -> selected Metal or OpenGL graphics implementation |
| 2 | A2 | PTY Bytes to Terminal Actions | `io`: L6 terminal_stream: terminal.Stream(StreamHandler); L18 mailbox: owned termio.Mailbox; L23 processOutput(bytes): lock borrowed renderer_state.mutex |
| 3 | A3 | Keyboard Bindings to Queued Writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate<br>`io`: L18 mailbox: owned termio.Mailbox |
| 4 | A4 | Search State and Highlight Delivery | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |

## 1. A1 · Terminal Snapshot to GPU Frame

**Rationale.** The snapshot, shaper, GPU resources and frame operations currently conceal most of the display pipeline. Expand RenderState's owned rows, dirty tracking and pending style work; beginUpdate() under the shared lock followed by endUpdate() outside it; shaping and cell rebuilding; and draw_mutex-protected frame acquisition and drawing. Surface.renderer_state supplies the borrowed terminal pointer and demand-based lock handoff. This is renderer-centered composition with one necessary synchronization boundary. Verified in src/renderer/generic.zig, src/renderer/State.zig and src/terminal/render.zig.

**Left out.** Renderer-thread timers, compression scheduling, font-grid replacement, App device ownership and search production remain outside. They supply scheduling, dependencies or annotations rather than the snapshot-to-frame mechanism.

## 2. A2 · PTY Bytes to Terminal Actions

**Rationale.** The stream summary hides persistent UTF-8 decoding alongside escape-parser state, batched printable runs, scalar continuation across input boundaries, and action dispatch into StreamHandler. processOutput() connects these structures to synchronized mutation, renderer notification and deferred reply-mailbox notification. Expand common terminal actions and the reply path while keeping individual APC, DCS and clipboard protocols summarized. Preserve the lock-release exception during blocking handler sends. This highly local candidate explains how arbitrary PTY chunks become emulator operations without importing storage internals. Verified in src/terminal/stream.zig, src/termio/stream_handler.zig, src/termio/Termio.zig and src/termio/mailbox.zig.

**Left out.** Exec's already-expanded read pipeline, subprocess lifetime, terminal editing algorithms, page storage and renderer implementation are external endpoints. Inspector recording stays a secondary parsing-path branch rather than becoming its own subsystem.

## 3. A3 · Keyboard Bindings to Queued Writes

**Rationale.** Expand the hidden decision process between a key event and terminal bytes: active sequence lookup, inner-to-outer key tables, default bindings, consumed-release suppression, and queued sequence flush versus drop. Connect borrowed binding sets and owned queued WriteReq values to mode-aware encoding, small-buffer versus allocated payloads, readonly disposal, and Termio mailbox transfer. These parts form one outgoing-input path, primarily local to Surface with its explicit queue boundary. Verified in src/Surface.zig, src/termio/Termio.zig, src/termio/mailbox.zig and src/termio/Thread.zig.

**Left out.** Mouse input, clipboard paste, IME lifecycle, configuration replacement and the complete binding-action catalog are excluded. Backend writes and worker scheduling remain named external consumers rather than expanding subprocess infrastructure.

## 4. A4 · Search State and Highlight Delivery

**Rationale.** The search subtree names its workers but hides their state partitioning and progress model. Expand TerminalSearch's viewport and per-screen searches, generation validation, locked feed versus search-owned tick work, refresh-driven invalidation, and selected-match navigation. Follow callback-borrowed highlights through Surface's arena-backed cloning into renderer-owned message data, with counts and selected indices taking the Surface mailbox path. This compact producer-consumer scope supports balanced structure and lifecycle flows. Verified in src/terminal/search/Thread.zig, src/terminal/search/terminal.zig, src/Surface.zig and src/renderer/generic.zig.

**Left out.** General rendering, shared-lock implementation, terminal storage ownership and host search UI remain external. The projection should explain search-specific copied data and result ownership, not re-expand the existing page/compression diagrams.

## Raw selection

```json
{
  "explanation": "Verified the selected scopes against checkout ea8b12a8a9894b5259c441eadd8f6f0c65e215af without modifying it. The candidates cover rendering, incoming VT processing, outgoing keyboard input, and asynchronous search. Rendering ranks first because the canvas hides the central transformation from mutable terminal storage into independently drawable frame data. Two qualifications should survive projection: updateFrame() also mutates terminal bookkeeping under the shared lock; processOutput() acquires that lock, but handler mailbox sends can temporarily release it to avoid deadlock. The selected ownership relationships are supported by the source.",
  "candidates": [
    {
      "id": "A1",
      "title": "Terminal Snapshot to GPU Frame",
      "rank": 1,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            30
          ]
        },
        {
          "diagram": "renderer",
          "whole": false,
          "lines": [
            3,
            4,
            5,
            8,
            11
          ]
        }
      ],
      "rationale": "The snapshot, shaper, GPU resources and frame operations currently conceal most of the display pipeline. Expand RenderState's owned rows, dirty tracking and pending style work; beginUpdate() under the shared lock followed by endUpdate() outside it; shaping and cell rebuilding; and draw_mutex-protected frame acquisition and drawing. Surface.renderer_state supplies the borrowed terminal pointer and demand-based lock handoff. This is renderer-centered composition with one necessary synchronization boundary. Verified in src/renderer/generic.zig, src/renderer/State.zig and src/terminal/render.zig.",
      "leftOut": "Renderer-thread timers, compression scheduling, font-grid replacement, App device ownership and search production remain outside. They supply scheduling, dependencies or annotations rather than the snapshot-to-frame mechanism."
    },
    {
      "id": "A2",
      "title": "PTY Bytes to Terminal Actions",
      "rank": 2,
      "parts": [
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            6,
            18,
            23
          ]
        }
      ],
      "rationale": "The stream summary hides persistent UTF-8 decoding alongside escape-parser state, batched printable runs, scalar continuation across input boundaries, and action dispatch into StreamHandler. processOutput() connects these structures to synchronized mutation, renderer notification and deferred reply-mailbox notification. Expand common terminal actions and the reply path while keeping individual APC, DCS and clipboard protocols summarized. Preserve the lock-release exception during blocking handler sends. This highly local candidate explains how arbitrary PTY chunks become emulator operations without importing storage internals. Verified in src/terminal/stream.zig, src/termio/stream_handler.zig, src/termio/Termio.zig and src/termio/mailbox.zig.",
      "leftOut": "Exec's already-expanded read pipeline, subprocess lifetime, terminal editing algorithms, page storage and renderer implementation are external endpoints. Inspector recording stays a secondary parsing-path branch rather than becoming its own subsystem."
    },
    {
      "id": "A3",
      "title": "Keyboard Bindings to Queued Writes",
      "rank": 3,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            16,
            24
          ]
        },
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            18
          ]
        }
      ],
      "rationale": "Expand the hidden decision process between a key event and terminal bytes: active sequence lookup, inner-to-outer key tables, default bindings, consumed-release suppression, and queued sequence flush versus drop. Connect borrowed binding sets and owned queued WriteReq values to mode-aware encoding, small-buffer versus allocated payloads, readonly disposal, and Termio mailbox transfer. These parts form one outgoing-input path, primarily local to Surface with its explicit queue boundary. Verified in src/Surface.zig, src/termio/Termio.zig, src/termio/mailbox.zig and src/termio/Thread.zig.",
      "leftOut": "Mouse input, clipboard paste, IME lifecycle, configuration replacement and the complete binding-action catalog are excluded. Backend writes and worker scheduling remain named external consumers rather than expanding subprocess infrastructure."
    },
    {
      "id": "A4",
      "title": "Search State and Highlight Delivery",
      "rank": 4,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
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
      "rationale": "The search subtree names its workers but hides their state partitioning and progress model. Expand TerminalSearch's viewport and per-screen searches, generation validation, locked feed versus search-owned tick work, refresh-driven invalidation, and selected-match navigation. Follow callback-borrowed highlights through Surface's arena-backed cloning into renderer-owned message data, with counts and selected indices taking the Surface mailbox path. This compact producer-consumer scope supports balanced structure and lifecycle flows. Verified in src/terminal/search/Thread.zig, src/terminal/search/terminal.zig, src/Surface.zig and src/renderer/generic.zig.",
      "leftOut": "General rendering, shared-lock implementation, terminal storage ownership and host search UI remain external. The projection should explain search-specific copied data and result ownership, not re-expand the existing page/compression diagrams."
    }
  ]
}
```
````
