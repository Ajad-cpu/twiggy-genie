import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

export default defineConfig(() => {
  return {
    envDir: '..',
    plugins: [react(), tailwind()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': 'http://127.0.0.1:4000',
        '/ready': 'http://127.0.0.1:4000',
        '/health': 'http://127.0.0.1:4000',
      },
    },
  }
})