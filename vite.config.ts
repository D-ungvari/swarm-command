import { defineConfig } from 'vite';

export default defineConfig({
  base: '/swarm-command/',
  server: {
    port: 3000,
    open: true,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: true,
    // Three.js changes far less often than the game, so it is cached on its own
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three/ }] } } },
    chunkSizeWarningLimit: 1100,
  },
});
