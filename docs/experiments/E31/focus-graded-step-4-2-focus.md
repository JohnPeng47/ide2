# Ghostty · step 4 canvas · Centrality vs gap · Astra/high · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/4399fcce-e662-4a2c-ba70-f9c1fa336aa4.json) · Cell `49732d2a-a0a9-4996-a62e-098f76ed993e:1:alternative`

Pinned prompt **Ghostty candidate A · Centrality vs gap** (v1).

## Saved report

````
# Candidate A's

Four candidates separate frame production, terminal interpretation, keyboard output, and background search. Frame production ranks first because it connects the core's authoritative state to visible output while exposing important synchronization and snapshot boundaries currently compressed into a few lines. Verification used the unchanged checkout at ea8b12a8a9894b5259c441eadd8f6f0c65e215af. Two qualifications should carry into projection: processOutput() does not hold its mutex continuously when mailbox backpressure requires temporarily releasing it; updateFrame() is not purely a reader, since it can scroll the viewport and advance image animations under the shared lock.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | Terminal State to Frames | `surface`: L30 renderer_state: owned renderer.State shared-access bridge; L36 Mailbox, event loop, wakeup/draw signals, blink/animation timers; L37 Wakeup -> renderer.updateFrame()/drawFrame(); visibility gates work; L39 draw() -> renderer.drawFrame(true), for host-driven synchronous drawing<br>`io`: L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L4 font_shaper: owned font.Shaper; L5 Per-surface GPU frames, shaders, cells and images; L8 updateFrame(shared renderer.State); L11 drawFrame() -> selected Metal or OpenGL graphics implementation |
| 2 | A2 | Bytes to Terminal Semantics | `io`: L6 terminal_stream: terminal.Stream(StreamHandler); L18 mailbox: owned termio.Mailbox; L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`terminal`: L3 screens: ScreenSet (src/terminal/ScreenSet.zig); L11 modes / flags / colors / tabstops / scrolling_region; L12 rows / cols / width_px / height_px; title / pwd; L16 Editing, screen switching, scrolling and resize operations |
| 3 | A3 | Keyboard Events to PTY Writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L29 > drains io.mailbox; backend writes; synchronized-output timeout<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 4 | A4 | Background Search and Highlights | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |

## 1. A1 · Terminal State to Frames

**Rationale.** Expose the distinction between shared emulator state, the renderer-owned RenderState snapshot, and drawable GPU data. State.zig and generic.zig establish demand-based mutex acquisition, synchronized-output suppression, beginUpdate() inside the critical section, and endUpdate() outside it before cell rebuilding. Thread.zig supplies visibility gating and scheduled update/draw execution; Surface.draw() supplies the synchronous entry. These connected parts explain both frame correctness and responsiveness under sustained output without selecting the entire Surface.

**Left out.** Font-grid replacement and App-owned graphics services remain external dependencies. PTY gathering, parser internals, compression scheduling, and search-worker internals are excluded; their interactions receive boundary annotations rather than separate expansions.

## 2. A2 · Bytes to Terminal Semantics

**Rationale.** The central interpreter is currently summarized as parser callbacks mutating an emulator. Expand retained stream state, text fast paths versus control-sequence dispatch, StreamHandler's translation into terminal operations, and the resulting cursor, screen, and mode changes. Replies and UI notifications complete the interpretation path. stream.zig, stream_handler.zig, Termio.zig, and Terminal.zig confirm this composition. Keeping the scope around Termio and Terminal permits representative operation flows without turning the projection into a protocol catalogue. Mailbox backpressure must explicitly show temporary mutex release and reacquisition.

**Left out.** Exec's PTY acquisition and write completion, renderer frame construction, and detailed page allocation/compression are excluded. Stateful graphics, clipboard, and tmux handlers remain secondary summaries within the selected stream subtree rather than receiving exhaustive protocol expansions.

## 3. A3 · Keyboard Events to PTY Writes

**Rationale.** Connect binding resolution, queued key sequences, terminal-mode-aware encoding, readonly filtering, mailbox transfer, and asynchronous backend writes. Surface.zig shows encoding options copied under the shared lock and small versus allocated WriteReq storage. Thread.zig and Exec.zig show allocated message data freed after copying into pooled write buffers, which survive until completion. This cross-component selection follows one coherent outgoing path and clarifies ownership transitions that the current canvas only names.

**Left out.** Mouse reporting, clipboard/paste processing, and the full action catalogue are excluded. Child startup, PTY reads, resize coalescing, and timer implementation remain outside scope; the selected IO-consumption node retains only a summary of its synchronized-output responsibility.

## 4. A4 · Background Search and Highlights

**Rationale.** Expand the optional worker into its search state, copied-data boundary, incremental progress, refresh, selection, and publication lifecycle. search/Thread.zig interleaves tick() with event-loop work and feeds blocked searches under the terminal mutex. TerminalSearch and ScreenSearch validate screen generations and page references; Surface.searchCallback_() clones highlights into arena-backed renderer messages while sending counts and selected indices separately. This is the most localized candidate, with a small renderer extension that completes result ownership and consumption.

**Left out.** General renderer snapshot construction, App mailbox dispatch, page-storage implementation, and compression are excluded. They remain named external boundaries. Search is useful but less central than the terminal's interpretation, input, and frame-production paths, hence its lower rank.

## Raw selection

```json
{
  "explanation": "Four candidates separate frame production, terminal interpretation, keyboard output, and background search. Frame production ranks first because it connects the core's authoritative state to visible output while exposing important synchronization and snapshot boundaries currently compressed into a few lines. Verification used the unchanged checkout at ea8b12a8a9894b5259c441eadd8f6f0c65e215af. Two qualifications should carry into projection: processOutput() does not hold its mutex continuously when mailbox backpressure requires temporarily releasing it; updateFrame() is not purely a reader, since it can scroll the viewport and advance image animations under the shared lock.",
  "candidates": [
    {
      "id": "A1",
      "title": "Terminal State to Frames",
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
            5,
            8,
            11
          ]
        }
      ],
      "rationale": "Expose the distinction between shared emulator state, the renderer-owned RenderState snapshot, and drawable GPU data. State.zig and generic.zig establish demand-based mutex acquisition, synchronized-output suppression, beginUpdate() inside the critical section, and endUpdate() outside it before cell rebuilding. Thread.zig supplies visibility gating and scheduled update/draw execution; Surface.draw() supplies the synchronous entry. These connected parts explain both frame correctness and responsiveness under sustained output without selecting the entire Surface.",
      "leftOut": "Font-grid replacement and App-owned graphics services remain external dependencies. PTY gathering, parser internals, compression scheduling, and search-worker internals are excluded; their interactions receive boundary annotations rather than separate expansions."
    },
    {
      "id": "A2",
      "title": "Bytes to Terminal Semantics",
      "rank": 2,
      "parts": [
        {
          "diagram": "io",
          "whole": false,
          "lines": [
            6,
            18,
            23
          ]
        },
        {
          "diagram": "terminal",
          "whole": false,
          "lines": [
            3,
            11,
            12,
            16
          ]
        }
      ],
      "rationale": "The central interpreter is currently summarized as parser callbacks mutating an emulator. Expand retained stream state, text fast paths versus control-sequence dispatch, StreamHandler's translation into terminal operations, and the resulting cursor, screen, and mode changes. Replies and UI notifications complete the interpretation path. stream.zig, stream_handler.zig, Termio.zig, and Terminal.zig confirm this composition. Keeping the scope around Termio and Terminal permits representative operation flows without turning the projection into a protocol catalogue. Mailbox backpressure must explicitly show temporary mutex release and reacquisition.",
      "leftOut": "Exec's PTY acquisition and write completion, renderer frame construction, and detailed page allocation/compression are excluded. Stateful graphics, clipboard, and tmux handlers remain secondary summaries within the selected stream subtree rather than receiving exhaustive protocol expansions."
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
      "rationale": "Connect binding resolution, queued key sequences, terminal-mode-aware encoding, readonly filtering, mailbox transfer, and asynchronous backend writes. Surface.zig shows encoding options copied under the shared lock and small versus allocated WriteReq storage. Thread.zig and Exec.zig show allocated message data freed after copying into pooled write buffers, which survive until completion. This cross-component selection follows one coherent outgoing path and clarifies ownership transitions that the current canvas only names.",
      "leftOut": "Mouse reporting, clipboard/paste processing, and the full action catalogue are excluded. Child startup, PTY reads, resize coalescing, and timer implementation remain outside scope; the selected IO-consumption node retains only a summary of its synchronized-output responsibility."
    },
    {
      "id": "A4",
      "title": "Background Search and Highlights",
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
      "rationale": "Expand the optional worker into its search state, copied-data boundary, incremental progress, refresh, selection, and publication lifecycle. search/Thread.zig interleaves tick() with event-loop work and feeds blocked searches under the terminal mutex. TerminalSearch and ScreenSearch validate screen generations and page references; Surface.searchCallback_() clones highlights into arena-backed renderer messages while sending counts and selected indices separately. This is the most localized candidate, with a small renderer extension that completes result ownership and consumption.",
      "leftOut": "General renderer snapshot construction, App mailbox dispatch, page-storage implementation, and compression are excluded. They remain named external boundaries. Search is useful but less central than the terminal's interpretation, input, and frame-production paths, hence its lower rank."
    }
  ]
}
```
````
