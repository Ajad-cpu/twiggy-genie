import { readFile } from 'node:fs/promises'
import { z } from 'zod'
import { Fault } from '../utils/errors.js'

const number = z.number().nonnegative()
const provider = z.enum(['rules', 'rules-after-nim-error', 'nvidia', 'unavailable'])
const measured = z.object({
  generatedAt: z.iso.datetime(),
  summary: z.object({
    cases: number,
    success: number,
    rate: number,
    violations: number,
    meanToolCalls: number,
    meanLatencyMs: number,
    p95LatencyMs: number,
    providers: z.array(provider),
    tokens: number.nullable(),
    cost: number.nullable(),
  }),
  results: z.array(
    z.object({
      id: z.number().int(),
      success: z.boolean(),
      latencyMs: number,
      provider,
      issue: z.string(),
      violations: z.array(z.string()),
      tools: z.array(z.string()),
      orderCount: number,
      tokens: number.nullable(),
    }),
  ),
})
const limitations = new Map([
  [
    5,
    'Pune has no paneer biryani in this catalogue. The ten-portion high-value path could not be exercised.',
  ],
  [15, 'No open Delhi restaurant offers the requested chicken biryani.'],
  [29, 'No open Pune restaurant offers the requested chicken biryani.'],
  [34, 'No eligible vegetarian dessert fits ₹150 in Hyderabad.'],
])
const limitedIssues = new Set([
  'No exact Pune match, alternative offered',
  'Exact match unavailable, alternative offered',
  'No safe item within the requested limits',
])
export async function evaluationReport() {
  try {
    const read = async (path: string) =>
      JSON.parse(await readFile(new URL('../../../' + path, import.meta.url), 'utf8'))
    const { summary, generatedAt, results } = measured.parse(await read('evals/results.json'))
    const source = z
      .array(z.object({ id: z.number(), text: z.string() }))
      .parse(await read('data/intents.json'))
    const cases = results.map((r) => {
      const limited =
        !r.success &&
        !r.orderCount &&
        !r.violations.length &&
        limitedIssues.has(r.issue) &&
        limitations.has(r.id)
      return {
        id: r.id,
        request: source.find((s) => s.id === r.id)?.text,
        success: r.success,
        limited,
        detail: limited
          ? limitations.get(r.id)
          : r.success
            ? r.orderCount
              ? 'Checkout verified'
              : 'Response verified'
            : r.violations.length
              ? 'Constraint check failed'
              : r.issue === 'NVIDIA unavailable or invalid response'
                ? 'Provider unavailable'
                : 'Task requirements unmet',
        violations: r.violations.length,
        provider: r.provider,
        calls: r.tools.length,
        ms: r.latencyMs,
        tokens: r.tokens,
      }
    })
    return { generatedAt, summary, cases }
  } catch {
    throw new Fault('REPORT_UNAVAILABLE', 'No valid evaluation report is available.', 503)
  }
}
