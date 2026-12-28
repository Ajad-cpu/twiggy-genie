import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 120000,
  expect: { timeout: 15000 },
  use: { baseURL: 'http://127.0.0.1:5174', channel: process.platform === 'win32' ? 'chrome' : undefined },
  webServer: [
    {
      command: 'npm run start',
      url: 'http://127.0.0.1:4100/ready',
      env: {
        ENABLE_DEMO_LOGIN: 'true',
        DEMO_STEP_SECONDS: '3',
        NVIDIA_API_KEY: '',
        NODE_ENV: 'test',
        PORT: '4100',
        FRONTEND_URL: 'http://127.0.0.1:5174',
        MCP_BASE_URL: 'http://127.0.0.1:4100/mcp',
      },
      timeout: 60000,
    },
    {
      command: 'npm run dev -w frontend -- --host 127.0.0.1 --port 5174 --mode test',
      env: { VITE_API_URL: 'http://127.0.0.1:4100' },
      url: 'http://127.0.0.1:5174',
      timeout: 60000,
    },
  ],
})
