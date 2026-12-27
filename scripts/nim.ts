import { env } from '../backend/src/config/env.js'
import { provider, infer } from '../backend/src/agent/genie.js'
import { readFileSync, writeFileSync } from 'node:fs'
async function verify() {
  if (!env.NVIDIA_API_KEY) throw Error()
  const listing = await provider().models.list()
  const models = listing.data.map((m) => m.id).filter((x) => /^[\w./-]+$/.test(x))
  const candidates = [
    ...new Set([
      env.NVIDIA_MODEL,
      ...models.filter((x) => /instruct|llama-3|qwen/i.test(x) && !/vision|embed|guard|reward/i.test(x)),
    ]),
  ]
  for (const model of candidates.filter(Boolean).slice(0, 6)) {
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
      const src = readFileSync('.env', 'utf8')
      writeFileSync(
        '.env',
        src.replace(/^NVIDIA_MODEL=.*$/m, '').trimEnd() + '\nNVIDIA_MODEL=' + model + '\n',
      )
      console.log('Verified structured model', model)
      return
    } catch {
      continue
    }
  }
  throw Error()
}
verify().catch(() => {
  console.error(
    env.NVIDIA_API_KEY
      ? 'NIM could not verify structured output. Check NVIDIA_BASE_URL, model access and network.'
      : 'Missing NVIDIA_API_KEY. Configure it, then run npm run nim:check to select NVIDIA_MODEL.',
  )
  process.exitCode = 1
})
