export function clarify(text: string) {
  if (/make it|remove|swap|replace|add (it|that)|second/i.test(text)) return 'Which dish do you mean?'
  if (/confirm|yes|ok|approve|place|sure/i.test(text))
    return 'Would you like to preview the current cart first?'
  return 'Which cuisine or dish would you like?'
}
