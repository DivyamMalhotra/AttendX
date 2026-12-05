// Builds the React pages into public/app/, which the backend already serves as static files.
// The built files are committed, so running the project needs no build step.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  publicDir: false,
  build: {
    outDir: 'public/app',
    emptyOutDir: true,
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: { auth: resolve(import.meta.dirname, 'react/auth.jsx'), student: resolve(import.meta.dirname, 'react/student.jsx'), parent: resolve(import.meta.dirname, 'react/parent.js'), teacher: resolve(import.meta.dirname, 'react/teacher.js'), console: resolve(import.meta.dirname, 'react/console.js') },
      output: { entryFileNames: '[name].js', chunkFileNames: '[name].js' }
    }
  }
});
