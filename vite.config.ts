import { type Plugin, defineConfig } from 'vite';

// The published page holds the reader's GitHub key, so it may only run its own code and only talk to GitHub's API.
const POLICY = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:", "connect-src 'self' https://api.github.com", "object-src 'none'", "base-uri 'none'", "form-action 'none'",
].join('; ');
const contentSecurityPolicy = (): Plugin => ({
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' }],
});

export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  plugins: [contentSecurityPolicy()],
  // Progress lives in localStorage, which is per origin: a different port would look like lost progress.
  server: { port: 5317, strictPort: true, host: 'localhost' },
});
