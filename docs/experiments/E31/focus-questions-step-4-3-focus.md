# Ghostty · step 4 canvas · Reader's next questions · Astra/high · sample 3

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/01a534f7-d35b-4c2b-bb6e-233a380519d6.json) · Cell `91337daa-f924-4955-acc0-f6418e948c1d:1:alternative`

Pinned prompt **Ghostty candidate A · Reader's next questions** (v1).

## Saved report

````
# Candidate A's

Verified the selected relationships against the pinned checkout without modifying it. The candidates cover frame synchronization, keyboard-to-PTY delivery, asynchronous search, and shared font replacement. Frame synchronization ranks first because it explains the central transition from mutable emulator state to independently renderable data. One important refinement: snapshot acquisition is not read-only; it consumes dirty state and can update viewport and animation state. RenderState.beginUpdate() requires terminal access, while endUpdate() completes work on snapshot-owned memory after unlocking. The other selected ownership relationships agree with the source.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | Output to Frame Snapshot | `surface`: L30 renderer_state: owned renderer.State shared-access bridge; L37 Wakeup -> renderer.updateFrame()/drawFrame(); visibility gates work<br>`io`: L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Keyboard to PTY Writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L29 > drains io.mailbox; backend writes; synchronized-output timeout<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 3 | A3 | Search Progress and Highlights | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |
| 4 | A4 | Shared Font Grid Replacement | `surface`: L12 font_grid_key, font_size, font_metrics, font_size_adjusted<br>`renderer`: L12 setFontGrid() <- renderer.Thread handles replacement message<br>`services`: L7 font_grid_set: owned font.SharedGridSet |

## 1. A1 · Output to Frame Snapshot

**Rationale.** Expose how processOutput() schedules rendering while holding the shared mutex, how demand counters and bounded handoff prevent snapshot starvation, and how updateFrame() separates terminal-dependent capture from deferred style processing and cell rebuilding. These nodes form one producer-to-snapshot path across three tightly connected spines. src/renderer/State.zig, src/termio/Termio.zig, src/renderer/Thread.zig, src/renderer/generic.zig and src/terminal/render.zig establish the locking, visibility gates, synchronized-output check and two-phase snapshot contract.

**Left out.** Exclude PTY gathering and page compression, whose mechanics are already comparatively detailed. Parser protocol internals, font resolution and GPU submission remain external dependencies; this scope explains synchronized capture and frame preparation, not every output-processing stage.

## 2. A2 · Keyboard to PTY Writes

**Rationale.** Follow one outgoing path from binding lookup and sequence buffering through mode-aware encoding, readonly filtering, mailbox delivery and asynchronous backend writes. Hidden contracts include consumed-release suppression, flushing failed sequences, small versus allocated messages, releasing the terminal mutex when mailbox backpressure would block, and copying bytes into pooled requests before message storage is freed. src/Surface.zig and src/termio/{mailbox,Thread,Termio,Exec}.zig verify these handoffs. This candidate trades some locality for a complete input-delivery story.

**Left out.** Exclude clipboard, mouse encoding, the binding-action catalog, subprocess startup and PTY reads. Terminal modes and host actions are external inputs or destinations rather than additional subsystems to expand.

## 3. A3 · Search Progress and Highlights

**Rationale.** Expand the search worker's feed/tick cycle, per-screen search state, refresh and invalidation rules, selected-match navigation, and publication of results. The key ownership boundary is between terminal access under the shared mutex, search-owned processing state, and cloned highlight arenas transferred to the renderer. src/terminal/search/Thread.zig and terminal.zig verify progress and screen-generation handling; src/Surface.zig and src/renderer/Thread.zig verify cloning, replacement and shutdown cleanup. Two neighboring spines keep this candidate localized while covering both computation and consumption.

**Left out.** Exclude general terminal storage, the renderer's full frame pipeline and application mailbox dispatch internals. Their relevant endpoints remain annotated boundaries; search totals and selected indices are included as outputs, not as an expansion of host UI.

## 4. A4 · Shared Font Grid Replacement

**Rationale.** Explain why changing one surface's font acquires another shared grid instead of resizing an existing grid, how configuration keys select reusable entries, and how renderer installation precedes release of the previous reference. Include the shared resolver/cache/atlas structure and the renderer's texture synchronization reset, shaping-cache invalidation and forced rebuild. src/font/SharedGridSet.zig, src/font/SharedGrid.zig, src/Surface.zig, src/renderer/Thread.zig and src/renderer/generic.zig verify this compact cross-component lifetime protocol.

**Left out.** Exclude graphics-device ownership, full glyph shaping and rasterization algorithms, platform font-discovery details and terminal resize/reflow. Cell-size propagation is an external consequence of replacement, not a second geometry pipeline to expand.

## Raw selection

```json
{
  "explanation": "Verified the selected relationships against the pinned checkout without modifying it. The candidates cover frame synchronization, keyboard-to-PTY delivery, asynchronous search, and shared font replacement. Frame synchronization ranks first because it explains the central transition from mutable emulator state to independently renderable data. One important refinement: snapshot acquisition is not read-only; it consumes dirty state and can update viewport and animation state. RenderState.beginUpdate() requires terminal access, while endUpdate() completes work on snapshot-owned memory after unlocking. The other selected ownership relationships agree with the source.",
  "candidates": [
    {
      "id": "A1",
      "title": "Output to Frame Snapshot",
      "rank": 1,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            30,
            37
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
            8
          ]
        }
      ],
      "rationale": "Expose how processOutput() schedules rendering while holding the shared mutex, how demand counters and bounded handoff prevent snapshot starvation, and how updateFrame() separates terminal-dependent capture from deferred style processing and cell rebuilding. These nodes form one producer-to-snapshot path across three tightly connected spines. src/renderer/State.zig, src/termio/Termio.zig, src/renderer/Thread.zig, src/renderer/generic.zig and src/terminal/render.zig establish the locking, visibility gates, synchronized-output check and two-phase snapshot contract.",
      "leftOut": "Exclude PTY gathering and page compression, whose mechanics are already comparatively detailed. Parser protocol internals, font resolution and GPU submission remain external dependencies; this scope explains synchronized capture and frame preparation, not every output-processing stage."
    },
    {
      "id": "A2",
      "title": "Keyboard to PTY Writes",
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
      "rationale": "Follow one outgoing path from binding lookup and sequence buffering through mode-aware encoding, readonly filtering, mailbox delivery and asynchronous backend writes. Hidden contracts include consumed-release suppression, flushing failed sequences, small versus allocated messages, releasing the terminal mutex when mailbox backpressure would block, and copying bytes into pooled requests before message storage is freed. src/Surface.zig and src/termio/{mailbox,Thread,Termio,Exec}.zig verify these handoffs. This candidate trades some locality for a complete input-delivery story.",
      "leftOut": "Exclude clipboard, mouse encoding, the binding-action catalog, subprocess startup and PTY reads. Terminal modes and host actions are external inputs or destinations rather than additional subsystems to expand."
    },
    {
      "id": "A3",
      "title": "Search Progress and Highlights",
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
      "rationale": "Expand the search worker's feed/tick cycle, per-screen search state, refresh and invalidation rules, selected-match navigation, and publication of results. The key ownership boundary is between terminal access under the shared mutex, search-owned processing state, and cloned highlight arenas transferred to the renderer. src/terminal/search/Thread.zig and terminal.zig verify progress and screen-generation handling; src/Surface.zig and src/renderer/Thread.zig verify cloning, replacement and shutdown cleanup. Two neighboring spines keep this candidate localized while covering both computation and consumption.",
      "leftOut": "Exclude general terminal storage, the renderer's full frame pipeline and application mailbox dispatch internals. Their relevant endpoints remain annotated boundaries; search totals and selected indices are included as outputs, not as an expansion of host UI."
    },
    {
      "id": "A4",
      "title": "Shared Font Grid Replacement",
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
          "diagram": "renderer",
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
        }
      ],
      "rationale": "Explain why changing one surface's font acquires another shared grid instead of resizing an existing grid, how configuration keys select reusable entries, and how renderer installation precedes release of the previous reference. Include the shared resolver/cache/atlas structure and the renderer's texture synchronization reset, shaping-cache invalidation and forced rebuild. src/font/SharedGridSet.zig, src/font/SharedGrid.zig, src/Surface.zig, src/renderer/Thread.zig and src/renderer/generic.zig verify this compact cross-component lifetime protocol.",
      "leftOut": "Exclude graphics-device ownership, full glyph shaping and rasterization algorithms, platform font-discovery details and terminal resize/reflow. Cell-size propagation is an external consequence of replacement, not a second geometry pipeline to expand."
    }
  ]
}
```
````
