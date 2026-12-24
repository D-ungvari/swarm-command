import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/swarm-command/',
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
