export const referenceTarget = {
  patch: '5.0.15',
  label: 'StarCraft II 5.0.15 published hotfix',
  // These remain null until captured from an authorized exact reference.
  // Do not infer a hotfix from the patch string alone.
  expectedBaseBuild: null as number | null,
  expectedDataBuild: null as number | null,
  expectedDataVersion: null as string | null,
  fasterLoopsPerSecond: 22.4,
  protocol: {
    requestPingField: 19,
    responsePingField: 19,
    // RequestPing does not expose a schema revision; pin the source revision in B03.
    revision: 'SC2APIProtocol ping wire subset; upstream commit not yet frozen',
    source: 'https://github.com/Blizzard/s2client-proto/blob/master/docs/protocol.md',
  },
} as const;

export const referenceApiDefaults = {
  host: '127.0.0.1',
  port: 6119,
  timeoutMs: 1500,
} as const;
