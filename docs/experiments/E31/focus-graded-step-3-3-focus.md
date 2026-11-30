# Ghostty · step 3 canvas · Centrality vs gap · Astra/high · sample 3

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/d372ec6b-e8f6-4c6f-9a50-92bd4f8afca9.json) · Cell `49732d2a-a0a9-4996-a62e-098f76ed993e:1:alternative`

Pinned prompt **Ghostty candidate A · Centrality vs gap** (v1).

## Saved report

````
# Candidate A's

Verified the pinned checkout and relevant ownership and call paths. The candidates cover frame production, mutable screen storage, keyboard delivery, and asynchronous search. Frame production ranks first because it connects the central output-to-display path while exposing synchronization and snapshot work hidden by the current summaries. Source-backed qualifications: renderer updates are not purely read-only snapshots; they consume dirty state and may scroll the viewport or advance image animations. RenderState.beginUpdate() runs under the terminal lock, while endUpdate() completes the snapshot afterward. The selected ownership boundaries otherwise agree with the inspected source.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY Output to Frames | `exec`: L18 read_thread + quit pipe + read fd<br>`io`: L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge; L36 Mailbox, event loop, wakeup/draw signals, blink/animation timers; L37 Wakeup -> renderer.updateFrame()/drawFrame(); visibility gates work; L39 draw() -> renderer.drawFrame(true), for host-driven synchronous drawing<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L4 font_shaper: owned font.Shaper; L5 Per-surface GPU frames, shaders, cells and images; L8 updateFrame(shared renderer.State); L11 drawFrame() -> selected Metal or OpenGL graphics implementation |
| 2 | A2 | Mutable Screen Storage | `screen`: L3 pages: PageList; owns this screen's rows and history; L5 cursor: Cursor; L14 saved_cursor: ?SavedCursor; saved values, not a second page cursor; L16 selection: ?Selection; tracked bounds in this screen's PageList<br>`page-storage` (whole) |
| 3 | A3 | Keyboard Events to PTY Writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L29 > drains io.mailbox; backend writes; synchronized-output timeout<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 4 | A4 | Search Across Changing Screens | `surface`: L8 surfaceMailbox(): address adapter, not a separate owned queue; L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox<br>`services`: L5 mailbox: application queue for surface-addressed messages |

## 1. A1 · PTY Output to Frames

**Rationale.** Trace bounded PTY gathering through Termio.processOutput(), renderer wakeups, demand-aware lock handoff, snapshot construction, cell shaping, and drawing. The canvas names these mechanisms but leaves buffer reuse, lock boundaries, dirty-state consumption, and update-versus-draw scheduling largely implicit. src/termio/Exec.zig, src/renderer/State.zig, src/terminal/render.zig, and src/renderer/generic.zig establish the connected path. This deliberately trades locality for an end-to-end explanation, with the shared-state and renderer nodes as its center. Windows reading and inspector parsing remain secondary branches.

**Left out.** Subprocess startup and outgoing writes; parser protocol internals; font-grid replacement and application device ownership; compression scheduling; search production. These are boundaries or independent lifecycles rather than necessary expansions of frame production.

## 2. A2 · Mutable Screen Storage

**Rationale.** Explain how Screen's cursor, saved cursor, and selection survive PageList growth, pruning, resize, and reflow. The storage composition is already detailed, but the mutation contracts connecting tracked pins, cached row/cell pointers, page-local style and hyperlink IDs, and allocation provenance are missing. src/terminal/Screen.zig shows temporary saved-cursor tracking, reference preservation, and cursor reload around resize; src/terminal/PageList.zig supplies reflow and residency behavior. Compression and preserved-page reads complete the same storage lifecycle rather than forming a separate topic. This is the most local candidate.

**Left out.** ScreenSet switching, terminal protocol dispatch, PTY resize coordination, and the renderer's compression timer. These callers can remain annotated boundaries. Character sets, keyboard flags, and image protocol state are excluded because they do not explain the selected storage invariants.

## 3. A3 · Keyboard Events to PTY Writes

**Rationale.** Follow keyCallback() through binding consumption, sequence buffering, mode-aware encoding, readonly filtering, mailbox transfer, and asynchronous backend writes. The missing explanation is both behavioral and ownership-related: queued key requests may be flushed or dropped; allocated messages are released after backend copying; Exec's pooled write buffers remain alive until completion. These relationships are verified in src/Surface.zig, src/termio/mailbox.zig, src/termio/Thread.zig, and src/termio/Exec.zig. This is a narrow cross-component flow centered on Surface's keyboard state rather than a general IO expansion.

**Left out.** Mouse reporting, clipboard and paste processing, individual binding actions, subprocess creation, and the PTY read pipeline. Terminal encoding modes and configuration remain external inputs. Non-write mailbox operations and synchronized-output timing need only brief context.

## 4. A4 · Search Across Changing Screens

**Rationale.** Expand the search worker's incremental feed/tick cycle, active-versus-history result storage, screen-generation validation, selection navigation, and publication to renderer and UI consumers. src/terminal/search/Thread.zig, terminal.zig, and screen.zig show how searching continues while screen contents change. Surface.searchCallback_() clones highlights into renderer messages and sends counts through App's surface-addressed queue, whose dispatch checks surface liveness. The candidate stays centered on the owned Search subtree while including both publication destinations, making cancellation and message ownership understandable without expanding the entire renderer.

**Left out.** General frame generation, page allocation and compression algorithms, unrelated App messages, and native search UI implementation. Terminal storage and renderer-driven search invalidation remain annotated dependencies. This ranks below the others because search is optional rather than part of every terminal interaction.

## Raw selection

```json
{
  "explanation": "Verified the pinned checkout and relevant ownership and call paths. The candidates cover frame production, mutable screen storage, keyboard delivery, and asynchronous search. Frame production ranks first because it connects the central output-to-display path while exposing synchronization and snapshot work hidden by the current summaries. Source-backed qualifications: renderer updates are not purely read-only snapshots; they consume dirty state and may scroll the viewport or advance image animations. RenderState.beginUpdate() runs under the terminal lock, while endUpdate() completes the snapshot afterward. The selected ownership boundaries otherwise agree with the inspected source.",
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
      "rationale": "Trace bounded PTY gathering through Termio.processOutput(), renderer wakeups, demand-aware lock handoff, snapshot construction, cell shaping, and drawing. The canvas names these mechanisms but leaves buffer reuse, lock boundaries, dirty-state consumption, and update-versus-draw scheduling largely implicit. src/termio/Exec.zig, src/renderer/State.zig, src/terminal/render.zig, and src/renderer/generic.zig establish the connected path. This deliberately trades locality for an end-to-end explanation, with the shared-state and renderer nodes as its center. Windows reading and inspector parsing remain secondary branches.",
      "leftOut": "Subprocess startup and outgoing writes; parser protocol internals; font-grid replacement and application device ownership; compression scheduling; search production. These are boundaries or independent lifecycles rather than necessary expansions of frame production."
    },
    {
      "id": "A2",
      "title": "Mutable Screen Storage",
      "rank": 2,
      "parts": [
        {
          "diagram": "screen",
          "whole": false,
          "lines": [
            3,
            5,
            14,
            16
          ]
        },
        {
          "diagram": "page-storage",
          "whole": true,
          "lines": []
        }
      ],
      "rationale": "Explain how Screen's cursor, saved cursor, and selection survive PageList growth, pruning, resize, and reflow. The storage composition is already detailed, but the mutation contracts connecting tracked pins, cached row/cell pointers, page-local style and hyperlink IDs, and allocation provenance are missing. src/terminal/Screen.zig shows temporary saved-cursor tracking, reference preservation, and cursor reload around resize; src/terminal/PageList.zig supplies reflow and residency behavior. Compression and preserved-page reads complete the same storage lifecycle rather than forming a separate topic. This is the most local candidate.",
      "leftOut": "ScreenSet switching, terminal protocol dispatch, PTY resize coordination, and the renderer's compression timer. These callers can remain annotated boundaries. Character sets, keyboard flags, and image protocol state are excluded because they do not explain the selected storage invariants."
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
      "rationale": "Follow keyCallback() through binding consumption, sequence buffering, mode-aware encoding, readonly filtering, mailbox transfer, and asynchronous backend writes. The missing explanation is both behavioral and ownership-related: queued key requests may be flushed or dropped; allocated messages are released after backend copying; Exec's pooled write buffers remain alive until completion. These relationships are verified in src/Surface.zig, src/termio/mailbox.zig, src/termio/Thread.zig, and src/termio/Exec.zig. This is a narrow cross-component flow centered on Surface's keyboard state rather than a general IO expansion.",
      "leftOut": "Mouse reporting, clipboard and paste processing, individual binding actions, subprocess creation, and the PTY read pipeline. Terminal encoding modes and configuration remain external inputs. Non-write mailbox operations and synchronized-output timing need only brief context."
    },
    {
      "id": "A4",
      "title": "Search Across Changing Screens",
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
        },
        {
          "diagram": "services",
          "whole": false,
          "lines": [
            5
          ]
        }
      ],
      "rationale": "Expand the search worker's incremental feed/tick cycle, active-versus-history result storage, screen-generation validation, selection navigation, and publication to renderer and UI consumers. src/terminal/search/Thread.zig, terminal.zig, and screen.zig show how searching continues while screen contents change. Surface.searchCallback_() clones highlights into renderer messages and sends counts through App's surface-addressed queue, whose dispatch checks surface liveness. The candidate stays centered on the owned Search subtree while including both publication destinations, making cancellation and message ownership understandable without expanding the entire renderer.",
      "leftOut": "General frame generation, page allocation and compression algorithms, unrelated App messages, and native search UI implementation. Terminal storage and renderer-driven search invalidation remain annotated dependencies. This ranks below the others because search is optional rather than part of every terminal interaction."
    }
  ]
}
```
````
