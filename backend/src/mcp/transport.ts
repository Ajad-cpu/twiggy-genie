import type { FastifyInstance } from 'fastify'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { mcpServer } from './server.js'
import { verifyOrigin } from './authentication.js'
export async function remoteMcp(app: FastifyInstance) {
  app.post('/mcp', async (req, reply) => {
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
  for (const method of ['GET', 'DELETE'] as const)
    app.route({
      method,
      url: '/mcp',
      handler: async (_, reply) => reply.header('allow', 'POST').code(405).send(),
    })
}
