// The Files panel's pages: reading order, by step, and one file's own page. The folder page is the tree, which
// task-panes.tsx draws.

import type { EngineInterface } from 'claude-code'
import type { FilesView, ReadMarks, Snapshot } from '../../../types'
import { canDiff, diffView, pressDiff } from '../act/diffs'
import { showFile } from '../act/pages'
import { markRead } from '../act/read-marks'
import { changeSize, fileKey, filePage, orderBlocks, stepBlocks } from '../model/files-page'
import type { Kind } from '../model/files-page'
import { wrapWhole } from '../model/map'
import { updateFilesView } from '../state/atoms'
import { drawBlocks } from './blocks'
import { drawDiff } from './diff'
import { drawPageNames } from './page-names'

type Kit = ReturnType<EngineInterface['ui']['resolve']>

const BAR: Record<Kind, string> = { test: 'warning', code: 'claude', doc: 'inactive' }
const KIND: Record<Kind, string> = { test: 'tests', code: 'code', doc: 'docs' }

// `opened`: the diff that is open, or null where none can be drawn. The files as `v` lists them, or null for the folder page, whose tree the caller draws under the same names.
export function drawFilesPages($: EngineInterface, kit: Kit, t: Snapshot, v: FilesView, marks: ReadMarks, width: number, opened: string | null) {
  const { Box, Button, Text } = kit
  const at = { slug: t.slug, listed: [] }
  const link = (key: string, label: string, go: () => void) => (
    <Box key={`${key}:row`}><Button key={key} plain hover={{ color: 'claude' }} label={label} onPress={go}><Text color="claude">{label}</Text></Button></Box>
  )
  const page = v.file.startsWith(`${t.slug}\t`) ? filePage(t, v.file.slice(t.slug.length + 1), marks) : null
  if (page) {
    const key = fileKey(t.slug, page.path)
    const file = t.files?.files.find(f => f.path === page.path) ?? null
    const rowKey = 'file-diff'
    // The button asks for the diff, closes it, or runs it again when it failed or is out of date.
    const isAsked = opened === key && file !== null && diffView(key, file) !== 'press'
    const diff = opened !== null && canDiff(file, t.files?.base ?? '') ? (
      <Box key="file:diff" flexDirection="column">
        <Box key="file:diff-row"><Button key={rowKey} plain hover={{ color: 'claude' }} label={isAsked ? 'What changed, open' : 'Show what changed'} onPress={() => void pressDiff($, key, `${t.slug}:tree:${page.path}`, file).catch(() => undefined)}><Text bold>{isAsked ? '▾ ' : '▸ '}What changed</Text></Button></Box>
        {opened === key ? drawDiff($, kit, { k: key, rowKey, file, indent: 0, width }) : null}
      </Box>
    ) : null
    return {
      isWhole: true,
      nodes: [
        <Box key="file:nav" flexDirection="row" justifyContent="space-between">
          {link('files-back', `‹ All ${page.total} files`, () => void showFile($, ''))}
          <Text dimColor>{page.at} of {page.total}</Text>
        </Box>,
        <Box key="file:head" flexDirection="column">
          {wrapWhole(page.path, width, width).map((l, i) => <Text key={`file:path-${i}`} bold>{l}</Text>)}
          {wrapWhole(page.facts, width, width).map((l, i) => <Text key={`file:facts-${i}`} dimColor>{l}</Text>)}
          {page.mark?.isChanged ? <Text color="warning">↻ Changed since you read it</Text> : page.mark ? <Text color="success">✓ You read it</Text> : null}
        </Box>,
        diff,
        ...drawBlocks($, kit, 'file', page.blocks, width, at),
        <Box key="file:do" flexDirection="row" flexWrap="wrap" gap={1}>
          {page.mark && !page.mark.isChanged
            ? <Button key="file-unread" label="Mark as not read" onPress={() => void markRead($, key, false).catch(() => undefined)} />
            : <Button key="file-read" variant="primary" label={page.mark ? 'Mark as read again' : 'Mark as read'} onPress={() => void markRead($, key, true).catch(() => undefined)} />}
          {page.next ? <Button key="file-next" label="Next file" onPress={x => void showFile($, fileKey(t.slug, page.next), x.surface)} /> : null}
        </Box>,
      ],
    }
  }
  const steps = stepBlocks(t, marks)
  const by = v.by === 'step' && steps.length === 0 ? 'order' : v.by
  const names = drawPageNames(kit, 'files', [
    { id: 'order', title: 'Reading order', count: '', blocks: [] },
    ...(steps.length > 0 ? [{ id: 'step', title: 'By step', count: '', blocks: [] }] : []),
    { id: 'folder', title: 'Folders', count: '', blocks: [] },
  ], by, id => void updateFilesView($, () => ({ by: id === 'step' || id === 'folder' ? id : 'order', file: '' })))
  if (by === 'folder') return { isWhole: false, nodes: [names] }
  const size = changeSize(t)
  const cells = Math.min(width, 48)
  return {
    isWhole: true,
    nodes: [
      names,
      by === 'order' && size.text !== '' ? (
        <Box key="files:size" flexDirection="column">
          {size.parts.length > 0 ? <Text>{size.parts.map(p => <Text key={p.kind} color={BAR[p.kind]}>{'▇'.repeat(Math.max(1, Math.floor(p.share * cells)))}</Text>)}</Text> : null}
          <Text dimColor>{size.text}</Text>
          {size.parts.length > 1 ? <Text dimColor>{size.parts.map((p, i) => <Text key={p.kind}>{i > 0 ? '  ' : ''}<Text color={BAR[p.kind]}>▇</Text> {KIND[p.kind]}</Text>)}</Text> : null}
        </Box>
      ) : null,
      ...drawBlocks($, kit, `files-${by}`, by === 'step' ? steps : orderBlocks(t, marks), width, at),
    ],
  }
}
