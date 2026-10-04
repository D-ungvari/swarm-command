import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { referenceApiDefaults, referenceTarget } from './config.ts';

interface GameVersion {
  gameVersion: string;
  dataVersion: string;
  dataBuild: number;
  baseBuild: number;
}

interface InstallCandidate {
  root: string;
  executables: Array<{ path: string; baseBuild: number | null; sha256: string }>;
  buildInfo: { path: string; sha256: string } | null;
}

export interface ReferenceProbeReport {
  status: 'BLOCKED_NO_INSTALL' | 'BLOCKED_RUNTIME_NOT_RUNNING' | 'BLOCKED_TARGET_UNPINNED' | 'REJECTED_WRONG_PATCH' | 'REJECTED_IDENTITY_MISMATCH' | 'CANDIDATE_MATCHES_PATCH';
  target: typeof referenceTarget;
  protocolRevision: string;
  protocolEvidence: string;
  runtimeEndpoint: string;
  runtime: GameVersion | null;
  runtimeMatch: { patchMatches: boolean; exactBuildPinned: boolean } | null;
  sourceHashes: string[];
  installations: InstallCandidate[];
  blocker: string | null;
}

function sha256(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function executableCandidates(root: string): Array<{ path: string; baseBuild: number | null; sha256: string }> {
  const paths = [join(root, 'Support64', 'SC2.exe')];
  const versions = join(root, 'Versions');
  if (existsSync(versions)) {
    for (const entry of readdirSync(versions, { withFileTypes: true })) {
      const match = /^Base(\d+)$/.exec(entry.name);
      if (entry.isDirectory() && match) paths.push(join(versions, entry.name, 'SC2_x64.exe'));
    }
  }
  return [...new Set(paths)].filter((path) => existsSync(path) && statSync(path).isFile()).map((path) => {
    const baseMatch = /[\\/]Base(\d+)[\\/]/i.exec(path);
    return { path, baseBuild: baseMatch ? Number(baseMatch[1]) : null, sha256: sha256(path) };
  });
}

function candidateRoots(): string[] {
  const roots = [
    process.env.SC2_PATH,
    process.env['ProgramFiles'] ? join(process.env['ProgramFiles'], 'StarCraft II') : undefined,
    process.env['ProgramFiles(x86)'] ? join(process.env['ProgramFiles(x86)'] as string, 'StarCraft II') : undefined,
    'C:\\Program Files\\StarCraft II',
    'C:\\Program Files (x86)\\StarCraft II',
    'C:\\Games\\StarCraft II',
  ].filter((value): value is string => Boolean(value));
  const pathHints = (process.env.SC2_PATHS ?? '').split(delimiter).filter(Boolean);
  return [...new Set([...roots, ...pathHints, ...registryInstallRoots()].map((path) => resolve(path)))];
}

function registryInstallRoots(): string[] {
  if (process.platform !== 'win32') return [];
  const keys = [
    'HKCU\\Software\\Blizzard Entertainment\\StarCraft II',
    'HKLM\\Software\\Blizzard Entertainment\\StarCraft II',
    'HKLM\\Software\\WOW6432Node\\Blizzard Entertainment\\StarCraft II',
  ];
  return keys.flatMap((key) => {
    const result = spawnSync('reg.exe', ['query', key, '/v', 'InstallPath'], { encoding: 'utf8', timeout: 2_000 });
    if (result.status !== 0 || !result.stdout) return [];
    const match = /^\s*InstallPath\s+REG_SZ\s+(.+?)\s*$/mi.exec(result.stdout);
    return match?.[1] ? [match[1]] : [];
  });
}

function findInstallations(): InstallCandidate[] {
  return candidateRoots().flatMap((root) => {
    if (!existsSync(root) || !statSync(root).isDirectory()) return [];
    const executables = executableCandidates(root);
    if (executables.length === 0) return [];
    const buildInfoPath = join(root, '.build.info');
    const buildInfo = existsSync(buildInfoPath) && statSync(buildInfoPath).isFile()
      ? { path: buildInfoPath, sha256: sha256(buildInfoPath) }
      : null;
    return [{ root, executables, buildInfo }];
  });
}

function readVarint(bytes: Uint8Array, initialOffset: number): { value: number; offset: number } {
  let value = 0;
  let multiplier = 1;
  let offset = initialOffset;
  while (offset < bytes.length) {
    const byte = bytes[offset++] as number;
    value += (byte & 0x7f) * multiplier;
    if ((byte & 0x80) === 0) return { value, offset };
    multiplier *= 128;
    if (multiplier > Number.MAX_SAFE_INTEGER) throw new Error('protobuf varint exceeds safe integer range');
  }
  throw new Error('truncated protobuf varint');
}

function parsePing(bytes: Uint8Array): GameVersion {
  const message = new Map<number, string | number>();
  let offset = 0;
  while (offset < bytes.length) {
    const tag = readVarint(bytes, offset);
    offset = tag.offset;
    const field = tag.value >> 3;
    const wire = tag.value & 7;
    if (wire === 0) {
      const value = readVarint(bytes, offset);
      offset = value.offset;
      message.set(field, value.value);
    } else if (wire === 2) {
      const length = readVarint(bytes, offset);
      offset = length.offset;
      const end = offset + length.value;
      if (end > bytes.length) throw new Error('truncated protobuf field');
      message.set(field, new TextDecoder().decode(bytes.subarray(offset, end)));
      offset = end;
    } else if (wire === 1 || wire === 5) {
      offset += wire === 1 ? 8 : 4;
    } else {
      throw new Error(`unsupported protobuf wire type ${wire}`);
    }
  }
  const gameVersion = message.get(1);
  const dataVersion = message.get(2);
  const dataBuild = message.get(3);
  const baseBuild = message.get(4);
  if (typeof gameVersion !== 'string' || typeof dataVersion !== 'string' || typeof dataBuild !== 'number' || typeof baseBuild !== 'number') {
    throw new Error('SC2 API ping response is missing required version fields');
  }
  return { gameVersion, dataVersion, dataBuild, baseBuild };
}

export function decodePingResponse(response: Uint8Array): GameVersion {
  let offset = 0;
  while (offset < response.length) {
    const tag = readVarint(response, offset);
    offset = tag.offset;
    const field = tag.value >> 3;
    const wire = tag.value & 7;
    if (wire === 2) {
      const length = readVarint(response, offset);
      offset = length.offset;
      const end = offset + length.value;
      if (end > response.length) throw new Error('truncated protobuf response field');
      if (field === referenceTarget.protocol.responsePingField) return parsePing(response.subarray(offset, end));
      offset = end;
    } else if (wire === 0) {
      offset = readVarint(response, offset).offset;
    } else if (wire === 1 || wire === 5) {
      offset += wire === 1 ? 8 : 4;
    } else {
      throw new Error(`unsupported protobuf response wire type ${wire}`);
    }
  }
  throw new Error('SC2 API response did not contain ResponsePing');
}

function encodePingRequest(): Uint8Array {
  const fieldTag = (referenceTarget.protocol.requestPingField << 3) | 2;
  const tagBytes: number[] = [];
  let value = fieldTag;
  while (value > 0x7f) {
    tagBytes.push((value & 0x7f) | 0x80);
    value >>>= 7;
  }
  tagBytes.push(value);
  return new Uint8Array([...tagBytes, 0]);
}

async function queryRunningClient(host: string, port: number, timeoutMs: number): Promise<GameVersion> {
  return await new Promise((resolvePromise, rejectPromise) => {
    const socket = new WebSocket(`ws://${host}:${port}/sc2api`);
    socket.binaryType = 'arraybuffer';
    let settled = false;
    const timeout = setTimeout(() => finish(new Error(`SC2 API did not answer within ${timeoutMs}ms`)), timeoutMs);
    function finish(error?: Error, version?: GameVersion): void {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      try { socket.close(); } catch { /* socket may not have opened */ }
      if (error) rejectPromise(error);
      else resolvePromise(version as GameVersion);
    }
    socket.addEventListener('open', () => {
      const payload = encodePingRequest();
      const sendBuffer = new Uint8Array(payload.byteLength);
      sendBuffer.set(payload);
      socket.send(sendBuffer.buffer);
    }, { once: true });
    socket.addEventListener('message', (event) => {
      try {
        const payload = event.data instanceof ArrayBuffer ? new Uint8Array(event.data) : null;
        if (!payload) throw new Error('SC2 API returned a non-binary protobuf frame');
        finish(undefined, decodePingResponse(payload));
      } catch (error) {
        finish(error instanceof Error ? error : new Error(String(error)));
      }
    }, { once: true });
    socket.addEventListener('error', () => finish(new Error(`cannot connect to ws://${host}:${port}/sc2api`)), { once: true });
  });
}

function patchOf(version: string): string | null {
  const match = /^(\d+\.\d+\.\d+)(?:\.|$)/.exec(version);
  return match?.[1] ?? null;
}

export function assessVersion(version: GameVersion, target = referenceTarget): { status: ReferenceProbeReport['status']; patchMatches: boolean; exactBuildPinned: boolean; blocker: string | null } {
  const patchMatches = patchOf(version.gameVersion) === target.patch;
  if (!patchMatches) {
    return { status: 'REJECTED_WRONG_PATCH', patchMatches, exactBuildPinned: false, blocker: `Expected patch ${target.patch}; API reported ${version.gameVersion}.` };
  }
  const identityConfigured = target.expectedBaseBuild !== null
    && target.expectedDataBuild !== null
    && target.expectedDataVersion !== null;
  if (!identityConfigured) {
    return { status: 'BLOCKED_TARGET_UNPINNED', patchMatches, exactBuildPinned: false, blocker: 'The patch label matches, but B02 has no verified hotfix base-build/data-build/data-version tuple to compare against.' };
  }
  const exactBuildPinned = target.expectedBaseBuild === version.baseBuild
    && target.expectedDataBuild === version.dataBuild
    && target.expectedDataVersion?.toUpperCase() === version.dataVersion.toUpperCase();
  if (!exactBuildPinned) {
    return { status: 'REJECTED_IDENTITY_MISMATCH', patchMatches, exactBuildPinned, blocker: 'The patch label matches, but the API base-build/data-build/data-version tuple differs from the pinned hotfix identity.' };
  }
  return { status: 'CANDIDATE_MATCHES_PATCH', patchMatches, exactBuildPinned, blocker: null };
}

function makeFixtureResponse(version: GameVersion): Uint8Array {
  const encodeVarint = (value: number): number[] => {
    const bytes: number[] = [];
    while (value > 0x7f) { bytes.push((value & 0x7f) | 0x80); value >>>= 7; }
    bytes.push(value);
    return bytes;
  };
  const textField = (field: number, value: string): number[] => {
    const data = [...new TextEncoder().encode(value)];
    return [...encodeVarint((field << 3) | 2), ...encodeVarint(data.length), ...data];
  };
  const uintField = (field: number, value: number): number[] => [...encodeVarint(field << 3), ...encodeVarint(value)];
  const ping = new Uint8Array([
    ...textField(1, version.gameVersion), ...textField(2, version.dataVersion),
    ...uintField(3, version.dataBuild), ...uintField(4, version.baseBuild),
  ]);
  return new Uint8Array([0x9a, 0x01, ...encodeVarint(ping.length), ...ping]);
}

export function selfTest(): void {
  const fixture = { gameVersion: '5.0.15.96826', dataVersion: '0123456789ABCDEF', dataBuild: 96826, baseBuild: 96826 };
  const decoded = decodePingResponse(makeFixtureResponse(fixture));
  if (JSON.stringify(decoded) !== JSON.stringify(fixture)) throw new Error('RequestPing protobuf fixture did not round-trip');
  if (assessVersion({ ...fixture, gameVersion: '5.0.14.96590' }).status !== 'REJECTED_WRONG_PATCH') throw new Error('wrong patch was not rejected');
  if (assessVersion(fixture).status !== 'BLOCKED_TARGET_UNPINNED') throw new Error('unverified hotfix identity was incorrectly accepted');
  const pinnedTarget = { ...referenceTarget, expectedBaseBuild: 90000, expectedDataBuild: 96826, expectedDataVersion: fixture.dataVersion };
  if (assessVersion(fixture, pinnedTarget).status !== 'REJECTED_IDENTITY_MISMATCH') throw new Error('same-patch wrong hotfix identity was not rejected');
  if (assessVersion({ ...fixture, baseBuild: 90000 }, pinnedTarget).status !== 'CANDIDATE_MATCHES_PATCH') throw new Error('exact pinned hotfix identity was not accepted as a candidate');
  console.log('SC2 reference probe self-test PASS (ping decode, wrong-patch rejection, unpinned block, exact hotfix identity gate).');
}

export async function probeReference(): Promise<ReferenceProbeReport> {
  const host = process.env.SC2_API_HOST ?? referenceApiDefaults.host;
  const parsedPort = Number(process.env.SC2_API_PORT ?? referenceApiDefaults.port);
  const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : referenceApiDefaults.port;
  const installations = findInstallations();
  const sourceHashes = installations.flatMap((install) => [
    ...install.executables.map((entry) => `${entry.path} sha256:${entry.sha256}`),
    ...(install.buildInfo ? [`${install.buildInfo.path} sha256:${install.buildInfo.sha256}`] : []),
  ]);
  const runtimeEndpoint = `ws://${host}:${port}/sc2api`;
  let runtime: GameVersion | null = null;
  let match: ReferenceProbeReport['runtimeMatch'] = null;
  let status: ReferenceProbeReport['status'];
  let blocker: string | null = null;
  try {
    runtime = await queryRunningClient(host, port, referenceApiDefaults.timeoutMs);
    const assessed = assessVersion(runtime);
    status = assessed.status;
    match = { patchMatches: assessed.patchMatches, exactBuildPinned: assessed.exactBuildPinned };
    blocker = assessed.blocker;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    if (installations.length === 0) {
      status = 'BLOCKED_NO_INSTALL';
      blocker = `No local StarCraft II executable was found and no SC2 API answered at ${runtimeEndpoint} (${detail}). Set SC2_PATH to the root of an already installed, authorized exact-version client; this probe will not install or launch it.`;
    } else {
      status = 'BLOCKED_RUNTIME_NOT_RUNNING';
      blocker = `${detail}. Start the installed SC2 client with its local API enabled, then rerun reference:probe; no process was launched by this tool.`;
    }
  }
  return {
    status,
    target: referenceTarget,
    protocolRevision: referenceTarget.protocol.revision,
    protocolEvidence: referenceTarget.protocol.source,
    runtimeEndpoint,
    runtime,
    runtimeMatch: match,
    sourceHashes,
    installations,
    blocker,
  };
}

async function main(): Promise<number> {
  if (process.argv.includes('--self-test')) {
    selfTest();
    return 0;
  }
  const report = await probeReference();
  console.log(JSON.stringify(report, null, 2));
  return report.status.startsWith('REJECTED_') ? 1 : report.status === 'CANDIDATE_MATCHES_PATCH' ? 0 : 2;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/discover.ts')) {
  void main().then((status) => process.exit(status)).catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
