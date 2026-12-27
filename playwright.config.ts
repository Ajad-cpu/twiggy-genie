import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 60000,
  use: { baseURL: 'http://127.0.0.1:5173', channel: process.platform === 'win32' ? 'chrome' : undefined },
  webServer: [
    {
      command: 'npm run start',
      url: 'http://127.0.0.1:4000/ready',
      env: { NVIDIA_API_KEY: '', NODE_ENV: 'test', MCP_BASE_URL: 'http://127.0.0.1:4000/mcp' },
      timeout: 60000,
    },
    { command: 'npm run dev -w frontend -- --host 127.0.0.1', url: 'http://127.0.0.1:5173', timeout: 60000 },
  ],
})
