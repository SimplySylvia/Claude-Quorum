// The card above the prompt for what Quorum says when no task is running: a map's decision or task list, a finished
// research, a review's problems, a folder's setup. A script prints each as Markdown (libexec/other-says.sh) with its next
// steps last, `- **<words>:** `/quorum:…``; this reads them back, so the person can press what they would have typed.
// Change the words only together with that script. No `$` here, so tests can call it.

import type { Ready } from './ready'

const NAME = '[A-Za-z0-9][A-Za-z0-9._-]*'
// The words of each step and the only command they may put in the prompt.
const STEPS: [string, RegExp][] = [
  ['Next question', new RegExp(`^/quorum:map ${NAME}$`)],
  ['Finish the map', new RegExp(`^/quorum:map ${NAME}$`)],
  ['Start the first', new RegExp(`^/quorum:spec-and-eval --from-map ${NAME} \\d+$`)],
  ['Start the next task', new RegExp(`^/quorum:spec-and-eval --from-map ${NAME} \\d+$`)],
  ['Start its first task', new RegExp(`^/quorum:spec-and-eval --from-research ${NAME} 1$`)],
  ['Fix them', /^\/quorum:review (\d+ )?--fix$/],
  ['Post as comments', /^\/quorum:review \d+ --comment$/],
  ['Start a task', /^\/quorum:spec-and-eval$/],
  ['Finish the setup', /^\/quorum:init-pipeline$/],
]
const NOTE: Record<string, string> = { 'Post as comments': 'Comments ask you first.' }

// The last such card in an answer, or null. Text after its steps means the answer went on to something else.
export function parseNextCard(text: string): Ready | null {
  const lines = text.trimEnd().split(/\r?\n/)
  const steps: { label: string; command: string }[] = []
  let at = lines.length - 1
  for (; at >= 0; at--) {
    const m = /^- \*\*([^*]+):\*\* `([^`]+)`$/.exec(lines[at] ?? '')
    const known = STEPS.find(([label, command]) => label === m?.[1] && command.test(m[2] ?? ''))
    if (!m || !known) break
    steps.unshift({ label: known[0], command: m[2] ?? '' })
  }
  const [first, second] = steps
  if (!first) return null
  for (; at >= 0; at--) {
    const title = /^\*\*(.+)\*\*$/.exec(lines[at] ?? '')?.[1]
    if (title === undefined) continue
    return { title, sub: lines.slice(at + 1).find(l => l.trim() !== '') ?? '', command: first.command, label: first.label, ...(second ? { also: { ...second, note: NOTE[second.label] ?? '' } } : {}) }
  }
  return null
}
