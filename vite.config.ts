import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { configDefaults, defineConfig } from 'vitest/config';

/** What decides how a match plays out. A replay holds only the commands, so it is good only for the same sources. */
const RULE_SOURCES = ['src/simulation', 'src/systems', 'src/ecs', 'src/data', 'src/map', 'src/utils', 'src/constants.ts', 'src/input/CommandQueue.ts'];

function rulesHash(): string {
  const hash = createHash('sha1');
  const add = (path: string): void => {
    if (statSync(path).isDirectory()) for (const name of readdirSync(path).sort()) add(join(path, name));
    else hash.update(readFileSync(path, 'utf8').replace(/\r/g, ''));
  };
  for (const source of RULE_SOURCES) add(join(import.meta.dirname, source));
  return hash.digest('hex').slice(0, 12);
}

export default defineConfig({
  base: '/swarm-command/',
  define: { __RULES__: JSON.stringify(rulesHash()) },
  // Per checkout, not in node_modules: git worktrees share that folder and would overwrite each other's bundles
  cacheDir: '.vite',
  server: {
    port: 3000,
    open: true,
  },
  // Worktrees hold copies of the tests
  // A test may take long on a busy machine; a hanging one still ends
  test: { exclude: [...configDefaults.exclude, '.claude/**'], testTimeout: 30_000 },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: true,
    // Three.js changes far less often than the game, so it is cached on its own
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three/ }] } } },
    chunkSizeWarningLimit: 1100,
  },
});
