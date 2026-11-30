# Ghostty · step 4 canvas · Cold scrollback compression · sample 1

[E31 · Separate topic selection from projection](../E31.md) · [Experiment overview](../README.md)

Phase 4 · Project all six candidates · finished · attempt 1

[Run record](https://github.com/JohnPeng47/ide2/blob/010f476a7cabcd812daab2cb40d0e0920baa3f33/.diagrams/eval-runs/471e81bb-d7e5-4032-91c0-2e7b0aa53a3d.json) · Cell `7bde3dc7-4843-4b77-9e9a-8704ed69dca8:1:alternative`

Pinned prompt **Ghostty projection of a given A** (v2).

## Cold scrollback compression · sample 1

```
Cold scrollback compression lifecycle
|
|-- renderer.Thread.compression: Compression -> [A]
|   `-- Surface.renderer_thread owns scheduler; terminal is borrowed
|
`-- Terminal.compress(.incremental)
    |-- screens.get(.primary).pages              primary storage target
    |   `-- -> terminal: screens (outside scope); alternate excluded
    |
    `-- PageList: screen-owned storage -> [B]
        |-- pages: List; owns linked Node values
        |   |-- data: resident | compressed
        |   |   `-- compressed: compression.Page -> [D]
        |   `-- compressPage(node) -> bool -> [E]
        |-- pool: MemoryPool                    allocation infrastructure
        |-- viewport / rows / limits / page_size
        |-- page_serial / page_serial_epoch     storage identity checks
        |-- page_compression: IncrementalCompressionState -> [C]
        `-- Node access / PageList teardown -> [F]

The scheduler owns no page contents. PageList nodes retain backing ownership in both representations.
Source: src/renderer/Thread.zig
src/terminal/Terminal.zig
src/terminal/PageList.zig
```

```
[Cold scrollback compression lifecycl]
```

```
[A] Compression idle scheduling
|
|-- Compression: renderer-thread-owned state
|   |-- timer / completion / reset_completion    one shot scheduling
|   |-- activity: ?u64                          last observed token
|   `-- idle_interval = 250ms / step_interval = 1ms
|
|-- wake(thread) -> void
|   |-- Check compression_enabled / scrollback_compression
|   |   `-- Return when build or config disables compression
|   |-- Try state.mutex.tryLock()
|   |   |-- Read Terminal.compressionActivity(); unlock
|   |   |   `-- Return if unchanged; otherwise save token
|   |   `-- Preserve active deadline on lock contention
|   `-- schedule(thread, 250) -> timer.reset()
|       `-- Arm or postpone when changed, or contended without timer
|
`-- timerCallback() -> step(thread) -> ?u64
    |-- Stop on disabled config; disarm on timer cancellation/error
    |-- Try state.mutex.tryLock()
    |   `-- Retry after 250ms if busy; never wait for this lock
    |-- Read Terminal.compressionActivity() under lock
    |   `-- Save changed token; retry after another 250ms
    |-- Call Terminal.compress(.incremental) -> [C]
    |   |-- pending -> schedule(thread, 1)
    |   `-- complete | unsupported -> stop scheduling
    `-- Unlock state.mutex before returning
        `-- -> surface: renderer_state (outside scope), shared lock

Renderer wakes trigger wake(), but unchanged activity does not postpone compression. Terminal owns eligibility decisions.
Source: src/renderer/Thread.zig
src/terminal/Terminal.zig
```

```
[[A] Compression idle scheduling]
```

```
[B] PageList storage and traversal state
|
|-- pages: List                               owns history and active nodes
|   `-- Node
|       |-- prev / next                       oldest to newest links
|       |-- serial: u64                       current storage generation
|       |-- owned: pool | heap                backing allocation provenance
|       |-- data: union(enum)                 exactly one representation
|       |   |-- resident: page.Page
|       |   `-- compressed: compression.Page -> [D]
|       `-- Page.memory                       same retained address range
|           `-- pool: full standard item; heap: exact memory.len allocation
|
|-- pool: MemoryPool                          owns allocation infrastructure
|   |-- alloc: Allocator                      encoded bytes allocator handle
|   |-- nodes: NodePool / pages: PagePool      nodes and standard backing
|   |-- pins: PinPool                         pin allocation storage
|   `-- CompressionScratch: pooled | allocated
|       `-- Temporary buffer; hash table is local, neither survives encoding
|
|-- viewport: active | top | pin              visible region selector
|   |-- viewport_pin / viewport_pin_row_offset?
|   |   `-- Preallocated pin; cached offset only meaningful for pin viewport
|   |-- cols / rows / total_rows / limits     geometry and history budget
|   `-- page_size: usize                      logical raw backing bytes
|       `-- Excludes encoded bytes and unused pool items; unchanged by decommit
|
|-- page_serial / page_serial_epoch: u64      storage reference validity
|   |-- page_serial                          next generation assignment
|   `-- page_serial_epoch                    reset validity lower bound
|       `-- Below epoch is stale; otherwise still check the live node
|
`-- page_compression: IncrementalCompressionState
    |-- activity_serial: u48                 wrapping opaque change token
    |   `-- markActivity() increments; reset() preserves token
    |-- last_serial: ?u64                    last inspected node identity
    |-- next_serial: u64                     prior allocation frontier
    `-- flags.did_compress / flags.verifying
        `-- Traversal progress uses generations, never a saved node pointer

Provenance is independent of compression and cannot be inferred from allocation length. Generations are not sorted in list order.
Source: src/terminal/PageList.zig
```

```
[[B] PageList storage and traversal s]
```

```
[C] Incremental cold-page traversal
|
|-- Terminal.compress(.incremental) -> CompressionResult
|   |-- Select screens.get(.primary).pages
|   `-- Call PageList.compress(.incremental) -> compressIncremental()
|
|-- Check terminal_mem.canReclaim(.strict)
|   |-- Reset traversal and return unsupported when unavailable
|   `-- Initialize CompressionIterator from page metadata and pins
|       |-- Start at pages.first; stop before getTopLeft(.active).node
|       |   `-- Exclude the mixed history/active boundary page entirely
|       `-- Skip viewport_first through viewport_last inclusively
|           `-- Inspect boundaries without restoring compressed pages
|
|-- Locate state.last_serial in the eligible cold prefix
|   |-- Resume after exact match
|   |-- Restart at oldest if marker is missing
|   |-- Restart if node.serial >= saved next_serial before the marker
|   `-- Save next_serial = page_serial for the next invocation
|
|-- Inspect at most 8 candidate nodes
|   |-- Save each candidate's serial in last_serial
|   |-- Count already-compressed nodes, then skip their contents
|   `-- Attempt compressPage() on at most one resident node -> [E]
|       `-- Set did_compress on success; stop candidate loop either way
|
`-- Finish step -> pending | complete
    |-- Return pending if iterator has not reached the active boundary
    |-- Restart from oldest with verifying = true
    |   `-- Do this after initial traversal or any pass with a success
    `-- Reset traversal and return complete after a zero-success verification
        `-- Preserve activity token for future idle scheduling

The bound covers candidate inspection and one encoding attempt, not marker lookup or viewport skipping. Complete does not mean every cold page compressed.
Source: src/terminal/Terminal.zig
src/terminal/PageList.zig
```

```
[[C] Incremental cold-page traversal]
```

```
[D] compression.Page representation
|
|-- page: page.Page                           complete metadata value
|   |-- memory: aligned slice                 borrowed node-owned mapping
|   |   `-- Retained address range; do not read while compressed
|   |-- offsets / dimensions / dirty          layout and live state
|   `-- allocator and set bookkeeping         metadata outside raw bytes
|       `-- -> page-layout: Page (outside scope), offset-based storage
|
|-- encoded: []u8                             owns exact raw lz4 block
|   |-- Snapshot covers all Page.memory bytes
|   `-- Immutable while installed in Node.data.compressed
|
|-- alloc: Allocator                          encoded allocation handle
|   |-- Supplied as PageList.pool.alloc
|   `-- Backing allocator state must outlive this representation
|
|-- scratch: []u8 / table: *lz4.HashTable      borrowed init arguments
|   |-- Not retained as fields
|   `-- requiredScratch(raw_len)
|       `-- raw_len - representation_overhead - 1; zero if too small
|
`-- restore() / cloneBuf(memory) / deinit() -> [F]
    |-- restore(): Page                      aliases retained mapping
    |-- cloneBuf(): Page                     aliases caller-supplied buffer
    `-- deinit(): void                       releases encoded only

The codec owns encoded bytes, never the retained mapping. Metadata must accompany the byte snapshot; bytes alone are insufficient.
Source: src/terminal/compress/Page.zig
```

```
[[D] compression.Page representation]
```

```
[E] compressPage candidate publication
|
|-- compressPage(node) -> bool
|   |-- Reject already-compressed nodes
|   `-- Compute compression.Page.requiredScratch(page.memory.len)
|       `-- Reject unsupported size or zero useful capacity
|
|-- Acquire CompressionScratch and local lz4.HashTable
|   |-- Borrow pool item if required <= std_size; recommit it
|   `-- Otherwise allocate temporary page-aligned raw_len buffer
|
|-- Call compression.Page.init(pool.alloc, page, scratch, table) -> [D]
|   |-- Encode Page.memory into bounded scratch
|   |-- Reject when encoding crosses strict break-even size
|   |   `-- sizeof(compressed) + encoded_len < sizeof(Page) + raw_len
|   |-- Duplicate successful bytes into exact-sized owned allocation
|   `-- Copy complete Page metadata; leave source unchanged
|
|-- Release scratch before attempting source decommit
|   |-- Clear dirty prefix and return pooled scratch, or free temporary buffer
|   `-- Keep only candidate metadata and its owned encoded bytes
|
`-- Call terminal_mem.decommit(.strict, memory, memory.len)
    |-- Free candidate encoded bytes and return false on failure
    |   `-- Leave node resident with original contents unchanged
    `-- Publish node.data = .compressed only after success
        `-- Retain mapping, provenance, serial and logical page_size

All unsuccessful attempts leave the source resident. Strict decommit reclaims physical backing without relinquishing its address range.
Source: src/terminal/PageList.zig
src/terminal/compress/Page.zig
src/terminal/mem.zig
```

```
[[E] compressPage candidate publicati]
```

```
[F] Node access and storage release
|
|-- Node.page() -> *Page
|   |-- Return resident page directly
|   `-- Call Node.restore(.preserve) for compressed data
|       |-- terminal_mem.recommit(retained memory)
|       |-- compression.Page.restore() -> decoded Page metadata
|       |   `-- Decode into same mapping; panic on internal corruption
|       |-- compression.Page.deinit() -> free encoded allocation
|       `-- Install data.resident; return its address
|
|-- Node.pagePreservingState(alloc) -> Allocator.Error!PreservedPage
|   |-- Return borrowed: *const Page for resident data
|   `-- Allocate exact-sized aligned buffer for compressed data
|       |-- compression.Page.cloneBuf(buffer) -> Page
|       |   `-- Copy metadata; rebase memory; decode without changing node
|       `-- Return owned: { page, alloc }
|           `-- PreservedPage.deinit() frees owned buffer, not borrowed page
|
|-- Node.storage() / rows() / cols() / capacity() -> metadata
|   |-- Read either representation without decoding
|   `-- pageIfResident() -> ?*Page; null instead of restoring
|
`-- PageList.deinit() -> void
    |-- Release tracked_pins bookkeeping
    |-- releasePages(pool, pages) -> visit each node
    |   |-- Node.restore(.discard) -> recommit, skip decode, free encoded
    |   |-- Release backing according to node.owned
    |   |   |-- pool -> releasePoolPage(); native releases to allocator
    |   |   `-- heap -> pool.pages.allocator.free(page.memory)
    |   `-- Destroy node through pool.nodes
    `-- pool.deinit() -> release page, node and pin pools

Normal restoration allocates no replacement mapping. PreservedPage borrowing requires exclusive PageList access; discard mode permits no content reads before overwrite or destruction.
Source: src/terminal/PageList.zig
src/terminal/compress/Page.zig
src/terminal/mem.zig
```

```
[[F] Node access and storage release]
```
