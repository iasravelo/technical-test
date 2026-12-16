import { defineConfig } from 'vite';
import { mockApi } from './mock/api';

export default defineConfig({
  plugins: [mockApi()],
  esbuild: { jsx: 'automatic' },
  build: { target: ['chrome110', 'edge110', 'firefox128'] },
  server: { host: 'localhost' },
});
