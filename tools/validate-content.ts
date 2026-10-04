import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';

type CoverageStatus = 'VERIFIED' | 'PARTIAL' | 'MISSING' | 'BLOCKED' | 'PENDING' |
  'EXPECTED_FAILURE' | 'PENDING_REPRODUCTION' | 'NOT_APPLICABLE';

interface Requirement {
  id: string;
  sourceItem: string;
  owner: string;
  test: string;
  testName?: string;
  evidence: unknown[];
  referenceEvidence: CoverageStatus;
  implementation: CoverageStatus;
  publicAction: CoverageStatus;
  hotkeys: CoverageStatus;
  aiLegalUse: CoverageStatus;
  tests: CoverageStatus;
  artAudio: CoverageStatus;
}

interface Ledger {
  schemaVersion: number;
  ruleset: { id: string; identityStatus: CoverageStatus; blocker: string; evidence: unknown[] };
  inventoryStatus: string;
  sourceInventory: { status: string; basis: string; exhaustive: boolean; missingFromCurrentImplementation: string[] };
  coverageFields: string[];
  requirements: Requirement[];
}

const ledgerPath = resolve('reference/implementation-ledger.json');
const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8')) as Ledger;
const graph = JSON.parse(readFileSync(resolve('.sdlc/plans/swarm-command-revival.graph.json'), 'utf8')) as {
  tasks: Array<{ id: string; status: string }>;
};
const statuses: CoverageStatus[] = [
  'VERIFIED', 'PARTIAL', 'MISSING', 'BLOCKED', 'PENDING',
  'EXPECTED_FAILURE', 'PENDING_REPRODUCTION', 'NOT_APPLICABLE',
];
const problems: string[] = [];
const requiredFields: Array<keyof Requirement> = [
  'referenceEvidence', 'implementation', 'publicAction', 'hotkeys', 'aiLegalUse', 'tests', 'artAudio',
];

if (ledger.schemaVersion !== 1) problems.push('Unsupported ledger schema version.');
if (ledger.ruleset.identityStatus !== 'VERIFIED' && !ledger.ruleset.blocker) {
  problems.push('Unverified ruleset identity must name its blocker.');
}
if (!ledger.sourceInventory?.basis || !Array.isArray(ledger.sourceInventory.missingFromCurrentImplementation)) {
  problems.push('Source inventory must state its basis and explicitly list missing implementation items.');
}
if (!Array.isArray(ledger.requirements) || ledger.requirements.length === 0) {
  problems.push('Ledger has no source requirements.');
}

const seen = new Set<string>();
for (const [index, requirement] of (ledger.requirements ?? []).entries()) {
  const label = requirement.id || `requirement[${index}]`;
  if (!requirement.id || seen.has(requirement.id)) problems.push(`Missing or duplicate requirement id: ${label}.`);
  seen.add(requirement.id);
  if (!requirement.sourceItem?.trim()) problems.push(`${label} omits its source item.`);
  if (!/^[A-Z]{1,2}\d{2}$/.test(requirement.owner)) problems.push(`${label} has invalid owner task ${requirement.owner}.`);
  if (!requirement.test?.trim() || (!requirement.test.startsWith('tests/') && !requirement.test.startsWith('PENDING:'))) {
    problems.push(`${label} has no test or explicit pending-test reference.`);
  }
  if (requirement.tests === 'EXPECTED_FAILURE' && !requirement.testName?.trim()) {
    problems.push(`${label} expected failure has no exact test title.`);
  }
  if (!Array.isArray(requirement.evidence)) problems.push(`${label} evidence must be an array.`);
  for (const key of requiredFields) {
    if (!statuses.includes(requirement[key] as CoverageStatus)) {
      problems.push(`${label}.${key} has an invalid or missing coverage status.`);
    }
  }
  if (requirement.tests === 'EXPECTED_FAILURE' && !requirement.test.includes('tests/')) {
    problems.push(`${label} expected failure is not traceable to a test file.`);
  }
}

for (const problem of problems) console.error(`CONTENT LEDGER ERROR: ${problem}`);
const incomplete = (ledger.requirements ?? []).filter((r) =>
  requiredFields.some((key) => !['VERIFIED', 'NOT_APPLICABLE'].includes(r[key] as string)));
console.log(`Content ledger: ${ledger.requirements?.length ?? 0} source requirements; ${incomplete.length} incomplete.`);
console.log(`Source inventory: ${ledger.sourceInventory?.status}; ${ledger.sourceInventory?.missingFromCurrentImplementation.length ?? 0} known missing source items; exhaustive=${ledger.sourceInventory?.exhaustive}.`);
for (const item of ledger.sourceInventory?.missingFromCurrentImplementation ?? []) console.log(`- SOURCE GAP: ${item}`);
for (const requirement of incomplete) {
  const gaps = requiredFields.filter((key) => !['VERIFIED', 'NOT_APPLICABLE'].includes(requirement[key] as string));
  console.log(`- [${requirement.owner}] ${requirement.sourceItem} (missing: ${gaps.join(', ')})`);
}

if (problems.length > 0) {
  process.exitCode = 1;
}

if (process.argv.includes('--known-failures') && problems.length === 0) {
  const cases = ledger.requirements.filter((requirement) => requirement.tests === 'EXPECTED_FAILURE');
  const caseProblems: string[] = [];
  for (const item of cases) {
    const owner = graph.tasks.find((task) => task.id === item.owner);
    if (!owner) caseProblems.push(`${item.id}: owner ${item.owner} is absent from the task graph.`);
    else if (owner.status === 'COMPLETE') {
      caseProblems.push(`${item.id}: owner ${item.owner} is complete; remove this known-failure case and convert it to a passing assertion.`);
    } else if (!['PENDING', 'BLOCKED', 'IN_PROGRESS'].includes(owner.status)) {
      caseProblems.push(`${item.id}: owner ${item.owner} has unsupported status ${owner.status}.`);
    }
    if (!item.test.startsWith('tests/') || !existsSync(resolve(item.test))) {
      caseProblems.push(`${item.id}: test reference does not exist (${item.test}).`);
    }
  }
  for (const problem of caseProblems) console.error(`KNOWN-FAILURE ERROR: ${problem}`);
  if (caseProblems.length > 0) process.exitCode = 1;
  else if (cases.length === 0) {
    console.log('Known-failure lane: no active exact reproductions; certification credit: 0.');
  } else {
    const testFiles = [...new Set(cases.map((item) => item.test))];
    const vitest = resolve('node_modules/vitest/vitest.mjs');
    if (!existsSync(vitest)) {
      console.error('KNOWN-FAILURE ERROR: Vitest is not installed.');
      process.exitCode = 1;
    } else {
      const reportPath = join(tmpdir(), `swarm-known-failures-${process.pid}-${Date.now()}.jsonl`);
      writeFileSync(reportPath, '');
      const result = spawnSync(process.execPath, [
        vitest, 'run', ...testFiles, '--reporter=default', '--reporter=json', `--outputFile.json=${reportPath}`,
      ], { stdio: 'inherit' });
      if (result.error) {
        console.error(`KNOWN-FAILURE ERROR: ${result.error.message}`);
        process.exitCode = 1;
      } else if (result.status !== 0) process.exitCode = result.status ?? 1;
      else {
        const report = JSON.parse(readFileSync(reportPath, 'utf8')) as {
          success: boolean;
          testResults: Array<{ assertionResults: Array<{ title: string; status: string }> }>;
        };
        const results = report.testResults.flatMap((suite) => suite.assertionResults);
        const missing = cases.filter((item) => !results.some((test) =>
          test.title === item.testName && test.status === 'passed'));
        if (!report.success || missing.length > 0) {
          console.error(`KNOWN-FAILURE ERROR: exact reproduction tests missing or failing: ${missing.map((item) => `${item.id} (${item.testName})`).join(', ') || 'Vitest reported failure'}.`);
          process.exitCode = 1;
        } else {
          console.log(`Known-failure lane: ${cases.map((item) => item.id).join(', ')}; ${cases.length} exact reproductions verified; certification credit: 0.`);
        }
      }
      if (existsSync(reportPath)) unlinkSync(reportPath);
    }
  }
}

if (process.argv.includes('--strict') && incomplete.length > 0) process.exitCode = 1;
