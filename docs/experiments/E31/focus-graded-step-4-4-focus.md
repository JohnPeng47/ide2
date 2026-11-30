# Ghostty · step 4 canvas · Centrality vs gap · Astra/high · sample 4

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/24e18fb6-229a-4ed4-b34d-206c380c8252.json) · Cell `49732d2a-a0a9-4996-a62e-098f76ed993e:1:alternative`

Pinned prompt **Ghostty candidate A · Centrality vs gap** (v1).

## Saved report

````
# Candidate A's

Verified the selected relationships against the pinned checkout without changing files. These candidates cover frame production, outgoing keyboard input, and asynchronous search. Frame production ranks first because the central transition from mutable terminal state to independently drawable GPU data remains compressed into a few lines. Source checks also reveal important qualifications: updateFrame() can mutate viewport and image-animation state under the terminal lock; snapshot completion continues after unlocking; and queueIo() enforces readonly only for writes passing through that Surface gate.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | Terminal State to GPU Frames | `surface`: L30 renderer_state: owned renderer.State shared-access bridge; L36 Mailbox, event loop, wakeup/draw signals, blink/animation timers; L37 Wakeup -> renderer.updateFrame()/drawFrame(); visibility gates work; L39 draw() -> renderer.drawFrame(true), for host-driven synchronous drawing<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L4 font_shaper: owned font.Shaper; L5 Per-surface GPU frames, shaders, cells and images; L8 updateFrame(shared renderer.State); L11 drawFrame() -> selected Metal or OpenGL graphics implementation |
| 2 | A2 | Keyboard Events to PTY Writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L29 > drains io.mailbox; backend writes; synchronized-output timeout<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 3 | A3 | Asynchronous Search and Highlights | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |

## 1. A1 · Terminal State to GPU Frames

**Rationale.** Expand the shared-state bridge, render scheduling, snapshot construction, shaping, cell rebuilding, and drawing as one connected pipeline. src/renderer/generic.zig separates locked RenderState.beginUpdate() from unlocked endUpdate() and uses a distinct draw_mutex for drawable resources. src/renderer/Thread.zig adds visibility, display-realization, and vsync gates; Surface.draw() supplies a separate synchronous entry. This closely clustered selection explains both data ownership and why updating a frame differs from drawing one. Correct any implication that snapshot acquisition only reads the terminal: updateFrame() also performs viewport scrolling and image-animation advancement under the shared lock.

**Left out.** Font-grid acquisition/replacement and App device ownership remain external dependencies. Search production, PTY parsing, compression scheduling, and inspector internals are excluded; their results or borrowed pointers can be named at the relevant boundary.

## 2. A2 · Keyboard Events to PTY Writes

**Rationale.** Follow one outgoing path across three ownership boundaries: binding resolution and queued sequences, mode-dependent encoding into WriteReq, then mailbox consumption and asynchronous backend writes. src/Surface.zig contains sequence flushing/dropping, key-table handling, consumed-release suppression, and small-buffer versus allocated encoding. src/termio/Thread.zig frees allocated messages after queueWrite(); src/termio/Exec.zig copies bytes into pooled write requests retained until completion. This composition exposes why message ownership can end before the PTY write completes. Preserve the readonly qualification: the Surface gate drops its write messages, not every backend write.

**Left out.** Mouse, clipboard, IME entry points, and the action catalogue are excluded to keep a single input path. Terminal mode storage, subprocess startup, PTY reads, resize handling, and synchronized-output timers remain boundary references rather than independent expansions.

## 3. A3 · Asynchronous Search and Highlights

**Rationale.** Expand the optional search subsystem from worker ownership through incremental searching to published highlight state. src/terminal/search/Thread.zig interleaves search ticks with mailbox processing and acquires the terminal mutex when searches need feeding. The terminal and page-list search implementations use screen generations and tracked pins to handle changing storage. Surface.searchCallback_() clones highlight payloads into message-owned arenas while publishing counts and selection indices separately. This predominantly local candidate explains copied search data, invalidation, refresh, selection, and shutdown without importing the whole rendering pipeline.

**Left out.** General terminal/page ownership, compression implementation, App dispatch internals, runtime search UI, and glyph rendering are excluded. They remain named boundaries; only renderer search-match storage and its consumption need expansion.

## Raw selection

```json
{
  "explanation": "Verified the selected relationships against the pinned checkout without changing files. These candidates cover frame production, outgoing keyboard input, and asynchronous search. Frame production ranks first because the central transition from mutable terminal state to independently drawable GPU data remains compressed into a few lines. Source checks also reveal important qualifications: updateFrame() can mutate viewport and image-animation state under the terminal lock; snapshot completion continues after unlocking; and queueIo() enforces readonly only for writes passing through that Surface gate.",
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
      "rationale": "Expand the shared-state bridge, render scheduling, snapshot construction, shaping, cell rebuilding, and drawing as one connected pipeline. src/renderer/generic.zig separates locked RenderState.beginUpdate() from unlocked endUpdate() and uses a distinct draw_mutex for drawable resources. src/renderer/Thread.zig adds visibility, display-realization, and vsync gates; Surface.draw() supplies a separate synchronous entry. This closely clustered selection explains both data ownership and why updating a frame differs from drawing one. Correct any implication that snapshot acquisition only reads the terminal: updateFrame() also performs viewport scrolling and image-animation advancement under the shared lock.",
      "leftOut": "Font-grid acquisition/replacement and App device ownership remain external dependencies. Search production, PTY parsing, compression scheduling, and inspector internals are excluded; their results or borrowed pointers can be named at the relevant boundary."
    },
    {
      "id": "A2",
      "title": "Keyboard Events to PTY Writes",
      "rank": 2,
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
      "rationale": "Follow one outgoing path across three ownership boundaries: binding resolution and queued sequences, mode-dependent encoding into WriteReq, then mailbox consumption and asynchronous backend writes. src/Surface.zig contains sequence flushing/dropping, key-table handling, consumed-release suppression, and small-buffer versus allocated encoding. src/termio/Thread.zig frees allocated messages after queueWrite(); src/termio/Exec.zig copies bytes into pooled write requests retained until completion. This composition exposes why message ownership can end before the PTY write completes. Preserve the readonly qualification: the Surface gate drops its write messages, not every backend write.",
      "leftOut": "Mouse, clipboard, IME entry points, and the action catalogue are excluded to keep a single input path. Terminal mode storage, subprocess startup, PTY reads, resize handling, and synchronized-output timers remain boundary references rather than independent expansions."
    },
    {
      "id": "A3",
      "title": "Asynchronous Search and Highlights",
      "rank": 3,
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
      "rationale": "Expand the optional search subsystem from worker ownership through incremental searching to published highlight state. src/terminal/search/Thread.zig interleaves search ticks with mailbox processing and acquires the terminal mutex when searches need feeding. The terminal and page-list search implementations use screen generations and tracked pins to handle changing storage. Surface.searchCallback_() clones highlight payloads into message-owned arenas while publishing counts and selection indices separately. This predominantly local candidate explains copied search data, invalidation, refresh, selection, and shutdown without importing the whole rendering pipeline.",
      "leftOut": "General terminal/page ownership, compression implementation, App dispatch internals, runtime search UI, and glyph rendering are excluded. They remain named boundaries; only renderer search-match storage and its consumption need expansion."
    }
  ]
}
```
````
