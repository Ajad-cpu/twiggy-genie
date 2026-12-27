import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
export async function connect(url: string, authorization: string) {
  const client = new Client({ name: 'twiggy-genie-assistant', version: '1.0.0' })
  const transport = new StreamableHTTPClientTransport(new URL(url), {
    requestInit: { headers: { authorization }, redirect: 'error' },
  })
  try {
    await client.connect(transport, { timeout: 8000 })
    return client
  } catch (e) {
    await transport.close()
    throw e
  }
}
