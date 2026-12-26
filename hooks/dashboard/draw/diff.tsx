// A file's open diff, drawn under its row in the tree and on the file's own page.

import type { EngineInterface } from 'claude-code'
import type { ChangedFile } from '../../../types'
import { diffStatus, diffView } from '../act/diffs'
import { redraw } from '../act/redraw'
import { ALL_LINES, cutDiff, FIRST_LINES } from '../model/diff'
import { FILES_PANE } from '../model/tabs'
import { cutEnd } from '../model/tree'
import { memory } from '../state/memory'

type Kit = ReturnType<EngineInterface['ui']['resolve']>

// The diff `k` (`<slug>\t<path>`): its status line, then its `Code` cut at hunk edges, with `Show all` or the too-long
// note. Each line is indented by `indent` and cut to `width`. Drawing a cached diff marks it the most recently shown.
// `rowKey`: the button that keeps the keyboard after `Show all`.
export function drawDiff($: EngineInterface, kit: Kit, o: { k: string; rowKey: string; file: ChangedFile; indent: number; width: number }) {
  const { Box, Button, Code, Text } = kit
  const { k, rowKey, file, width } = o
  const pad = ' '.repeat(Math.min(o.indent, width))
  const line = (key: string, text: string, isDim: boolean) => (
    <Box key={key}><Text italic={isDim}>{pad}{cutEnd(text, width - pad.length)}</Text></Box>
  )
  const view = diffView(k, file)
  const status = diffStatus(k, file)
  const run = memory.diffRun
  const out = status ? [line(`${rowKey}:diff-status`, status, view === 'press' || (view === 'code' && run.stale.has(k)))] : []
  const outcome = run.outcomes.get(k)
  const entry = view === 'code' && outcome?.kind === 'diff' ? run.cache.get(outcome.cacheKey) : undefined
  if (!entry || outcome?.kind !== 'diff') return out
  run.cache.delete(outcome.cacheKey)
  run.cache.set(outcome.cacheKey, entry)
  if (entry.diff.hunks.length === 0) return out
  const isFull = run.full.has(k)
  const cut = cutDiff(entry.diff.hunks, isFull ? ALL_LINES : FIRST_LINES)
  // Lines are the only cut: Show all follows any cut of the first view, and the 400-line view, when it still
  // cuts, gets the too-long note. Each line is already cut at LINE_MAX characters (cleanDiff).
  const all = isFull ? cut : cutDiff(entry.diff.hunks, ALL_LINES)
  const long = isFull && cut.isCut ? `diff too long: ${cut.shown} of ${cut.total} lines shown` : ''
  const showAll = () => {
    memory.diffRun.full.add(k)
    redraw($)
    void $.ui.focus({ requestId: FILES_PANE, key: rowKey }).catch(() => undefined)
  }
  return [
    ...out,
    <Box key={`${rowKey}:diff`} width={width}><Code source={cut.lines.join('\n')} format="diff" path={file.path} wrap="truncate-end" /></Box>,
    ...(!isFull && cut.isCut ? [
      <Box key={`${rowKey}:show-all-line`} flexDirection="row">
        <Text>{' '.repeat(Math.min(o.indent, Math.max(0, width - 8)))}</Text>
        <Button key={`${rowKey}:show-all`} plain hover={{ color: 'claude' }} label={`Show all, ${all.shown} lines of the diff`} onPress={showAll}>
          <Text>Show all</Text>
        </Button>
      </Box>,
    ] : []),
    ...(long ? [line(`${rowKey}:diff-long`, long, true)] : []),
  ]
}
