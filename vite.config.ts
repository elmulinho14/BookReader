import { defineConfig } from 'vite';

// Progress lives in localStorage, which is per origin: a different port would look like lost progress.
export default defineConfig({ base: './', build: { target: 'es2022' }, server: { port: 5317, strictPort: true, host: 'localhost' } });
