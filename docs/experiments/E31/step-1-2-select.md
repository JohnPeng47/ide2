# Ghostty · step 1 canvas · Candidate A's · Astra/high · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 1 · Select A's · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/db316dc9-2553-498c-a7f3-5c551a4b2df0.json) · Cell `8a8aef8e-51b9-4f89-acad-083755b41e84:1:alternative`

Pinned prompt **Ghostty candidate A selection** (v1).

## Saved report

````
# Candidate A's

Four candidates cover complementary gaps: output-to-snapshot concurrency, terminal storage and mutation, keyboard-to-IO routing, and shared-font replacement. A1 ranks first because it explains how the main output path stays responsive while safely sharing terminal state. Checked against commit ea8b12a8a9894b5259c441eadd8f6f0c65e215af. Important refinements for projection: the alternate screen is lazily allocated; renderer.updateFrame() can mutate viewport and animation state under the shared lock, rather than merely read it; POSIX gathering and parsing use separate workers, while Windows retains a serial read/parse path. The selected ownership relationships otherwise agree with the inspected source.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY Output to Frame Snapshot | `io`: L9 ReadThread: POSIX parse stage owns a bounded buffer pipeline; L13 terminal_stream: terminal.Stream(StreamHandler); L27 processOutput(): acquires Surface.renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Terminal Storage and State Transitions | `io`: L19 terminal: authoritative terminal.Terminal (src/terminal/Terminal.zig) |
| 3 | A3 | Keyboard Routing and IO Ownership | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L27 io_thread: owned termio.Thread; io_thr: worker handle<br>`io`: L26 mailbox: owned IO queue; config: DerivedConfig; cached size |
| 4 | A4 | Shared Fonts and Geometry Replacement | `surface`: L12 font_grid_key, font_size, font_metrics, font_size_adjusted; L14 size: renderer.Size (screen pixels, cells, padding)<br>`services`: L7 font_grid_set: owned font.SharedGridSet<br>`renderer`: L12 setFontGrid() <- renderer.Thread handles replacement message<br>`io`: L30 resize(): PTY resize + Terminal.resize() under the same mutex |

## 1. A1 · PTY Output to Frame Snapshot

**Rationale.** The main data path hides bounded-buffer ownership, backpressure, persistent parser state, renderer wakeups, and the split between locked snapshot acquisition and unlocked frame preparation. Exec.ReadThread hands batches to Termio.processOutput(); StreamHandler updates the borrowed terminal and publishes notifications; renderer.State arbitrates access; updateFrame() calls RenderState.beginUpdate() under the lock and endUpdate() afterward. src/termio/Exec.zig, src/termio/Termio.zig, src/termio/stream_handler.zig, src/renderer/State.zig and src/renderer/generic.zig confirm this connected three-diagram scope. Projection should distinguish mutex-protected data from the atomic demand/handoff scheduling heuristic, and show updateFrame's terminal mutations rather than implying a strictly read-only consumer.

**Left out.** Subprocess startup, outgoing IO writes, terminal storage internals, renderer-thread scheduling, and GPU drawing remain external endpoints. Inspector and protocol-specific branches stay secondary to the normal output path.

## 2. A2 · Terminal Storage and State Transitions

**Rationale.** The authoritative emulator is summarized without explaining how ScreenSet, Screen, PageList, cursor state and tracked selections maintain consistent positions through scrolling and resizing. src/terminal/ScreenSet.zig confirms owned screen allocations, a borrowed active pointer, lazy alternate-screen creation and generation tracking. src/terminal/Screen.zig and src/terminal/PageList.zig expose tracked pins and viewport storage; src/terminal/Terminal.zig supplies screen switching and resize orchestration, including primary reflow versus alternate non-reflow and allocation-failure recovery. This is the strongest locality-first candidate: its structure and transitions all belong beneath one existing node.

**Left out.** PTY transport, stream parsing, Surface input callbacks and renderer snapshots are outside this scope. Modes, colors, titles, charset and Kitty state remain concise context rather than exhaustive protocol expansions.

## 3. A3 · Keyboard Routing and IO Ownership

**Rationale.** The keyboard summary hides binding precedence, sequence buffering, active-table state, release suppression and the decision to consume an event or encode it. src/Surface.zig connects those decisions to mode-derived encoding options, owned WriteReq buffers, sequence flush/drop and readonly rejection with cleanup. src/termio/Termio.zig and src/termio/Thread.zig confirm queueMessage() notification and mailbox consumption, including freeing allocated writes after queueWrite(). The candidate stays centered on Surface while including the actual queue and consuming worker, making message lifetime and execution-thread boundaries explicit. Configuration, cached size and unrelated worker timers can remain compact context.

**Left out.** Mouse, clipboard and IME entry points are separate producers and are excluded. Terminal modes are borrowed encoding inputs; binding actions and backend PTY writes terminate at annotated external references rather than expanding the host or subprocess.

## 4. A4 · Shared Fonts and Geometry Replacement

**Rationale.** This cross-cutting candidate explains why changing font size is both a shared-resource handoff and a geometry transition. src/Surface.zig acquires a SharedGridSet reference, updates cell geometry, queues renderer replacement and records the new key. src/font/SharedGridSet.zig and src/font/SharedGrid.zig establish set-owned grids, reference counts, resolver ownership, caches and atlases. src/renderer/Thread.zig installs the replacement before dereferencing the old grid; src/renderer/generic.zig invalidates atlas synchronization and shaping caches. src/termio/Termio.zig resizes the PTY and terminal under the parsing mutex before notifying the renderer. Its wider composition earns its place through one concrete operation connecting every selected branch.

**Left out.** App device ownership, host window management, general configuration reload, font-shaping algorithms and GPU draw submission are excluded. Terminal reflow and worker scheduling remain external callees rather than duplicating the storage or concurrency candidates.

## Raw selection

```json
{
  "explanation": "Four candidates cover complementary gaps: output-to-snapshot concurrency, terminal storage and mutation, keyboard-to-IO routing, and shared-font replacement. A1 ranks first because it explains how the main output path stays responsive while safely sharing terminal state. Checked against commit ea8b12a8a9894b5259c441eadd8f6f0c65e215af. Important refinements for projection: the alternate screen is lazily allocated; renderer.updateFrame() can mutate viewport and animation state under the shared lock, rather than merely read it; POSIX gathering and parsing use separate workers, while Windows retains a serial read/parse path. The selected ownership relationships otherwise agree with the inspected source.",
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
      "rationale": "The main data path hides bounded-buffer ownership, backpressure, persistent parser state, renderer wakeups, and the split between locked snapshot acquisition and unlocked frame preparation. Exec.ReadThread hands batches to Termio.processOutput(); StreamHandler updates the borrowed terminal and publishes notifications; renderer.State arbitrates access; updateFrame() calls RenderState.beginUpdate() under the lock and endUpdate() afterward. src/termio/Exec.zig, src/termio/Termio.zig, src/termio/stream_handler.zig, src/renderer/State.zig and src/renderer/generic.zig confirm this connected three-diagram scope. Projection should distinguish mutex-protected data from the atomic demand/handoff scheduling heuristic, and show updateFrame's terminal mutations rather than implying a strictly read-only consumer.",
      "leftOut": "Subprocess startup, outgoing IO writes, terminal storage internals, renderer-thread scheduling, and GPU drawing remain external endpoints. Inspector and protocol-specific branches stay secondary to the normal output path."
    },
    {
      "id": "A2",
      "title": "Terminal Storage and State Transitions",
      "rank": 2,
      "parts": [
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            19
          ]
        }
      ],
      "rationale": "The authoritative emulator is summarized without explaining how ScreenSet, Screen, PageList, cursor state and tracked selections maintain consistent positions through scrolling and resizing. src/terminal/ScreenSet.zig confirms owned screen allocations, a borrowed active pointer, lazy alternate-screen creation and generation tracking. src/terminal/Screen.zig and src/terminal/PageList.zig expose tracked pins and viewport storage; src/terminal/Terminal.zig supplies screen switching and resize orchestration, including primary reflow versus alternate non-reflow and allocation-failure recovery. This is the strongest locality-first candidate: its structure and transitions all belong beneath one existing node.",
      "leftOut": "PTY transport, stream parsing, Surface input callbacks and renderer snapshots are outside this scope. Modes, colors, titles, charset and Kitty state remain concise context rather than exhaustive protocol expansions."
    },
    {
      "id": "A3",
      "title": "Keyboard Routing and IO Ownership",
      "rank": 3,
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
      "rationale": "The keyboard summary hides binding precedence, sequence buffering, active-table state, release suppression and the decision to consume an event or encode it. src/Surface.zig connects those decisions to mode-derived encoding options, owned WriteReq buffers, sequence flush/drop and readonly rejection with cleanup. src/termio/Termio.zig and src/termio/Thread.zig confirm queueMessage() notification and mailbox consumption, including freeing allocated writes after queueWrite(). The candidate stays centered on Surface while including the actual queue and consuming worker, making message lifetime and execution-thread boundaries explicit. Configuration, cached size and unrelated worker timers can remain compact context.",
      "leftOut": "Mouse, clipboard and IME entry points are separate producers and are excluded. Terminal modes are borrowed encoding inputs; binding actions and backend PTY writes terminate at annotated external references rather than expanding the host or subprocess."
    },
    {
      "id": "A4",
      "title": "Shared Fonts and Geometry Replacement",
      "rank": 4,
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
      "rationale": "This cross-cutting candidate explains why changing font size is both a shared-resource handoff and a geometry transition. src/Surface.zig acquires a SharedGridSet reference, updates cell geometry, queues renderer replacement and records the new key. src/font/SharedGridSet.zig and src/font/SharedGrid.zig establish set-owned grids, reference counts, resolver ownership, caches and atlases. src/renderer/Thread.zig installs the replacement before dereferencing the old grid; src/renderer/generic.zig invalidates atlas synchronization and shaping caches. src/termio/Termio.zig resizes the PTY and terminal under the parsing mutex before notifying the renderer. Its wider composition earns its place through one concrete operation connecting every selected branch.",
      "leftOut": "App device ownership, host window management, general configuration reload, font-shaping algorithms and GPU draw submission are excluded. Terminal reflow and worker scheduling remain external callees rather than duplicating the storage or concurrency candidates."
    }
  ]
}
```
````
