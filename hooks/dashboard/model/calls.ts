// Quorum's own calls in the conversation: which commands are its bookkeeping, the runs they fold into, and the words for
// a call one of its guards held back. No `$` here, so tests can call it directly.

// What a bookkeeping command does to the task: `saved` when any part of it writes, else `read`.
export type Deed = 'saved' | 'read'

// The helpers whose every call only reads or checks, and those that write for the named words. A helper that builds,
// branches, merges, posts or runs the checks isn't here: the person sees those.
const READS = ['quorum-forecast', 'quorum-overlap', 'quorum-plan', 'quorum-report-check', 'quorum-session', 'quorum-verify-stamp']
const WRITES: Record<string, readonly string[]> = {
  'quorum-active-task': ['--set', '--clear', '--adopt'],
  'quorum-files': ['record'],
  'quorum-reviews': ['heal'],
  'quorum-round': ['open', 'gather', 'settle'],
  'quorum-run': ['asked', 'enter', 'escalated', 'leave', 'offered', 'slug', 'stage'],
  'quorum-say': ['step'],
  'quorum-state': ['clear', 'incr', 'init', 'log', 'push', 'set'],
  'quorum-step': ['built', 'next'],
}
// `leftovers --remove` deletes another chat's files, and `sweep` moves tasks to MERGED: both stay on show.
const SHOWN = ['--remove', 'sweep']
// The words a writing helper may have without writing; anything else it's given leaves the call on show.
const ALSO_READS: Record<string, readonly string[]> = {
  'quorum-active-task': ['--all', '--code', '--list', '--main', '--root'],
  'quorum-config': ['get'],
  'quorum-run': ['saved', 'sessions'],
  'quorum-say': ['built', 'decided', 'mapped', 'found', 'researched', 'reviewed', 'setup'],
  'quorum-state': ['busy', 'fields', 'get', 'index', 'last', 'path', 'proof-check'],
}
const QUIET = /^(2?>\/dev\/null|2>&1)$/

// The commands a line runs, each as its words, or null when it holds anything but plain commands joined by `&&`, `||`,
// `;` or a new line: a variable, a pipe, a redirect to a file or a substitution could do more than its words say.
export function plainCommands(line: string): string[][] | null {
  const all: string[][] = [[]]
  let word: string | null = null
  const end = () => {
    if (word !== null && !QUIET.test(word)) all.at(-1)?.push(word)
    word = null
  }
  for (let i = 0; i < line.length; i++) {
    const c = line[i] ?? ''
    if (c === "'" || c === '"') {
      const close = line.indexOf(c, i + 1)
      const text = close < 0 ? '' : line.slice(i + 1, close)
      if (close < 0 || (c === '"' && /[$`\\]/.test(text))) return null
      word = (word ?? '') + text
      i = close
    } else if (c === ' ' || c === '\t') end()
    else if (c === '\n' || c === ';' || ((c === '&' || c === '|') && line[i + 1] === c)) {
      end()
      all.push([])
      if (c === '&' || c === '|') i++
    } else if (c === '>' || (c === '2' && word === null && line[i + 1] === '>')) {
      const quiet = /^(2?>\s?\/dev\/null|2>&1)(?=$|[\s;&|])/.exec(line.slice(i))
      if (!quiet) return null
      i += (quiet[0]?.length ?? 1) - 1
    } else if ('$`\\|&<(){}#*?!~'.includes(c)) return null
    else word = (word ?? '') + c
  }
  end()
  return all.filter(words => words.length > 0)
}

const isTaskPath = (path: string) => /(^|\/)\.tasks\/[^/]/.test(path) && !path.split('/').includes('..')

function deedOf(words: string[]): Deed | 'aside' | null {
  const [first = '', ...rest] = words
  const name = first.split('/').at(-1) ?? ''
  if (rest.some(w => SHOWN.includes(w))) return null
  if (name === 'quorum-report-check' && rest[0] === '--clear') return 'saved'
  if (READS.includes(name)) return 'read'
  const writes = WRITES[name]
  if (writes?.some(w => rest.includes(w))) return 'saved'
  if (name === 'quorum-active-task' && rest.length === 0) return 'read'
  if (ALSO_READS[name]?.some(w => rest.includes(w))) return 'read'
  if (name === 'rm' && rest[0] === '-f') return rest.length > 1 && rest.slice(1).every(isTaskPath) ? 'saved' : null
  if (name === 'mkdir' && rest[0] === '-p') return rest.length > 1 && rest.slice(1).every(isTaskPath) ? 'saved' : null
  if (name === 'test') return rest.length === 2 && isTaskPath(rest[1] ?? '') ? 'read' : null
  // What these print is part of a step's own waiting and timing, so they fold only beside a Quorum call.
  return name === 'cd' || name === 'date' ? 'aside' : null
}

// What a Bash command does when it is nothing but Quorum's bookkeeping, else null.
export function bookkeeping(command: unknown): Deed | null {
  if (typeof command !== 'string') return null
  const deeds = plainCommands(command)?.map(deedOf) ?? [null]
  if (deeds.includes(null)) return null
  return deeds.includes('saved') ? 'saved' : deeds.includes('read') ? 'read' : null
}

// A run of bookkeeping calls with nothing between them: they draw as one line, on the first call's row.
export type CallRun = { ids: string[]; deed: Deed; isOpen: boolean }

// The line a run draws, such as `Quorum saved the task · 3 calls`.
export const runLine = (deed: Deed, count: number) => `Quorum ${deed === 'saved' ? 'saved' : 'checked'} the task · ${count} ${count === 1 ? 'call' : 'calls'}`

const RUNS_KEPT = 200

// The runs of this session's calls, newest last. A call joins the newest run until something else comes between.
export class CallRuns {
  private runs: CallRun[] = []
  private isBroken = true

  // Something else was said or done: the next bookkeeping call starts a run of its own.
  cut() {
    this.isBroken = true
  }

  add(id: string, deed: Deed) {
    if (this.of(id)) return
    const last = this.runs.at(-1)
    if (this.isBroken || !last) this.runs = [...this.runs, { ids: [id], deed, isOpen: false }].slice(-RUNS_KEPT)
    else {
      last.ids.push(id)
      if (deed === 'saved') last.deed = 'saved'
    }
    this.isBroken = false
  }

  // A call that failed leaves its run: it draws in full, and what follows it starts a new run.
  drop(id: string) {
    const run = this.of(id)
    if (!run) return
    run.ids = run.ids.filter(x => x !== id)
    this.runs = this.runs.filter(r => r.ids.length > 0)
    this.cut()
  }

  of(id: string): CallRun | undefined {
    return this.runs.find(r => r.ids.includes(id))
  }
}

// ---- A call a guard held back

// `isSecret`: something private nearly left the machine, the one case drawn in red.
export type HeldBack = { title: string; sub: string; path: string; why: string; isSecret?: true }

const ASK_SUB = 'Claude was told why. It asks you if the task needs the change.'
const HELD_SUB = 'Claude was told why. You don’t need to do anything.'

// The card for a refused call's text, or null when it isn't one of Quorum's guards that refused it.
export function heldBack(text: unknown): HeldBack | null {
  const line = typeof text === 'string' ? /BLOCKED BY QUORUM: ([^\n]+)/.exec(text)?.[1]?.trim() : undefined
  if (!line) return null
  if (line.startsWith('the commit would add what looks like a secret')) {
    // `FILE:LINE: KIND`, one a line: the guard prints where it is and what kind, never the secret.
    const found = [...String(text).matchAll(/^(\S.*?:\d+): (.+)$/gm)]
    const more = found.length > 1 ? `, and ${found.length - 1} more` : ''
    return { title: 'Held back: this commit has a secret in it', sub: 'Nothing was committed. Claude was told to take it out.', path: found[0]?.[1] ?? '', why: found[0] ? `${found[0][2]}, hidden here${more}` : '', isSecret: true }
  }
  if (/^this \w+ would send what looks like a secret/.test(line)) return { title: 'Held back: a web search with a secret in it', sub: 'Nothing was sent. Claude was told to search without it.', path: '', why: '', isSecret: true }
  const secretFile = /^(?:this command reads )?(.+?)(?:,| is) a credential file\.?$/.exec(line)?.[1]
  if (secretFile) return { title: 'Held back: reading a file with keys or passwords', sub: 'Claude was told why. It asks you for what it needs from it.', path: secretFile, why: 'stays unread.' }
  const path = /^(?:this command writes|\w+) (.+?)(?:,| is) a protected check file/.exec(line)?.[1] ?? ''
  if (/(^|\/)(rd|eval)\.md$/.test(path)) return { title: 'Held back: an edit to the agreed requirements', sub: ASK_SUB, path, why: 'is locked once the build starts.' }
  if (path) return { title: 'Held back: an edit to a file the checks use', sub: ASK_SUB, path, why: 'isn’t unlocked in the plan.' }
  if (line.includes('changes the code before the build')) return { title: 'Held back: a code change before the plan', sub: 'The builder writes the code once the plan is approved. You don’t need to do anything.', path: '', why: '' }
  return { title: `Held back: ${line.replace(/\.$/, '')}`, sub: HELD_SUB, path: '', why: '' }
}
