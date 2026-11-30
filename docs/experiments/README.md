# From a repository tree to a focused canvas

A repository map has to answer two different questions. What are the major parts of the system? Which part should a reader open to understand one workflow? These ten experiments follow the change in unit of work, from one architecture tree to a canvas devoted to a selected topic.

Read the saved trees, reports and canvases in order, or compare E29 and E30 side by side. Both received the same four Ghostty checkpoints. Each experiment links to its recorded samples and the archived experiment definition.

## [E11 · Find the core in one checkout](E11.md)

The first experiment asked for one tree from 259 pinned Mapping source files. Two examples illustrated the format. The saved tree provided a starting point for testing whether the same question travelled across repositories.

**Recorded output cells:** 1 finished.

## [E12 · Try the discovery prompt across repositories](E12.md)

A repository-browsing variation of [E11](E11.md) covered Mapping, Pi, OpenCode and Ghostty. It produced 20 trees and four source-coverage reports. A coverage report shows which files were inspected. It cannot establish that a tree describes the code correctly.

**Recorded output cells:** 24 finished.

## [E14 · Turn a core tree into a navigable canvas](E14.md)

One saved [E12](E12.md) tree from each repository became the input. A central diagram carried the overview and peripheral diagrams supplied detail. Later phases expanded the first canvas for each repository, then expanded Mapping and Ghostty once more.

**Recorded output cells:** 30 finished.

## [E16 · Name the subsystems before expanding them](E16.md)

E16 varied the [E12](E12.md) discovery prompt to ask for breadth first. It kept the [E14](E14.md) canvas prompts, making it possible to trace how a different seed fed the same expansion procedure. Its first Ghostty canvas became the common starting point for the next experiments.

**Recorded output cells:** 40 finished.

## [E23 · Branch from the same Ghostty canvas](E23.md)

Three independent expansions started from the first Ghostty canvas in [E16](E16.md). Each sample could use up to two validation repairs. Sample 1 supplied the second canvas in the depth sequence.

**Recorded output cells:** 3 finished.

## [E28 · Follow one branch two levels deeper](E28.md)

Starting from [E23](E23.md) sample 1, step 3 expanded that canvas and step 4 expanded the result. Each step allowed one call. Together with the earlier canvases, these checkpoints supplied four depths for a matched comparison.

**Recorded output cells:** 2 finished.

## [E29 · Expand selected diagrams in place](E29.md)

For each of the four checkpoints, the model chose diagrams that needed more detail and returned the entire expanded canvas. Two samples per checkpoint preserved the surrounding context even when the change concerned a small area.

**Recorded output cells:** 8 finished.

## [E30 · Give one topic its own canvas](E30.md)

E30 used the same four inputs and two samples per depth as [E29](E29.md). This time the model chose a scope, called A, and returned a self-contained canvas for it. Seven projections finished. The remaining step 2 sample failed validation because a referenced content anchor was missing. Both the output and the failure can be compared with the corresponding [E29](E29.md) samples.

**Recorded output cells:** 7 finished, 1 failed.

## [E31 · Separate topic selection from projection](E31.md)

E31 split the [E30](E30.md) task. One stage nominated candidate topics, including related subtrees from different diagrams. Later stages varied the focus instruction and projected specified candidates. The saved nominations let a reader inspect the choice separately from the canvas that followed.

**Recorded output cells:** 67 finished.

## [E32 · Revisit five topics with a pinned definition](E32.md)

E32 selected five [E31](E31.md) topics with relatively low variation between their earlier paired outputs. Version 3 moved the projection definition into its own prompt section while preserving its wording. Two new projections per topic gave ten outputs. For example, one pair follows terminal state to GPU frames and another follows keyboard events to PTY writes. The earlier pairs were reserved for the judge. This selected sample supports comparison on those five topics only.

**Recorded output cells:** 10 finished.

## What the record establishes

The series produced inspectable intermediate artifacts at three scales: the repository tree, successive expansions of a canvas, and a projection for a chosen topic. E29 and E30 isolate a change in deliverable. E31 makes topic selection visible. E32 makes it possible to revisit fixed topics. Completion counts include saved reports and reused outputs where present. They do not measure diagram accuracy or establish a winning prompt.
