import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  if (command === 'build' && !process.env.VITE_API_URL && !env.VITE_API_URL)
    throw new Error(
      'VITE_API_URL must be set for production builds (for example https://twiggy-genie-dbgq.onrender.com).',
    )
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