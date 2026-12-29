import { env } from '../backend/src/config/env.js'
import { provider, infer } from '../backend/src/agent/genie.js'
const statusLabel = (status?: number) =>
  status === 401
    ? 'UNAUTHENTICATED'
    : status === 403
      ? 'FORBIDDEN'
      : status === 404
        ? 'MODEL_NOT_FOUND'
        : status === 429
          ? 'RATE_LIMITED'
          : status && status >= 500
            ? 'SERVER_ERROR'
            : status
              ? 'HTTP_' + status
              : 'NETWORK_ERROR'
async function verify() {
  if (!env.NVIDIA_API_KEY) {
    console.error('NVIDIA_API_KEY is unavailable.')
    process.exitCode = 1
    return
  }
  const listing = await provider().models.list()
  const models = listing.data.map((m) => m.id).filter((x) => /^[\w./-]+$/.test(x))
  const candidates = [
    ...new Set([
      env.NVIDIA_MODEL,
      ...models.filter(
        (x) =>
          /inkling|instruct|llama-3|qwen/i.test(x) &&
          !/vision|embed|guard|reward|embed|rerank|detector|clip|upstage/i.test(x),
      ),
    ]),
  ]
  const attempts: string[] = []
  for (const model of candidates.filter(Boolean).slice(0, 8)) {
    try {
      const result = await infer('Order two dosas under 500 without peanuts', model)
      if (
        !result?.value ||
        result.value.intent !== 'ADD_TO_CART' ||
        result.value.count !== 2 ||
        result.value.rules.budget !== 500 ||
        !result.value.rules.allergens?.includes('peanut')
      )
        continue
      console.log('Verified structured model', model)
      return
    } catch (error) {
      const status = (error as { status?: number }).status
      attempts.push(model + ': ' + statusLabel(status))
    }
  }
  console.error('NIM could not verify structured output.')
  console.error('Configured model:', env.NVIDIA_MODEL ?? '<unset>')
  console.error('Model access:', attempts.join(' | ') || 'none attempted')
  console.error('The rules fallback remains available. Use a key with inference access and a valid model, then rerun npm run nim:check.')
  process.exitCode = 1
}

verify().catch((error) => {
  const status = typeof error === 'object' && error !== null && 'status' in error
    ? Number(error.status)
    : undefined
  console.error('NIM verification failed:', statusLabel(status))
  process.exitCode = 1
})
