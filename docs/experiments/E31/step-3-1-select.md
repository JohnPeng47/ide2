# Ghostty · step 3 canvas · Candidate A's · Astra/high · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 1 · Select A's · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/b68ab374-fe80-41f4-a1aa-0f7c518219f6.json) · Cell `8a8aef8e-51b9-4f89-acad-083755b41e84:1:alternative`

Pinned prompt **Ghostty candidate A selection** (v1).

## Saved report

````
# Candidate A's

Checked the pinned commit and relevant sources; the checkout is unchanged. These candidates cover frame production, incoming VT processing, outgoing keyboard input, and live search. Frame production ranks first because the canvas hides both the snapshot boundary and the separate synchronization of GPU-facing state. Source-backed refinements matter: RenderState uses beginUpdate/endUpdate, snapshot acquisition consumes terminal dirty flags, and updateFrame can modify viewport and image-animation state. Parsing also is not one uninterrupted critical section: message writers can temporarily release the shared mutex under backpressure. These details should qualify the existing summaries rather than imply read-only rendering or continuous parser lock ownership.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | Terminal Snapshots to GPU Frames | `surface`: L30 renderer_state: owned renderer.State shared-access bridge<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L4 font_shaper: owned font.Shaper; L5 Per-surface GPU frames, shaders, cells and images; L7 font_grid: borrowed SharedGrid pointer; device: App-scoped dependency; L8 updateFrame(shared renderer.State); L11 drawFrame() -> selected Metal or OpenGL graphics implementation |
| 2 | A2 | VT Stream Processing and Replies | `io`: L6 terminal_stream: terminal.Stream(StreamHandler); L18 mailbox: owned termio.Mailbox; L23 processOutput(bytes): lock borrowed renderer_state.mutex |
| 3 | A3 | Keyboard Decisions to PTY Writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 4 | A4 | Live Search and Highlight Delivery | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |

## 1. A1 · Terminal Snapshots to GPU Frames

**Rationale.** The central transformation from mutable terminal storage into drawable content remains largely hidden. Expand RenderState's cached rows and dirty tracking, beginUpdate under lockDemand followed by endUpdate outside the terminal lock, shaping and cell rebuilding, and draw_mutex-protected frame submission. The shared State connects the two selected diagrams directly. src/renderer/generic.zig, src/renderer/State.zig and src/terminal/render.zig establish distinct terminal-access and draw-state boundaries. This is renderer-centered composition with a narrowly selected Surface bridge.

**Left out.** Exclude renderer-thread scheduling, font-grid replacement, App-owned font-cache internals, and terminal page storage. These are external providers or lifecycle concerns rather than the frame transformation itself. Search production and inspector internals remain external inputs.

## 2. A2 · VT Stream Processing and Replies

**Rationale.** Expand the state retained across byte batches, UTF-8 decoding versus escape parsing, printable-run fast paths, typed VT dispatch, and protocol-reply queueing. processOutput connects the owned stream and mailbox into one local subsystem. src/terminal/stream.zig and src/termio/stream_handler.zig show that Stream owns its handler and also retains UTF8Decoder state; Parser alone is not the complete decoding state. Message-writer backpressure and deferred mailbox notification explain otherwise hidden synchronization behavior. Specialized APC, DCS and clipboard handlers can remain concise branches.

**Left out.** Exclude Exec's already-expanded PTY gathering pipeline, terminal editing algorithms and page storage, resize, and downstream rendering/UI implementations. Terminal methods and external message consumers remain named boundaries, keeping this candidate focused on interpretation and dispatch.

## 3. A3 · Keyboard Decisions to PTY Writes

**Rationale.** Follow one connected outgoing path across three diagrams: binding resolution, sequence buffering and flush/drop decisions, mode-dependent key encoding, readonly filtering, mailbox consumption, and asynchronous writes. src/Surface.zig and src/input/key_encode.zig expose the hidden input state machine. src/termio/Thread.zig and src/termio/Exec.zig establish the lifetime transition from message payloads to pooled 64-byte write buffers retained until completion. This trades locality for an end-to-end explanation of both input semantics and byte ownership.

**Left out.** Exclude mouse reporting, clipboard/paste and IME callbacks, the general action catalog, terminal mode mutation, process startup, and PTY reading. IO timers and unrelated mailbox message cases remain summaries rather than becoming a general worker-thread expansion.

## 4. A4 · Live Search and Highlight Delivery

**Rationale.** The search branch names workers and callbacks but hides how results remain useful while terminal content changes. Expand TerminalSearch's per-screen searchers and generation checks, ScreenSearch's active/history split, locked feed versus unlocked tick work, selected-match tracking, and notification diffing. src/terminal/search/Thread.zig, terminal.zig and screen.zig verify this composition. Surface callbacks clone highlights into transferred arenas, while renderer mailbox handling replaces and frees previous payloads. The renderer selection closes that ownership path without taking the whole rendering pipeline.

**Left out.** Exclude general frame production, native search UI, terminal storage implementation and compression. Screen generations and tracked pins are external contracts used by search, not invitations to re-expand ScreenSet or PageList. Worker lifecycle stays concise because the existing canvas already describes stop-and-join ordering.

## Raw selection

```json
{
  "explanation": "Checked the pinned commit and relevant sources; the checkout is unchanged. These candidates cover frame production, incoming VT processing, outgoing keyboard input, and live search. Frame production ranks first because the canvas hides both the snapshot boundary and the separate synchronization of GPU-facing state. Source-backed refinements matter: RenderState uses beginUpdate/endUpdate, snapshot acquisition consumes terminal dirty flags, and updateFrame can modify viewport and image-animation state. Parsing also is not one uninterrupted critical section: message writers can temporarily release the shared mutex under backpressure. These details should qualify the existing summaries rather than imply read-only rendering or continuous parser lock ownership.",
  "candidates": [
    {
      "id": "A1",
      "title": "Terminal Snapshots to GPU Frames",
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
      "rationale": "The central transformation from mutable terminal storage into drawable content remains largely hidden. Expand RenderState's cached rows and dirty tracking, beginUpdate under lockDemand followed by endUpdate outside the terminal lock, shaping and cell rebuilding, and draw_mutex-protected frame submission. The shared State connects the two selected diagrams directly. src/renderer/generic.zig, src/renderer/State.zig and src/terminal/render.zig establish distinct terminal-access and draw-state boundaries. This is renderer-centered composition with a narrowly selected Surface bridge.",
      "leftOut": "Exclude renderer-thread scheduling, font-grid replacement, App-owned font-cache internals, and terminal page storage. These are external providers or lifecycle concerns rather than the frame transformation itself. Search production and inspector internals remain external inputs."
    },
    {
      "id": "A2",
      "title": "VT Stream Processing and Replies",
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
      "rationale": "Expand the state retained across byte batches, UTF-8 decoding versus escape parsing, printable-run fast paths, typed VT dispatch, and protocol-reply queueing. processOutput connects the owned stream and mailbox into one local subsystem. src/terminal/stream.zig and src/termio/stream_handler.zig show that Stream owns its handler and also retains UTF8Decoder state; Parser alone is not the complete decoding state. Message-writer backpressure and deferred mailbox notification explain otherwise hidden synchronization behavior. Specialized APC, DCS and clipboard handlers can remain concise branches.",
      "leftOut": "Exclude Exec's already-expanded PTY gathering pipeline, terminal editing algorithms and page storage, resize, and downstream rendering/UI implementations. Terminal methods and external message consumers remain named boundaries, keeping this candidate focused on interpretation and dispatch."
    },
    {
      "id": "A3",
      "title": "Keyboard Decisions to PTY Writes",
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
        },
        {
          "diagram": "exec",
          "whole": false,
          "lines": [
            15
          ]
        }
      ],
      "rationale": "Follow one connected outgoing path across three diagrams: binding resolution, sequence buffering and flush/drop decisions, mode-dependent key encoding, readonly filtering, mailbox consumption, and asynchronous writes. src/Surface.zig and src/input/key_encode.zig expose the hidden input state machine. src/termio/Thread.zig and src/termio/Exec.zig establish the lifetime transition from message payloads to pooled 64-byte write buffers retained until completion. This trades locality for an end-to-end explanation of both input semantics and byte ownership.",
      "leftOut": "Exclude mouse reporting, clipboard/paste and IME callbacks, the general action catalog, terminal mode mutation, process startup, and PTY reading. IO timers and unrelated mailbox message cases remain summaries rather than becoming a general worker-thread expansion."
    },
    {
      "id": "A4",
      "title": "Live Search and Highlight Delivery",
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
      "rationale": "The search branch names workers and callbacks but hides how results remain useful while terminal content changes. Expand TerminalSearch's per-screen searchers and generation checks, ScreenSearch's active/history split, locked feed versus unlocked tick work, selected-match tracking, and notification diffing. src/terminal/search/Thread.zig, terminal.zig and screen.zig verify this composition. Surface callbacks clone highlights into transferred arenas, while renderer mailbox handling replaces and frees previous payloads. The renderer selection closes that ownership path without taking the whole rendering pipeline.",
      "leftOut": "Exclude general frame production, native search UI, terminal storage implementation and compression. Screen generations and tracked pins are external contracts used by search, not invitations to re-expand ScreenSet or PageList. Worker lifecycle stays concise because the existing canvas already describes stop-and-join ordering."
    }
  ]
}
```
````
