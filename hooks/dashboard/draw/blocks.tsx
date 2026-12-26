// Draws a page's blocks (model/blocks.ts), the same way in every panel, in the app and in the terminal.

import type { EngineInterface } from 'claude-code'
import { fillComments } from '../act/comments'
import { fillPrompt } from '../act/prompt'
import { showFile, showPage } from '../act/pages'
import { openTabs } from '../act/tabs'
import { ROW_MARK, rowLines } from '../model/blocks'
import type { Block, Press, Row } from '../model/blocks'
import { updateSections } from '../state/atoms'
import { cellWidth, cutMiddle } from '../model/tree'

type Kit = ReturnType<EngineInterface['ui']['resolve']>

// Where a panel a press opens belongs: the task on show, and the panels the engine lists (openTabs).
export type OpenAt = { slug: string; listed: string[] }

// What a press of a block's button does. A panel is opened before any await, so the open is the person's.
export function press($: EngineInterface, p: Press, at: OpenAt, surface = ''): void {
  if (p.kind === 'fill') void fillPrompt($, p.command)
  else if (p.kind === 'comments') void fillComments($).catch(() => undefined)
  else if (p.kind === 'page') void showPage($, p.page)
  else if (p.kind === 'file') void showFile($, p.key, surface)
  else void openTabs($, [p.id], at.slug, true, at.listed)
}

// The blocks as drawn at `width` columns, each under its own key, `<scope>:<block>`; a row is `<scope>:<block>:<i>`.
export function drawBlocks($: EngineInterface, kit: Kit, scope: string, blocks: Block[], width: number, at: OpenAt) {
  const { Box, Button, Text } = kit
  const rowOf = (key: string, row: Row, w: number) => {
    // A button sits at the end of the row's last line, so the text keeps the row's whole width.
    const { lead, lines, right, subs } = rowLines(row, w)
    const mark = row.mark ? ROW_MARK[row.mark] : null
    const fold = row.fold
    const words = (l: string, i: number) => (
      <Text dimColor={row.isDim === true}>
        {i === 0 ? <Text color={mark?.color} dimColor={mark === null}>{lead}</Text> : ' '.repeat(cellWidth(lead))}
        {l}
      </Text>
    )
    return (
      <Box key={key} flexDirection="column">
        {lines.map((l, i) => (
          <Box key={`${key}:${i}`} flexDirection="row" justifyContent="space-between">
            {fold && i === 0
              ? <Button key={`fold-${fold.key}`} plain hover={{ color: 'claude' }} label={`${row.text}${row.right ? `, ${row.right}` : ''}, ${fold.isOpen ? 'open' : 'folded'}`} onPress={() => void updateSections($, f => ({ ...f, [fold.key]: !fold.isOpen }))}>{words(l, i)}</Button>
              : row.press && i === 0
                ? <Button key={`open-${key}`} plain hover={{ color: 'claude' }} label={[row.text, row.right, row.sub].filter(Boolean).join(', ')} onPress={x => press($, row.press!, at, x.surface)}>{words(l, i)}</Button>
                : words(l, i)}
            {i === 0 && right !== '' ? <Text dimColor>{right}</Text> : null}
          </Box>
        ))}
        {subs.map((l, i) => <Text key={`${key}:sub-${i}`} dimColor>{' '.repeat(cellWidth(lead))}{l}</Text>)}
        {row.button ? (
          <Box key={`${key}:do`} flexDirection="row">
            <Text>{' '.repeat(cellWidth(lead))}</Text>
            <Button key={`${key}:button`} label={`${row.button.label}: ${row.text}`} onPress={() => press($, row.button!.press, at)}><Text>{row.button.label}</Text></Button>
          </Box>
        ) : null}
      </Box>
    )
  }
  return blocks.map(b => {
    const key = `${scope}:${b.key}`
    const w = b.isCard ? width - 4 : width
    const body = [
      <Box key={`${key}:title`} flexDirection="row" justifyContent="space-between">
        <Text bold color={b.isCard ? 'warning' : undefined}>{b.isCard ? '◆ ' : ''}{cutMiddle(b.title, w - (b.isCard ? 2 : 0) - (b.right ? cellWidth(b.right) + 1 : 0))}</Text>
        {b.right ? <Text dimColor>{b.right}</Text> : null}
      </Box>,
      ...b.rows.map((r, i) => rowOf(`${key}:${i}`, r, w)),
      b.buttons && b.buttons.length > 0 ? (
        <Box key={`${key}:buttons`} flexDirection="row" flexWrap="wrap" gap={1}>
          {b.buttons.map(x => <Button key={`${key}:${x.label}`} variant={x.isMain ? 'primary' : undefined} label={x.label} onPress={() => press($, x.press, at)} />)}
        </Box>
      ) : null,
      b.note ? <Text key={`${key}:note`} dimColor wrap="wrap">{b.note}</Text> : null,
    ]
    return b.isCard
      ? <Box key={key} borderStyle="round" borderColor="warning" flexDirection="column" paddingX={1}>{body}</Box>
      : <Box key={key} flexDirection="column">{body}</Box>
  })
}
