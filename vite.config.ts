import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import path from 'node:path'

// SINGLE_FILE=1 npm run build -> one self-contained index.html (used for the Claude artifact preview)
export default defineConfig({
  // BASE_PATH lets the app live in a sub-folder (e.g. GitHub Pages: /electric-dashboard/)
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), tailwindcss(), ...(process.env.SINGLE_FILE ? [viteSingleFile()] : [])],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
})
