import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    fs: {
      // Allow serving Markdown files from the parent interview-preparation/ folder
      allow: [path.resolve(__dirname, '..')],
    },
  },
});
