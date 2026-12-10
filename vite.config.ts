import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vitest/config';

function copyMediapipe(): Plugin {
  const copy = () => {
    const source = resolve('node_modules/@mediapipe/tasks-vision/wasm');
    const target = resolve('public/mediapipe');
    if (!existsSync(source)) return;
    mkdirSync(target, { recursive: true });
    cpSync(source, target, { recursive: true });
  };
  return {
    name: 'copy-mediapipe-wasm',
    buildStart: copy,
    configureServer: copy,
  };
}

export default defineConfig({
  base: '/gesture-drone-sim/',
  plugins: [react(), tailwindcss(), copyMediapipe()],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
