# Step 4 canvas · Keyboard to PTY writes · projection\_def · v3 · Astra/high · sample 1

[E32 · Revisit five topics with a pinned definition](../E32.md) · [Experiment overview](../README.md)

Project five A's with projection\_def (v3) · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/950e166e-f40c-4c78-ab53-f85aadf50ac7.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v3).

## Keyboard to PTY writes · v3 sample 1

```
Keyboard input to PTY writes
|
|-- surface: Surface                         owns input-side state
|   |-- keyboard / pressed_key -> [A]         binding and key bookkeeping
|   |-- keyCallback(event) -> [B]              binding resolution and sequences
|   |-- encodeKey(event) -> [C]                independent encoded request
|   `-- queueIo(msg, mutex) -> [E]             ownership-taking write gate
|
|-- io: Termio                               owns message endpoint
|   `-- mailbox: Mailbox -> [D]               queued messages and wakeup
|
`-- io_thread: termio.Thread                  owns worker execution
    |-- drainMailbox() -> [E]                 consumes queued write messages
    `-- td: Termio.ThreadData                 worker-local state
        `-- backend.exec: Exec.ThreadData
            `-- write_stream / write_queue / write_pool -> [F]

Only the keyboard-to-write path is expanded here.
Termio owns the mailbox; Exec write resources reside in worker-local ThreadData.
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
|-- keyboard: Keyboard                       owned by surface
|   |-- sequence_set: ?*const Binding.Set     borrowed sequence continuation
|   |   `-- set -> surface: config.keybind    outside binding definitions
|   |-- sequence_queued: ArrayList(WriteReq)  owns pending encoded requests
|   |   |-- items[]: small | alloc            independent of original event
|   |   `-- capacity                         bounded by configured sequence
|   |-- table_stack: ArrayList(Table)        owns activation stack
|   |   |-- set: *const Binding.Set          borrowed binding definitions
|   |   `-- once: bool                       top-table one-shot activation
|   `-- last_trigger: ?u64                   consumed binding hash
|       `-- bindingHash()                    suppress matching release events
|
|-- pressed_key: ?input.KeyEvent             copied key and modifiers
|   |-- utf8 = ""                           no retained event text
|   `-- focusCallback() -> surface: focus    outside synthetic-release handling
|
|-- last_binding_trigger: u64 = 0            unused surface-level field
|   `-- keyboard.last_trigger                actual release suppression state
|
`-- keyCallback(event) -> [B]                 mutates binding state
    |-- table_stack.len <= 8                 default set excluded
    `-- pressed_key                          updated before normal encoding

Queued sequence entries are encoded requests, not raw key events.
Binding-set pointers are borrowed; the request list owns any allocated payloads.
Source: src/Surface.zig
```

```
[[A] Surface keyboard state]
```

```
[B] Key callback and binding resolution
|
|-- keyCallback(event_orig) -> !InputEffect
|   |-- Apply config.key_remaps              transform modifiers first
|   `-- maybeHandleBinding(event)            run before normal encoding
|       |-- Consume matching release         compare keyboard.last_trigger
|       `-- Resolve press | repeat           search binding definitions
|           |-- Search sequence_set          current continuation takes priority
|           |-- Search table_stack           innermost to outermost
|           |   `-- Deactivate once table    only when top table matches
|           `-- Search config.keybind.set    default fallback without sequence
|
|-- Handle sequence continuation miss
|   |-- Return null for modifier             preserve active sequence
|   |-- Drop queue for catch-all ignore      return ignored
|   `-- endKeySequence(.flush, .retain)       send prefix before current key
|       `-- queueIo(requests) -> [E]          transfer each queued request
|
|-- Handle leader entry
|   |-- encodeKey(event) -> [C]               encode prefix immediately
|   |-- Append request to sequence_queued    transfer ownership to keyboard
|   |   `-- Deinit request on append error   avoid leaked encoded payload
|   `-- Set sequence_set; return consumed    await next continuation
|
|-- Handle leaf | leaf_chained
|   |-- Reset last_trigger / sequence_set    prepare action handling
|   |-- performBindingAction(actions)        local chained actions
|   |   `-- global | all -> services: App.performAllChainedAction()
|   |-- Return closed after closing action   stop accessing surface
|   |-- Drop prefix for performed ignore     return ignored
|   |-- Flush if performable fails           continue normal encoding
|   |-- Drop prefix if consumed              save bindingHash; return consumed
|   `-- Flush prefix if unconsumed           continue normal encoding
|
`-- Continue keyCallback() after null
    |-- Check allowed KAM                    consume if keyboard disabled
    |-- Update pressed_key                   copy without borrowed text
    |-- encodeKey(event) -> [C]               null result means ignored
    |-- Drop request if child_exited         -> surface: close()
    `-- queueIo(write message) -> [E]         otherwise return consumed

Global/all bindings always consume. Sequence drop deinitializes requests; flush transfers them in order and clears the list.
Mouse, selection, inspector, and runtime notifications remain outside this trace.
Source: src/Surface.zig
```

```
[[B] Key callback and binding resolut]
```

```
[C] Encoded write requests
|
|-- WriteReq = MessageData(u8, 38)            independent request storage
|   |-- small: Small                         owns inline bytes
|   |   `-- data: [38]u8 / len               valid encoded prefix
|   |-- alloc: Alloc                         owns heap bytes
|   |   `-- alloc: Allocator / data: []u8     matching release allocator
|   `-- stable: []const u8                   borrowed stable bytes
|       `-- encodeKey()                      never produces this variant
|
|-- encodeKeyOpts() -> Options               copied encoding configuration
|   |-- Lock renderer_state.mutex            -> surface: renderer_state
|   |-- Options.fromTerminal(t)              -> terminal: modes / flags
|   |   `-- kitty_keyboard.current()         -> screen: kitty_keyboard
|   `-- Unlock; apply macOS option policy    -> services: runtime keyboard layout
|
|-- encodeKey(event, insp_ev) -> !?WriteReq
|   |-- Encode with fixed [38]u8 writer      choose kitty or legacy protocol
|   |   |-- Return null for zero bytes       no outgoing request
|   |   `-- Return small on success          copy bytes into value
|   |-- Retry with allocating writer         fixed writer overflow
|   |   `-- toOwnedSlice() -> alloc          transfer heap bytes to request
|   `-- Copy inspector bytes if active       -> surface: inspector
|
`-- slice() / deinit()                       request access and release
    |-- slice() -> []const u8                borrowed view of request bytes
    `-- deinit() -> void                     free alloc; other variants unchanged

Encoding snapshots modes under the shared lock, then encodes without holding it.
The event may be freed after encodeKey(); its bytes are never borrowed by the returned request.
Source: src/Surface.zig
src/input/key_encode.zig
src/termio/message.zig
src/datastruct/message_data.zig
```

```
[[C] Encoded write requests]
```

```
[D] Termio mailbox and write messages
|
|-- Termio.mailbox: Mailbox                   owned by termio
|   `-- spsc                                 active mailbox variant
|       |-- queue: *BlockingQueue(Message, 64)
|       |   |-- data: [64]Message            owns pending message values
|       |   |-- read / write / len           circular queue bookkeeping
|       |   `-- mutex / cond_not_full        synchronized bounded admission
|       `-- wakeup: xev.Async                owns worker notification handle
|
|-- Message: union(enum)                     write-related variants shown
|   |-- write_small: WriteReq.Small          owns inline bytes
|   |-- write_alloc: WriteReq.Alloc          owns allocated payload
|   |-- write_stable: WriteReq.Stable        borrowed stable storage
|   `-- linefeed_mode: bool                  updates worker conversion flag
|
`-- io_thread: termio.Thread                 borrowed mailbox consumer
    |-- CallbackData.io: *Termio             routes messages to backend
    |-- flags.linefeed_mode: bool            worker-local conversion state
    `-- flags.drain: bool                    discard mode for cleanup

The spsc name does not imply a lock-free implementation: BlockingQueue uses a mutex.
Mailbox.deinit() deinitializes pending messages, destroys the queue, and releases wakeup.
Stable payloads are never freed by Message.deinit(); their storage must remain valid through consumption.
Source: src/termio/mailbox.zig
src/termio/message.zig
src/termio/Thread.zig
src/datastruct/blocking_queue.zig
```

```
[[D] Termio mailbox and write message]
```

```
[E] Ownership gate and mailbox delivery
|
|-- Surface.queueIo(msg, mutex) -> void      take message ownership
|   |-- Check readonly                       gate writes, not all messages
|   |   `-- Deinit write_*; return           release rejected allocated payload
|   `-- Termio.queueMessage(msg, mutex)      transfer message to mailbox path
|
|-- Mailbox.send(msg, mutex) -> void         publish before notification
|   |-- Try queue.push(.instant)             queue owns accepted message
|   `-- Handle full queue                    bounded backpressure
|       |-- Notify IO worker                 request space before waiting
|       |   `-- Deinit on notify failure     drop unqueued message
|       |-- Unlock supplied held mutex       permit worker lock acquisition
|       |-- queue.push(.forever)             wait for admission
|       |   `-- Deinit if push returns zero  release unaccepted payload
|       `-- Relock supplied mutex            restore caller lock state
|
|-- Termio.queueMessage(): mailbox.notify()  wake after publication
|   `-- Thread.wakeupCallback()              IO worker callback
|       `-- drainMailbox()                   pop until empty or handler error
|
`-- Thread.drainMailbox() -> !void           take each popped message
    |-- Deinit messages if flags.drain       skip backend writes
    |-- Apply linefeed_mode messages         preserve ordered mode changes
    |-- Select write_small | write_stable    borrow payload for queueWrite
    |-- Select write_alloc                   defer allocator.free(data)
    |-- Termio.queueWrite(td, bytes, mode)    IO-thread-only backend entry
    |   `-- Exec.queueWrite() -> [F]         copy into pooled async buffers
    `-- Free allocated message after call   also on backend error

Keyboard submissions use .unlocked; other callers may supply an already-held shared mutex.
Readonly rejection still takes ownership. Accepted message bytes need not survive backend queueWrite().
Source: src/Surface.zig
src/termio/Termio.zig
src/termio/mailbox.zig
src/termio/Thread.zig
```

```
[[E] Ownership gate and mailbox deliv]
```

```
[F] Exec pooled asynchronous writes
|
|-- td.backend.exec: Exec.ThreadData         owned in IO worker scope
|   |-- write_stream: xev.Stream             owns PTY write stream
|   |   `-- initFd(pty_fds.write)             -> exec: subprocess PTY endpoint
|   |-- write_queue: xev.WriteQueue          pending stream write requests
|   |-- write_pool: MemoryPool(Write)        owns pointer-stable write slots
|   `-- exited: bool                         suppress writes after child exit
|
|-- Write                                    checked out until completion
|   |-- td: *Exec.ThreadData                 borrowed pool-owner backpointer
|   |-- req: xev.WriteRequest                stable asynchronous request
|   `-- buf: [64]u8                          owns copied write bytes
|
|-- Exec.queueWrite(alloc, td, data, linefeed) -> !void
|   |-- Return if exec.exited                do not enqueue new writes
|   `-- Repeat until input exhausted         split across pooled buffers
|       |-- write_pool.create(alloc)         check out stable Write
|       |-- Set w.td = exec                  retain completion return path
|       |-- Copy bytes into w.buf            detach from message storage
|       |   |-- linefeed = false             copy at most sixty-four bytes
|       |   `-- linefeed = true              expand carriage return to crlf
|       `-- write_stream.queueWrite(...)     enqueue on worker event loop
|           |-- &write_queue / &w.req        stable queue and request
|           `-- slice = w.buf[0..len]        borrowed until write completes
|
`-- ttyWrite(w, result) -> .disarm            asynchronous completion callback
    |-- w.td.write_pool.destroy(w)           return slot for reuse
    `-- Inspect result; log write error      release slot even on failure

The backend copies bytes; it does not retain the message buffer or take its allocation.
Each queued Write keeps both request and buffer stable until completion. A multi-chunk write is not transactional if later allocation fails.
ThreadData.deinit() releases the pool and stream during worker teardown.
Source: src/termio/Exec.zig
```

```
[[F] Exec pooled asynchronous writes]
```
