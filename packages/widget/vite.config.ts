import { defineConfig } from 'vite';
export default defineConfig({
  server: { open: '/demo/' },
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: 'widget' },
    rollupOptions: { external: [] },
  },
});
