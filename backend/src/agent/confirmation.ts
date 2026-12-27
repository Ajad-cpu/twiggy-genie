import type { Plan } from './conversation-state.js'
// Only direct user text can enter these paths. A model cannot nominate an approval.
export function decision(text: string): Plan | undefined {
  const s = text.trim().toLowerCase().replace(/[.!]$/, '')
  if (/^yes(?:,? (?:confirm(?: order)?|place order))?$|^(?:i )?confirm(?: (?:my |the )?order)?$|^place (?:my |the )?order$/.test(s))
    return { intent: 'CONFIRM_ORDER', rules: {} }
  const m = s.match(/^approve (high[- ]value|budget)(?: of)? (?:₹|rs\.? ?)?(\d+(?:\.\d{1,2})?)$/)
  if (m)
    return { intent: m[1] === 'budget' ? 'APPROVE_BUDGET' : 'APPROVE_HIGH', amount: Number(m[2]), rules: {} }
  if (s === 'replace my cart') return { intent: 'SWITCH', rules: {} }
  if (/^(yes|ok|okay|sure|go ahead|no)$/.test(s)) return { intent: 'CLARIFICATION', rules: {} }
}
