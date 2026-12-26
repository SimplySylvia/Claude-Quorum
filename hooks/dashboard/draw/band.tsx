// The rail above the prompt: whose move it is, the stage, what is happening, six dots, one fact and one button.

import type { EngineInterface, RenderComponent, RenderInput } from 'claude-code'
import { isApproveWait, nextOf } from '../model/badge'
import { mapPhase, mapStepper, mapWaits } from '../model/map'
import { MARK } from '../model/marks'
import { fitRail, mapRail, reviewRail, taskRail } from '../model/rail'
import type { Rail, RailPress } from '../model/rail'
import { runView } from '../model/run'
import { dueTabs, QUORUM_PANE } from '../model/tabs'
import { liveReview, problemsOf } from '../model/task'
import { awaitingOf, footprint } from '../model/tree'
import { bandKeysShown } from '../act/clear-offer'
import { fillPrompt } from '../act/prompt'
import { badgeNow } from '../act/skill-record'
import { hidePanels, pressDashboard, pressPlan, upOf } from '../act/tabs'
import { getAgents, getMap, getMapStates, getPr, getReviews, getRun, getTask } from '../state/atoms'
import type { On } from '../state/constants'
import { memory, offerKeys, offers } from '../state/memory'
import { bandCard, bandReady, bandResume } from './cards'
import { nowWith, prOf, railProgress, reviewProgress, reviewWith, runningRoles } from '../model/words'

// The rail's row, as the AbovePrompt hook draws it: null where the hook leaves the row to the engine (no task, review
// or map to show, or a survey owns the band).
async function railRow($: EngineInterface, e: RenderOf<'AbovePrompt'>) {
  const t = await getTask($)
  // A running reviewer that hasn't replied yet counts in its round (nowWith, reviewWith).
  const running = runningRoles(await getAgents($))
  const live = liveReview(await getReviews($))
  const m = await getMap($)
  if ((!t && !live && !m?.isSession) || e.props.hasSurvey) return null
  // The button's press works from the panes as this draw lists them.
  const panes = await $.ui.panes().catch(() => [])
  const up = upOf(panes)
  const listed = panes.map(p => p.id)
  const slug = t?.slug ?? ''
  const press = (to: RailPress) => {
    if (to.kind === 'fill') void fillPrompt($, to.command)
    else if (to.kind === 'plan') void pressPlan($, slug, listed)
    else if (to.kind === 'hide') void hidePanels($)
    else void pressDashboard($, dueTabs(t?.status ?? '', t?.round ?? 0), listed, slug)
  }
  // A map session takes the rail from the task, and a task takes it from a review running beside it.
  if (m?.isSession) return drawRail($, e, mapRail(m.slug, mapWaits(m), mapStepper(m, await getMapStates($)), mapPhase(m), up.includes(QUORUM_PANE)), press)
  if (!t) {
    if (!live) return null
    const r = reviewWith(live, running)
    return drawRail($, e, reviewRail(r.id, r.risk, reviewProgress(r), up.includes(QUORUM_PANE)), press)
  }
  const known = prOf(t, await getPr($))
  const now = await badgeNow($, t, known)
  const marker = await getRun($)
  const view = marker ? runView(marker, t.status, t.risk, memory.runTurn, t.isFast, t.escalatedCause) : null
  const passed = t.checks.filter(c => c.result === 'PASS').length
  const rail = taskRail({
    badge: now.badge,
    stages: now.rail.stages,
    status: t.status,
    isPlanWaiting: isApproveWait(t.status, t.marks),
    isAsking: memory.runTurn.asking > 0,
    isOffer: memory.liveOffer !== null,
    isClearing: memory.filledOffer !== null,
    view,
    // Right after a clear the rail and the card under it offer the same command.
    command: memory.ready !== null ? memory.ready.command : nextOf(now.badge, { view, until: marker?.until ?? '' }, e.props.isWorking || now.agentType !== null || now.record === 'live'),
    isPanelUp: up.includes(QUORUM_PANE),
    problems: problemsOf(t),
    isProofStale: t.isProofStale,
    progress: railProgress(nowWith(t.now, running), running),
    checks: t.proof !== null && !t.isProofStale ? { passed, total: t.checks.length } : null,
    files: t.files ? footprint(t.files, t.rounds, t.head, awaitingOf(t.codeView, t.rereview))?.files ?? 0 : 0,
    steps: { total: t.marks.planSteps, built: t.marks.built.length },
    stop: { cause: t.escalatedCause, blocks: t.stopBlocks, timeouts: t.stopTimeouts },
    pr: known?.number ?? 0,
  })
  return drawRail($, e, rail, press)
}

// One row: the mark and the stage, what is happening in the mark's colour, the dots, the fact and the button. Every
// part's words say what its colour does, so nothing is told by colour alone.
function drawRail($: EngineInterface, e: RenderOf<'AbovePrompt'>, r: Rail, press: (to: RailPress) => void) {
  const { Box, Button, Text } = $.ui.resolve(e)
  const fit = fitRail(e.props.bodyColumns ?? 120, r)
  const { glyph, color } = MARK[r.mark]
  return (
    <Box key="rail" flexDirection="row" gap={2}>
      <Text wrap="truncate-end">
        <Text color={color}>{glyph}</Text>
        {r.stage ? <Text bold> {r.stage}</Text> : null}
        <Text color={color}> {fit.what}</Text>
      </Text>
      {fit.hasDots ? <Text>{r.dots.map((d, i) => <Text key={`dot-${i}`} color={d.color}>{d.text}</Text>)}</Text> : null}
      {fit.fact ? <Text {...(r.isProblem ? { color: 'error' } : { dimColor: true })}>{fit.fact}</Text> : null}
      <Button key={r.button.press.kind === 'fill' ? 'next' : 'open'} {...(r.button.press.kind === 'fill' ? { variant: 'primary' as const } : {})} label={fit.label} onPress={() => press(r.button.press)} />
    </Box>
  )
}

export function registerBand(on: On) {
  // The rail: one row, always in the same order (model/rail.ts), with a card under it when there is one to answer.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const row = await railRow($, e)
    const card = bandCard($, e)
    // The keys show while the band draws the card's rows; a placed row's own hook sets them for that form.
    const shown = bandKeysShown(e.surface, memory.liveOffer !== null && offers.get(memory.liveOffer)?.isPlaced === true, card !== null, e.props.isCollapsed === true)
    if (shown !== null) offerKeys.keysShown = shown
    const resume = card ? null : bandReady($, e) ?? bandResume($, e)
    if (!card && !resume) return row ?? next(e)
    const { Box } = $.ui.resolve(e)
    return <Box flexDirection="column">{row}{card ?? resume}</Box>
  }).catch(($, e, next) => next(e))
}

export type RenderOf<C extends RenderComponent> = RenderInput<C>
