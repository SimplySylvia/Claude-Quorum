// The Agents pane.

import type { QuorumAgent } from '../../../types'
import { agentState, modelWord, QUIET_MS, secs } from '../model/agents'
import { agentPages } from '../model/agents-page'
import { wrapWhole } from '../model/map'
import { AGENTS_PANE, tabKeysHint } from '../model/tabs'
import { plural, tokenCount } from '../model/task'
import { cutAround, cutEnd, glue, wrap } from '../model/tree'
import { getAgents, getAgentsPage, getClock, getReviewFacts, getSections, getTask, getTaskPage, updateAgentsPage, updateSections } from '../state/atoms'
import type { On } from '../state/constants'
import { chunkAt } from '../state/memory'
import { agentHeads, seconds } from '../model/words'
import { drawBlocks } from './blocks'
import { drawPageNames } from './page-names'

export function registerAgentsPane(on: On) {
  // The Agents tab: its pages (model/agents-page.ts), and the page that lists the agents: one row per recorded agent,
  // newest last. A row's head is a plain Button that folds its log, drawn
  // `▸` folded or `▾` unfolded as every fold row is, led by its mark (agentState); under it how it ended when it didn't
  // answer, its model, time, tokens and call count, its current call
  // with the 2 calls before it dim, the time that call has run or, after QUIET_MS with no step and no chunk, how long
  // it has been quiet, and once ended its report's first line. Unfolded, its last LOG_CALLS calls and its latest answer
  // follow. Lines wrap to the body by cells, so nothing in them is cut; only a dim trail call is cut, in the middle,
  // since the unfolded log shows it whole.
  on('ui.render', { component: 'Pane', requestId: AGENTS_PANE }, async ($, e) => {
    const kit = $.ui.resolve(e)
    const { Box, Button, Text } = kit
    const crew = await getAgents($)
    const folds = await getSections($)
    await getClock($) // redraw on each tick
    const now = await $.clock.now()
    const W = e.props.bodyColumns ?? 50
    // `text` wrapped whole: its first line indented by `indent`, the rest by `hang`.
    const textLines = (key: string, text: string, indent: number, hang: number, look: { color?: string; dimColor?: boolean } = {}) =>
      wrapWhole(text, W - indent, W - hang).map((l, j) => (
        <Text key={j === 0 ? key : `${key}-${j}`} color={look.color} dimColor={look.dimColor}>{`${' '.repeat(j === 0 ? indent : hang)}${l}`}</Text>
      ))
    // The keys line (tabKeysHint), first.
    const keysLine = <Box key="tab-keys" flexDirection="column">{wrapWhole(tabKeysHint(AGENTS_PANE), W, W).map((l, i) => <Box key={`tab-keys-${i}`}><Text dimColor>{l}</Text></Box>)}</Box>
    const t = await getTask($)
    if (crew.length === 0 && !t) {
      return (
        <Box flexDirection="column" gap={1}>
          {keysLine}
          <Box key="agents-none" flexDirection="column">
            {wrapWhole('No Quorum agent has run yet', W, W).map((l, i) => <Text key={`agents-none-${i}`}>{l}</Text>)}
            {wrapWhole('Agents appear here when a stage starts one.', W, W).map((l, i) => <Text key={`agents-hint-${i}`} dimColor>{l}</Text>)}
          </Box>
        </Box>
      )
    }
    const quiet = Object.fromEntries(crew.filter(a => a.endedAt === null).map(a => [a.id, now - Math.max(a.stepAt, chunkAt.get(a.id) ?? 0)] as const).filter(([, ms]) => ms >= QUIET_MS))
    const pages = agentPages(t, await getTaskPage($), await getReviewFacts($), crew, now, quiet)
    const stored = await getAgentsPage($)
    const shown = pages.find(x => x.id === stored) ?? pages[0]
    const names = drawPageNames(kit, 'agents', pages, shown?.id ?? '', id => void updateAgentsPage($, () => id))
    if (shown && shown.id !== 'log') {
      const at = { slug: t?.slug ?? '', listed: (await $.ui.panes().catch(() => [])).map(x => x.id) }
      return <Box flexDirection="column" gap={1}>{keysLine}{names}{drawBlocks($, kit, `agents-${shown.id}`, shown.blocks, W, at)}</Box>
    }
    // The latest answer under an unfolded log, wrapped and cut after 4 lines.
    const answerLines = (answer: string) => {
      const lines = wrap(`answer: ${answer}`, W - 4, W - 4)
      return lines.length <= 4 ? lines : [...lines.slice(0, 3), cutEnd(`${lines[3]}…`, W - 4)]
    }
    const heads = agentHeads(crew)
    const row = (a: QuorumAgent) => {
      const key = `agent:${a.id}`
      const isRunning = a.endedAt === null
      const isOpen = folds[key] === true
      const head = heads.get(a.id) ?? a.type
      const calls = plural(a.callCount, 'call')
      // The current call: the last one asked, while the agent runs and no step has started since.
      const current = isRunning && a.callSince !== null ? a.calls.at(-1) : undefined
      const trail = current ? a.calls.slice(-3, -1) : a.calls.slice(-2)
      // Quiet: running with no step and no streamed chunk for QUIET_MS.
      const lastSign = Math.max(a.stepAt, chunkAt.get(a.id) ?? 0)
      const isQuiet = isRunning && now - lastSign >= QUIET_MS
      const lastTool = a.calls.at(-1)?.tool
      const first = a.callCount - a.calls.length + 1
      const state = agentState(a)
      const isBadEnd = !isRunning && state.word !== 'done'
      const facts = [isBadEnd ? state.word : '', modelWord(a.model), seconds(a, now), `${tokenCount(a.tokensIn + a.tokensOut)} tok`, calls].filter(Boolean)
      return [
        <Button key={key} plain hover={{ color: 'claude' }} label={`${head}, ${calls}, ${state.word}, ${isOpen ? 'unfolded' : 'folded'}`} onPress={() => void updateSections($, f => ({ ...f, [key]: !isOpen }))}>
          <Text color={state.color} dimColor={state.color === undefined}>{state.glyph}</Text>
          <Text dimColor>{isOpen ? ' ▾' : ' ▸'}</Text>
          <Text>{` ${cutEnd(head, W - 4)}`}</Text>
        </Button>,
        // Each fact glued whole, with its ` ·` after it, so a wrap breaks only between facts.
        ...textLines(`${key}:facts`, facts.map((f, i) => glue(i < facts.length - 1 ? `${f} ·` : f)).join(' '), 2, 2),
        ...(current ? textLines(`${key}:call`, `▸ ${current.words}`, 2, 4) : []),
        ...trail.map((c, i) => <Text key={`${key}:trail-${i}`} dimColor>{`    ${cutAround(c.words, '', W - 4)}`}</Text>),
        ...(isQuiet
          ? textLines(`${key}:quiet`, `quiet ${secs(now - lastSign)}${lastTool ? ` since ${lastTool}` : ''}`, 2, 2, { color: 'warning' })
          : current && a.callSince !== null ? textLines(`${key}:running`, `running ${secs(now - a.callSince)}`, 2, 2) : []),
        ...(isRunning ? [] : a.outcome !== null ? textLines(`${key}:outcome`, a.outcome, 2, 2) : textLines(`${key}:outcome`, 'no report', 2, 2, { dimColor: true })),
        ...(isOpen ? a.calls.flatMap((c, i) => textLines(`${key}:log-${i}`, `${first + i} ${c.words}`, 4, 5 + String(first + i).length)) : []),
        ...(isOpen && a.answer ? answerLines(a.answer).map((l, i) => <Text key={`${key}:answer-${i}`}>{`    ${l}`}</Text>) : []),
      ]
    }
    return (
      <Box flexDirection="column" gap={1}>
        {keysLine}
        {names}
        {crew.map(a => <Box key={`agent-row:${a.id}`} flexDirection="column">{row(a)}</Box>)}
      </Box>
    )
  })
}
