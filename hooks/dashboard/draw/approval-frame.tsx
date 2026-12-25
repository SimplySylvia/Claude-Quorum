// The lines above a question of Claude's: the plan's summary at its approval, and whose move it is.

import { fitFrame, FRAME_LABEL_WIDTH, frameRows } from '../model/plan-view'
import { liveRecord } from '../act/skill-record'
import { getPlanTab, getTask } from '../state/atoms'
import type { On } from '../state/constants'
import { memory } from '../state/memory'

// The plan skill's approval call: its `metadata.source` and its first question's header (skills/plan/steps.md).
export const APPROVAL_SOURCE = 'quorum-plan-approval'
const APPROVAL_HEADER = 'Approve plan'
// The approval frame's marks: a check file it unlocks, an open question, the notes. The mark carries the meaning.
const FRAME_MARK_COLOR: Record<string, string> = { '!': 'error', '?': 'warning', '✎': 'claude' }

export function registerApprovalFrame(on: On) {
  // The approval frame: above the plan skill's approval question (its source and its first question's header), while
  // the task on show is PLANNING with a plan of steps, a summary of that plan with the Plan tab's note count, cut to
  // the terminal's 12 rows (fitFrame); any other dialog draws as the engine draws it. The dialog is the engine's, so
  // the matcher names every plugin. It reads its atoms here, so a saved note draws it again. No toast or notice: the
  // band and announceWaiting already say the plan waits for approval.
  // Your move: while the skill record is live and a main-session question is open (runTurn.asking), a first line
  // `◆ your move · <ask>` says what the person answers, since the terminal draws no band beside a dialog. It is a Text
  // with no Button, so the dialog keeps its keys; the frame under it gives up one of its 12 rows.
  on('ui.render', { component: 'AskUserQuestion', plugin: '*' }, async ($, e, next) => {
    const first: unknown = e.props.questions[0]
    const header = typeof first === 'object' && first !== null ? (first as { header?: unknown }).header : undefined
    const isApproval = e.props.metadataSource === APPROVAL_SOURCE
    if (!isApproval && memory.runTurn.asking === 0) return next(e)
    const t = await getTask($)
    const ask = memory.runTurn.asking > 0 && (await liveRecord($))?.state === 'live'
      ? isApproval ? 'approve the plan' : t?.status === 'DRAFT-AWAITING-VISUAL-SIGNOFF' ? 'sign off the mockup' : 'answer below'
      : null
    const tab = isApproval && header === APPROVAL_HEADER ? await getPlanTab($) : null
    const v = tab?.view ?? null
    const rows = t && t.status === 'PLANNING' && t.steps.length > 0 && v && v.slug === t.slug && v.plan.steps.length > 0
      ? fitFrame(frameRows(v, { slug: t.slug, risk: t.risk, planRounds: t.planRounds }, tab?.notes ?? []), e.surface, ask ? 1 : 0)
      : null
    if (rows === null && ask === null) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const dialog = await next(e)
    return (
      <Box flexDirection="column">
        {ask ? <Text key="your-move" color="warning" bold>◆ your move · {ask}</Text> : null}
        {(rows ?? []).map((r, i) => (r.kind === 'title'
          ? <Text key={`frame:${i}`} bold>{r.text}</Text>
          : (
            <Text key={`frame:${i}`}>
              <Text color={FRAME_MARK_COLOR[r.mark]}>{r.mark || ' '}</Text>
              {' '}
              <Text dimColor>{r.label.padEnd(FRAME_LABEL_WIDTH)}</Text>
              {r.text}
            </Text>
          )))}
        {dialog}
      </Box>
    )
  }).catch(($, e, next) => next(e))
}
