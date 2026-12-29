import type { FastifyInstance } from 'fastify'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { mcpServer } from './server.js'
import { verifyOrigin } from './authentication.js'
export async function remoteMcp(app: FastifyInstance) {
  for (const method of ['/api/mcp', '/mcp'] as const) {
    app.post(method, async (req, reply) => {
    verifyOrigin(req)
    const server = mcpServer(req.user.sub,req.user.scope)
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    })
    await server.connect(transport)
    reply.hijack()
    for (const [key, value] of Object.entries(reply.getHeaders()))
      if (value !== undefined) reply.raw.setHeader(key, value)
    reply.raw.once('close', () => {
      void server.close()
    })
    await transport.handleRequest(req.raw, reply.raw, req.body)
    })
  }
  for (const method of ['GET', 'DELETE'] as const)
    for (const url of ['/api/mcp', '/mcp'])
      app.route({
        method,
        url,
        handler: async (_, reply) => reply.header('allow', 'POST').code(405).send(),
      })
}
