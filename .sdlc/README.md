# Swarm Command planning and execution index

Updated 2026-10-04. The approved revival direction supersedes the previous feature-complete/rts.io pivot for this repository. No gameplay implementation is included in the revival planning deliverable.

Start with [the revival master](plans/swarm-command-revival.md), then [the machine-readable graph](plans/swarm-command-revival.graph.json), [COORDINATION](plans/COORDINATION.md) and [GAPS](plans/GAPS.md).

Task specifications are grouped into [foundation](plans/swarm-command-revival-foundation.md), [complete content](plans/swarm-command-revival-content.md), and [AI/maps/presentation/release](plans/swarm-command-revival-release.md). All 88 packages are pending; large packages require preclaimed serial child slices.

The [vision proposal](designs/revival-vision-proposal.md) records the product choices approved in conversation. No VISION.md currently exists and no user-owned vision file has been overwritten.

Use BACKLOG for current priorities and PROGRESS for handoff. Preserve old plans/recon/logs as historical evidence; do not execute a READY/ACTIVE old plan merely from its status. Existing uncommitted gameplay fixes must be preserved.

Execution policy: lowest-rank ready task, explicit dependency/claim checks, failing reproduction where applicable, bounded code changes, relevant tests plus fast gates, independent review, then progress/task evidence update. A required external/reference failure is BLOCKED, never a successful skip. Publication is separate from preparing the candidate.
