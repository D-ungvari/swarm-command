# C04b builder regression boundary amendment

## Finding

Independent C04b review found that two accepted BuildPlace commands could assign one Terran SCV to distant structures in the same tick. The later command overwrote the worker target while both structures retained the builder reference, leaving the earlier structure unable to progress.

## Amendment

Expanded the C04b child boundary from three to four paths by adding `tests/integration/commands.test.ts`. The regression is serialized after C04a; C04c remains after C04b. The parent C04 union already includes this test path. No other ownership or package dependency changes.

## Review and status

Independent boundary review: PASS. The four-path slice remains below the eight-path cap and matches the graph and COORDINATION registry. C04b rejects a second Terran BuildPlace while the SCV is committed to unfinished construction, with the same-tick regression owned by this slice.
