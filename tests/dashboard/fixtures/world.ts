import type { AgentStatus, On, UiNotifyResult } from 'claude-code'

// Lets the dashboard's background PR lookup finish.
export const settle = async () => {
  for (let i = 0; i < 200; i++) await Promise.resolve()
}

// Stands for the engine beneath the plugin: a project at /repo holding the files in `files`, each last changed at
// `mtimes[path]` (1 when not given). Folders are the ones those paths imply.
// `links`: absolute folders that list as symbolic links, as a task's folder in the main tree does once it has a worktree.
// `o.cwd`: the session's cwd, read on each call (`root` when not given); `o.clock: false` leaves `clock.now` and
// `clock.every` to the test, so `mock.clock(on)` can drive time (the engine takes one unmatched hook per event).
// `seen.session`: the session's id, which a test changes for a `/clear` or a resume. `seen.notified`: the text of
// every `$.ui.notify`, answered as `seen.notify` says: `sent` through a channel that shows the text, `bell` through
// the one that only rings, `unsent`, `reject` (the hook's `{ deny }`), `throw` (the hook throws), or `held`, which
// answers only when the test calls the resolver pushed to `seen.held`. `seen.toastMs`: each toast's `timeoutMs`,
// beside `seen.toasts`; `seen.toastFails` makes the toast's hook throw or deny after recording it, and `seen.copyFails`
// does the same for `ui.copy`, after `seen.copied` records the text. `seen.live`: the
// ids of the agents the engine's own list (`$.agent.list()`) holds, each `running` and a `quorum:code-reviewer` unless `seen.listedAs` gives that id another status or type; `seen.listed`: how often it was asked; `seen.listFails` makes it refuse to answer.
// Panes: `seen.opened` counts every open, `seen.panes` records each one's id, title and focus, and `seen.closes` each
// close's id and origin (a refused one too). `seen.up` holds the open ids `ui.panes` lists, an open adding its id at
// once; a test may write it, as for a pane left up across a reload. An open answers as `seen.paneAnswer` says:
// `placed`, `unplaced` (`isPlaced: false`), or `held`, pending until the test calls `seen.release()`. The ids in
// `seen.refused` have their open and close answer `{ deny }`. `seen.unplaced` holds the ids `ui.panes` lists with
// `isPlaced: false`: an unplaced open adds its id, any other open or close that isn't refused removes it, and a test
// may write it. While `seen.panesHeld` is true each `ui.panes` answer waits for `seen.releasePanes()`; it is built at
// that release, or when the call is made if `seen.panesAtCall` is true too. While `seen.statHeld` names a path, each
// `fs.stat` of it waits for `seen.releaseStat()` before it answers. While `seen.closesHeld` is true a close
// that isn't refused is recorded at once but takes effect, and answers, only at `seen.releaseCloses()`. `seen.focusCalls` counts `ui.focus` calls; `seen.fileReads` lists the paths
// `fs.read` was asked for (`seen.reads` also has the exists, stat and list calls). `seen.fsLog` records `read <path>`,
// `exists <path>` and `write <path>` in call order, for every path, so a test filters it to the path it checks.
// `seen.readFails` maps a path to the message `fs.read` refuses it with, even when the file exists; `fs.write` refuses
// with `seen.writeFails` when it isn't ''.
// The prompt: `seen.draft` is what `prompt.read` answers, and `seen.filled` lists each text `prompt.fill` put in the box.
// `seen.draftFails` makes `prompt.read` answer `{ deny }`. `seen.fillAnswer` shapes `prompt.fill`: `filled` (the default)
// puts the text in `seen.filled`; `dialog` answers `isFilled: false` for a dialog and `throw` throws, and neither
// records the text. While `seen.promptHeld` is true, `prompt.read` and `prompt.fill` wait for `seen.releasePrompt()`,
// which sets `seen.promptHeld` to false first and then frees the held calls, so a call made after it does not wait
// again (the other holds keep their flag; this one differs on purpose).
// `seen.readPrompt()` and `seen.fillPrompt({ text })` are the same two calls, for a test that has no plugin `$` to make
// them with. `seen.keysOn` lists the keys a test's key hook did not take.
// The Files panel opens on its folder page and the Agents panel on its list, which most tests read; `files: 'order'` and
// `agents: 'now'` leave each on its own first page.
export function world(on: On, files: Record<string, string>, root = '/repo', mtimes: Record<string, number> = {}, links: string[] = [], o: { cwd?: string; clock?: false; files?: 'order'; agents?: 'now' } = {}) {
  const seen = {
    status: [] as (string | undefined)[], toasts: [] as string[], toastMs: [] as (number | undefined)[], notified: [] as string[], session: 'sess-a',
    notify: 'sent' as 'sent' | 'bell' | 'unsent' | 'reject' | 'throw' | 'held', held: [] as ((answer: UiNotifyResult) => void)[], toastFails: '' as '' | 'throw' | 'deny', copyFails: '' as '' | 'throw' | 'deny', opened: 0, ticks: 0, live: [] as string[], listedAs: {} as Record<string, { type?: string; status?: AgentStatus }>, listed: 0, listFails: false, copied: [] as string[], filled: [] as string[], draft: '', reads: [] as string[], writes: [] as string[],
    panes: [] as { id: string; title: string | undefined; focus: true | undefined }[], closes: [] as { id: string; origin: string }[], up: [] as string[], refused: [] as string[],
    paneAnswer: 'placed' as 'placed' | 'unplaced' | 'held', panesHeld: false, panesAtCall: false, closesHeld: false, unplaced: [] as string[], focusCalls: 0, fileReads: [] as string[], readGate: null as Promise<void> | null, readsWaiting: 0,
    fsLog: [] as string[], readFails: {} as Record<string, string>, writeFails: '', statHeld: '',
    keysOn: [] as string[], draftFails: false, fillAnswer: 'filled' as 'filled' | 'dialog' | 'throw', promptHeld: false,
    release: () => { for (const go of heldOpens.splice(0)) go() },
    releasePanes: () => { for (const go of heldPanes.splice(0)) go() },
    releaseStat: () => { for (const go of heldStats.splice(0)) go() },
    releaseCloses: () => { for (const go of heldCloses.splice(0)) go() },
    releasePrompt: () => { seen.promptHeld = false; for (const go of heldPrompt.splice(0)) go() },
    readPrompt: () => readPrompt(),
    fillPrompt: (e: { text: string; origin?: unknown }) => fillPrompt(e),
  }
  const heldOpens: (() => void)[] = []
  const heldPanes: (() => void)[] = []
  const heldStats: (() => void)[] = []
  const heldCloses: (() => void)[] = []
  const heldPrompt: (() => void)[] = []
  const waitPrompt = () => (seen.promptHeld ? new Promise<void>(resolve => { heldPrompt.push(resolve) }) : null)
  // Paths are relative to `root`, or absolute (a worktree's session reads the main working tree's .tasks/).
  const abs = (path: string) => (path.startsWith('/') ? path : `${root}/${path}`)
  // The path the engine asked for, in the POSIX form `files` is keyed by: on Windows it resolves `/repo/x` to
  // `C:\repo\x` before a hook sees it, and elsewhere it takes a `C:/repo/x` a hook names (Git for Windows' form) as
  // relative, `<cwd>/C:/repo/x`, so everything up to the drive goes.
  const posix = (path: string) => path.replace(/^(?:.*[\\/])?[A-Za-z]:(?=[\\/])/, '').replace(/\\/g, '/')
  const file = (path: string) => Object.entries(files).find(([k]) => abs(k) === path)?.[1]
  const mtime = (path: string) => Object.entries(mtimes).find(([k]) => abs(k) === path)?.[1] ?? 1
  // The entries directly under `dir`, from the paths beneath it.
  const entries = (dir: string) => {
    const prefix = `${dir}/`
    const names = new Map<string, 'file' | 'dir'>()
    for (const path of Object.keys(files).map(abs)) {
      if (!path.startsWith(prefix)) continue
      const [name, ...rest] = path.slice(prefix.length).split('/')
      if (name) names.set(name, rest.length > 0 ? 'dir' : 'file')
    }
    return [...names].map(([name, kind]) => (links.includes(`${prefix}${name}`)
      ? { name, kind: 'other' as const, size: 0, mtimeMs: 0, isLink: true }
      : { name, kind, size: 0, mtimeMs: kind === 'file' ? mtime(`${prefix}${name}`) : 0, isLink: false }))
  }
  // `seen.reads`: every path the dashboard read, listed, statted, or checked for.
  on('fs.list', (_, e) => {
    const path = posix(e.path)
    seen.reads.push(path)
    const found = entries(path)
    if (found.length === 0) throw new Error(`ENOENT: ${e.path}`)
    return { value: found }
  })
  on('fs.stat', (_, e) => {
    const path = posix(e.path)
    seen.reads.push(path)
    const answer = () => {
      if (file(path) === undefined) throw new Error(`ENOENT: ${e.path}`)
      return { value: { kind: 'file' as const, size: 0, mtimeMs: mtime(path), isLink: false } }
    }
    if (seen.statHeld !== '' && path === seen.statHeld) {
      return new Promise<ReturnType<typeof answer>>(resolve => { heldStats.push(() => resolve(Promise.resolve().then(answer))) })
    }
    return answer()
  })
  on('session.root', () => ({ value: root }))
  on('session.cwd', () => ({ value: o.cwd ?? root }))
  on('session.id', () => ({ value: seen.session }))
  on('agent.list', () => { seen.listed++; if (seen.listFails) return { deny: 'test' }; return { value: seen.live.map(id => ({ id, description: '', type: seen.listedAs[id]?.type ?? 'quorum:code-reviewer', status: seen.listedAs[id]?.status ?? 'running', kind: 'local_agent', taskStatus: 'running' as const, label: '', startTime: 0, cwd: o.cwd ?? root, tokenCount: 0, tokenSamples: [0], hasRow: true })) } })
  // Each period of $.clock.every is one dispatch; refusing the first ends that interval, so this counts intervals.
  if (o.clock !== false) on('clock.every', () => { seen.ticks++; return { deny: 'test' } })
  // A $.clock.after timer fires at once on the fixed clock.
  if (o.clock !== false) on('clock.after', () => ({ value: undefined }))
  on('fs.read', (_, e) => {
    const path = posix(e.path)
    seen.reads.push(path)
    seen.fileReads.push(path)
    seen.fsLog.push(`read ${path}`)
    const gate = seen.readGate !== null && path.includes('.cleared-sessions') ? seen.readGate : null
    const failure = seen.readFails[path]
    if (failure !== undefined) return { deny: failure }
    const text = file(path)
    if (text === undefined) throw new Error(`ENOENT: ${e.path}`)
    if (gate !== null) { seen.readsWaiting++; return gate.then(() => ({ value: text })) }
    return { value: text }
  })
  on('fs.exists', (_, e) => { const path = posix(e.path); seen.reads.push(path); seen.fsLog.push(`exists ${path}`); return { value: file(path) !== undefined } })
  // `seen.writes`: every path the dashboard wrote; the write lands in `files`, in place of any key naming that path,
  // so a later read gets the new text.
  on('fs.write', (_, e) => {
    const path = posix(e.path)
    seen.writes.push(path)
    seen.fsLog.push(`write ${path}`)
    if (seen.writeFails !== '') return { deny: seen.writeFails }
    for (const k of Object.keys(files)) if (abs(k) === path) delete files[k]
    files[path] = e.text
    return { value: undefined }
  })
  if (o.clock !== false) on('clock.now', () => ({ value: 1_000 }))
  on('ui.status', (_, e) => { seen.status.push(e.text); return { value: undefined } })
  on('ui.toast', (_, e) => {
    seen.toasts.push(e.text)
    seen.toastMs.push(e.timeoutMs)
    if (seen.toastFails === 'throw') throw new Error('toast: test')
    if (seen.toastFails === 'deny') return { deny: 'test' }
    return { value: undefined }
  })
  on('ui.notify', (_, e) => {
    seen.notified.push(e.text)
    if (seen.notify === 'throw') throw new Error('notify: test')
    if (seen.notify === 'reject') return { deny: 'test' }
    if (seen.notify === 'held') return new Promise<{ value: UiNotifyResult }>(resolve => { seen.held.push(value => resolve({ value })) })
    if (seen.notify === 'unsent') return { value: { isSent: false, reason: 'disabled' } }
    return { value: { isSent: true, channel: seen.notify === 'bell' ? 'terminal_bell' : 'kitty' } }
  })
  on('ui.open', (_, e) => {
    seen.opened++
    seen.panes.push({ id: e.id, title: e.title, focus: e.focus })
    if (seen.refused.includes(e.id)) return { deny: 'test' }
    if (!seen.up.includes(e.id)) seen.up.push(e.id)
    seen.unplaced = seen.unplaced.filter(id => id !== e.id)
    if (seen.paneAnswer === 'unplaced') seen.unplaced.push(e.id)
    if (seen.paneAnswer === 'held') return new Promise<{ value: { isPlaced: true } }>(resolve => { heldOpens.push(() => resolve({ value: { isPlaced: true } })) })
    return { value: seen.paneAnswer === 'unplaced' ? { isPlaced: false as const, reason: 'below 144 columns' } : { isPlaced: true as const } }
  })
  on('ui.close', (_, e) => {
    seen.closes.push({ id: e.id, origin: e.origin.kind })
    if (seen.refused.includes(e.id)) return { deny: 'test' }
    const apply = () => {
      seen.up = seen.up.filter(id => id !== e.id)
      seen.unplaced = seen.unplaced.filter(id => id !== e.id)
      return { value: undefined }
    }
    if (seen.closesHeld) return new Promise<ReturnType<typeof apply>>(resolve => { heldCloses.push(() => resolve(apply())) })
    return apply()
  })
  on('ui.panes', () => {
    const listed = () => ({ value: seen.up.map(id => ({ id, title: id, isShown: true, isFocused: false, isPlaced: !seen.unplaced.includes(id) })) })
    if (seen.panesHeld && seen.panesAtCall) {
      const answer = listed()
      return new Promise<ReturnType<typeof listed>>(resolve => { heldPanes.push(() => resolve(answer)) })
    }
    if (seen.panesHeld) return new Promise<ReturnType<typeof listed>>(resolve => { heldPanes.push(() => resolve(listed())) })
    return listed()
  })
  on('ui.focus', () => { seen.focusCalls++; return {} })
  on('command.register', () => ({ value: { command: 'quorum-dashboard' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('ui.copy', (_, e) => {
    seen.copied.push(e.text)
    if (seen.copyFails === 'throw') throw new Error('copy: test')
    if (seen.copyFails === 'deny') return { deny: 'test' }
    return { value: { isCopied: true as const } }
  })
  const readPrompt = () => {
    const answer = () => (seen.draftFails ? { deny: 'test' } : { value: { text: seen.draft, cursor: seen.draft.length } })
    return waitPrompt()?.then(answer) ?? answer()
  }
  const fillPrompt = (e: { text: string; origin?: unknown }) => {
    const answer = () => {
      if (seen.fillAnswer === 'throw') throw new Error('fill: test')
      if (seen.fillAnswer === 'dialog') return { isFilled: false, refusal: 'dialog' as const, origin: e.origin }
      seen.filled.push(e.text)
      return { isFilled: true, origin: e.origin }
    }
    return waitPrompt()?.then(answer) ?? answer()
  }
  on('prompt.read', () => readPrompt())
  on('prompt.fill', (_, e) => fillPrompt(e))
  const opensOn = (key: string, shape: string, value: unknown) => {
    const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
    register('state.get', { plugin: 'quorum', key }, async (_: unknown, e: unknown, next: (e: unknown) => Promise<{ value: { value: unknown; version: number } }>) => {
      const r = await next(e)
      return r.value.value === undefined ? { value: { value: { shape, value }, version: r.value.version } } : r
    })
  }
  if (o.files !== 'order') opensOn('filesview', 'filesview-1', { by: 'folder', file: '' })
  if (o.agents !== 'now') opensOn('agentspage', 'agentspage-1', 'log')
  return seen
}
