import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { chromium, firefox } from '@playwright/test';
import { integrationTestFiles } from '../tests/integration/harness.ts';
import { qualificationRequirements, reportQualification } from './qualification.ts';
import { probeReference, selfTest as selfTestReferenceProbe } from './sc2-reference/discover.ts';

interface VitestReport {
  success: boolean;
  numTodoTests: number;
  numPendingTests: number;
  testResults: Array<{ assertionResults: Array<{ status: string }> }>;
}

function runVitest(files: readonly string[], failOnTodo: boolean): number {
  const reportPath = join(tmpdir(), `swarm-integration-${process.pid}-${Date.now()}.json`);
  writeFileSync(reportPath, '');
  const vitest = resolve('node_modules/vitest/vitest.mjs');
  const result = spawnSync(process.execPath, [vitest, 'run', ...files, '--reporter=default', '--reporter=json', `--outputFile.json=${reportPath}`], { stdio: 'inherit' });
  if (result.error || result.status !== 0) {
    if (existsSync(reportPath)) unlinkSync(reportPath);
    console.error(`FAILED: Vitest could not run the requested suites${result.error ? `: ${result.error.message}` : '.'}`);
    return 1;
  }
  const report = JSON.parse(readFileSync(reportPath, 'utf8')) as VitestReport;
  unlinkSync(reportPath);
  if (!report.success) return 1;
  const pending = report.numTodoTests + report.numPendingTests;
  if (failOnTodo && pending > 0) {
    console.error(`BLOCKED: ${pending} integration cases are pending; skipped/TODO checks receive no qualification credit.`);
    return 2;
  }
  return 0;
}

function stopTimedOutBrowser(error: string): void {
  const launchedPid = error.match(/pid=(\d+)/)?.[1];
  if (!launchedPid) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', launchedPid, '/T', '/F'], { stdio: 'ignore' });
  } else {
    try { process.kill(Number(launchedPid), 'SIGTERM'); } catch { /* already exited */ }
  }
}

async function probeBrowser(browserType: typeof chromium | typeof firefox): Promise<string | null> {
  try {
    const browser = await browserType.launch({ headless: true, timeout: 8_000 });
    await browser.close();
    return null;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    stopTimedOutBrowser(message);
    return message;
  }
}

function runPlaywright(args: string[] = []): number {
  const cli = resolve('node_modules/@playwright/test/cli.js');
  const result = spawnSync(process.execPath, [cli, 'test', ...args], { encoding: 'utf8', timeout: 90_000 });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error || result.status !== 0) {
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
    if (output.includes('browserType.launch: Timeout') || result.error?.name === 'TimeoutError' || result.error?.message.includes('ETIMEDOUT')) {
      console.error('BLOCKED: a required Playwright browser failed to initialize in this environment.');
      return 2;
    }
    console.error(`FAILED: Playwright browser suite${result.error ? `: ${result.error.message}` : '.'}`);
    return 1;
  }
  return 0;
}

async function runBrowser(): Promise<number> {
  const missing = [chromium, firefox].filter((browser) => !existsSync(browser.executablePath())).map((browser) => browser.name());
  if (missing.length > 0) {
    console.error(`BLOCKED: Playwright browser binaries are unavailable (${missing.join(', ')}). Install the required Chromium and Firefox browsers to run this gate.`);
    return 2;
  }
  const chromiumError = await probeBrowser(chromium);
  if (chromiumError) {
    console.error(`BLOCKED: Chromium cannot initialize in this environment: ${chromiumError}`);
    return 2;
  }
  const firefoxError = await probeBrowser(firefox);
  if (firefoxError) {
    const chromiumResult = runPlaywright(['--project=chromium']);
    if (chromiumResult !== 0) return chromiumResult;
    console.error(`BLOCKED: Firefox cannot initialize in this environment: ${firefoxError}`);
    return 2;
  }
  return runPlaywright();
}

function runPackageScript(script: string): number {
  const command = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const result = spawnSync(command, ['run', script], { encoding: 'utf8', shell: process.platform === 'win32' });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) {
    console.error(`FAILED: npm run ${script}: ${result.error.message}`);
    return 1;
  }
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  if (result.status !== 0 && output.includes('BLOCKED:')) return 2;
  return result.status ?? 1;
}

function runVerify(): number {
  const gates = ['typecheck', 'test', 'content:check', 'test:known-failures', 'test:integration', 'build'];
  let failed = false;
  let blocked = false;
  for (const gate of gates) {
    console.log(`\n=== ${gate} ===`);
    const status = runPackageScript(gate);
    if (status === 2) blocked = true;
    else if (status !== 0) failed = true;
  }
  console.log(`\nVERIFY RESULT: ${failed ? 'FAIL' : blocked ? 'BLOCKED' : 'PASS'}`);
  return failed ? 1 : blocked ? 2 : 0;
}

async function main(): Promise<number> {
  const command = process.argv[2];
  const args = process.argv.slice(3);
  if (!command || command === 'help') {
    console.log('Usage: verify.ts <integration|browser|verify|qualify|gate-name>');
    return 0;
  }
  if ((command === 'assets:preview' || command === 'assets:validate') && args[0] === 'proof') {
    if (args.length !== 1) {
      console.error(`Usage: verify.ts ${command} proof`);
      return 1;
    }
    const previewArgs = command === 'assets:preview' ? ['--preview'] : [];
    const result = spawnSync(process.execPath, ['--experimental-strip-types', resolve('tools/assets/proof-preview.ts'), ...previewArgs], { stdio: 'inherit' });
    if (result.error) {
      console.error(`FAILED: proof ${command}: ${result.error.message}`);
      return 1;
    }
    return result.status ?? 1;
  }
  if (command === 'integration') return runVitest(integrationTestFiles, true);
  if (command === 'browser' || command === 'test:browser') return await runBrowser();
  if (command === 'reference:probe') {
    if (process.argv.includes('--self-test')) {
      selfTestReferenceProbe();
      return 0;
    }
    const report = await probeReference();
    console.log(JSON.stringify(report, null, 2));
    return report.status.startsWith('REJECTED_') ? 1 : report.status === 'CANDIDATE_MATCHES_PATCH' ? 0 : 2;
  }
  if (command === 'verify') return runVerify();
  if (command === 'qualify') {
    const names = Object.keys(qualificationRequirements) as Array<keyof typeof qualificationRequirements>;
    let blocked = false;
    for (const name of names) if (reportQualification(name) !== 0) blocked = true;
    return blocked ? 2 : 0;
  }
  if (command in qualificationRequirements) {
    const gate = command as keyof typeof qualificationRequirements;
    const requirements = qualificationRequirements[gate];
    const blockers = requirements.filter((taskId) => {
      const graph = JSON.parse(readFileSync(resolve('.sdlc/plans/swarm-command-revival.graph.json'), 'utf8')) as { tasks: Array<{ id: string; status: string }> };
      return graph.tasks.find((task) => task.id === taskId)?.status !== 'COMPLETE';
    });
    if (blockers.length > 0) return reportQualification(gate);
    if (gate === 'test:browser') return await runBrowser();
    console.error(`BLOCKED: ${gate} requirements are complete but its suite runner is not implemented.`);
    return 2;
  }
  if (command === 'typecheck') return runPackageScript('typecheck');
  if (command === 'known-failures') return runPackageScript('test:known-failures');
  console.error(`Unknown verification gate: ${command}`);
  return 1;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/verify.ts')) {
  void main().then((status) => { process.exit(status); }).catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
