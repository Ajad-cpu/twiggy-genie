import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { db, json } from '../config/db.js'
import { resolveMcpUrl } from '../config/env.js'
import { connect } from '../mcp/client.js'
import { check, Fault } from '../utils/errors.js'
import { stream } from '../agent/streaming.js'
import { Orchestrator } from '../agent/orchestrator.js'
import { parseIntent } from '../agent/intent-parser.js'
import type { Session } from '../agent/conversation-state.js'
import { owned } from '../guardrails/ownership.guard.js'
export async function chat(app: FastifyInstance) {
  app.get('/api/conversations',async r=>db.conversation.findMany({where:{userId:r.user.sub},orderBy:{updatedAt:'desc'},select:{id:true,updatedAt:true,messages:{select:{content:true},take:1,orderBy:{createdAt:'asc'}}}}))
  app.get('/api/conversations/:id',async r=>{
   const {id}=z.object({id:z.uuid()}).parse(r.params)
   const thread=owned(await db.conversation.findUnique({where:{id},select:{userId:true,state:true,messages:{select:{role:true,content:true,events:true},orderBy:[{createdAt:'asc'},{id:'asc'}]},executions:{select:{tool:true,success:true,code:true,durationMs:true},orderBy:{createdAt:'asc'}}}}),r.user.sub)
   return {messages:thread.messages,state:thread.state,executions:thread.executions}
  })
  app.post(
    '/api/chat',
    { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const userId = req.user.sub
      const { conversation_id, message } = z
        .strictObject({ conversation_id: z.uuid().optional(), message: z.string().trim().min(1).max(1500) })
        .parse(req.body)
      const existing = conversation_id
        ? owned(await db.conversation.findUnique({ where: { id: conversation_id } }), userId)
        : await db.conversation.create({ data: { userId } })
      const id = existing.id
      const busyUntil = new Date(Date.now() + 180000)
      const claim = await db.conversation.updateMany({
        where: {
          id,
          userId,
          updatedAt: existing.updatedAt,
          OR: [{ busyUntil: null }, { busyUntil: { lt: new Date() } }],
        },
        data: { busyUntil, state: 'UNDERSTANDING_INTENT' },
      })
      check(claim.count, 'CONVERSATION_BUSY', 'Please wait for the previous message.', 409)
      const send=stream(reply)
      const events:{event:string,data:unknown}[]=[]
      const emit=(event:string,data:unknown)=>{
        if(['tool.started','tool.completed','tool.error','usage','recommendations','confirmation.required','order.placed','order.status.changed','assistant.error'].includes(event))events.push({event,data})
        send(event,data)
      }
      emit('conversation', { conversation_id: id })
      const heartbeat = setInterval(() => {
        if (!reply.raw.destroyed) reply.raw.write(': ping\n\n')
      }, 10000)
      let client: Awaited<ReturnType<typeof connect>> | undefined
      let engine: Orchestrator | undefined
      let answer = '',
        ok = false,
        tokens: number | undefined
      try {
        await db.message.create({ data: { conversationId: id, role: 'user', content: message } })
        const parsed = await parseIntent(message,existing.context as Session)
        tokens = parsed.tokens
        emit('usage', { provider: parsed.provider, tokens: tokens ?? null })
        const authorization = req.headers.authorization
        if (!authorization)
          throw new Fault('UNAUTHORIZED', 'Authentication is required.', 401)
        client = await connect(resolveMcpUrl(app), authorization)
        engine = new Orchestrator(
          app,
          client,
          authorization,
          id,
          existing.context as Session,
          existing.state,
          emit,
        )
        check(!reply.raw.destroyed,'CANCELLED','Request stopped.')
        answer = await engine.run(message, parsed.plan)
        ok = true
      } catch (e) {
        answer =
          e instanceof Fault
            ? e.message
            : e instanceof z.ZodError
              ? 'Please check the requested amount, allergy or time.'
              : 'I couldn’t verify the result. Check your cart or order history before retrying.'
        emit('assistant.error', { code: e instanceof Fault ? e.code : 'REQUEST_FAILED' })
      } finally {
        clearInterval(heartbeat)
        await client?.close().catch(() => undefined)
        const session = engine?.session ?? (existing.context as Session)
        if (!ok) {
          delete session.pending
          delete session.replacement
        }
        const state = ok ? engine!.state : 'NEEDS_CLARIFICATION'
        try {
          await db.$transaction([
            db.message.create({ data: { conversationId: id, role: 'assistant', content: answer, tokens,events:json(events) } }),
            db.conversation.update({
              where: { id, busyUntil },
              data: { context: json(session), busyUntil: null, state },
            }),
          ])
          for (const part of answer.match(/[\s\S]{1,38}/gu) ?? [answer])
            emit('message.delta', { text: part })
          emit('done', { conversation_id: id, state })
        } catch {
          emit('assistant.error', { code: 'STATE_SAVE_FAILED' })
        }
        reply.raw.end()
      }
    },
  )
}
