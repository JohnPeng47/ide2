# Ghostty · step 3 canvas · Reader's next questions · Astra/high · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/482e9c9b-72a4-49c9-8343-02c4999ba8dc.json) · Cell `91337daa-f924-4955-acc0-f6418e948c1d:1:alternative`

Pinned prompt **Ghostty candidate A · Reader's next questions** (v1).

## Saved report

````
# Candidate A's

Four candidates cover output-to-frame handoff, keyboard-to-PTY delivery, cold-page compression, and live search. The first ranks highest because it explains the central concurrency boundary between terminal mutation and rendering. Verified against the pinned checkout without changes. Important refinements: snapshot acquisition also consumes terminal dirty state; demand counters aid scheduling rather than replace mutex synchronization; readonly filtering applies at Surface.queueIo(), not globally to backend writes.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | PTY Output to Frame Snapshot | `exec`: L19 POSIX: ReadThread.threadMainPosix() owns Pipeline<br>`io`: L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Keyboard Input to PTY Writes | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate; L29 > drains io.mailbox; backend writes; synchronized-output timeout<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 3 | A3 | Cold Scrollback Compression Lifecycle | `surface`: L38 Compression scheduler -> io.terminal incremental scrollback compression<br>`terminal`: L20 compress(.incremental): delegates to screens.get(.primary).pages<br>`page-storage`: L4 Node: prev / next / serial / owned / data; L24 viewport: active / top / pin; L29 page_compression: IncrementalCompressionState |
| 4 | A4 | Live Search and Highlight Delivery | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox |

## 1. A1 · PTY Output to Frame Snapshot

**Rationale.** Connects POSIX batch ownership and backpressure to processOutput(), shared-state arbitration, and updateFrame(). The hidden mechanisms are batch-slot release, bounded demand handoff, synchronized-output gating, and RenderState.beginUpdate()/endUpdate(): capture and dirty-state consumption under the mutex, followed by renderer-owned processing after release. This deliberately crosses components to explain one continuous central path. Verified in src/termio/Exec.zig, src/termio/Termio.zig, src/renderer/State.zig, src/renderer/generic.zig, and src/terminal/render.zig.

**Left out.** Child startup, Windows reads, detailed escape-sequence dispatch, GPU drawing, and renderer timers remain external boundaries. Font-grid and search producers are inputs to frame construction, not additional subsystems to expand.

## 2. A2 · Keyboard Input to PTY Writes

**Rationale.** Follows key-table and sequence resolution through mode-aware encoding, readonly filtering, mailbox delivery, and asynchronous backend writes. Expansion would explain consumed release events, sequence flush/drop decisions, small versus allocated payload ownership, queue-full mutex release/reacquisition, and copying into pooled Write buffers until completion. Surface provides the local anchor; the queue and Exec selections complete the ownership handoffs. Verified in src/Surface.zig, src/termio/mailbox.zig, src/termio/message.zig, src/termio/Thread.zig, src/termio/Termio.zig, and src/termio/Exec.zig.

**Left out.** Clipboard, IME, mouse encoding, child startup, and the catalogue of binding actions are excluded. Resize and synchronized-output handling are secondary summaries within the selected IO-consumer node, not separate expansions.

## 3. A3 · Cold Scrollback Compression Lifecycle

**Rationale.** Centers on PageList node residency, with the scheduler and primary-screen delegation supplying its execution path. Hidden details include activity-based idle scheduling, nonblocking lock acquisition, viewport exclusion, serial-based continuation, bounded candidate inspection, verification passes, and committing compressed storage only after successful decommit. Restoration and pagePreservingState() expose distinct borrowed versus owned access contracts. Verified in src/renderer/Thread.zig, src/terminal/Terminal.zig, src/terminal/PageList.zig, and src/terminal/compress/Page.zig.

**Left out.** General reflow, selection-pin maintenance, pool internals, and screen lifecycle stay outside. Resident page tables remain concise structural context; this candidate expands residency transitions rather than terminal editing or LZ4 implementation details.

## 4. A4 · Live Search and Highlight Delivery

**Rationale.** A tightly localized candidate around Surface.Search and its renderer-facing results. Expansion would explain lazy worker creation, needle replacement, interleaved search ticks and mailbox processing, locked data feeds, active/history result separation, screen-generation reconciliation, tracked selection, and cloned highlight payload ownership. The renderer node completes delivery and replacement of published results without importing the entire rendering pipeline. Verified in src/Surface.zig, src/terminal/search/Thread.zig, src/terminal/search/terminal.zig, src/terminal/search/screen.zig, and src/renderer/Thread.zig.

**Left out.** App mailbox dispatch and native search UI remain annotated external consumers. General frame construction, page compression, and storage mutation are excluded; search explains only how it observes and survives their changes.

## Raw selection

```json
{
  "explanation": "Four candidates cover output-to-frame handoff, keyboard-to-PTY delivery, cold-page compression, and live search. The first ranks highest because it explains the central concurrency boundary between terminal mutation and rendering. Verified against the pinned checkout without changes. Important refinements: snapshot acquisition also consumes terminal dirty state; demand counters aid scheduling rather than replace mutex synchronization; readonly filtering applies at Surface.queueIo(), not globally to backend writes.",
  "candidates": [
    {
      "id": "A1",
      "title": "PTY Output to Frame Snapshot",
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
      "rationale": "Connects POSIX batch ownership and backpressure to processOutput(), shared-state arbitration, and updateFrame(). The hidden mechanisms are batch-slot release, bounded demand handoff, synchronized-output gating, and RenderState.beginUpdate()/endUpdate(): capture and dirty-state consumption under the mutex, followed by renderer-owned processing after release. This deliberately crosses components to explain one continuous central path. Verified in src/termio/Exec.zig, src/termio/Termio.zig, src/renderer/State.zig, src/renderer/generic.zig, and src/terminal/render.zig.",
      "leftOut": "Child startup, Windows reads, detailed escape-sequence dispatch, GPU drawing, and renderer timers remain external boundaries. Font-grid and search producers are inputs to frame construction, not additional subsystems to expand."
    },
    {
      "id": "A2",
      "title": "Keyboard Input to PTY Writes",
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
      "rationale": "Follows key-table and sequence resolution through mode-aware encoding, readonly filtering, mailbox delivery, and asynchronous backend writes. Expansion would explain consumed release events, sequence flush/drop decisions, small versus allocated payload ownership, queue-full mutex release/reacquisition, and copying into pooled Write buffers until completion. Surface provides the local anchor; the queue and Exec selections complete the ownership handoffs. Verified in src/Surface.zig, src/termio/mailbox.zig, src/termio/message.zig, src/termio/Thread.zig, src/termio/Termio.zig, and src/termio/Exec.zig.",
      "leftOut": "Clipboard, IME, mouse encoding, child startup, and the catalogue of binding actions are excluded. Resize and synchronized-output handling are secondary summaries within the selected IO-consumer node, not separate expansions."
    },
    {
      "id": "A3",
      "title": "Cold Scrollback Compression Lifecycle",
      "rank": 3,
      "parts": [
        {
          "diagram": "surface",
          "whole": false,
          "lines": [
            38
          ]
        },
        {
          "diagram": "terminal",
          "whole": false,
          "lines": [
            20
          ]
        },
        {
          "diagram": "page-storage",
          "whole": false,
          "lines": [
            4,
            24,
            29
          ]
        }
      ],
      "rationale": "Centers on PageList node residency, with the scheduler and primary-screen delegation supplying its execution path. Hidden details include activity-based idle scheduling, nonblocking lock acquisition, viewport exclusion, serial-based continuation, bounded candidate inspection, verification passes, and committing compressed storage only after successful decommit. Restoration and pagePreservingState() expose distinct borrowed versus owned access contracts. Verified in src/renderer/Thread.zig, src/terminal/Terminal.zig, src/terminal/PageList.zig, and src/terminal/compress/Page.zig.",
      "leftOut": "General reflow, selection-pin maintenance, pool internals, and screen lifecycle stay outside. Resident page tables remain concise structural context; this candidate expands residency transitions rather than terminal editing or LZ4 implementation details."
    },
    {
      "id": "A4",
      "title": "Live Search and Highlight Delivery",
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
      "rationale": "A tightly localized candidate around Surface.Search and its renderer-facing results. Expansion would explain lazy worker creation, needle replacement, interleaved search ticks and mailbox processing, locked data feeds, active/history result separation, screen-generation reconciliation, tracked selection, and cloned highlight payload ownership. The renderer node completes delivery and replacement of published results without importing the entire rendering pipeline. Verified in src/Surface.zig, src/terminal/search/Thread.zig, src/terminal/search/terminal.zig, src/terminal/search/screen.zig, and src/renderer/Thread.zig.",
      "leftOut": "App mailbox dispatch and native search UI remain annotated external consumers. General frame construction, page compression, and storage mutation are excluded; search explains only how it observes and survives their changes."
    }
  ]
}
```
````
