/** Files that form the source-level integration gate. E01 will add production-tick checks here. */
export const integrationTestFiles = [
  'tests/integration/simulation.test.ts',
  'tests/integration/input-ordering.test.ts',
  'tests/integration/lifecycle.test.ts',
  'tests/integration/economy-entrypoints.test.ts',
  'tests/integration/clock.test.ts',
  'tests/integration/targeting.test.ts',
  'tests/integration/camera.test.ts',
  'tests/integration/orders.test.ts',
  'tests/integration/order-lifecycle.test.ts',
  'tests/integration/economy-calibration.test.ts',
  'tests/integration/cast-reach.test.ts',
] as const;
