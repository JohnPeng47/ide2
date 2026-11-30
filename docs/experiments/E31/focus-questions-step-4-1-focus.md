# Ghostty · step 4 canvas · Reader's next questions · Astra/high · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/252a830e-3c22-43e1-a601-d2ef5228bf37.json) · Cell `91337daa-f924-4955-acc0-f6418e948c1d:1:alternative`

Pinned prompt **Ghostty candidate A · Reader's next questions** (v1).

## Saved report

````
# Candidate A's

Verified the selected relationships against the pinned checkout; no files were changed. The candidates cover frame acquisition, outgoing keyboard input, asynchronous search, and shared font-grid replacement. The first ranks highest because it explains the central live-terminal-to-renderer boundary, including responsiveness under sustained output. One important refinement: updateFrame() is not purely a reader—it can scroll the viewport, advance image animations, and update search-dirty state under the shared mutex. Snapshot completion then continues outside that lock.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | Live output to frame snapshot | `surface`: L30 renderer_state: owned renderer.State shared-access bridge<br>`exec`: L23 Parse stage -> io.processOutput(batch)<br>`io`: L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L4 font_shaper: owned font.Shaper; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Keyboard input to PTY writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 3 | A3 | Search over changing terminal state | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |
| 4 | A4 | Shared font grid replacement | `surface`: L12 font_grid_key, font_size, font_metrics, font_size_adjusted<br>`services`: L7 font_grid_set: owned font.SharedGridSet<br>`renderer`: L12 setFontGrid() <- renderer.Thread handles replacement message |

## 1. A1 · Live output to frame snapshot

**Rationale.** These parts form one continuous handoff: parse a PTY batch under the shared mutex, yield to demanding readers between batches, acquire terminal data, and prepare renderable cells. The hidden mechanisms are demand/handoff counters, bounded waiting, synchronized-output gating, incremental snapshot reuse, and beginUpdate()/endUpdate() separating locked capture from unlocked processing. Verified in src/termio/Exec.zig, src/termio/Termio.zig, src/renderer/State.zig, src/renderer/generic.zig, and src/terminal/render.zig. Although cross-component, the selection stays centered on one synchronization and data-ownership boundary.

**Left out.** PTY gathering and subprocess setup, detailed escape-sequence handling, GPU submission, renderer timers, and compression scheduling. They are upstream or downstream of the selected handoff; page storage already has substantial explanation.

## 2. A2 · Keyboard input to PTY writes

**Rationale.** Expands the outgoing path from binding resolution to asynchronous write completion. Important gaps include key-table precedence, sequence buffering and flush/drop decisions, consumed-release suppression, mode-aware encoding, WriteReq ownership, readonly disposal, and mailbox backpressure. The mailbox consumer then copies bytes into stable pooled requests whose completion returns them to the pool. Verified in src/Surface.zig, src/termio/mailbox.zig, src/termio/Thread.zig, and src/termio/Exec.zig. Surface remains the anchor, with only the queue and write resources needed to explain the full ownership transfer.

**Left out.** Mouse, clipboard, IME entry points, the full binding-action catalog, child startup, and PTY reads. Terminal modes are an annotated encoding dependency rather than a separate emulator expansion.

## 3. A3 · Search over changing terminal state

**Rationale.** A compact selection covering search ownership, execution, and publication. Its projection can explain feed/tick separation, locked data acquisition versus search-owned processing, screen-generation reconciliation, active-area refresh, match selection, and callback payload cloning. Search callbacks send owned highlight data to the renderer and counts/indexes through the Surface address; renderer replacement releases prior highlight arenas. Verified in src/terminal/search/Thread.zig, src/terminal/search/terminal.zig, src/Surface.zig, and src/renderer/Thread.zig. This offers deeper concurrency and invalidation detail with only two spines.

**Left out.** General App dispatch, host search UI, complete renderer frame construction, and PageList implementation. Their interfaces remain annotated boundaries; search-specific screen validation and tracked-match lifetime stay within scope.

## 4. A4 · Shared font grid replacement

**Rationale.** Follows one resource transition across Surface, the App-owned shared-grid set, and the renderer. Hidden details include configuration/size cache identity, reference acquisition, shared resolver/cache/atlas composition, queued replacement, renderer cache invalidation, and releasing the old reference only after installation. setFontGrid() also resets atlas synchronization, shaper caches, metrics, and dirty state. Verified in src/Surface.zig, src/font/SharedGridSet.zig, src/renderer/Thread.zig, and src/renderer/generic.zig. This is a bounded lifecycle candidate rather than a general font-rendering tour.

**Left out.** The complete resize/reflow path, font-shaping algorithms, GPU device lifecycle, and platform font discovery internals. Geometry notifications remain external effects of changing cell metrics.

## Raw selection

```json
{
  "explanation": "Verified the selected relationships against the pinned checkout; no files were changed. The candidates cover frame acquisition, outgoing keyboard input, asynchronous search, and shared font-grid replacement. The first ranks highest because it explains the central live-terminal-to-renderer boundary, including responsiveness under sustained output. One important refinement: updateFrame() is not purely a reader—it can scroll the viewport, advance image animations, and update search-dirty state under the shared mutex. Snapshot completion then continues outside that lock.",
  "candidates": [
    {
      "id": "A1",
      "title": "Live output to frame snapshot",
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
          "diagram": "exec",
          "whole": false,
          "lines": [
            23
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
            8
          ]
        }
      ],
      "rationale": "These parts form one continuous handoff: parse a PTY batch under the shared mutex, yield to demanding readers between batches, acquire terminal data, and prepare renderable cells. The hidden mechanisms are demand/handoff counters, bounded waiting, synchronized-output gating, incremental snapshot reuse, and beginUpdate()/endUpdate() separating locked capture from unlocked processing. Verified in src/termio/Exec.zig, src/termio/Termio.zig, src/renderer/State.zig, src/renderer/generic.zig, and src/terminal/render.zig. Although cross-component, the selection stays centered on one synchronization and data-ownership boundary.",
      "leftOut": "PTY gathering and subprocess setup, detailed escape-sequence handling, GPU submission, renderer timers, and compression scheduling. They are upstream or downstream of the selected handoff; page storage already has substantial explanation."
    },
    {
      "id": "A2",
      "title": "Keyboard input to PTY writes",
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
      "rationale": "Expands the outgoing path from binding resolution to asynchronous write completion. Important gaps include key-table precedence, sequence buffering and flush/drop decisions, consumed-release suppression, mode-aware encoding, WriteReq ownership, readonly disposal, and mailbox backpressure. The mailbox consumer then copies bytes into stable pooled requests whose completion returns them to the pool. Verified in src/Surface.zig, src/termio/mailbox.zig, src/termio/Thread.zig, and src/termio/Exec.zig. Surface remains the anchor, with only the queue and write resources needed to explain the full ownership transfer.",
      "leftOut": "Mouse, clipboard, IME entry points, the full binding-action catalog, child startup, and PTY reads. Terminal modes are an annotated encoding dependency rather than a separate emulator expansion."
    },
    {
      "id": "A3",
      "title": "Search over changing terminal state",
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
      "rationale": "A compact selection covering search ownership, execution, and publication. Its projection can explain feed/tick separation, locked data acquisition versus search-owned processing, screen-generation reconciliation, active-area refresh, match selection, and callback payload cloning. Search callbacks send owned highlight data to the renderer and counts/indexes through the Surface address; renderer replacement releases prior highlight arenas. Verified in src/terminal/search/Thread.zig, src/terminal/search/terminal.zig, src/Surface.zig, and src/renderer/Thread.zig. This offers deeper concurrency and invalidation detail with only two spines.",
      "leftOut": "General App dispatch, host search UI, complete renderer frame construction, and PageList implementation. Their interfaces remain annotated boundaries; search-specific screen validation and tracked-match lifetime stay within scope."
    },
    {
      "id": "A4",
      "title": "Shared font grid replacement",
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
            12
          ]
        }
      ],
      "rationale": "Follows one resource transition across Surface, the App-owned shared-grid set, and the renderer. Hidden details include configuration/size cache identity, reference acquisition, shared resolver/cache/atlas composition, queued replacement, renderer cache invalidation, and releasing the old reference only after installation. setFontGrid() also resets atlas synchronization, shaper caches, metrics, and dirty state. Verified in src/Surface.zig, src/font/SharedGridSet.zig, src/renderer/Thread.zig, and src/renderer/generic.zig. This is a bounded lifecycle candidate rather than a general font-rendering tour.",
      "leftOut": "The complete resize/reflow path, font-shaping algorithms, GPU device lifecycle, and platform font discovery internals. Geometry notifications remain external effects of changing cell metrics."
    }
  ]
}
```
````
