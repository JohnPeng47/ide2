# Ghostty · step 3 canvas · Candidate A's · Astra/high · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 1 · Select A's · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/1df130a2-7dc8-444e-8988-83e19bfe0ac5.json) · Cell `8a8aef8e-51b9-4f89-acad-083755b41e84:1:alternative`

Pinned prompt **Ghostty candidate A selection** (v1).

## Saved report

````
# Candidate A's

Verified the selected relationships against the pinned checkout without modifying it. The candidates cover frame production, output parsing, keyboard delivery, and asynchronous search. Frame production ranks first because the canvas hides the critical transition from shared terminal storage to independently owned render data. Source-backed refinements: RenderState uses beginUpdate() under the shared lock and endUpdate() afterward; updateFrame() also changes terminal bookkeeping, viewport and image-animation state, so it is not purely a reader. Stream owns UTF-8 decoding state as well as Parser. Parsing acquires the shared mutex, but message helpers can temporarily release it to avoid queue deadlocks. These distinctions should be preserved in the later projection.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | Terminal State to GPU Frames | `surface`: L30 renderer_state: owned renderer.State shared-access bridge<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L4 font_shaper: owned font.Shaper; L5 Per-surface GPU frames, shaders, cells and images; L7 font_grid: borrowed SharedGrid pointer; device: App-scoped dependency; L8 updateFrame(shared renderer.State); L11 drawFrame() -> selected Metal or OpenGL graphics implementation |
| 2 | A2 | PTY Bytes to Terminal Actions | `io`: L6 terminal_stream: terminal.Stream(StreamHandler); L23 processOutput(bytes): lock borrowed renderer_state.mutex |
| 3 | A3 | Keyboard Decisions and Write Delivery | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate<br>`io`: L18 mailbox: owned termio.Mailbox |
| 4 | A4 | Incremental Search and Highlight Publication | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |

## 1. A1 · Terminal State to GPU Frames

**Rationale.** Expand the hidden ownership and synchronization boundaries: demand-aware locking, dirty-state consumption, two-phase RenderState updates, shaping, cell rebuilding and draw-state protection. These parts form one pipeline from the Surface-owned shared bridge through renderer-owned snapshots and GPU resources. src/renderer/State.zig, src/terminal/render.zig and src/renderer/generic.zig confirm the separation between terminal access and subsequent render-owned processing. This is a renderer-centered selection with only its essential Surface dependency.

**Left out.** Renderer-thread scheduling, compression, font-grid replacement and App font-cache internals are separate mechanisms. Search production, terminal storage algorithms and graphics-backend internals remain external dependencies rather than additional expansions.

## 2. A2 · PTY Bytes to Terminal Actions

**Rationale.** The canvas names parsing but hides how persistent UTF-8 and escape-sequence state turns byte batches into semantic actions. Expand Stream ownership, printable-text fast paths, handler dispatch, protocol state and outgoing reply notifications. processOutput() supplies the shared-lock entry point and inspector alternative; StreamHandler connects actions to the borrowed terminal and external mailboxes. src/terminal/stream.zig, src/termio/stream_handler.zig and src/termio/Termio.zig support this tightly local scope, including temporary unlocks when message queues would block.

**Left out.** Exec gathering and subprocess lifetime are already substantially exposed. Terminal editing and page-storage algorithms stay behind handler call boundaries. Protocol-specific command catalogs, clipboard UI and renderer scheduling are secondary or external.

## 3. A3 · Keyboard Decisions and Write Delivery

**Rationale.** Expose the decision chain hidden behind keyCallback(): sequence continuation, inner-to-outer key-table lookup, consumed-release suppression, binding fallback and mode-aware encoding. Connect queued WriteReq ownership to readonly disposal, mailbox backpressure and worker delivery. src/Surface.zig, src/input/key_encode.zig, src/termio/mailbox.zig and src/termio/Thread.zig verify these relationships. Most detail remains local to Surface; the mailbox adds the consequential cross-thread ownership boundary.

**Left out.** Mouse, paste and IME callback flows are distinct input paths. Individual binding-action implementations, general IO-worker timers and Exec asynchronous-write resources remain outside this selection.

## 4. A4 · Incremental Search and Highlight Publication

**Rationale.** Expand how search alternates locked data feeding with incremental work, reconciles screen generations, refreshes changed content and tracks selection. Follow results through searchCallback_(), which clones highlights into arena-owned renderer messages while sending counts and indices separately to Surface. src/terminal/search/Thread.zig, src/terminal/search/terminal.zig, src/Surface.zig and src/renderer/generic.zig verify this producer-consumer relationship. The scope is compact but reveals substantial hidden consistency and lifetime rules.

**Left out.** General frame construction, App dispatch and PageList allocation/compression remain outside. Renderer-maintained search dirtiness is an annotated incoming dependency, not a reason to include the entire rendering pipeline.

## Raw selection

```json
{
  "explanation": "Verified the selected relationships against the pinned checkout without modifying it. The candidates cover frame production, output parsing, keyboard delivery, and asynchronous search. Frame production ranks first because the canvas hides the critical transition from shared terminal storage to independently owned render data. Source-backed refinements: RenderState uses beginUpdate() under the shared lock and endUpdate() afterward; updateFrame() also changes terminal bookkeeping, viewport and image-animation state, so it is not purely a reader. Stream owns UTF-8 decoding state as well as Parser. Parsing acquires the shared mutex, but message helpers can temporarily release it to avoid queue deadlocks. These distinctions should be preserved in the later projection.",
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
            7,
            8,
            11
          ]
        }
      ],
      "rationale": "Expand the hidden ownership and synchronization boundaries: demand-aware locking, dirty-state consumption, two-phase RenderState updates, shaping, cell rebuilding and draw-state protection. These parts form one pipeline from the Surface-owned shared bridge through renderer-owned snapshots and GPU resources. src/renderer/State.zig, src/terminal/render.zig and src/renderer/generic.zig confirm the separation between terminal access and subsequent render-owned processing. This is a renderer-centered selection with only its essential Surface dependency.",
      "leftOut": "Renderer-thread scheduling, compression, font-grid replacement and App font-cache internals are separate mechanisms. Search production, terminal storage algorithms and graphics-backend internals remain external dependencies rather than additional expansions."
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
            23
          ]
        }
      ],
      "rationale": "The canvas names parsing but hides how persistent UTF-8 and escape-sequence state turns byte batches into semantic actions. Expand Stream ownership, printable-text fast paths, handler dispatch, protocol state and outgoing reply notifications. processOutput() supplies the shared-lock entry point and inspector alternative; StreamHandler connects actions to the borrowed terminal and external mailboxes. src/terminal/stream.zig, src/termio/stream_handler.zig and src/termio/Termio.zig support this tightly local scope, including temporary unlocks when message queues would block.",
      "leftOut": "Exec gathering and subprocess lifetime are already substantially exposed. Terminal editing and page-storage algorithms stay behind handler call boundaries. Protocol-specific command catalogs, clipboard UI and renderer scheduling are secondary or external."
    },
    {
      "id": "A3",
      "title": "Keyboard Decisions and Write Delivery",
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
      "rationale": "Expose the decision chain hidden behind keyCallback(): sequence continuation, inner-to-outer key-table lookup, consumed-release suppression, binding fallback and mode-aware encoding. Connect queued WriteReq ownership to readonly disposal, mailbox backpressure and worker delivery. src/Surface.zig, src/input/key_encode.zig, src/termio/mailbox.zig and src/termio/Thread.zig verify these relationships. Most detail remains local to Surface; the mailbox adds the consequential cross-thread ownership boundary.",
      "leftOut": "Mouse, paste and IME callback flows are distinct input paths. Individual binding-action implementations, general IO-worker timers and Exec asynchronous-write resources remain outside this selection."
    },
    {
      "id": "A4",
      "title": "Incremental Search and Highlight Publication",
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
      "rationale": "Expand how search alternates locked data feeding with incremental work, reconciles screen generations, refreshes changed content and tracks selection. Follow results through searchCallback_(), which clones highlights into arena-owned renderer messages while sending counts and indices separately to Surface. src/terminal/search/Thread.zig, src/terminal/search/terminal.zig, src/Surface.zig and src/renderer/generic.zig verify this producer-consumer relationship. The scope is compact but reveals substantial hidden consistency and lifetime rules.",
      "leftOut": "General frame construction, App dispatch and PageList allocation/compression remain outside. Renderer-maintained search dirtiness is an annotated incoming dependency, not a reason to include the entire rendering pipeline."
    }
  ]
}
```
````
