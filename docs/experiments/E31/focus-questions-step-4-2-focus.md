# Ghostty · step 4 canvas · Reader's next questions · Astra/high · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/506d5492-d990-44d9-9fce-68c299812287.json) · Cell `91337daa-f924-4955-acc0-f6418e948c1d:1:alternative`

Pinned prompt **Ghostty candidate A · Reader's next questions** (v1).

## Saved report

````
# Candidate A's

Verified the selected scopes against the pinned checkout without modifying it. The candidates cover output/snapshot concurrency, keyboard-to-PTY delivery, incremental search, and shared-font replacement. A1 ranks first because it explains the central producer/consumer path and two distinct synchronization boundaries. Source-driven correction for A2: consumed-binding release suppression uses Keyboard.last_trigger; the canvas-listed Surface.last_binding_trigger is declared but unused. A1 should also clarify that snapshot acquisition consumes terminal dirty flags, and demand counters provide scheduling assistance—not data synchronization.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY Batches to Frame Snapshots | `exec`: L19 POSIX: ReadThread.threadMainPosix() owns Pipeline<br>`io`: L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Keyboard Routing and PTY Writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 3 | A3 | Search Across Changing Terminal State | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |
| 4 | A4 | Shared Font Grid Replacement | `surface`: L12 font_grid_key, font_size, font_metrics, font_size_adjusted<br>`services`: L7 font_grid_set: owned font.SharedGridSet<br>`renderer`: L7 font_grid: borrowed SharedGrid pointer; device: App-scoped dependency; L12 setFontGrid() <- renderer.Thread handles replacement message |

## 1. A1 · PTY Batches to Frame Snapshots

**Rationale.** Connects the POSIX gather/parse pipeline, processOutput(), shared renderer.State, and renderer-owned snapshot. Hidden mechanisms include exclusive buffer handoff, bounded backpressure, batch-boundary yielding, and RenderState.beginUpdate()/endUpdate(): terminal-dependent capture occurs under the mutex, while style completion uses snapshot-owned memory afterward. Verified in src/termio/Exec.zig, src/termio/Termio.zig, src/renderer/State.zig, src/renderer/generic.zig, and src/terminal/render.zig. This deliberately crosses four diagrams to explain one continuous path rather than expanding four independent components.

**Left out.** Subprocess startup, Windows reads, individual escape protocols, page-storage internals, renderer timers, GPU drawing, and compression scheduling. They are adjacent dependencies, not necessary to explain batch ownership and snapshot synchronization.

## 2. A2 · Keyboard Routing and PTY Writes

**Rationale.** Follows one input event through binding resolution, sequence buffering, terminal-mode encoding, readonly filtering, mailbox transfer, and asynchronous PTY writes. The important gaps are when queued sequence bytes are flushed versus discarded, how consumed presses suppress releases, and how message storage becomes pooled write buffers retained until completion. Verified in src/Surface.zig, src/termio/mailbox.zig, src/termio/Thread.zig, and src/termio/Exec.zig. Surface remains the anchor; the two downstream selections make ownership transfer explicit.

**Left out.** Mouse, clipboard/IME callbacks, inspector internals, the binding-action catalog, child startup, and output parsing. Terminal modes and runtime actions remain named external dependencies rather than separate expansions.

## 3. A3 · Search Across Changing Terminal State

**Rationale.** Expands the search worker and its directly connected highlight recipient. Hidden mechanisms include alternating unlocked search ticks with locked feeds, separate active/history/viewport searches, screen-generation reconciliation, tracked selected matches, notification deduplication, and arena-owned highlight copies transferred to the renderer. Verified in src/terminal/search/Thread.zig, src/terminal/search/terminal.zig, src/terminal/search/screen.zig, src/Surface.zig, and src/renderer/Thread.zig. This is a localized candidate with one essential cross-component handoff.

**Left out.** General renderer snapshot construction, App mailbox dispatch, host search UI, page allocation/compression, and unrelated selection gestures. These become boundary annotations; the search scope still explains how it borrows terminal storage and releases tracked references.

## 4. A4 · Shared Font Grid Replacement

**Rationale.** Connects Surface's font reference, App-owned SharedGridSet entries, and renderer-side replacement. The projection would explain configuration-keyed reuse, shared cache ownership, acquiring the replacement before publishing it, renderer cache/texture invalidation, and releasing the old reference only after installation. Verified in src/Surface.zig, src/font/SharedGridSet.zig, src/font/SharedGrid.zig, src/renderer/Thread.zig, and src/renderer/generic.zig. Its three spines form a compact resource-lifetime story rather than a general rendering survey.

**Left out.** General configuration reload, terminal resize/reflow, shaping algorithms, graphics-device internals, and frame submission. The device mentioned alongside font_grid remains a one-line external dependency; cell-size propagation is an annotated boundary.

## Raw selection

```json
{
  "explanation": "Verified the selected scopes against the pinned checkout without modifying it. The candidates cover output/snapshot concurrency, keyboard-to-PTY delivery, incremental search, and shared-font replacement. A1 ranks first because it explains the central producer/consumer path and two distinct synchronization boundaries. Source-driven correction for A2: consumed-binding release suppression uses Keyboard.last_trigger; the canvas-listed Surface.last_binding_trigger is declared but unused. A1 should also clarify that snapshot acquisition consumes terminal dirty flags, and demand counters provide scheduling assistance—not data synchronization.",
  "candidates": [
    {
      "id": "A1",
      "title": "PTY Batches to Frame Snapshots",
      "rank": 1,
      "parts": [
        {
          "diagram": "exec",
          "whole": false,
          "lines": [
            19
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
            8
          ]
        }
      ],
      "rationale": "Connects the POSIX gather/parse pipeline, processOutput(), shared renderer.State, and renderer-owned snapshot. Hidden mechanisms include exclusive buffer handoff, bounded backpressure, batch-boundary yielding, and RenderState.beginUpdate()/endUpdate(): terminal-dependent capture occurs under the mutex, while style completion uses snapshot-owned memory afterward. Verified in src/termio/Exec.zig, src/termio/Termio.zig, src/renderer/State.zig, src/renderer/generic.zig, and src/terminal/render.zig. This deliberately crosses four diagrams to explain one continuous path rather than expanding four independent components.",
      "leftOut": "Subprocess startup, Windows reads, individual escape protocols, page-storage internals, renderer timers, GPU drawing, and compression scheduling. They are adjacent dependencies, not necessary to explain batch ownership and snapshot synchronization."
    },
    {
      "id": "A2",
      "title": "Keyboard Routing and PTY Writes",
      "rank": 2,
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
      "rationale": "Follows one input event through binding resolution, sequence buffering, terminal-mode encoding, readonly filtering, mailbox transfer, and asynchronous PTY writes. The important gaps are when queued sequence bytes are flushed versus discarded, how consumed presses suppress releases, and how message storage becomes pooled write buffers retained until completion. Verified in src/Surface.zig, src/termio/mailbox.zig, src/termio/Thread.zig, and src/termio/Exec.zig. Surface remains the anchor; the two downstream selections make ownership transfer explicit.",
      "leftOut": "Mouse, clipboard/IME callbacks, inspector internals, the binding-action catalog, child startup, and output parsing. Terminal modes and runtime actions remain named external dependencies rather than separate expansions."
    },
    {
      "id": "A3",
      "title": "Search Across Changing Terminal State",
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
      "rationale": "Expands the search worker and its directly connected highlight recipient. Hidden mechanisms include alternating unlocked search ticks with locked feeds, separate active/history/viewport searches, screen-generation reconciliation, tracked selected matches, notification deduplication, and arena-owned highlight copies transferred to the renderer. Verified in src/terminal/search/Thread.zig, src/terminal/search/terminal.zig, src/terminal/search/screen.zig, src/Surface.zig, and src/renderer/Thread.zig. This is a localized candidate with one essential cross-component handoff.",
      "leftOut": "General renderer snapshot construction, App mailbox dispatch, host search UI, page allocation/compression, and unrelated selection gestures. These become boundary annotations; the search scope still explains how it borrows terminal storage and releases tracked references."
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
            7,
            12
          ]
        }
      ],
      "rationale": "Connects Surface's font reference, App-owned SharedGridSet entries, and renderer-side replacement. The projection would explain configuration-keyed reuse, shared cache ownership, acquiring the replacement before publishing it, renderer cache/texture invalidation, and releasing the old reference only after installation. Verified in src/Surface.zig, src/font/SharedGridSet.zig, src/font/SharedGrid.zig, src/renderer/Thread.zig, and src/renderer/generic.zig. Its three spines form a compact resource-lifetime story rather than a general rendering survey.",
      "leftOut": "General configuration reload, terminal resize/reflow, shaping algorithms, graphics-device internals, and frame submission. The device mentioned alongside font_grid remains a one-line external dependency; cell-size propagation is an annotated boundary."
    }
  ]
}
```
````
