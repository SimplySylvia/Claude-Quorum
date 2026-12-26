// Claude's tool calls in the conversation: a run of Quorum's own bookkeeping as one line, and a card for a call one of
// Quorum's guards refused. Only the drawing changes: Claude reads the same results, and ctrl+o shows every call.

import { heldBack, runLine } from '../model/calls'
import type { CallRun } from '../model/calls'
import { mask } from '../model/mask'
import { redraw } from '../act/redraw'
import type { On } from '../state/constants'
import { callRuns } from '../state/memory'

const shield = (color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26"><rect width="26" height="26" rx="8" fill="${color}" fill-opacity="0.18"/>` +
  `<path d="M13 6.5l5 1.9v4.1c0 3.3-2.1 5.6-5 7-2.9-1.4-5-3.7-5-7V8.4z" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"/></svg>`
const SHIELD_SVG = shield('#e0a030')
const SECRET_SVG = shield('#d9534f')

export function registerToolRows(on: On) {
  // A bookkeeping call's row: the first of its run draws the run's line, which a press opens, and the others draw
  // nothing until then. A call this process didn't see, or that failed or was cut short, stays the engine's.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const { tool_use_id: id, isExpanded, isErrored, isInterrupted } = e.props
    const run = callRuns.of(id)
    if (!run || isExpanded === true || isErrored || isInterrupted) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    if (run.ids[0] !== id) return run.isOpen ? next(e) : <Box />
    const row = run.isOpen ? await next(e) : null
    return (
      <Box flexDirection="column">
        <Button key={`quorum-calls:${id}`} plain label={`${run.isOpen ? 'Hide' : 'Show'} Quorum's own calls`} onPress={() => toggle(run, () => redraw($))}>
          <Text dimColor>{`${run.isOpen ? '⌄' : '›'} ${runLine(run.deed, run.ids.length)}`}</Text>
        </Button>
        {row}
      </Box>
    )
  }).catch(($, e, next) => next(e))

  // The result under a row: nothing for a folded bookkeeping call, and the card for a call a guard held back.
  on('ui.render', { component: 'ToolResult' }, async ($, e, next) => {
    if (e.props.isExpanded === true) return next(e)
    const els = $.ui.resolve(e)
    const { Box, Text } = els
    const run = callRuns.of(e.props.tool_use_id)
    if (run && !e.props.isErrored) return run.isOpen ? next(e) : <Box />
    const held = e.props.isErrored ? heldBack(e.props.output) : null
    if (held === null) return next(e)
    const Svg = 'Svg' in els ? els.Svg : null
    return (
      <Box flexDirection="row" gap={1} borderStyle="round" borderColor={held.isSecret ? 'error' : 'subtle'} paddingX={1}>
        {Svg ? <Box flexShrink={0}><Svg source={held.isSecret ? SECRET_SVG : SHIELD_SVG} alt="held back" width={26} height={26} /></Box> : <Text color={held.isSecret ? 'error' : 'warning'}>◆</Text>}
        <Box flexDirection="column" flexShrink={1}>
          <Text bold>{mask(held.title)}</Text>
          <Text dimColor>{held.sub}</Text>
          {held.path ? <Text><Text mono>{mask(held.path)}</Text>{` ${held.why}`}</Text> : null}
        </Box>
      </Box>
    )
  }).catch(($, e, next) => next(e))

  // A group the engine folded into one count line, when every call in it is Quorum's and in one run: that run's line, or
  // nothing when an earlier row draws it. A press unfolds the group into its rows.
  on('ui.render', { component: 'ToolGroup' }, async ($, e, next) => {
    const { calls, isExpanded, isCallsOnly } = e.props
    const first = calls[0]?.tool_use_id
    const run = first === undefined ? undefined : callRuns.of(first)
    if (!run || isExpanded || isCallsOnly !== true) return next(e)
    if (!calls.every(c => c.tool_use_id !== undefined && run.ids.includes(c.tool_use_id))) return next(e)
    if (run.isOpen) return next({ ...e, props: { ...e.props, isExpanded: true } })
    const { Box, Button, Text } = $.ui.resolve(e)
    if (run.ids[0] !== first) return <Box />
    return (
      <Button key={`quorum-calls:${first}`} plain label="Show Quorum's own calls" onPress={() => toggle(run, () => redraw($))}>
        <Text dimColor>{`› ${runLine(run.deed, run.ids.length)}`}</Text>
      </Button>
    )
  }).catch(($, e, next) => next(e))
}

function toggle(run: CallRun, draw: () => void) {
  run.isOpen = !run.isOpen
  draw()
}
