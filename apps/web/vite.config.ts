import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative paths, so the site works at a domain root or under /repo-name/.
export default defineConfig({ base: './', plugins: [react()] });
