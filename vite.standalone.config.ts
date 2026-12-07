import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: './',
  mode: 'production',
  plugins: [react(), tailwindcss(), viteSingleFile()],
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  resolve: {
    alias: {
      '@': rootDir,
      'firebase/app': path.join(rootDir, 'scripts/stubs/firebase-app.ts'),
      'firebase/auth': path.join(rootDir, 'scripts/stubs/firebase-auth.ts'),
      jspdf: path.join(rootDir, 'scripts/stubs/jspdf-cdn.ts'),
      html2canvas: path.join(rootDir, 'scripts/stubs/html2canvas-cdn.ts'),
    },
  },
  build: {
    outDir: 'dist-standalone',
    emptyOutDir: true,
    copyPublicDir: false,
    minify: 'esbuild',
    cssMinify: true,
    chunkSizeWarningLimit: 10000,
  },
});

