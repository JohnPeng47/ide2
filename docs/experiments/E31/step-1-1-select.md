# Ghostty · step 1 canvas · Candidate A's · Astra/high · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 1 · Select A's · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/cbb8a458-0190-4828-806c-1621f7e5083b.json) · Cell `8a8aef8e-51b9-4f89-acad-083755b41e84:1:alternative`

Pinned prompt **Ghostty candidate A selection** (v1).

## Saved report

````
# Candidate A's

Verified the selected relationships against checkout ea8b12a8a9894b5259c441eadd8f6f0c65e215af without modifying it. The candidates cover output-to-snapshot concurrency, keyboard-to-IO dispatch, shared-font replacement and resizing, and asynchronous search. The first ranks highest because it exposes the synchronization boundary connecting terminal output to responsive rendering. Two source-backed qualifications matter: RenderState updates are incremental and split into beginUpdate/endUpdate, not whole-terminal cloning; updateFrame can also mutate viewport and image-animation state under the shared lock, so the renderer is not strictly a read-only terminal consumer.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY Output to Frame Snapshot | `io`: L9 ReadThread: POSIX parse stage owns a bounded buffer pipeline; L13 terminal_stream: terminal.Stream(StreamHandler); L27 processOutput(): acquires Surface.renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Keyboard Dispatch and IO Ownership | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L27 io_thread: owned termio.Thread; io_thr: worker handle<br>`io`: L26 mailbox: owned IO queue; config: DerivedConfig; cached size |
| 3 | A3 | Shared Fonts and Geometry Changes | `surface`: L12 font_grid_key, font_size, font_metrics, font_size_adjusted; L14 size: renderer.Size (screen pixels, cells, padding)<br>`services`: L7 font_grid_set: owned font.SharedGridSet<br>`renderer`: L12 setFontGrid() <- renderer.Thread handles replacement message<br>`io`: L30 resize(): PTY resize + Terminal.resize() under the same mutex |
| 4 | A4 | Asynchronous Search and Highlight Handoff | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |

## 1. A1 · PTY Output to Frame Snapshot

**Rationale.** The canvas hides buffer ownership, backpressure, parser continuity and the division between locked snapshot acquisition and unlocked frame preparation. These parts form one connected path: ReadThread batches bytes, processOutput locks shared state and invokes terminal_stream, and updateFrame acquires that same lock through lockDemand. src/termio/Exec.zig confirms rotating POSIX buffers and batch-boundary yieldToDemand; src/renderer/State.zig defines demand handoff; src/terminal/render.zig and src/renderer/generic.zig establish two-phase incremental snapshots. This deliberately crosses three diagrams to explain one central concurrency boundary.

**Left out.** Subprocess startup and exit, terminal grid/storage internals, renderer scheduling, GPU drawing and font services remain external boundaries. They are not needed to explain byte ownership, terminal-lock contention and snapshot preparation.

## 2. A2 · Keyboard Dispatch and IO Ownership

**Rationale.** The keyboard summary conceals binding precedence, sequence buffering, release suppression and mode-dependent encoding. src/Surface.zig connects these decisions to small or allocated WriteReq values, sequence flush/drop behavior and the readonly queueIo gate. src/termio/Thread.zig shows mailbox consumption, queueWrite calls and allocated-payload cleanup, including shutdown draining. Centering the selection on Surface keeps the input state machine local while including the queue owner makes cross-thread payload lifetime explicit. Worker timers and configuration can remain secondary summaries.

**Left out.** Mouse, clipboard and IME entry points are excluded because they introduce different input protocols. Backend write-stream internals, binding action implementations and terminal-mode mutation remain named external dependencies.

## 3. A3 · Shared Fonts and Geometry Changes

**Rationale.** These parts connect shared resource ownership to a visible state transition. src/font/SharedGridSet.zig establishes set-owned, reference-counted grids; Surface.setFontSize acquires a grid, changes cell geometry and queues replacement; renderer.Thread installs it before dereferencing the old key. GenericRenderer.setFontGrid invalidates atlas synchronization and shaping caches. Termio.resize holds the terminal lock across PTY notification and terminal resizing, preventing redraw bytes from being parsed against old dimensions. This broader composition explains why changing font size is more than replacing a pointer.

**Left out.** Font shaping algorithms, GPU draw submission, App device ownership and general configuration replacement are excluded. IO resize coalescing and host window actions remain boundary annotations rather than reasons to select entire worker or runtime subtrees.

## 4. A4 · Asynchronous Search and Highlight Handoff

**Rationale.** The existing search subtree names its components but hides how incremental work, refresh and result ownership interact. src/terminal/search/Thread.zig interleaves search ticks with mailbox processing, feeds terminal data under the shared mutex and diffs notifications. Surface.searchCallback_ clones callback-scoped highlights into arenas for renderer messages; src/renderer/Thread.zig releases previous highlight arenas when replacing results. This compact two-diagram selection can explain query changes, selected matches, publication and shutdown without expanding the entire terminal or renderer.

**Left out.** Terminal page storage, shared-lock implementation, general renderer frame construction and App mailbox dispatch remain external. Match-count UI actions are outputs of this scope, not a reason to include host services.

## Raw selection

```json
{
  "explanation": "Verified the selected relationships against checkout ea8b12a8a9894b5259c441eadd8f6f0c65e215af without modifying it. The candidates cover output-to-snapshot concurrency, keyboard-to-IO dispatch, shared-font replacement and resizing, and asynchronous search. The first ranks highest because it exposes the synchronization boundary connecting terminal output to responsive rendering. Two source-backed qualifications matter: RenderState updates are incremental and split into beginUpdate/endUpdate, not whole-terminal cloning; updateFrame can also mutate viewport and image-animation state under the shared lock, so the renderer is not strictly a read-only terminal consumer.",
  "candidates": [
    {
      "id": "A1",
      "title": "PTY Output to Frame Snapshot",
      "rank": 1,
      "parts": [
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            9,
            13,
            27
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
      "rationale": "The canvas hides buffer ownership, backpressure, parser continuity and the division between locked snapshot acquisition and unlocked frame preparation. These parts form one connected path: ReadThread batches bytes, processOutput locks shared state and invokes terminal_stream, and updateFrame acquires that same lock through lockDemand. src/termio/Exec.zig confirms rotating POSIX buffers and batch-boundary yieldToDemand; src/renderer/State.zig defines demand handoff; src/terminal/render.zig and src/renderer/generic.zig establish two-phase incremental snapshots. This deliberately crosses three diagrams to explain one central concurrency boundary.",
      "leftOut": "Subprocess startup and exit, terminal grid/storage internals, renderer scheduling, GPU drawing and font services remain external boundaries. They are not needed to explain byte ownership, terminal-lock contention and snapshot preparation."
    },
    {
      "id": "A2",
      "title": "Keyboard Dispatch and IO Ownership",
      "rank": 2,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            16,
            24,
            27
          ]
        },
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            26
          ]
        }
      ],
      "rationale": "The keyboard summary conceals binding precedence, sequence buffering, release suppression and mode-dependent encoding. src/Surface.zig connects these decisions to small or allocated WriteReq values, sequence flush/drop behavior and the readonly queueIo gate. src/termio/Thread.zig shows mailbox consumption, queueWrite calls and allocated-payload cleanup, including shutdown draining. Centering the selection on Surface keeps the input state machine local while including the queue owner makes cross-thread payload lifetime explicit. Worker timers and configuration can remain secondary summaries.",
      "leftOut": "Mouse, clipboard and IME entry points are excluded because they introduce different input protocols. Backend write-stream internals, binding action implementations and terminal-mode mutation remain named external dependencies."
    },
    {
      "id": "A3",
      "title": "Shared Fonts and Geometry Changes",
      "rank": 3,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            12,
            14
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
        },
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            30
          ]
        }
      ],
      "rationale": "These parts connect shared resource ownership to a visible state transition. src/font/SharedGridSet.zig establishes set-owned, reference-counted grids; Surface.setFontSize acquires a grid, changes cell geometry and queues replacement; renderer.Thread installs it before dereferencing the old key. GenericRenderer.setFontGrid invalidates atlas synchronization and shaping caches. Termio.resize holds the terminal lock across PTY notification and terminal resizing, preventing redraw bytes from being parsed against old dimensions. This broader composition explains why changing font size is more than replacing a pointer.",
      "leftOut": "Font shaping algorithms, GPU draw submission, App device ownership and general configuration replacement are excluded. IO resize coalescing and host window actions remain boundary annotations rather than reasons to select entire worker or runtime subtrees."
    },
    {
      "id": "A4",
      "title": "Asynchronous Search and Highlight Handoff",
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
      "rationale": "The existing search subtree names its components but hides how incremental work, refresh and result ownership interact. src/terminal/search/Thread.zig interleaves search ticks with mailbox processing, feeds terminal data under the shared mutex and diffs notifications. Surface.searchCallback_ clones callback-scoped highlights into arenas for renderer messages; src/renderer/Thread.zig releases previous highlight arenas when replacing results. This compact two-diagram selection can explain query changes, selected matches, publication and shutdown without expanding the entire terminal or renderer.",
      "leftOut": "Terminal page storage, shared-lock implementation, general renderer frame construction and App mailbox dispatch remain external. Match-count UI actions are outputs of this scope, not a reason to include host services."
    }
  ]
}
```
````
