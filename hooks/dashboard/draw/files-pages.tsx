// The Files panel's pages: reading order, by step, and one file's own page. The folder page is the tree, which
// task-panes.tsx draws.

import type { EngineInterface } from 'claude-code'
import type { FileComment, FilesView, ReadMarks, Snapshot } from '../../../types'
import { editComment, removeComment, saveComment } from '../act/comments'
import { canDiff, diffView, pressDiff } from '../act/diffs'
import { showFile } from '../act/pages'
import { markRead } from '../act/read-marks'
import { commentBlocks, sentRows } from '../model/comments'
import type { Answer } from '../model/comments'
import { changeSize, fileKey, filePage, orderBlocks, stepBlocks } from '../model/files-page'
import type { Kind } from '../model/files-page'
import { wrapWhole } from '../model/map'
import { updateFilesView } from '../state/atoms'
import { memory } from '../state/memory'
import { drawBlocks } from './blocks'
import { drawDiff } from './diff'
import { drawPageNames } from './page-names'

type Kit = ReturnType<EngineInterface['ui']['resolve']>

const BAR: Record<Kind, string> = { test: 'warning', code: 'claude', doc: 'inactive' }
const KIND: Record<Kind, string> = { test: 'tests', code: 'code', doc: 'docs' }

export type Said = { list: FileComment[]; answers: Record<number, Answer> }

// What the person said about a file: each comment not sent yet with its buttons, the box for a new one, and the ones
// sent earlier with their answers.
function fileComments($: EngineInterface, kit: Kit, key: string, path: string, said: Said, width: number) {
  const { Box, Button, Input, Text } = kit
  const w = width - 4
  const lines = (id: string, text: string, look: { dimColor?: boolean; color?: string } = {}) => wrapWhole(text, w, w).map((l, i) => <Text key={`${id}-${i}`} {...look}>{l}</Text>)
  const editing = memory.commentEdits[key] ?? 0
  const error = memory.commentErrors[key]
  return [
    ...said.list.filter(c => c.path === path && c.sent === 0).map(c => (
      <Box key={`file:comment-${c.n}`} borderStyle="round" borderColor="claude" flexDirection="column" paddingX={1}>
        <Text color="claude">{c.line > 0 ? `You, on line ${c.line}` : 'You, on this file'}<Text dimColor> · not sent yet</Text></Text>
        {c.quote ? lines('quote', c.quote, { dimColor: true }) : null}
        {lines('said', c.text)}
        <Box key={`file:comment-${c.n}-do`} flexDirection="row" gap={1}>
          <Button key={`comment-edit-${c.n}`} label={`Edit comment ${c.n}`} onPress={() => editComment($, key, c)}><Text>Edit</Text></Button>
          <Button key={`comment-remove-${c.n}`} label={`Remove comment ${c.n}`} onPress={() => void removeComment($, key, c.n)}><Text>Remove</Text></Button>
        </Box>
      </Box>
    )),
    <Box key="file:say" flexDirection="column">
      <Input
        key="comment-new" label={editing > 0 ? `Change comment ${editing}` : 'Comment on this file'} rows={2} submitLabel="save comment"
        placeholder="44: why is this counted twice?" value={memory.commentDrafts[key] ?? ''}
        onInput={s => { memory.commentDrafts[key] = s }} onSubmit={s => void saveComment($, key, s)}
      />
      <Text dimColor wrap="wrap">Start with a line number and a colon to put it on a line.</Text>
      {error === undefined ? null : wrapWhole(`Not saved: ${error}`, width, width).map((l, i) => <Text key={`file:say-error-${i}`} color="error">{l}</Text>)}
    </Box>,
  ]
}

// `opened`: the diff that is open, or null where none can be drawn. `said`: the person's comments on the task's files.
// The files as `v` lists them, or null for the folder page, whose tree the caller draws under the same names.
export function drawFilesPages($: EngineInterface, kit: Kit, t: Snapshot, v: FilesView, marks: ReadMarks, width: number, opened: string | null, said: Said) {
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
    const sent = sentRows(said.list, page.path, said.answers)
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
        ...fileComments($, kit, key, page.path, said, width),
        ...drawBlocks($, kit, 'file', [...(sent.length > 0 ? [{ key: 'sent', title: 'Sent earlier', rows: sent }] : []), ...page.blocks], width, at),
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
      ...drawBlocks($, kit, 'files', commentBlocks(t.slug, said.list, said.answers), width, at),
      ...drawBlocks($, kit, `files-${by}`, by === 'step' ? steps : orderBlocks(t, marks), width, at),
    ],
  }
}
