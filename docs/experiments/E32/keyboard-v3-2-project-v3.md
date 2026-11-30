# Step 4 canvas · Keyboard to PTY writes · projection\_def · v3 · Astra/high · sample 2

[E32 · Revisit five topics with a pinned definition](../E32.md) · [Experiment overview](../README.md)

Project five A's with projection\_def (v3) · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/2b6e7335-59cc-48bc-8ac0-7749a3c43cf7.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v3).

## Keyboard to PTY writes · v3 sample 2

```
Keyboard input to PTY writes
|
|-- Surface                                      input-side owner
|   |-- keyboard: Keyboard -> [A]                 owns pending input state
|   |-- keyCallback(event) -> [B]                 resolves bindings first
|   |-- encodeKey(event) -> [C]                   produces independent bytes
|   `-- queueIo(msg, mutex) -> [E]                takes message ownership
|
|-- io: termio.Termio                             surface owns component
|   |-- mailbox: termio.Mailbox -> [D]            owns queued messages
|   `-- queueMessage() -> send() + notify()       publishes worker work
|
`-- io worker: Termio.ThreadData                  worker-local lifetime
    `-- backend.exec: Exec.ThreadData             owns backend write state
        |-- write_stream / write_queue / write_pool -> [F]
        `-- queueWrite() -> ttyWrite() -> [G]     copies then completes asynchronously

Pending sequence requests belong to Surface until flushed or dropped.
Accepted messages belong to the mailbox; async write buffers belong to the IO worker.
Source: src/Surface.zig
src/termio/Termio.zig
src/termio/Exec.zig
```

```
[Keyboard input to PTY writes]
```

```
[A] Surface keyboard state
|
|-- keyboard: Keyboard                            owns container storage
|   |-- sequence_set: ?*const Binding.Set          borrowed continuation set
|   |   `-- null                                  no active sequence
|   |-- sequence_queued: ArrayList(WriteReq)       owns encoded prefix requests
|   |   |-- small                                 inline byte copies
|   |   `-- alloc                                 owned bytes and allocator
|   `-- table_stack: ArrayList                    owns activation entries
|       |-- set: *const Binding.Set               borrowed binding definitions
|       |-- once: bool                            one-shot activation flag
|       `-- max_active_key_tables = 8             excludes default binding set
|
|-- keyboard.last_trigger: ?u64                   consumed binding hash
|   `-- event.bindingHash()                       matching releases are suppressed
|-- pressed_key: ?input.KeyEvent                  retained release bookkeeping
|   |-- utf8 = ""                                 never retains event text
|   `-- -> surface: focusCallback()               synthesizes releases on blur
|-- last_binding_trigger: u64 = 0                 unused declaration at commit
|
`-- config.keybind.set                            borrowed lookup boundary
    |-- -> surface: config                       owns binding definitions
    |-- leader: *Binding.Set                      next sequence lookup level
    `-- leaf / leaf_chained                       actions and consumption flags

Surface owns the arrays and pending request payloads, not the referenced binding sets.
Surface.deinit() releases pending requests and container storage.
Source: src/Surface.zig
src/input/Binding.zig
```

```
[[A] Surface keyboard state]
```

```
[B] keyCallback(): binding and sequence resolution
|
|-- keyCallback(event_orig) -> !InputEffect
|   |-- Apply config.key_remaps                   before binding lookup
|   `-- maybeHandleBinding(event) -> !?InputEffect
|       |-- Match release against last_trigger    consume matching release only
|       `-- Continue press / repeat               resolve a binding entry
|
|-- Resolve Binding.Set.Entry
|   |-- Search sequence_set first                 active continuation only
|   |   |-- Pass unmatched modifier onward        keep sequence pending
|   |   |-- Drop invalid prefix if catchAllIsIgnore()
|   |   `-- Flush other invalid prefixes          then process current event
|   |-- Search table_stack newest to oldest       when no active sequence
|   |   `-- Deactivate matching top once-table    before executing its entry
|   |-- Search config.keybind.set                 final default fallback
|   `-- Binding.Set.getEvent(event)
|       |-- Match physical / single UTF-8 / unshifted codepoint
|       `-- Match catch_all with mods / without mods
|
|-- Handle leader entry
|   |-- encodeKey(event) -> ?WriteReq              encode prefix immediately
|   |-- Append request to sequence_queued         transfer ownership to array
|   |   `-- req.deinit() on append failure        release unqueued allocation
|   `-- Set sequence_set; return .consumed        wait for next key
|
|-- Handle leaf / leaf_chained
|   |-- Clear last_trigger / sequence_set         queued bytes remain pending
|   |-- Perform actions                           -> surface: bindings/actions
|   |   `-- Dispatch global / all actions         -> services: App
|   |-- Return .closed for performed close        do not access destroyed surface
|   |-- Drop prefix for performed ignore          return .ignored
|   |-- Flush if performable action failed        continue ordinary key processing
|   |-- Drop if consumed / global / all           save last_trigger; return .consumed
|   `-- Flush otherwise                           action and key bytes may both occur
|
|-- endKeySequence(flush | drop, retain | free)
|   |-- Clear sequence_set; notify sequence end   -> services: runtime actions
|   |-- Flush queued requests in order -> [E]     transfer each into queueIo()
|   |-- Deinit requests on drop                   no PTY writes for prefix
|   `-- Clear array; retain or free capacity      never free transferred payloads
|
`-- Continue unhandled event -> [C]
    |-- Check allowed terminal KAM                -> io: terminal.modes
    |-- Update mouse and pressed_key              text is not retained
    `-- Encode current event                      after any prefix flush

Leaders buffer encoded bytes, not raw key events; fallback does not re-encode the prefix.
Consuming a binding can prevent both its key bytes and its matching release bytes.
Source: src/Surface.zig
src/input/Binding.zig
```

```
[[B] keyCallback(): binding and seque]
```

```
[C] encodeKey(): event to owned write request
|
|-- encodeKey(event, insp_ev) -> !?Message.WriteReq
|   |-- encodeKeyOpts() -> key_encode.Options
|   |   |-- Lock -> surface: renderer_state.mutex
|   |   |-- Options.fromTerminal()                -> io: terminal
|   |   |   `-- Read modes / active kitty flags   borrowed state, copied options
|   |   `-- Apply macOS option-as-alt; unlock     configuration and layout override
|   `-- input.key_encode.encode(writer, event, opts)
|       `-- Select kitty() or legacy()            protocol-dependent byte encoding
|
|-- Encode into WriteReq.Small.Array              local 38-byte buffer
|   |-- Return null for zero bytes                no request to send
|   |-- Return .small on success                  owns inline copy
|   `-- Retry error.WriteFailed with allocating writer
|       |-- Encode again using same options       larger output buffer
|       `-- toOwnedSlice() -> .alloc              transfers bytes out of writer
|
|-- Copy optional inspector bytes                 -> surface: inspector
|   `-- Complete copy before returning request    later dispatch may free original
|
`-- Return request to caller
    |-- Leader -> sequence_queued                 owns request until sequence ends
    `-- Ordinary key -> keyCallback()
        |-- Deinit and close if child_exited      -> surface: close()
        |-- Map small / alloc to write message
        `-- queueIo(msg, .unlocked) -> [E]         caller relinquishes ownership

encodeKey() returns copied or allocated bytes, never a borrowed event-text slice.
The general WriteReq type also supports stable slices, but this encoder never emits them.
Source: src/Surface.zig
src/input/key_encode.zig
src/termio/message.zig
```

```
[[C] encodeKey(): event to owned writ]
```

```
[D] Termio mailbox and write message storage
|
|-- Termio.mailbox: Mailbox                       owns queue and wakeup
|   `-- spsc                                      selected mailbox variant
|       |-- queue: *BlockingQueue(Message, 64)    owns heap queue
|       |   |-- data: [64]Message                 owns pending message values
|       |   |-- read / write / len                bounded ring positions
|       |   `-- mutex / cond_not_full             synchronized queue access
|       `-- wakeup: xev.Async                     signals IO event loop
|
|-- Message.WriteReq = MessageData(u8, 38)        payload representation
|   |-- small: Small                              owns inline bytes
|   |   `-- data: [38]u8 / len                    only prefix is meaningful
|   |-- stable: []const u8                        borrowed stable byte storage
|   `-- alloc: Alloc                              owns allocated byte storage
|       `-- alloc: Allocator / data: []u8         carries its release mechanism
|
|-- Message.write_small / write_stable / write_alloc
|   |-- small -> write_small                      value copy across queue
|   |-- stable -> write_stable                    no payload deallocation
|   `-- alloc -> write_alloc                      allocation ownership moves
|
`-- termio.Thread                                borrowed consumer boundary
    |-- -> surface: io_thread                     drains Termio-owned mailbox
    |-- flags.linefeed_mode: bool                 cached write conversion mode
    `-- flags.drain: bool                         abnormal-exit discard mode

The spsc name does not imply lock-free storage: BlockingQueue uses a mutex.
Mailbox.deinit() deinitializes pending messages, then destroys its queue and wakeup.
Source: src/termio/mailbox.zig
src/termio/message.zig
src/datastruct/message_data.zig
src/datastruct/blocking_queue.zig
src/termio/Thread.zig
```

```
[[D] Termio mailbox and write message]
```

```
[E] queueIo(): ownership gate and worker dispatch
|
|-- Surface.queueIo(msg, mutex) -> void            takes ownership on entry
|   |-- Drop write_small / write_stable / write_alloc if readonly
|   |   `-- msg.deinit(); return                   releases allocated payload
|   `-- Pass other messages                       readonly is not a queue shutdown
|
|-- Termio.queueMessage(msg, mutex) -> void
|   |-- Mailbox.send(msg, optional_mutex)
|   |   |-- Try queue.push(.instant)              publish message if room
|   |   `-- Notify consumer if full               make room before blocking
|   |       |-- Deinit message if wakeup fails    relinquish undelivered payload
|   |       |-- Unlock supplied locked mutex      avoid renderer-lock deadlock
|   |       `-- Push .forever; relock             deinit if push returns zero
|   `-- Mailbox.notify()                          wake after publication
|
|-- Thread.wakeupCallback() -> .rearm
|   `-- Thread.drainMailbox()                     pop messages on IO worker
|       |-- Deinit only if flags.drain            abnormal-exit discard path
|       |-- Read write_small inline slice         message owns bytes during call
|       |-- Read write_stable slice               storage remains borrowed
|       `-- Read write_alloc.data                 defer allocator.free(data)
|
`-- Termio.queueWrite(td, bytes, linefeed_mode)
    |-- Exec.queueWrite() -> [G]                  copies bytes before returning
    |-- Free popped allocated payload             also on queueWrite error
    `-- Finish drain; notify renderer             -> renderer: updateFrame() wakeup

queueIo() transfers responsibility even when readonly causes immediate rejection.
Normal dispatch frees message allocations after backend copying, not after PTY completion.
Source: src/Surface.zig
src/termio/Termio.zig
src/termio/mailbox.zig
src/termio/Thread.zig
```

```
[[E] queueIo(): ownership gate and wo]
```

```
[F] Exec worker-local async write state
|
|-- td.backend.exec: Exec.ThreadData              owned in IO worker scope
|   |-- write_stream: xev.Stream                  PTY write endpoint
|   |   `-- xev.Stream.initFd(pty_fds.write)       -> exec: subprocess PTY
|   |-- write_queue: xev.WriteQueue               pending stream write requests
|   `-- write_pool: MemoryPool(Write)             owns reusable write storage
|
|-- Write                                         one checked-out async operation
|   |-- td: *Exec.ThreadData                      borrowed pool-return address
|   |-- req: xev.WriteRequest                     stable request storage
|   `-- buf: [64]u8                               owns copied outgoing bytes
|       `-- slice                                 borrowed by async stream operation
|
|-- Termio.ThreadData.loop: *xev.Loop              borrowed event loop
|   `-- -> surface: io_thread                     owns worker event loop
|-- Exec.ThreadData.exited: bool                  prevents new write submissions
|
`-- ThreadData.deinit(alloc)                       final worker resource cleanup
    |-- write_pool.deinit(alloc)                  releases backing pool storage
    `-- write_stream.deinit()                     releases stream resources

These fields belong to worker-local Exec.ThreadData, not to the Exec object itself.
Each request and its buffer remain pointer-stable until ttyWrite() returns them to the pool.
Source: src/termio/Exec.zig
src/termio/Termio.zig
```

```
[[F] Exec worker-local async write st]
```

```
[G] Exec.queueWrite(): copy, submit, recycle
|
|-- queueWrite(alloc, td, data, linefeed) -> !void
|   |-- Borrow caller's data: []const u8           only for this call
|   `-- Return immediately if exec.exited         no new PTY write
|
|-- Iterate until input consumed
|   |-- write_pool.create(alloc) -> *Write        check out stable storage
|   |-- Set w.td = exec                           completion return address
|   |-- Copy into w.buf                           at most 64 bytes per request
|   |   |-- Copy chunk when !linefeed             preserve original bytes
|   |   `-- Expand CR to CRLF when linefeed       leave room for expansion
|   `-- write_stream.queueWrite(...)
|       |-- Pass td.loop / &write_queue           schedule on IO event loop
|       |-- Pass &w.req / slice of w.buf          async operation borrows storage
|       `-- Register w / ttyWrite                 completion owns return duty
|
|-- Return after submitting chunks                not after physical completion
|   `-- Release caller's original payload         safe because bytes were copied
|
`-- ttyWrite(w, result) -> xev.CallbackAction
    |-- w.td.write_pool.destroy(w)                return checked-out storage
    |-- Log result error if present               completion may report failure
    `-- Return .disarm                            no callback rearm

Mailbox messages and pooled writes have separate lifetimes; no message slice reaches async IO.
Allocation errors can leave earlier chunks already submitted; this is not an atomic write batch.
Source: src/termio/Exec.zig
src/termio/Thread.zig
```

```
[[G] Exec.queueWrite(): copy, submit,]
```
