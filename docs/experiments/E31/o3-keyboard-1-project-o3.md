# Ghostty · step 4 canvas · Keyboard to PTY writes · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 4 · Project all six candidates · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/9aa81a60-5820-4a82-afde-541733e71ee0.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## Keyboard to PTY writes · sample 1

```
Keyboard input to PTY writes
|
|-- Surface input state                         owns per-surface state
|   |-- keyboard: Keyboard -> [A]
|   |   |-- sequence_set / sequence_queued        binding continuation state
|   |   `-- table_stack / last_trigger           binding selection state
|   |-- pressed_key / last_binding_trigger      adjacent tracking fields
|   `-- keyCallback(event) -> [B]                resolve before encoding
|
|-- Outgoing message boundary
|   |-- WriteReq / Message -> [C]               payload lifetime contracts
|   |-- queueIo(msg, mutex) -> [D]               takes message ownership
|   `-- io.mailbox: termio.Mailbox               owned by termio.Termio
|       |-- queue: *BlockingQueue(Message, 64)   owns queued messages
|       `-- wakeup: xev.Async                    wakes mailbox consumer
|
`-- IO worker write resources
    |-- td.backend.exec: Exec.ThreadData        worker-local owner
    |   |-- write_stream / write_queue -> [E]
    |   `-- write_pool: MemoryPool(Write)        owns stable write storage
    `-- Exec.queueWrite() -> ttyWrite() -> [F]   copy, submit, recycle

Requests move from Surface to the mailbox; pooled writes own separate byte copies.
Only the IO worker submits this path's backend writes.
Source: src/Surface.zig
src/termio/Termio.zig
src/termio/Thread.zig
src/termio/Exec.zig
```

```
[Keyboard input to PTY writes]
```

```
[A] Surface keyboard state
|
|-- keyboard: Keyboard                          owns lists, borrows sets
|   |-- sequence_set: ?*const Binding.Set        next sequence lookup
|   |   `-- borrowed -> surface: config          config-owned binding tree
|   |-- sequence_queued: ArrayList(WriteReq)      owns pending encoded requests
|   |   |-- items: small | alloc                 encodeKey-produced payloads
|   |   `-- length                              bounded by configured sequence
|   |-- table_stack: ArrayList(Entry)            owns stack storage
|   |   |-- Entry.set: *const Binding.Set        borrowed config table
|   |   |-- Entry.once: bool                     one-shot activation marker
|   |   `-- max_active_key_tables = 8            excludes default binding set
|   `-- last_trigger: ?u64                       consumed binding hash
|       `-- matching release                    suppressed even if repeated
|
|-- pressed_key: ?input.KeyEvent                 copied event tracking
|   |-- utf8 = ""                               never retains event text
|   `-- -> surface: focusCallback()              synthesizes unfocus releases
|
`-- last_binding_trigger: u64 = 0                declaration only at commit
    `-- keyboard.last_trigger                   actual release suppression state

Surface owns queued requests until they are flushed or dropped.
Binding sets remain owned by Surface configuration, not Keyboard.
Source: src/Surface.zig
```

```
[[A] Surface keyboard state]
```

```
[B] Key binding and sequence resolution
|
|-- keyCallback(event) -> !InputEffect
|   |-- Apply config.key_remaps to modifiers
|   `-- maybeHandleBinding(event) -> !?InputEffect
|       |-- Consume release matching keyboard.last_trigger
|       `-- Continue press/repeat through binding lookup
|
|-- Resolve Binding.Set.Entry
|   |-- Search sequence_set first when active
|   |   |-- Ignore modifier misses for sequence progression
|   |   `-- endKeySequence() on nonmodifier miss
|   |       |-- Drop prefix if catchAllIsIgnore(); return .ignored
|   |       `-- Flush prefix otherwise; continue current key encoding
|   |-- Search table_stack from innermost to outermost
|   |   `-- Deactivate matching top table if once = true
|   |-- Search config.keybind.set if no table matched
|   `-- Binding.Set.getEvent(event)
|       `-- Try physical, text codepoint, unshifted, then catch_all
|
|-- Handle leader or leaf
|   |-- encodeKey(leader) -> append request to sequence_queued
|   |   |-- Deinit request if append fails
|   |   `-- Set sequence_set to child set; return .consumed
|   |-- Clear sequence_set / last_trigger for a leaf
|   |-- performBindingAction() for leaf actions
|   |   `-- -> services: App / host actions      outside this write trace
|   |-- Return .closed immediately for performed closing action
|   |-- Drop prefix and return .ignored for performed ignore
|   |-- Flush prefix if performable action did not perform
|   |-- Drop prefix if consumed; save event.bindingHash()
|   `-- Flush prefix if unconsumed; continue current key encoding
|
`-- Continue unhandled key -> [D]
    |-- Check allowed terminal KAM; consume if keyboard disabled
    |-- Update pressed_key with text-free event copy
    `-- endKeySequence(flush | drop, retain | free)
        |-- queueIo(prefix requests) in order on flush
        |-- WriteReq.deinit() on drop
        `-- Clear sequence_set and queued list; notify host

Leaders are encoded when pressed, not when the sequence later fails.
Flushed prefix requests precede the current key's request.
Source: src/Surface.zig
src/input/Binding.zig
```

```
[[B] Key binding and sequence resolut]
```

```
[C] Write payloads and Termio mailbox
|
|-- Message.WriteReq = MessageData(u8, 38)
|   |-- small: Small                            owns inline bytes
|   |   `-- data: [38]u8 / len                   valid payload prefix
|   |-- alloc: Alloc                            owns heap bytes
|   |   `-- data: []u8 / alloc: Allocator        matching release handle
|   `-- stable: []const u8                       borrowed stable bytes
|       `-- encodeKey()                          never produces this variant
|
|-- Message: tagged union                       transported request envelope
|   |-- write_small / write_alloc / write_stable
|   `-- deinit()                                frees write_alloc only
|       `-- WriteReq.deinit()                    same payload release rule
|
`-- Termio.mailbox: Mailbox.spsc                 owns queue and wakeup
    |-- queue: *BlockingQueue(Message, 64)       bounded pending messages
    |   `-- queued Message                      owns transferred heap payload
    |-- wakeup: xev.Async                        consumer notification handle
    `-- -> surface: io_thread                   borrowed consumer relationship

Small payloads travel by value; stable slices remain borrowed.
Mailbox teardown deinitializes pending messages before destroying its queue.
Source: src/termio/message.zig
src/datastruct/message_data.zig
src/termio/mailbox.zig
src/termio/Termio.zig
```

```
[[C] Write payloads and Termio mailbo]
```

```
[D] Encode and transfer to the IO worker
|
|-- encodeKey(event) -> !?WriteReq
|   |-- encodeKeyOpts() -> copied Options
|   |   |-- Lock -> surface: renderer_state.mutex
|   |   `-- Read -> io: terminal modes; unlock before encoding
|   |-- input.key_encode.encode(writer, event, opts)
|   |   `-- Select Kitty or legacy encoding; apply mode options
|   |-- Return null when fixed-buffer encoding produces no bytes
|   |-- Return .small using 38-byte fixed buffer when it fits
|   |-- Retry with allocating writer on overflow -> owned .alloc
|   `-- Copy inspector bytes before transfer, if enabled
|
|-- keyCallback() transfers encoded request
|   |-- Deinit request if child_exited; -> surface: close()
|   |-- Map WriteReq tag to Message.write_* -> [C]
|   `-- queueIo(message, .unlocked) -> void
|       |-- Take ownership immediately
|       |-- Deinit and drop writes if readonly
|       `-- Termio.queueMessage(msg, mutex) -> send(); notify()
|
|-- Mailbox.send(msg, optional_locked_mutex) -> void
|   |-- Push with instant timeout
|   |-- Notify worker first when queue is full
|   |   `-- Deinit unsent message if this wakeup fails
|   |-- Unlock supplied mutex while blocking for capacity
|   |   `-- Push with forever timeout; relock before returning
|   `-- Publish message; mailbox now owns pending payload
|
`-- Thread.wakeupCallback() -> drainMailbox()
    |-- Pop messages in queue order
    |-- Deinit without writing if worker is in drain mode
    |-- Pass payload slice and flags.linefeed_mode to Termio.queueWrite()
    |   `-- Backend.queueWrite() -> Exec.queueWrite() -> [F]
    `-- Free write_alloc payload after queueWrite() returns, even on error

Encoding copies event data; no event text pointer crosses this boundary.
The backend must copy bytes before returning, not retain the message slice.
Source: src/Surface.zig
src/input/key_encode.zig
src/termio/mailbox.zig
src/termio/Termio.zig
src/termio/Thread.zig
src/termio/backend.zig
```

```
[[D] Encode and transfer to the IO wo]
```

```
[E] Exec worker-local write storage
|
|-- td.backend.exec: Exec.ThreadData             worker-local owner
|   |-- write_stream: xev.Stream                 owns stream handle
|   |   `-- initFd(pty_fds.write)                 bound to pty write endpoint
|   |-- write_queue: xev.WriteQueue              pending asynchronous writes
|   `-- write_pool: MemoryPool(Write)            owns stable write allocations
|
|-- Write: pooled struct                        request and bytes together
|   |-- td: *Exec.ThreadData                     borrowed return-to-pool pointer
|   |-- req: xev.WriteRequest                    stable asynchronous request
|   `-- buf: [64]u8                              owns copied output chunk
|       `-- submitted slice                     borrowed by stream until completion
|
`-- Submission dependencies
    |-- td.loop: *xev.Loop                      borrowed worker event loop
    |-- exited: bool                            suppresses new writes
    `-- -> exec: threadEnter() / threadExit()    surrounding worker lifecycle

The request and its buffer remain pointer-stable until completion.
These resources live in worker ThreadData, not in the persistent Exec object.
Source: src/termio/Exec.zig
src/termio/Termio.zig
```

```
[[E] Exec worker-local write storage]
```

```
[F] Submit and recycle a PTY write
|
|-- Exec.queueWrite(alloc, td, data, linefeed) -> !void
|   |-- Borrow input slice for this call only
|   `-- Return without writing if td.backend.exec.exited
|
|-- Chunk data using pooled Write storage -> [E]
|   |-- write_pool.create(alloc) -> *Write
|   |-- Assign w.td = &td.backend.exec
|   |-- Copy up to 64 bytes into w.buf when !linefeed
|   |-- Expand CR to CRLF when linefeed is enabled
|   |   `-- Reserve room for both output bytes
|   `-- write_stream.queueWrite(td.loop, &write_queue, &w.req, slice, ...)
|       |-- Borrow slice backed by w.buf, not the message
|       `-- Keep Write checked out until ttyWrite callback
|
|-- Return after all chunks have been submitted
|   |-- Release caller's payload independently of pending writes
|   `-- Propagate allocation failure; earlier chunks may already be queued
|
`-- ttyWrite(w, ..., result) -> xev.CallbackAction
    |-- write_pool.destroy(w)                   recycle checked-out storage
    |-- Log error if completion failed
    `-- Return .disarm on success or error

Submission is asynchronous; queueWrite() return does not mean PTY delivery completed.
Completion returns each Write to its pool, including on write errors.
Source: src/termio/Exec.zig
```

```
[[F] Submit and recycle a PTY write]
```
