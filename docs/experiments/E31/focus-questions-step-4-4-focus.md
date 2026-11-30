# Ghostty · step 4 canvas · Reader's next questions · Astra/high · sample 4

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 2 · Focus variants · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/d7a335cc-89d6-4958-ade2-60df0acbfe4d.json) · Cell `91337daa-f924-4955-acc0-f6418e948c1d:1:alternative`

Pinned prompt **Ghostty candidate A · Reader's next questions** (v1).

## Saved report

````
# Candidate A's

Four candidates cover distinct gaps: output-to-frame synchronization, keyboard-to-PTY delivery, asynchronous search, and shared-font replacement. The first ranks highest because it explains the central transition from mutable emulator state to renderable data, including progress under sustained output. Checked against the pinned checkout. Important source qualifications: renderer.State.mutex protects referenced data, not the State container itself; snapshot acquisition consumes terminal dirty flags and may update viewport or animation state, so it is not purely read-only.

| Rank | ID | Title | Parts |
|---|---|---|---|
| 1 | A1 | Output to Frame Handoff | `exec`: L23 Parse stage -> io.processOutput(batch)<br>`io`: L23 processOutput(bytes): lock borrowed renderer_state.mutex<br>`surface`: L30 renderer_state: owned renderer.State shared-access bridge<br>`renderer`: L3 terminal_state: owned terminal.RenderState snapshot; L8 updateFrame(shared renderer.State) |
| 2 | A2 | Keyboard to PTY Delivery | `surface`: L16 keyboard: Keyboard; pressed_key; last_binding_trigger; L24 queueIo(): ownership-transferring outgoing message gate<br>`io`: L18 mailbox: owned termio.Mailbox<br>`exec`: L15 write_stream / write_queue / write_pool |
| 3 | A3 | Asynchronous Terminal Search | `surface`: L40 search: optional owned Surface.Search<br>`renderer`: L6 Search match/highlight data received through renderer mailbox<br>`services`: L5 mailbox: application queue for surface-addressed messages |
| 4 | A4 | Shared Font Grid Replacement | `surface`: L12 font_grid_key, font_size, font_metrics, font_size_adjusted<br>`renderer`: L12 setFontGrid() <- renderer.Thread handles replacement message<br>`services`: L7 font_grid_set: owned font.SharedGridSet |

## 1. A1 · Output to Frame Handoff

**Rationale.** Connects batch parsing, shared-state locking, demand-based handoff, and renderer-owned snapshots along one central data path. The hidden mechanisms are the bounded fairness heuristic, synchronized-output gating, dirty-row consumption, beginUpdate() under the terminal lock, and endUpdate()/cell rebuilding afterward. src/termio/Exec.zig, src/termio/Termio.zig, src/renderer/State.zig, src/renderer/generic.zig and src/terminal/render.zig confirm these boundaries. Although it crosses four diagrams, every selected part participates in the same handoff.

**Left out.** PTY gathering and subprocess lifetime are upstream; GPU drawing and presentation are downstream. Renderer timers, search execution, font-cache internals and scrollback compression are excluded so the projection stays centered on synchronization and snapshot construction.

## 2. A2 · Keyboard to PTY Delivery

**Rationale.** Follows an input event through binding precedence, sequence buffering, terminal-mode-dependent encoding, readonly filtering, mailbox delivery and asynchronous write storage. The important gaps are when buffered keys flush versus disappear, how encoded-buffer ownership transfers, and how a full mailbox avoids deadlock by temporarily releasing a supplied terminal mutex. Surface.zig, input/key_encode.zig, termio/mailbox.zig, termio/Thread.zig and termio/Exec.zig establish the chain. Most expansion remains local to Surface, with narrow queue and backend endpoints.

**Left out.** Mouse, clipboard and IME entry paths use related machinery but introduce different semantics. Binding action implementations, subprocess startup, PTY output parsing and non-write IO-worker duties remain external boundaries.

## 3. A3 · Asynchronous Terminal Search

**Rationale.** Expands the optional search worker and its two publication destinations: owned highlight messages to the renderer and count/index messages through App dispatch. src/terminal/search/Thread.zig, terminal.zig and screen.zig reveal the locked feed versus unlocked tick split, per-screen search state, refresh behavior, and recovery from replaced screens or reflow. Surface.searchCallback_() clones borrowed results into message-owned arenas; renderer/Thread.zig releases replaced arenas. This is a tightly bounded subsystem with enough composition to explain its visible results and shutdown.

**Left out.** General terminal storage, compression, full frame construction and native search widgets remain outside. Screen generations and tracked pins are explained only as dependencies used by search, not as a separate storage-management expansion.

## 4. A4 · Shared Font Grid Replacement

**Rationale.** Connects Surface's grid reference, App-owned shared font storage, and renderer-thread replacement. SharedGridSet.zig and SharedGrid.zig expose configuration-keyed reuse, reference counts, resolver ownership and locked glyph/atlas caches. Surface.setFontSize() acquires the replacement before publishing it; renderer.Thread installs it before releasing the old reference. generic.zig additionally resets shaping caches, atlas synchronization markers and cell dirtiness. The projection balances shared-cache structure against the ordered replacement operation.

**Left out.** General configuration reload, complete resize/reflow, platform font discovery internals and GPU device lifetime are excluded. Cell-size propagation remains an annotated boundary rather than expanding the entire geometry pipeline.

## Raw selection

```json
{
  "explanation": "Four candidates cover distinct gaps: output-to-frame synchronization, keyboard-to-PTY delivery, asynchronous search, and shared-font replacement. The first ranks highest because it explains the central transition from mutable emulator state to renderable data, including progress under sustained output. Checked against the pinned checkout. Important source qualifications: renderer.State.mutex protects referenced data, not the State container itself; snapshot acquisition consumes terminal dirty flags and may update viewport or animation state, so it is not purely read-only.",
  "candidates": [
    {
      "id": "A1",
      "title": "Output to Frame Handoff",
      "rank": 1,
      "parts": [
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
      "rationale": "Connects batch parsing, shared-state locking, demand-based handoff, and renderer-owned snapshots along one central data path. The hidden mechanisms are the bounded fairness heuristic, synchronized-output gating, dirty-row consumption, beginUpdate() under the terminal lock, and endUpdate()/cell rebuilding afterward. src/termio/Exec.zig, src/termio/Termio.zig, src/renderer/State.zig, src/renderer/generic.zig and src/terminal/render.zig confirm these boundaries. Although it crosses four diagrams, every selected part participates in the same handoff.",
      "leftOut": "PTY gathering and subprocess lifetime are upstream; GPU drawing and presentation are downstream. Renderer timers, search execution, font-cache internals and scrollback compression are excluded so the projection stays centered on synchronization and snapshot construction."
    },
    {
      "id": "A2",
      "title": "Keyboard to PTY Delivery",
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
      "rationale": "Follows an input event through binding precedence, sequence buffering, terminal-mode-dependent encoding, readonly filtering, mailbox delivery and asynchronous write storage. The important gaps are when buffered keys flush versus disappear, how encoded-buffer ownership transfers, and how a full mailbox avoids deadlock by temporarily releasing a supplied terminal mutex. Surface.zig, input/key_encode.zig, termio/mailbox.zig, termio/Thread.zig and termio/Exec.zig establish the chain. Most expansion remains local to Surface, with narrow queue and backend endpoints.",
      "leftOut": "Mouse, clipboard and IME entry paths use related machinery but introduce different semantics. Binding action implementations, subprocess startup, PTY output parsing and non-write IO-worker duties remain external boundaries."
    },
    {
      "id": "A3",
      "title": "Asynchronous Terminal Search",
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
        },
        {
          "diagram": "services",
          "whole": false,
          "lines": [
            5
          ]
        }
      ],
      "rationale": "Expands the optional search worker and its two publication destinations: owned highlight messages to the renderer and count/index messages through App dispatch. src/terminal/search/Thread.zig, terminal.zig and screen.zig reveal the locked feed versus unlocked tick split, per-screen search state, refresh behavior, and recovery from replaced screens or reflow. Surface.searchCallback_() clones borrowed results into message-owned arenas; renderer/Thread.zig releases replaced arenas. This is a tightly bounded subsystem with enough composition to explain its visible results and shutdown.",
      "leftOut": "General terminal storage, compression, full frame construction and native search widgets remain outside. Screen generations and tracked pins are explained only as dependencies used by search, not as a separate storage-management expansion."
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
      "rationale": "Connects Surface's grid reference, App-owned shared font storage, and renderer-thread replacement. SharedGridSet.zig and SharedGrid.zig expose configuration-keyed reuse, reference counts, resolver ownership and locked glyph/atlas caches. Surface.setFontSize() acquires the replacement before publishing it; renderer.Thread installs it before releasing the old reference. generic.zig additionally resets shaping caches, atlas synchronization markers and cell dirtiness. The projection balances shared-cache structure against the ordered replacement operation.",
      "leftOut": "General configuration reload, complete resize/reflow, platform font discovery internals and GPU device lifetime are excluded. Cell-size propagation remains an annotated boundary rather than expanding the entire geometry pipeline."
    }
  ]
}
```
````
