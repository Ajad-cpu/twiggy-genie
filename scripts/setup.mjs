import fs from 'node:fs'
import { randomBytes } from 'node:crypto'
import { parseEnv } from 'node:util'
if (!fs.existsSync('.env')) fs.copyFileSync('.env.example', '.env', fs.constants.COPYFILE_EXCL)
const source = fs.readFileSync('.env', 'utf8')
if (!parseEnv(source).JWT_SECRET && !process.env.JWT_SECRET) {
  const without = source.replace(/^\s*JWT_SECRET\s*=.*$/gm, '')
  fs.writeFileSync('.env', without.trimEnd() + '\nJWT_SECRET=' + randomBytes(48).toString('hex') + '\n', {
    mode: 0o600,
  })
}
