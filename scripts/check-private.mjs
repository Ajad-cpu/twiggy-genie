import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { parseEnv } from 'node:util'
import ignore from 'ignore'
import assert from 'node:assert/strict'
const rules = ignore().add(readFileSync('.gitignore', 'utf8'))
for (const name of ['.env', '.env.local', 'backend/.env', 'frontend/.env.production', '.local/test'])
  assert(rules.ignores(name))
assert(!rules.ignores('.env.example'))
const file = existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {}
const example = parseEnv(readFileSync('.env.example', 'utf8'))
const sensitive = ['DATABASE_URL', 'JWT_SECRET', 'NVIDIA_API_KEY']
for (const key of sensitive) assert(!example[key])
const secrets = sensitive.flatMap((key) => [file[key], process.env[key]]).filter((x) => x && x.length >= 12)
function scan(dir = '', bundle = false) {
  for (const entry of readdirSync(dir || '.', { withFileTypes: true })) {
    const path = dir + entry.name
    if (
      entry.name === '.git' ||
      entry.isSymbolicLink() ||
      (!bundle && rules.ignores(path + (entry.isDirectory() ? '/' : '')))
    )
      continue
    if (entry.isDirectory()) scan(path + '/', bundle)
    else {
      const source = readFileSync(path, 'utf8')
      if (secrets.some((s) => source.includes(s))) throw new Error('Private value found in ' + path)
      if (bundle && /NVIDIA_API_KEY|DATABASE_URL|JWT_SECRET/.test(source))
        throw new Error('Unexpected backend configuration in browser output')
    }
  }
}
scan()
if (existsSync('frontend/dist')) scan('frontend/dist/', true)
console.log('Verified ignore rules, public example, source and any browser bundles.')
