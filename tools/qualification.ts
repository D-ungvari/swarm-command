import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface TaskGraph { tasks: Array<{ id: string; status: string }> }

export const qualificationRequirements = {
  'test:reference': ['B02', 'B03'],
  'test:browser': ['V08'],
  'test:ai': ['A01', 'A02', 'A03', 'A04'],
  'test:soak': ['E10', 'Q03'],
  'maps:validate': ['M01', 'M02', 'M03', 'M04'],
  'assets:validate': ['V00', 'V01', 'V02'],
  'assets:preview': ['V00'],
  bench: ['Q01', 'Q02'],
  'reference:probe': ['B02'],
  'reference:validate': ['B02', 'B03'],
} as const;

export function qualificationBlockers(gate: keyof typeof qualificationRequirements): string[] {
  const graph = JSON.parse(readFileSync(resolve('.sdlc/plans/swarm-command-revival.graph.json'), 'utf8')) as TaskGraph;
  return qualificationRequirements[gate].flatMap((id) => {
    const task = graph.tasks.find((candidate) => candidate.id === id);
    if (!task) return [`${id} is absent from the task graph`];
    return task.status === 'COMPLETE' ? [] : [`${id} is ${task.status}`];
  });
}

export function reportQualification(gate: keyof typeof qualificationRequirements): number {
  const blockers = qualificationBlockers(gate);
  if (blockers.length === 0) {
    console.log(`QUALIFICATION READY: ${gate}`);
    return 0;
  }
  console.error(`BLOCKED: ${gate} is not qualified; required roadmap work remains:`);
  for (const blocker of blockers) console.error(`- ${blocker}`);
  return 2;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/qualification.ts')) {
  if (process.argv[2] === 'list') {
    for (const gate of Object.keys(qualificationRequirements)) console.log(gate);
  } else if (process.argv[2] === 'qualify') {
    let blocked = false;
    for (const gate of Object.keys(qualificationRequirements) as Array<keyof typeof qualificationRequirements>) {
      const result = reportQualification(gate);
      if (result !== 0) blocked = true;
    }
    if (blocked) process.exitCode = 2;
  } else {
    process.exitCode = reportQualification(process.argv[2] as keyof typeof qualificationRequirements);
  }
}
