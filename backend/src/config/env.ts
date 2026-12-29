import { config } from 'dotenv'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true })
const positive = z.coerce.number().int().positive()
const settings = z
  .object({
    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//),
    JWT_SECRET: z.string().min(32),
    PORT: positive.default(4000),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    ENABLE_WEATHER: z.enum(['true','false']).default('false').transform(x=>x==='true'),
    ENABLE_EVAL_TOKEN: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    FRONTEND_URL: z.url().default('http://localhost:5173'),
    MCP_BASE_URL: z.url().optional(),
    NVIDIA_API_KEY: z.string().optional(),
    NVIDIA_MODEL: z.string().optional(),
    NVIDIA_BASE_URL: z.url().default('https://integrate.api.nvidia.com/v1'),
    CONFIRMATION_EXPIRY_MINUTES: positive.max(30).default(5),
    HIGH_VALUE_ORDER_THRESHOLD: positive.default(2000),
    DEMO_STEP_SECONDS: z.coerce.number().int().min(0).max(3600).default(0),
  })
  .safeParse(process.env)
if (!settings.success)
  throw new Error(
    'Missing or invalid environment keys ' + settings.error.issues.map((i) => i.path[0]).join(', '),
  )
export const env = settings.data
export const mcpBaseUrl = env.MCP_BASE_URL ?? 'http://127.0.0.1:' + env.PORT + '/mcp'
export function resolveMcpUrl(app?: { server: { address(): unknown } }): string {
  if (env.MCP_BASE_URL) return env.MCP_BASE_URL
  if (process.env.VERCEL) {
    const vercelUrl = process.env.VERCEL_URL?.trim()
    if (vercelUrl) return 'https://' + vercelUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '') + '/api/mcp'
  }
  if (app) {
    const address = app.server.address()
    if (address && typeof address === 'object' && 'port' in address) {
      const port = Number(address.port)
      if (Number.isInteger(port) && port > 0) return 'http://127.0.0.1:' + port + '/mcp'
    }
  }
  return mcpBaseUrl
}
export function origin(value: string | undefined): string | undefined {
  if (!value) return undefined
  try {
    return new URL(value.trim().replace(/\/+$/, '')).origin
  } catch {
    return undefined
  }
}
export const allowedOrigins = new Set(
  [
    origin(env.FRONTEND_URL),
    origin(mcpBaseUrl),
    ...(env.NODE_ENV === 'development'
      ? ['http://localhost:5173', 'http://127.0.0.1:5173']
      : []),
  ].filter((value): value is string => Boolean(value)),
)
export function isAllowedOrigin(value: string | undefined): boolean {
  if (!value) return true
  const normalized = origin(value)
  return Boolean(normalized && allowedOrigins.has(normalized))
}
