# Ghostty · step 4 canvas · Candidate A's · Astra/high · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 1 · Select A's · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/44501146-f067-4342-b1ed-26e164d2bb9f.json) · Cell `8a8aef8e-51b9-4f89-acad-083755b41e84:1:alternative`

Pinned prompt **Ghostty candidate A selection** (v1).

## Saved report

````
# Candidate A's

Four independently selectable scopes, ranked by explanatory gain: frame production, output interpretation, keyboard input, and live search. Frame production ranks first because the canvas hides the crucial transition from shared mutable terminal state to independently owned render data. Checked the pinned checkout without modifying it. Source-backed qualifications for projection: updateFrame() also changes terminal bookkeeping and can scroll the viewport; parsing holds the shared mutex but mailbox backpressure can temporarily release it. These should not become read-only-snapshot or uninterrupted-lock invariants.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | Terminal state to rendered frames | `surface`: L30 renderer_state: owned renderer.State shared-access bridge<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L4 font_shaper: owned font.Shaper; L5 Per-surface GPU frames, shaders, cells and images; L8 updateFrame(shared renderer.State); L11 drawFrame() -> selected Metal or OpenGL graphics implementation |
| 2 | A2 | PTY bytes to terminal actions | `io`: L6 terminal_stream: terminal.Stream(StreamHandler); L18 mailbox: owned termio.Mailbox; L23 processOutput(bytes): lock borrowed renderer_state.mutex |
| 3 | A3 | Keyboard events to queued writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate<br>`io`: L18 mailbox: owned termio.Mailbox |
| 4 | A4 | Search over changing terminal state | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |

## 1. A1 · Terminal state to rendered frames

**Rationale.** The snapshot, shaping and GPU summaries conceal the main display pipeline. Expand shared-lock demand arbitration, RenderState-owned rows and dirty tracking, beginUpdate()/endUpdate(), selective cell rebuilding, shaping, and draw-mutex-protected frame submission. These parts connect directly through updateFrame() and drawFrame(), with one supporting Surface branch rather than the entire worker architecture. Verified in src/renderer/State.zig, src/terminal/render.zig and src/renderer/generic.zig. In particular, endUpdate() denormalizes styles after releasing the terminal lock; acquiring a snapshot is not purely observational.

**Left out.** Font-grid acquisition/replacement, application device ownership, search production and renderer-worker scheduling remain outside references. Their ownership boundaries are already explicit; including them would dilute the frame-data transformation.

## 2. A2 · PTY bytes to terminal actions

**Rationale.** This local selection connects processOutput(), its owned stream/parser/handler, and the mailbox receiving protocol replies. Hidden points include UTF-8 state across batches, printable-run versus control-sequence dispatch, stateful protocol handling, terminal mutation calls, and deferred reply notification. Expand representative dispatch paths rather than every escape sequence. Verified in src/termio/Termio.zig, src/terminal/stream.zig, src/termio/stream_handler.zig and src/termio/mailbox.zig. The stream owns its handler; the handler borrows terminal and queue endpoints. Mailbox saturation can release and reacquire the shared mutex while waiting.

**Left out.** Exec gathering and shutdown, terminal editing/storage implementations, resize, and runtime UI implementation remain external. The existing read pipeline is already detailed, while this selection targets what happens after a batch arrives.

## 3. A3 · Keyboard events to queued writes

**Rationale.** The keyboard summary hides binding precedence, sequence buffering, consumed-release suppression and terminal-mode-dependent encoding. Follow keyCallback() through maybeHandleBinding(), sequence flush/drop, encodeKeyOpts(), legacy/Kitty encoding, WriteReq allocation and queueIo() admission. The mailbox provides the ownership-transfer endpoint and backpressure behavior. This is mostly Surface-local with one directly connected queue component. Verified in src/Surface.zig, src/input/key_encode.zig, src/termio/message.zig, src/termio/mailbox.zig and src/termio/Thread.zig. Queued sequence entries own their write payloads, while binding-set pointers are borrowed.

**Left out.** Mouse, paste and clipboard paths, individual binding-action implementations, backend write buffers and subprocess lifecycle are excluded. The projection ends at mailbox delivery/consumption rather than expanding the entire PTY transport.

## 4. A4 · Search over changing terminal state

**Rationale.** Expand the search-owned state machine and its result-publication boundary: per-screen searchers plus viewport search, locked feeds versus unlocked ticks, active/history result separation, screen-generation validation, selection tracking and notification diffing. Surface callbacks clone borrowed results into arena-owned renderer messages; replacement releases the previous arena. These tightly connected parts explain correctness while output, scrolling and screen switches continue. Verified in src/terminal/search/Thread.zig, src/terminal/search/terminal.zig, src/terminal/search/screen.zig, src/Surface.zig and src/renderer/Thread.zig. This offers a narrower subsystem study than the first three candidates.

**Left out.** PageList storage/compression, general selection gestures, GPU rendering and host search UI remain external. Search's use of tracked locations and copied data belongs here, but their underlying storage implementation does not.

## Raw selection

```json
{
  "explanation": "Four independently selectable scopes, ranked by explanatory gain: frame production, output interpretation, keyboard input, and live search. Frame production ranks first because the canvas hides the crucial transition from shared mutable terminal state to independently owned render data. Checked the pinned checkout without modifying it. Source-backed qualifications for projection: updateFrame() also changes terminal bookkeeping and can scroll the viewport; parsing holds the shared mutex but mailbox backpressure can temporarily release it. These should not become read-only-snapshot or uninterrupted-lock invariants.",
  "candidates": [
    {
      "id": "A1",
      "title": "Terminal state to rendered frames",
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
      "rationale": "The snapshot, shaping and GPU summaries conceal the main display pipeline. Expand shared-lock demand arbitration, RenderState-owned rows and dirty tracking, beginUpdate()/endUpdate(), selective cell rebuilding, shaping, and draw-mutex-protected frame submission. These parts connect directly through updateFrame() and drawFrame(), with one supporting Surface branch rather than the entire worker architecture. Verified in src/renderer/State.zig, src/terminal/render.zig and src/renderer/generic.zig. In particular, endUpdate() denormalizes styles after releasing the terminal lock; acquiring a snapshot is not purely observational.",
      "leftOut": "Font-grid acquisition/replacement, application device ownership, search production and renderer-worker scheduling remain outside references. Their ownership boundaries are already explicit; including them would dilute the frame-data transformation."
    },
    {
      "id": "A2",
      "title": "PTY bytes to terminal actions",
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
      "rationale": "This local selection connects processOutput(), its owned stream/parser/handler, and the mailbox receiving protocol replies. Hidden points include UTF-8 state across batches, printable-run versus control-sequence dispatch, stateful protocol handling, terminal mutation calls, and deferred reply notification. Expand representative dispatch paths rather than every escape sequence. Verified in src/termio/Termio.zig, src/terminal/stream.zig, src/termio/stream_handler.zig and src/termio/mailbox.zig. The stream owns its handler; the handler borrows terminal and queue endpoints. Mailbox saturation can release and reacquire the shared mutex while waiting.",
      "leftOut": "Exec gathering and shutdown, terminal editing/storage implementations, resize, and runtime UI implementation remain external. The existing read pipeline is already detailed, while this selection targets what happens after a batch arrives."
    },
    {
      "id": "A3",
      "title": "Keyboard events to queued writes",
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
      "rationale": "The keyboard summary hides binding precedence, sequence buffering, consumed-release suppression and terminal-mode-dependent encoding. Follow keyCallback() through maybeHandleBinding(), sequence flush/drop, encodeKeyOpts(), legacy/Kitty encoding, WriteReq allocation and queueIo() admission. The mailbox provides the ownership-transfer endpoint and backpressure behavior. This is mostly Surface-local with one directly connected queue component. Verified in src/Surface.zig, src/input/key_encode.zig, src/termio/message.zig, src/termio/mailbox.zig and src/termio/Thread.zig. Queued sequence entries own their write payloads, while binding-set pointers are borrowed.",
      "leftOut": "Mouse, paste and clipboard paths, individual binding-action implementations, backend write buffers and subprocess lifecycle are excluded. The projection ends at mailbox delivery/consumption rather than expanding the entire PTY transport."
    },
    {
      "id": "A4",
      "title": "Search over changing terminal state",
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
      "rationale": "Expand the search-owned state machine and its result-publication boundary: per-screen searchers plus viewport search, locked feeds versus unlocked ticks, active/history result separation, screen-generation validation, selection tracking and notification diffing. Surface callbacks clone borrowed results into arena-owned renderer messages; replacement releases the previous arena. These tightly connected parts explain correctness while output, scrolling and screen switches continue. Verified in src/terminal/search/Thread.zig, src/terminal/search/terminal.zig, src/terminal/search/screen.zig, src/Surface.zig and src/renderer/Thread.zig. This offers a narrower subsystem study than the first three candidates.",
      "leftOut": "PageList storage/compression, general selection gestures, GPU rendering and host search UI remain external. Search's use of tracked locations and copied data belongs here, but their underlying storage implementation does not."
    }
  ]
}
```
````
