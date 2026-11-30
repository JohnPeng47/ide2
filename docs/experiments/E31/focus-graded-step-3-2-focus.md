# Ghostty · step 3 canvas · Centrality vs gap · Astra/high · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/ac8bec40-56b2-4668-8526-51f3bbd0d309.json) · Cell `49732d2a-a0a9-4996-a62e-098f76ed993e:1:alternative`

Pinned prompt **Ghostty candidate A · Centrality vs gap** (v1).

## Saved report

````
# Candidate A's

Four candidates separate output rendering, mutable screen storage, keyboard writes, and asynchronous search. Output rendering ranks first because it connects the core execution path while exposing consequential gaps in scheduling, lock boundaries, and snapshot construction. Checked the pinned checkout without changes. The selected ownership boundaries agree with the source. Important refinements: PTY parsing runs in Exec's reader, not the IO mailbox worker; demand counters aid scheduling but the mutex protects data; renderer snapshot acquisition also consumes dirty state and can mutate viewport/image state.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY Output to Frames | `exec`: L18 read_thread + quit pipe + read fd<br>`io`: L6 terminal_stream: terminal.Stream(StreamHandler); L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge; L36 Mailbox, event loop, wakeup/draw signals, blink/animation timers; L37 Wakeup -> renderer.updateFrame()/drawFrame(); visibility gates work; L39 draw() -> renderer.drawFrame(true), for host-driven synchronous drawing<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L4 font_shaper: owned font.Shaper; L5 Per-surface GPU frames, shaders, cells and images; L8 updateFrame(shared renderer.State); L11 drawFrame() -> selected Metal or OpenGL graphics implementation |
| 2 | A2 | Screen Storage Under Mutation | `screen`: L3 pages: PageList; owns this screen's rows and history; L5 cursor: Cursor; L16 selection: ?Selection; tracked bounds in this screen's PageList<br>`page-storage` (whole) |
| 3 | A3 | Keyboard Events to PTY Writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L29 > drains io.mailbox; backend writes; synchronized-output timeout<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 4 | A4 | Asynchronous Search and Highlights | `surface`: L8 surfaceMailbox(): address adapter, not a separate owned queue; L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |

## 1. A1 · PTY Output to Frames

**Rationale.** Follow one central data path: gathered PTY buffers -> processOutput()/StreamHandler -> shared terminal state -> renderer wakeup -> snapshot, shaping and drawing. The current canvas omits buffer handoff, latency/backpressure decisions, synchronized-output gating, and the split between RenderState.beginUpdate() under the mutex and endUpdate() afterward. Exec.zig, Termio.zig, renderer/State.zig, renderer/Thread.zig, generic.zig and terminal/render.zig confirm these connections. This is the broadest candidate, but every selected part participates in producing a frame.

**Left out.** Child launch, outgoing writes, compression scheduling, font-grid replacement, and search production remain external boundaries. Protocol-specific stream handlers and platform graphics details should remain secondary rather than dominate the projection.

## 2. A2 · Screen Storage Under Mutation

**Rationale.** The canvas describes storage composition well but leaves its mutation rules largely implicit. Expand how growth, pruning and resize/reflow preserve or relocate tracked cursor, selection and viewport positions; then explain compression and restoration without confusing resident pointers with stable logical locations. Screen.zig and PageList.zig confirm that PageList allocates tracked pins, resize invalidates viewport-offset caching and resets compression progress, and pagePreservingState() either borrows resident storage or returns an owned decoded copy. This candidate stays tightly localized around the core storage owner and its immediate clients.

**Left out.** Terminal screen switching, PTY resize coordination, renderer compression timers, search algorithms, saved-cursor values and graphics storage are excluded. Their relationships can be annotated without expanding their independent lifecycles.

## 3. A3 · Keyboard Events to PTY Writes

**Rationale.** Connect binding resolution and queued key sequences to mode-aware encoding, readonly filtering, mailbox consumption and asynchronous writes. Hidden ownership transitions are particularly valuable: encodeKey() produces inline or allocated requests, the IO worker releases allocated message bytes after queueWrite(), and Exec copies bytes into pooled pointer-stable Write objects retained until completion. Surface.zig, Termio.zig, termio/Thread.zig and Exec.zig verify this chain. The selection crosses three diagrams but follows a single outgoing operation rather than collecting unrelated input features.

**Left out.** Mouse reporting, clipboard/paste, IME callbacks, individual binding actions, process startup and PTY reading are excluded. Terminal modes and configuration remain external inputs to encoding and binding lookup.

## 4. A4 · Asynchronous Search and Highlights

**Rationale.** Expand the compact search branch into its worker lifecycle, incremental search state and result publication. terminal/search/Thread.zig interleaves search ticks with event-loop work and locks when feeding terminal data; pagelist.zig distinguishes locked feeding from searching copied data. Surface.searchCallback_() clones highlights into message-owned arenas, while renderer/Thread.zig replaces and frees previous results. Counts and selection indices instead travel through the Surface address adapter. This is a smaller, cohesive candidate with clear ownership and concurrency lessons, ranked below the main read/write and storage paths.

**Left out.** General rendering, App dispatch internals, terminal storage implementation and unrelated Surface messages are excluded. Screen generations and tracked-pin validation should be explained only as dependencies of search correctness, not expanded into a second storage canvas.

## Raw selection

```json
{
  "explanation": "Four candidates separate output rendering, mutable screen storage, keyboard writes, and asynchronous search. Output rendering ranks first because it connects the core execution path while exposing consequential gaps in scheduling, lock boundaries, and snapshot construction. Checked the pinned checkout without changes. The selected ownership boundaries agree with the source. Important refinements: PTY parsing runs in Exec's reader, not the IO mailbox worker; demand counters aid scheduling but the mutex protects data; renderer snapshot acquisition also consumes dirty state and can mutate viewport/image state.",
  "candidates": [
    {
      "id": "A1",
      "title": "PTY Output to Frames",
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
            23
          ]
        },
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
      "rationale": "Follow one central data path: gathered PTY buffers -> processOutput()/StreamHandler -> shared terminal state -> renderer wakeup -> snapshot, shaping and drawing. The current canvas omits buffer handoff, latency/backpressure decisions, synchronized-output gating, and the split between RenderState.beginUpdate() under the mutex and endUpdate() afterward. Exec.zig, Termio.zig, renderer/State.zig, renderer/Thread.zig, generic.zig and terminal/render.zig confirm these connections. This is the broadest candidate, but every selected part participates in producing a frame.",
      "leftOut": "Child launch, outgoing writes, compression scheduling, font-grid replacement, and search production remain external boundaries. Protocol-specific stream handlers and platform graphics details should remain secondary rather than dominate the projection."
    },
    {
      "id": "A2",
      "title": "Screen Storage Under Mutation",
      "rank": 2,
      "parts": [
        {
          "diagram": "screen",
          "whole": false,
          "lines": [
            3,
            5,
            16
          ]
        },
        {
          "diagram": "page-storage",
          "whole": true,
          "lines": []
        }
      ],
      "rationale": "The canvas describes storage composition well but leaves its mutation rules largely implicit. Expand how growth, pruning and resize/reflow preserve or relocate tracked cursor, selection and viewport positions; then explain compression and restoration without confusing resident pointers with stable logical locations. Screen.zig and PageList.zig confirm that PageList allocates tracked pins, resize invalidates viewport-offset caching and resets compression progress, and pagePreservingState() either borrows resident storage or returns an owned decoded copy. This candidate stays tightly localized around the core storage owner and its immediate clients.",
      "leftOut": "Terminal screen switching, PTY resize coordination, renderer compression timers, search algorithms, saved-cursor values and graphics storage are excluded. Their relationships can be annotated without expanding their independent lifecycles."
    },
    {
      "id": "A3",
      "title": "Keyboard Events to PTY Writes",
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
      "rationale": "Connect binding resolution and queued key sequences to mode-aware encoding, readonly filtering, mailbox consumption and asynchronous writes. Hidden ownership transitions are particularly valuable: encodeKey() produces inline or allocated requests, the IO worker releases allocated message bytes after queueWrite(), and Exec copies bytes into pooled pointer-stable Write objects retained until completion. Surface.zig, Termio.zig, termio/Thread.zig and Exec.zig verify this chain. The selection crosses three diagrams but follows a single outgoing operation rather than collecting unrelated input features.",
      "leftOut": "Mouse reporting, clipboard/paste, IME callbacks, individual binding actions, process startup and PTY reading are excluded. Terminal modes and configuration remain external inputs to encoding and binding lookup."
    },
    {
      "id": "A4",
      "title": "Asynchronous Search and Highlights",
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
      "rationale": "Expand the compact search branch into its worker lifecycle, incremental search state and result publication. terminal/search/Thread.zig interleaves search ticks with event-loop work and locks when feeding terminal data; pagelist.zig distinguishes locked feeding from searching copied data. Surface.searchCallback_() clones highlights into message-owned arenas, while renderer/Thread.zig replaces and frees previous results. Counts and selection indices instead travel through the Surface address adapter. This is a smaller, cohesive candidate with clear ownership and concurrency lessons, ranked below the main read/write and storage paths.",
      "leftOut": "General rendering, App dispatch internals, terminal storage implementation and unrelated Surface messages are excluded. Screen generations and tracked-pin validation should be explained only as dependencies of search correctness, not expanded into a second storage canvas."
    }
  ]
}
```
````
