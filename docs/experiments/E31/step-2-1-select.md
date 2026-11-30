# Ghostty · step 2 canvas · Candidate A's · Astra/high · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 1 · Select A's · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/1007d130-a4c8-4b62-8445-ae2dd3dd8904.json) · Cell `8a8aef8e-51b9-4f89-acad-083755b41e84:1:alternative`

Pinned prompt **Ghostty candidate A selection** (v1).

## Saved report

````
# Candidate A's

Four independently selectable scopes are ranked below: frame preparation, page storage, keyboard dispatch, and asynchronous search. Frame preparation ranks first because it explains the central transition from mutable emulator state to renderer-owned data, including synchronization and incremental rebuilding currently hidden behind updateFrame(). Verified against the pinned checkout without changes. Source-backed refinements: RenderState uses beginUpdate() under the terminal lock and endUpdate() afterward; updateFrame() also changes some terminal state, so it is not purely a reader. Terminal.compress() targets primary-screen pages only. PageList.Node.owned describes page backing-memory allocation, not ownership of the node itself.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | Snapshot to renderable cells | `surface`: L30 renderer_state: owned renderer.State shared-access bridge<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L4 font_shaper: owned font.Shaper; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Page storage and cold history | `terminal`: L6 pages: PageList (src/terminal/PageList.zig); L28 compress(.incremental): works on screen page storage<br>`surface`: L38 Compression scheduler -> io.terminal incremental scrollback compression |
| 3 | A3 | Keyboard dispatch and queued writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate<br>`io`: L18 mailbox: owned termio.Mailbox |
| 4 | A4 | Incremental search and highlight delivery | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |

## 1. A1 · Snapshot to renderable cells

**Rationale.** Expand renderer.State, RenderState, font shaping, and updateFrame() as one connected preparation pipeline. Hidden essentials include demand-aware locking, synchronized-output suppression, dirty-row consumption, the beginUpdate()/endUpdate() boundary, selection/search highlighting, and incremental cell rebuilding. The shared bridge connects Surface-owned synchronization to renderer-owned snapshots without transferring terminal ownership. This stays centered on the renderer while including the synchronization contract necessary to understand it. Verified in src/renderer/State.zig, src/renderer/generic.zig, and src/terminal/render.zig.

**Left out.** GPU resource composition, drawFrame(), renderer-thread scheduling, font-grid replacement, and application services. These are downstream or external dependencies; including them would dilute the snapshot-to-cells explanation.

## 2. A2 · Page storage and cold history

**Rationale.** Expand PageList into page layout, backing-memory allocation, tracked locations, viewport positioning, and resident/compressed transitions. Its important hidden operations include reflow remapping and bounded compression with continuation markers and restoration on access. The Surface scheduler supplies the connected behavior: activity-based idle detection, nonblocking lock acquisition, and repeated incremental compression steps. Storage remains the center; scheduling is a small cooperating branch. Correct Node.owned to describe page backing memory, and show Terminal.compress() selecting only primary-screen pages. Verified in src/terminal/PageList.zig, src/terminal/page.zig, src/terminal/Terminal.zig, and src/renderer/Thread.zig.

**Left out.** ScreenSet lifecycle, Screen cursor/style management, terminal editing commands, and the complete geometry callback chain. These use page storage but are separate scopes; renderer drawing does not participate in compression ownership.

## 3. A3 · Keyboard dispatch and queued writes

**Rationale.** Explain how keyboard state chooses between bindings and terminal bytes: active sequence lookup, inner-to-outer key-table precedence, queued sequence flushing or dropping, consumed-release suppression, and mode-dependent legacy/Kitty encoding. Follow WriteReq ownership through small versus allocated buffers, the readonly gate, and Termio mailbox admission. The selected nodes form a direct input-to-queue path, mostly local to Surface with one explicit ownership handoff. Verified in src/Surface.zig, src/input/key_encode.zig, and src/termio/Termio.zig.

**Left out.** Mouse input, clipboard/IME workflows, the binding-action catalog, IO event-loop machinery, and Exec writes. These remain named boundaries rather than expanding the candidate into every input source and backend operation.

## 4. A4 · Incremental search and highlight delivery

**Rationale.** Expand search beyond its existing worker outline: per-screen searchers, generation-based validity, separate viewport/history work, locked data feeding versus unlocked search progress, refresh invalidation, and selected-match tracking. Trace callback results into cloned, arena-owned renderer messages and main-thread count/index notifications, including cleanup on shutdown. This is a cohesive optional subsystem with a narrow publication boundary. Verified in src/terminal/search/Thread.zig, src/terminal/search/terminal.zig, src/terminal/search/screen.zig, src/Surface.zig, and src/renderer/generic.zig.

**Left out.** Terminal storage implementation, general renderer snapshot/cell construction, application mailbox internals, and native search UI. Search borrows or publishes to these components; their internal ownership need not enter this scope.

## Raw selection

```json
{
  "explanation": "Four independently selectable scopes are ranked below: frame preparation, page storage, keyboard dispatch, and asynchronous search. Frame preparation ranks first because it explains the central transition from mutable emulator state to renderer-owned data, including synchronization and incremental rebuilding currently hidden behind updateFrame(). Verified against the pinned checkout without changes. Source-backed refinements: RenderState uses beginUpdate() under the terminal lock and endUpdate() afterward; updateFrame() also changes some terminal state, so it is not purely a reader. Terminal.compress() targets primary-screen pages only. PageList.Node.owned describes page backing-memory allocation, not ownership of the node itself.",
  "candidates": [
    {
      "id": "A1",
      "title": "Snapshot to renderable cells",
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
            8
          ]
        }
      ],
      "rationale": "Expand renderer.State, RenderState, font shaping, and updateFrame() as one connected preparation pipeline. Hidden essentials include demand-aware locking, synchronized-output suppression, dirty-row consumption, the beginUpdate()/endUpdate() boundary, selection/search highlighting, and incremental cell rebuilding. The shared bridge connects Surface-owned synchronization to renderer-owned snapshots without transferring terminal ownership. This stays centered on the renderer while including the synchronization contract necessary to understand it. Verified in src/renderer/State.zig, src/renderer/generic.zig, and src/terminal/render.zig.",
      "leftOut": "GPU resource composition, drawFrame(), renderer-thread scheduling, font-grid replacement, and application services. These are downstream or external dependencies; including them would dilute the snapshot-to-cells explanation."
    },
    {
      "id": "A2",
      "title": "Page storage and cold history",
      "rank": 2,
      "parts": [
        {
          "diagram": "terminal",
          "whole": false,
          "lines": [
            6,
            28
          ]
        },
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            38
          ]
        }
      ],
      "rationale": "Expand PageList into page layout, backing-memory allocation, tracked locations, viewport positioning, and resident/compressed transitions. Its important hidden operations include reflow remapping and bounded compression with continuation markers and restoration on access. The Surface scheduler supplies the connected behavior: activity-based idle detection, nonblocking lock acquisition, and repeated incremental compression steps. Storage remains the center; scheduling is a small cooperating branch. Correct Node.owned to describe page backing memory, and show Terminal.compress() selecting only primary-screen pages. Verified in src/terminal/PageList.zig, src/terminal/page.zig, src/terminal/Terminal.zig, and src/renderer/Thread.zig.",
      "leftOut": "ScreenSet lifecycle, Screen cursor/style management, terminal editing commands, and the complete geometry callback chain. These use page storage but are separate scopes; renderer drawing does not participate in compression ownership."
    },
    {
      "id": "A3",
      "title": "Keyboard dispatch and queued writes",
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
      "rationale": "Explain how keyboard state chooses between bindings and terminal bytes: active sequence lookup, inner-to-outer key-table precedence, queued sequence flushing or dropping, consumed-release suppression, and mode-dependent legacy/Kitty encoding. Follow WriteReq ownership through small versus allocated buffers, the readonly gate, and Termio mailbox admission. The selected nodes form a direct input-to-queue path, mostly local to Surface with one explicit ownership handoff. Verified in src/Surface.zig, src/input/key_encode.zig, and src/termio/Termio.zig.",
      "leftOut": "Mouse input, clipboard/IME workflows, the binding-action catalog, IO event-loop machinery, and Exec writes. These remain named boundaries rather than expanding the candidate into every input source and backend operation."
    },
    {
      "id": "A4",
      "title": "Incremental search and highlight delivery",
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
      "rationale": "Expand search beyond its existing worker outline: per-screen searchers, generation-based validity, separate viewport/history work, locked data feeding versus unlocked search progress, refresh invalidation, and selected-match tracking. Trace callback results into cloned, arena-owned renderer messages and main-thread count/index notifications, including cleanup on shutdown. This is a cohesive optional subsystem with a narrow publication boundary. Verified in src/terminal/search/Thread.zig, src/terminal/search/terminal.zig, src/terminal/search/screen.zig, src/Surface.zig, and src/renderer/generic.zig.",
      "leftOut": "Terminal storage implementation, general renderer snapshot/cell construction, application mailbox internals, and native search UI. Search borrows or publishes to these components; their internal ownership need not enter this scope."
    }
  ]
}
```
````
