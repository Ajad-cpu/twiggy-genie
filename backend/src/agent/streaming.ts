import type { FastifyReply } from 'fastify'
export type Emit = (event: string, data: unknown) => void
export function stream(reply: FastifyReply): Emit {
  reply.hijack()
  for (const [key, value] of Object.entries(reply.getHeaders()))
    if (value !== undefined) reply.raw.setHeader(key, value)
  reply.raw.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    'x-accel-buffering': 'no',
    connection: 'keep-alive',
  })
  reply.raw.flushHeaders()
  return (event, data) => {
    if (!reply.raw.destroyed && !reply.raw.writableEnded)
      reply.raw.write('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n')
  }
}
