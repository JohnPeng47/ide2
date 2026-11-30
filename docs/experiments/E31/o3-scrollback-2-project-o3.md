# Ghostty · step 4 canvas · Cold scrollback compression · sample 2

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 4 · Project all six candidates · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/470d344b-d8de-4d36-a851-fdb329cc17f4.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## Cold scrollback compression · sample 2

```
Cold scrollback compression lifecycle
|
|-- renderer_thread.compression: Compression -> [A]
|   `-- borrowed terminal + shared mutex -> surface: renderer_state
|
|-- screens.get(.primary).pages: PageList, owns storage -> [B]
|   |-- pages: List, owns nodes and retained mappings
|   |   `-- Node.data.compressed: compression.Page, owns encoded -> [D]
|   |-- page_compression: IncrementalCompressionState -> [C]
|   |-- compressPage(node): resident-to-compressed transition -> [E]
|   `-- Node.page() / pagePreservingState() / deinit() -> [F]
|
`-- Terminal.compress(.incremental) -> primary.pages.compress(.incremental)
    |-- pending / complete / unsupported                scheduling result
    `-- alternate screen                               never selected here

Scheduling borrows terminal state; it does not own page storage.
Compression changes residency, not the logical scrollback budget.
Source: src/Surface.zig
src/renderer/Thread.zig
src/terminal/Terminal.zig
src/terminal/PageList.zig
```

```
[Cold scrollback compression lifecycl]
```

```
[A] Idle compression scheduling
|
|-- Compression: renderer.Thread field              owns scheduling state
|   |-- timer / completion / reset_completion       one-shot timer machinery
|   `-- activity: ?u64                              last observed change token
|
|-- wake(thread) -> void
|   |-- Check compression_enabled + scrollback_compression
|   |-- Try state.mutex.tryLock()                   never wait for parsing
|   |   |-- Compare compressionActivity(); return if unchanged
|   |   `-- Keep active deadline on lock contention
|   `-- schedule(thread, 250)                       start or postpone idle
|
|-- timerCallback() -> step(thread): ?u64
|   |-- Stop if configuration disables compression
|   |-- Try shared mutex; retry after 250 ms if busy
|   |-- Read Terminal.compressionActivity() under lock
|   |   `-- Delay 250 ms if changed; save new token
|   `-- Terminal.compress(.incremental) -> [C]       run while holding lock
|       |-- Reschedule pending after 1 ms
|       `-- Stop on complete / unsupported; unlock on return
|
`-- changeConfig() / deinit()
    |-- Clear activity on disabled-to-enabled transition
    `-- Release timer when renderer.Thread is deinitialized

Only compression-relevant activity restarts the idle interval.
A generic renderer wake does not indefinitely postpone an existing deadline.
Source: src/renderer/Thread.zig
src/terminal/Terminal.zig
```

```
[[A] Idle compression scheduling]
```

```
[B] PageList compression storage
|
|-- pages: List                                  owns ordered page nodes
|   |-- first -> next -> last                     oldest history to bottom
|   `-- Node
|       |-- prev / next / serial                  links and reference generation
|       |-- owned: pool | heap                    backing allocation provenance
|       `-- data: resident | compressed           exactly one representation
|           |-- resident: page.Page               metadata and usable mapping
|           `-- compressed: compression.Page      metadata and encoded bytes
|
|-- pool: MemoryPool                             owns allocation infrastructure
|   |-- nodes: NodePool / pins: PinPool           node and pin allocations
|   |-- pages: PagePool                           standard-sized backing blocks
|   `-- alloc: Allocator                         handle for encoded allocations
|
|-- viewport: active | top | pin                 current visible region
|   |-- viewport_pin: *Pin                       tracked scroll position
|   `-- viewport_pin_row_offset: ?usize          cached offset for pin mode
|
|-- cols / rows / total_rows / limits            dimensions and history limits
|   |-- page_size: usize                         logical backing allocation bytes
|   |   `-- pool: full item; heap: exact mapping; excludes encoded and idle pool
|   `-- page_serial / page_serial_epoch          reference validity boundaries
|       |-- Node.serial                          refreshed on reuse or replacement
|       `-- epoch                                reset floor, not minimum live serial
|
`-- page_compression: IncrementalCompressionState owns continuation state
    |-- activity_serial: u48                     wrapping opaque change token
    |-- last_serial: ?u64                        last inspected candidate
    |-- next_serial: u64                         prior allocation frontier
    |-- flags.did_compress / flags.verifying     pass convergence state
    `-- markActivity() / reset()                 increment token / preserve token

PageList belongs to screen: Screen.pages; allocation provenance is independent of residency.
A serial at or above the epoch still requires live-list validation.
Compression retains mappings and leaves page_size unchanged; pools are not thread-safe.
Source: src/terminal/PageList.zig
```

```
[[B] PageList compression storage]
```

```
[C] Incremental cold-page pass
|
|-- Terminal.compress(.incremental) -> primary.pages.compressIncremental()
|   |-- Check terminal_mem.canReclaim(.strict)
|   `-- Reset progress and return unsupported if unavailable
|
|-- CompressionIterator.init(PageList)             derive boundaries from metadata
|   |-- Start at pages.first; stop before getTopLeft(.active).node
|   |   `-- Exclude mixed history/active boundary page entirely
|   `-- Skip viewport_first through viewport_last, inclusively
|       `-- Read pins and metadata only; never restore during traversal
|
|-- Recover last_serial continuation               search current cold candidates
|   |-- Find exact serial; resume after its node
|   |-- Restart from first if missing or a serial >= next_serial precedes it
|   `-- Save next_serial = page_serial              detect later inserted generations
|
|-- Inspect up to 8 candidates                     count already-compressed nodes too
|   |-- Save each candidate's serial in last_serial
|   |-- Skip compressed nodes without decoding
|   `-- compressPage(first resident candidate) -> [E]
|       |-- Set did_compress on success
|       `-- Stop this step after one attempt, including failure
|
`-- Return or restart at the active boundary
    |-- Return pending if iterator has not reached boundary
    |-- Restart from oldest if !verifying or did_compress
    |   `-- Set verifying; clear progress and did_compress; retain activity token
    `-- Reset progress and return complete after a zero-success verification pass

The eight-candidate limit excludes continuation lookup and viewport skipping.
This is bounded encoding work, not a hard bound on traversal time or page size.
Complete means convergence, not that every eligible page could be compressed.
Source: src/terminal/Terminal.zig
src/terminal/PageList.zig
```

```
[[C] Incremental cold-page pass]
```

```
[D] compression.Page representation
|
|-- page: page.Page                              complete metadata value
|   |-- memory: aligned byte slice               aliases node-owned mapping
|   |   `-- virtual range retained               contents invalid until restored
|   |-- size / capacity / dirty                  dimensions and dirty state
|   `-- offsets / allocator-set bookkeeping      preserved beyond raw bytes
|       `-- -> page-layout: Page                  offset-based internal views
|
|-- encoded: []u8                                owns exact-sized raw lz4 block
|   |-- source: entire Page.memory               opaque backing snapshot
|   `-- immutable while compressed               no live edits to encoded state
|
|-- alloc: Allocator                             handle used to free encoded
|   `-- backing allocator state                  must outlive compressed value
|
`-- init() inputs                               borrowed only during encoding
    |-- source: *const page.Page                 unchanged resident source
    |-- scratch: []u8                            capped below break-even size
    |-- table: *lz4.HashTable                    temporary encoder workspace
    `-- requiredScratch(raw_len)                 raw minus overhead minus one
        `-- overhead = sizeof(compression.Page) - sizeof(page.Page)

This value owns encoded only; PageList owns the retained pool or heap mapping.
Metadata must survive alongside bytes; a byte-only snapshot is insufficient.
The codec performs no decommit, recommit or backing release.
Source: src/terminal/compress/Page.zig
```

```
[[D] compression.Page representation]
```

```
[E] Encode and publish one cold page
|
|-- PageList.compressPage(node) -> bool             accept resident nodes only
|   |-- Calculate compression.Page.requiredScratch(page.memory.len)
|   `-- Return false for codec limits or no useful output capacity
|
|-- CompressionScratch.init(pool, required, raw_len)
|   |-- Borrow pool.pages item + recommit if required <= std_size
|   |-- Allocate temporary aligned raw_len buffer otherwise
|   `-- Create local lz4.HashTable                  retained by neither node nor codec
|
|-- compression.Page.init(pool.alloc, page, scratch, table) -> ?Page
|   |-- Encode full mapping into capped scratch
|   |-- Return null if encoding cannot beat representation overhead
|   |-- Duplicate exact encoded length into owned bytes -> [D]
|   `-- Release scratch before touching source residency
|       |-- Return pooled scratch using zero-mode decommit of dirty prefix
|       `-- Free temporary scratch allocation
|
`-- terminal_mem.decommit(.strict, mapping, mapping.len) -> bool
    |-- Discard physical contents while retaining virtual range
    |-- Free candidate encoded bytes on failure; return false
    `-- Publish node.data = .compressed(candidate) only after success
        `-- Return true; retain owned provenance, serial and logical page_size

Every unsuccessful attempt leaves the source resident and unchanged.
Savings include representation sizes, but exclude allocator overhead and reserved address space.
Strict reclamation is platform-gated; zero-filling alone is not a production substitute.
Source: src/terminal/PageList.zig
src/terminal/compress/Page.zig
src/terminal/mem.zig
```

```
[[E] Encode and publish one cold page]
```

```
[F] Restore, inspect and release services
|
|-- Node.page() -> *Page                           ordinary content access
|   |-- Return resident page directly
|   `-- Node.restore(.preserve)                    compressed content access
|       |-- terminal_mem.recommit(page.memory)     prepare retained range
|       |-- compression.Page.restore() -> Page     decode into same mapping
|       |-- compression.Page.deinit()              free encoded bytes only
|       `-- Install .resident; return its address
|
|-- Node.pagePreservingState(alloc) -> !PreservedPage
|   |-- Return .borrowed: *const Page if resident
|   `-- Allocate exact-sized aligned buffer if compressed
|       |-- compression.Page.cloneBuf(buffer) -> Page
|       |   `-- Copy metadata, rebase memory and decode into caller buffer
|       `-- Return .owned: { page, alloc }; original stays compressed
|           `-- PreservedPage.deinit()              free owned buffer; borrowed is no-op
|
|-- Node.restore(.discard) -> *Page                reuse or destruction access
|   |-- Recommit retained mapping; skip decoding
|   `-- Free encoded and install resident metadata; contents must be overwritten
|
`-- PageList.deinit() -> void                      release complete storage
    |-- Release tracked_pins map
    |-- releasePages(pool, pages)                  walk nodes oldest to newest
    |   |-- Node.restore(.discard)                 drop encoding without decode
    |   |-- Release heap mapping via page allocator
    |   |-- Release pool backing via releasePoolPage()
    |   |   `-- Native: release item; wasm: zero and return to free list
    |   `-- Return node to NodePool
    `-- pool.deinit()                             release page, node and pin pools

Content access requires exclusive PageList access, including borrowed preserved pages.
Normal restore allocates no replacement mapping; decode corruption panics at Node's boundary.
Live row/cell pointers require residency; discarded contents must never be read.
Source: src/terminal/PageList.zig
src/terminal/compress/Page.zig
src/terminal/mem.zig
```

```
[[F] Restore, inspect and release ser]
```
