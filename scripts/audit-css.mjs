import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'

const src = 'frontend/src'
const files = []
function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry)
    if (statSync(p).isDirectory()) walk(p)
    else if (p.endsWith('.tsx') || p.endsWith('.ts')) files.push(p)
  }
}
walk(src)

const used = new Set()
for (const f of files) {
  const content = readFileSync(f, 'utf-8')
  const matches = content.match(/className="([^"]+)"/g) || []
  for (const m of matches) {
    for (const cls of m.slice(11, -1).split(/\s+/)) {
      if (cls && !cls.startsWith('aria-') && !cls.startsWith('data-')) used.add(cls)
    }
  }
}

// Read index.css for defined custom classes
const css = readFileSync(join(src, 'index.css'), 'utf-8')
const defined = new Set()
const classDefs = css.match(/\.([\w-]+)\s*[{,]/g) || []
for (const d of classDefs) {
  const name = d.replace(/^\./, '').replace(/[\s{,].*$/, '').trim()
  if (name && !name.startsWith('@')) defined.add(name)
}

// Tailwind utility classes (common ones)
const tailwind = new Set([
  'flex', 'flex-wrap', 'flex-1', 'flex-none', 'flex-col',
  'gap-1', 'gap-2', 'gap-3', 'gap-4', 'gap-5',
  'p-1', 'p-2', 'p-3', 'p-4', 'p-5',
  'px-1', 'px-2', 'px-3', 'px-4',
  'py-1', 'py-2', 'py-3', 'py-4',
  'pt-1', 'pt-2', 'pt-3', 'pt-4',
  'pb-1', 'pb-2', 'pb-3', 'pb-4',
  'pl-1', 'pl-2', 'pl-3', 'pl-4',
  'pr-1', 'pr-2', 'pr-3', 'pr-4', 'pr-14!',
  'mt-1', 'mt-2', 'mt-3', 'mt-4', 'mt-auto',
  'mb-1', 'mb-2', 'mb-3', 'mb-4',
  'ml-1', 'ml-2', 'ml-3', 'ml-4', 'ml-auto',
  'mr-1', 'mr-2', 'mr-3', 'mr-4', 'mr-auto',
  'w-full', 'w-auto', 'h-full', 'h-auto', 'h-fit',
  'min-w-0', 'min-w-52', 'min-h-0',
  'max-w-0', 'max-w-full',
  'text-sm', 'text-xs', 'text-lg', 'text-xl', 'text-2xl',
  'text-center', 'text-left', 'text-right',
  'font-bold', 'font-semibold', 'font-medium', 'font-normal',
  'whitespace-nowrap', 'whitespace-pre-wrap',
  'justify-center', 'justify-between', 'justify-end',
  'items-center', 'items-start', 'items-end',
  'self-start', 'self-end', 'self-center',
  'relative', 'absolute', 'fixed', 'sticky',
  'top-0', 'right-0', 'bottom-0', 'left-0',
  'bottom-1', 'right-2',
  'z-10', 'z-20', 'z-30', 'z-40', 'z-50',
  'hidden', 'block', 'inline-block', 'inline',
  'overflow-hidden', 'overflow-auto', 'overflow-visible',
  'capitalize', 'uppercase', 'lowercase',
  'animate-spin', 'animate-pulse',
  'sr-only', 'not-sr-only',
  'opacity-0', 'opacity-50', 'opacity-100',
  'cursor-pointer', 'cursor-not-allowed',
  'border', 'border-0', 'border-2',
  'rounded', 'rounded-lg', 'rounded-xl', 'rounded-full',
  'shadow', 'shadow-lg', 'shadow-xl',
  'transition', 'duration-150',
  'hover:opacity-80', 'hover:shadow-lg',
  'group', 'space-y-1', 'space-x-1',
  'grid', 'grid-cols-1', 'grid-cols-2', 'grid-cols-3',
  'col-span-1', 'col-span-2', 'col-span-3',
  'bg-white', 'bg-gray-50', 'bg-gray-100',
  'text-white', 'text-gray-500', 'text-gray-700', 'text-gray-900',
  'leading-tight', 'leading-normal', 'leading-relaxed',
  'tracking-tight', 'tracking-normal', 'tracking-wide',
  'order-first', 'order-last',
  'list-none', 'list-disc', 'list-decimal',
  'table', 'table-cell', 'table-row',
  'gap-x-1', 'gap-x-2', 'gap-y-1', 'gap-y-2',
  'aspect-square', 'aspect-video',
  'object-cover', 'object-contain',
  'line-clamp-1', 'line-clamp-2', 'line-clamp-3',
  'select-all', 'select-none',
  'resize', 'resize-none',
  'divide-y', 'divide-x',
  'space-between',
])

const missing = []
for (const cls of used) {
  if (!defined.has(cls) && !tailwind.has(cls) && !cls.startsWith('hover:') && !cls.startsWith('focus:') && !cls.startsWith('active:') && !cls.startsWith('sm:') && !cls.startsWith('md:') && !cls.startsWith('lg:') && !cls.startsWith('xl:') && !cls.startsWith('2xl:')) {
    // Check if it could be a Tailwind arbitrary value
    if (!/^[\[\]]/.test(cls) && !cls.includes('!')) {
      missing.push(cls)
    }
  }
}

console.log('=== Custom CSS classes defined in index.css ===')
console.log([...defined].sort().join('\n'))
console.log('\n=== Classes used in components ===')
console.log([...used].sort().join('\n'))
console.log('\n=== Potentially missing classes ===')
console.log(missing.sort().join('\n'))