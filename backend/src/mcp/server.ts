import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { ListToolsRequestSchema, CallToolRequestSchema, type Tool } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import { tools, type ToolName } from './tools/index.js'
import { Fault, check } from '../utils/errors.js'
function schema(input: z.ZodObject) {
  const result = z.toJSONSchema(input, { io: 'input', target: 'draft-7' })
  return { ...result, type: 'object' } as Tool['inputSchema']
}
const definitions: Tool[] = Object.entries(tools).map(([name, t]) => ({
  name,
  description: t.description,
  inputSchema: schema(t.input),
  outputSchema: {
    type: 'object',
    anyOf: [schema(t.output), schema(z.strictObject({ code: z.string(), message: z.string() }))],
  },
}))
export function mcpServer(userId: string,scope?:string) {
  const permitted=(name:string)=>scope!=='read'||['search_restaurants','get_menu','view_cart','track_order','get_order_history','get_order_quote','get_preferences','get_profile'].includes(name)
  const server = new Server({ name: 'twiggy-genie', version: '1.0.0' }, { capabilities: { tools: {} } })
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: definitions.filter(t=>permitted(t.name)) }))
  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const { name, arguments: args } = req.params
    try {
      check(Object.hasOwn(tools, name), 'INVALID_TOOL', 'Unknown tool.')
      check(permitted(name),'SCOPE_DENIED','Read-only access.')
      if (name === 'place_order')
        check(args?.confirmation_id, 'CONFIRMATION_REQUIRED', 'Preview the order first.')
      const result = await tools[name as ToolName].call(userId, args ?? {})
      return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result }
    } catch (e) {
      const error =
        e instanceof Fault
          ? { code: e.code, message: e.message }
          : e instanceof z.ZodError
            ? {
                code: 'INVALID_INPUT',
                message:
                  'The tool input is missing or invalid. ' +
                  e.issues.map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`).join('; '),
              }
            : { code: 'INTERNAL_ERROR', message: 'Tool temporarily unavailable.' }
      return {
        isError: true,
        content: [{ type: 'text', text: JSON.stringify(error) }],
        structuredContent: error,
      }
    }
  })
  return server
}
