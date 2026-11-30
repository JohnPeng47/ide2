# Ghostty · step 3 canvas · Importance first · Astra/high · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/c87a92ff-848f-4359-8a6c-ef36c527ec3c.json) · Cell `a1b59284-870e-4f1b-a60f-dff9d2dbdd2c:1:alternative`

Pinned prompt **Ghostty candidate A · Importance first** (v1).

## Saved report

````
# Candidate A's

Verified the selected relationships against checkout ea8b12a8a9894b5259c441eadd8f6f0c65e215af without changing files. The candidates cover output processing, terminal storage, and keyboard input respectively. A1 ranks first because it connects the execution boundaries needed to understand how PTY bytes become renderable state without starving rendering. A2 favors locality around storage invariants; A3 follows input ownership across components. Source checks preserve the canvas's principal ownership relationships, with two important qualifications for projection: updateFrame() can mutate terminal-side viewport and animation state under the lock, and readonly filtering belongs to Surface.queueIo(), not every backend write path.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY output to frame snapshots | `exec`: L18 read_thread + quit pipe + read fd<br>`io`: L6 terminal_stream: terminal.Stream(StreamHandler); L16 terminal: terminal.Terminal [screen storage expanded below]; L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge; L37 Wakeup -> renderer.updateFrame()/drawFrame(); visibility gates work<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Screen storage and residency | `terminal`: L3 screens: ScreenSet (src/terminal/ScreenSet.zig); L20 compress(.incremental): delegates to screens.get(.primary).pages<br>`screen`: L3 pages: PageList; owns this screen's rows and history; L5 cursor: Cursor; L16 selection: ?Selection; tracked bounds in this screen's PageList; L23 no_scrollback: disables history despite PageList minimum capacity<br>`page-storage` (whole) |
| 3 | A3 | Keyboard input to PTY writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L27 io_thread: owned termio.Thread; io_thr: worker handle<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |

## 1. A1 · PTY output to frame snapshots

**Rationale.** Expose the bounded gather/parse pipeline, batch ownership, persistent parser state, terminal mutation, renderer wakeups, and demand-based mutex handoff. These form one continuous data path rather than separate threading descriptions. src/termio/Exec.zig and src/termio/Termio.zig establish the batch and parsing boundaries; src/renderer/State.zig establishes that demand counters assist scheduling while the mutex protects data. src/renderer/generic.zig splits snapshot work into beginUpdate() under the lock and endUpdate() afterward, and suppresses updates during synchronized output. Four partial spines provide composition without taking whole subsystems.

**Left out.** Subprocess startup and writes, detailed screen storage, GPU drawing internals, font-grid lifecycle, search workers, and compression scheduling. Protocol-specific handlers and inspector parsing remain secondary summaries within the selected stream and processOutput branches.

## 2. A2 · Screen storage and residency

**Rationale.** Explain how ScreenSet ownership reaches page-backed rows, how cursor and selection references survive storage changes, and how scrollback compression changes residency without changing the retained mapping. The main operations are growth/reflow, tracked-pin maintenance, compression, and restoration. src/terminal/ScreenSet.zig confirms lazy alternate-screen allocation and generation invalidation; Screen.zig confirms selection-pin ownership, including shared replacement bounds. PageList.zig distinguishes restoring page() from state-preserving borrowed or owned access and resets compression progress during resize. Terminal.zig restricts compression to primary-screen pages. This is the most local candidate, centered on one storage spine with its immediate owners and clients.

**Left out.** PTY parsing, renderer scheduling, search algorithms, input gestures, terminal editing-command semantics, saved cursor, charset handling, and Kitty protocols. Cursor styles and hyperlinks remain concise supporting state rather than separate protocol expansions.

## 3. A3 · Keyboard input to PTY writes

**Rationale.** Follow binding lookup, key-table precedence, queued sequence input, mode-aware encoding, readonly rejection, mailbox delivery, and asynchronous writes. src/Surface.zig shows that sequence termination either flushes queued requests or frees them, and encoding reads terminal modes under the shared lock. src/termio/Termio.zig and Thread.zig connect queueMessage() to mailbox draining and backend queueWrite(). src/termio/Exec.zig copies data into pooled write buffers retained until completion, explaining why allocated mailbox payloads can then be freed. This Surface-centered candidate crosses only the boundaries needed to explain input decisions and byte lifetimes.

**Left out.** Mouse reports, clipboard and paste, IME lifecycle, the binding-action catalog, PTY reads, subprocess launch, and renderer internals. IO-thread resize and selection-scroll timers remain secondary summaries; terminal modes and the shared mutex are annotated external dependencies.

## Raw selection

```json
{
  "explanation": "Verified the selected relationships against checkout ea8b12a8a9894b5259c441eadd8f6f0c65e215af without changing files. The candidates cover output processing, terminal storage, and keyboard input respectively. A1 ranks first because it connects the execution boundaries needed to understand how PTY bytes become renderable state without starving rendering. A2 favors locality around storage invariants; A3 follows input ownership across components. Source checks preserve the canvas's principal ownership relationships, with two important qualifications for projection: updateFrame() can mutate terminal-side viewport and animation state under the lock, and readonly filtering belongs to Surface.queueIo(), not every backend write path.",
  "candidates": [
    {
      "id": "A1",
      "title": "PTY output to frame snapshots",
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
            16,
            23
          ]
        },
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            30,
            37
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
      "rationale": "Expose the bounded gather/parse pipeline, batch ownership, persistent parser state, terminal mutation, renderer wakeups, and demand-based mutex handoff. These form one continuous data path rather than separate threading descriptions. src/termio/Exec.zig and src/termio/Termio.zig establish the batch and parsing boundaries; src/renderer/State.zig establishes that demand counters assist scheduling while the mutex protects data. src/renderer/generic.zig splits snapshot work into beginUpdate() under the lock and endUpdate() afterward, and suppresses updates during synchronized output. Four partial spines provide composition without taking whole subsystems.",
      "leftOut": "Subprocess startup and writes, detailed screen storage, GPU drawing internals, font-grid lifecycle, search workers, and compression scheduling. Protocol-specific handlers and inspector parsing remain secondary summaries within the selected stream and processOutput branches."
    },
    {
      "id": "A2",
      "title": "Screen storage and residency",
      "rank": 2,
      "parts": [
        {
          "diagram": "terminal",
          "whole": false,
          "lines": [
            3,
            20
          ]
        },
        {
          "diagram": "screen",
          "whole": false,
          "lines": [
            3,
            5,
            16,
            23
          ]
        },
        {
          "diagram": "page-storage",
          "whole": true,
          "lines": []
        }
      ],
      "rationale": "Explain how ScreenSet ownership reaches page-backed rows, how cursor and selection references survive storage changes, and how scrollback compression changes residency without changing the retained mapping. The main operations are growth/reflow, tracked-pin maintenance, compression, and restoration. src/terminal/ScreenSet.zig confirms lazy alternate-screen allocation and generation invalidation; Screen.zig confirms selection-pin ownership, including shared replacement bounds. PageList.zig distinguishes restoring page() from state-preserving borrowed or owned access and resets compression progress during resize. Terminal.zig restricts compression to primary-screen pages. This is the most local candidate, centered on one storage spine with its immediate owners and clients.",
      "leftOut": "PTY parsing, renderer scheduling, search algorithms, input gestures, terminal editing-command semantics, saved cursor, charset handling, and Kitty protocols. Cursor styles and hyperlinks remain concise supporting state rather than separate protocol expansions."
    },
    {
      "id": "A3",
      "title": "Keyboard input to PTY writes",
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
      "rationale": "Follow binding lookup, key-table precedence, queued sequence input, mode-aware encoding, readonly rejection, mailbox delivery, and asynchronous writes. src/Surface.zig shows that sequence termination either flushes queued requests or frees them, and encoding reads terminal modes under the shared lock. src/termio/Termio.zig and Thread.zig connect queueMessage() to mailbox draining and backend queueWrite(). src/termio/Exec.zig copies data into pooled write buffers retained until completion, explaining why allocated mailbox payloads can then be freed. This Surface-centered candidate crosses only the boundaries needed to explain input decisions and byte lifetimes.",
      "leftOut": "Mouse reports, clipboard and paste, IME lifecycle, the binding-action catalog, PTY reads, subprocess launch, and renderer internals. IO-thread resize and selection-scroll timers remain secondary summaries; terminal modes and the shared mutex are annotated external dependencies."
    }
  ]
}
```
````
