import { expect, test } from 'claude-code/testing'
import { bookkeeping, CallRuns, heldBack, plainCommands, runLine } from '../../hooks/dashboard/model/calls'

test('a command that only keeps Quorum\'s own files folds, and says whether it wrote', () => {
  const cases: [string, 'saved' | 'read'][] = [
    ['quorum-state --task demo set status BUILDING', 'saved'],
    ['quorum-state log "Round 1: 2 fixed; 1 kept (n1)"', 'saved'],
    ['/plugins/quorum/bin/quorum-state get status', 'read'],
    ['quorum-active-task', 'read'],
    ['quorum-files record && quorum-verify-stamp --check', 'saved'],
    ['quorum-round gather review 2 logic.md tests.md', 'saved'],
    ['quorum-step built 2 --since 1764000000', 'saved'],
    ['quorum-report-check --clear .tasks/demo/build-report.md', 'saved'],
    ['quorum-report-check --wait proof .tasks/demo/proof-final.md', 'read'],
    ['cd /repo && quorum-say step 2 --since 1764000000', 'saved'],
    ['quorum-say built; date +%s', 'read'],
    ["rm -f '/repo/.tasks/demo/plan-notes.md' && quorum-state incr review_round", 'saved'],
    ['test -s .tasks/demo/plan.md && quorum-plan steps 2>/dev/null', 'read'],
    ['quorum-run stage sess-a 2>&1 || quorum-active-task --root', 'saved'],
  ]
  for (const [command, deed] of cases) expect([command, bookkeeping(command)]).toEqual([command, deed])
})

test('anything that could do more than its words say stays on show', () => {
  const shown = [
    'git status', 'date +%s', 'cd /repo', '',
    'quorum-state get status | sh', 'quorum-state set status "$(whoami)"', 'quorum-state set status `id`', 'quorum-state get status > out.txt',
    'quorum-state get status >/dev/nullx', 'quorum-state get status & rm x', 'quorum-state set status READY && git push', 'FOO=1 quorum-state set status X',
    'rm -f src/app.py', 'rm -f .tasks/../src/app.py', 'rm -rf .tasks/demo', 'rm -f .tasks/demo/a.md src/app.py', 'test -s src/app.py',
    'quorum-session leftovers --remove demo', 'quorum-state sweep', 'quorum-branch start', 'quorum-verify', 'quorum-config set model opus', "quorum-state log 'open",
  ]
  for (const command of shown) expect([command, bookkeeping(command)]).toEqual([command, null])
  expect(bookkeeping(undefined)).toBe(null)
  expect(plainCommands("a 'b c'd\ne")).toEqual([['a', 'b cd'], ['e']])
})

test('calls with nothing between them are one run, and a failed one leaves it', () => {
  const runs = new CallRuns()
  runs.add('a', 'read')
  runs.add('b', 'saved')
  runs.add('b', 'saved')
  expect(runs.of('b')).toEqual({ ids: ['a', 'b'], deed: 'saved', isOpen: false })
  runs.cut()
  runs.add('c', 'read')
  expect(runs.of('c')?.ids).toEqual(['c'])
  runs.drop('c')
  expect(runs.of('c')).toBe(undefined)
  runs.add('d', 'read')
  expect(runs.of('d')?.ids).toEqual(['d'])
  runs.drop('a')
  expect(runs.of('b')?.ids).toEqual(['b'])
  expect([runLine('saved', 3), runLine('read', 1)]).toEqual(['Quorum saved the task · 3 calls', 'Quorum checked the task · 1 call'])
})

test('a guard\'s refusal says what was held back, in plain words', () => {
  const edit = heldBack('PreToolUse:Edit hook error: BLOCKED BY QUORUM: Edit tests/test_report.py is a protected check file.\nChange the code instead.')
  expect(edit).toEqual({ title: 'Held back: an edit to a file the checks use', sub: 'Claude was told why. It asks you if the task needs the change.', path: 'tests/test_report.py', why: 'isn’t unlocked in the plan.' })
  expect(heldBack('BLOCKED BY QUORUM: this command writes my tests/a.py, a protected check file.')?.path).toBe('my tests/a.py')
  expect(heldBack('BLOCKED BY QUORUM: Write .tasks/demo/rd.md is a protected check file.')?.title).toBe('Held back: an edit to the agreed requirements')
  expect(heldBack('BLOCKED BY QUORUM: Edit src/app.py changes the code before the build.')?.title).toBe('Held back: a code change before the plan')
  expect(heldBack('BLOCKED BY QUORUM: .env is a credential file.')).toEqual({ title: 'Held back: reading a file with keys or passwords', sub: 'Claude was told why. It asks you for what it needs from it.', path: '.env', why: 'stays unread.' })
  expect(heldBack('BLOCKED BY QUORUM: this command reads a b/.env, a credential file.')?.path).toBe('a b/.env')
  // Red is only for what nearly left the machine. The place is shown, never the secret.
  const leak = heldBack('PreToolUse:Bash hook error: BLOCKED BY QUORUM: the commit would add what looks like a secret:\nconfig.py:12: a password\nb.py:3: an AWS key\nRemove it (use an environment variable).')
  expect(leak).toEqual({ title: 'Held back: this commit has a secret in it', sub: 'Nothing was committed. Claude was told to take it out.', path: 'config.py:12', why: 'a password, hidden here, and 1 more', isSecret: true })
  expect(heldBack('BLOCKED BY QUORUM: this WebSearch would send what looks like a secret (a password) off the machine. Search with generic terms only.')?.isSecret).toBe(true)
  expect(heldBack('Error: old_string not found')).toBe(null)
  expect(heldBack({ stdout: '' })).toBe(null)
})
