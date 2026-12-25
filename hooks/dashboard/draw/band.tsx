// The band above the prompt.

import type { EngineInterface, RenderComponent, RenderInput } from 'claude-code'
import { nextOf } from '../model/badge'
import { mapPhase, mapStepper, mapWaits } from '../model/map'
import { fitRun, runForms, runView } from '../model/run'
import { dueTabs } from '../model/tabs'
import { GLYPH, liveReview, plural, problemsOf } from '../model/task'
import { awaitingOf, footprint } from '../model/tree'
import { bandKeysShown } from '../act/clear-offer'
import { fillPrompt } from '../act/prompt'
import { badgeNow } from '../act/skill-record'
import { pressDashboard, upOf } from '../act/tabs'
import { getAgents, getMap, getMapStates, getPr, getReviews, getRun, getTask } from '../state/atoms'
import type { On } from '../state/constants'
import { memory, offerKeys, offers } from '../state/memory'
import { bandCard, bandResume } from './cards'
import { checkProgress, nowWith, prOf, reviewerProgress, reviewProgress, reviewWith, runningRoles } from '../model/words'

// The band's row, as the AbovePrompt hook draws it: null where the hook leaves the band to the engine (no task, review
// or map to show, or a survey owns the band).
async function bandItems($: EngineInterface, e: RenderOf<'AbovePrompt'>) {
  const t = await getTask($)
  // A running reviewer that hasn't replied yet counts in its round (nowWith, reviewWith).
  const running = runningRoles(await getAgents($))
  const live = liveReview(await getReviews($))
  const r = live && reviewWith(live, running)
  const m = await getMap($)
  if ((!t && !r && !m?.isSession) || e.props.hasSurvey) return null
  const { Box, Button, Text } = $.ui.resolve(e)
  const columns = e.props.bodyColumns ?? 120
  // The Dashboard button's press (pressDashboard) works from the panes as this draw lists them.
  const panes = await $.ui.panes().catch(() => [])
  const pressOpen = () => pressDashboard($, dueTabs(t?.status ?? ''), upOf(panes), panes.map(p => p.id), t?.slug ?? '')
  // A map session: four items, so the band never crowds. The badge is amber while the map waits on the person; the
  // phase dots, then the current phase by name.
  if (m?.isSession) {
    const phases = mapStepper(m, await getMapStates($))
    const current = phases[mapPhase(m)]
    return (
      <Box flexDirection="row" gap={2}>
        <Text backgroundColor={mapWaits(m) ? 'warning' : 'claude'} color="inverseText" bold> MAP </Text>
        <Text dimColor>{m.slug}</Text>
        <Text>
          {phases.map((p, i) => <Text key={`phase-${i}`} color={p[0]?.color}>{p[0]?.text}</Text>)}
          <Text bold>{current?.[1]?.text ?? ''}</Text>
        </Text>
        <Button key="open" label="Dashboard" onPress={pressOpen} />
      </Box>
    )
  }
  // No task, only a review: its status, what it reviews, and how far it got.
  if (!t && r) {
    return (
      <Box flexDirection="row" gap={2}>
        <Text backgroundColor="claude" color="inverseText" bold> {r.status} </Text>
        {columns >= 90 ? <Text dimColor>{r.id} · {r.risk}</Text> : null}
        <Text bold>{reviewProgress(r)}</Text>
        <Button key="open" label="Dashboard" onPress={pressOpen} />
      </Box>
    )
  }
  if (!t) return null
  const known = prOf(t, await getPr($))
  // The badge's words, colour and Next from the status, the markers, the running agent and the skill record; the
  // raw status is the Task card's.
  const now = await badgeNow($, t, known)
  const { stages: rail, label: currentLabel } = now.rail
  const problems = problemsOf(t)
  const progress = [reviewerProgress(nowWith(t.now, running)), checkProgress(t.checks, t.proof !== null, t.isProofStale)].filter(Boolean).join(' · ')
  // The recorded change's file count, once the build has a base (the Task card's footprint line).
  const fp = t.files ? footprint(t.files, t.rounds, t.head, awaitingOf(t.codeView, t.rereview)) : null
  // Each item's text as drawn, '' for one not on show at this width.
  const badge = ` ${columns >= 110 ? now.badge.long : now.badge.short} `
  // While a command runs with no agent, the words of its last tool call in this turn, after the rail.
  const trail = now.record === 'live' && now.agentType === null ? now.tool : ''
  const id = columns >= 90 ? `${t.slug} · ${t.risk}` : ''
  const progressText = columns >= 110 ? progress : ''
  const filesText = columns >= 110 && fp ? plural(fp.files, 'file') : ''
  const problem = (columns >= 110 ? problems.join(' · ') : problems[0]) ?? ''
  // A review running beside the task, briefly: the pane has the rest.
  const reviewText = r && columns >= 110 ? `${r.id}: ${reviewProgress(r)}` : ''
  // During a run: its words in Next's place while it goes or waits, and `run stopped` beside a Next once it stopped.
  const marker = await getRun($)
  const view = marker ? runView(marker, t.status, t.risk, memory.runTurn, t.isFast, t.escalatedCause) : null
  const isStopped = view?.state === 'stopped'
  const words = view ? runForms(view, columns, problem !== '') : null
  // Next only at a ready, sign-off, halted or merged moment, with nothing running (nextOf): a stopped run's ready
  // stage continues it with `/quorum:run` and its `--until`, never `--yes`.
  const nextCmd = nextOf(now.badge, { view, until: marker?.until ?? '' }, e.props.isWorking || now.agentType !== null || now.record === 'live')
  const nextLabel = columns >= 110 ? `▶ ${nextCmd}` : '▶ Next'
  // Outside a run the row gives way as a stopped run's does: the problem is cut, then the slug goes, then the dots
  // with their label, then the extras.
  const fit = fitRun(columns, {
    badge,
    id,
    rail: `${rail.map(s => GLYPH[s.state][0]).join('')}${currentLabel ? ` ${currentLabel}` : ''}`,
    extras: [progressText, filesText, reviewText],
    problem,
    buttons: [...(nextCmd ? [nextLabel] : []), 'Dashboard'],
    trail,
  }, view ? words?.forms ?? [] : [], view ? isStopped : true)
  const hasExtras = fit.hasExtras
  const shownProblem = fit.problem

  return (
    <Box flexDirection="row" gap={2}>
      <Text backgroundColor={now.badge.color} color="inverseText" bold>{badge}</Text>
      {id && fit.hasId ? <Text dimColor>{id}</Text> : null}
      {fit.hasRail ? (
        <Text>
          {rail.map(s => {
            const [glyph, color] = GLYPH[s.state]
            return <Text key={s.name} color={color}>{glyph}</Text>
          })}
          {currentLabel ? <Text bold> {currentLabel}</Text> : null}
        </Text>
      ) : null}
      {fit.trail ? <Text dimColor wrap="truncate-end">{fit.trail}</Text> : null}
      {progressText && hasExtras ? <Text dimColor>{progressText}</Text> : null}
      {filesText && hasExtras ? <Text dimColor>{filesText}</Text> : null}
      {shownProblem ? <Text color="error">{shownProblem}</Text> : null}
      {reviewText && hasExtras ? <Text dimColor>{reviewText}</Text> : null}
      {fit.words && words ? <Box flexShrink={0}><Text color={words.color} bold={words.isBold} wrap="truncate-end">{fit.words}</Text></Box> : null}
      <Box flexDirection="row" gap={1}>
        {nextCmd ? <Button key="next" variant="primary" label={nextLabel} onPress={() => void fillPrompt($, nextCmd)} /> : null}
        <Button key="open" label="Dashboard" onPress={pressOpen} />
      </Box>
    </Box>
  )
}

export type RenderOf<C extends RenderComponent> = RenderInput<C>

export function registerBand(on: On) {
  // The band: one row, most important first. A status badge colored by whose move it is, the task, a dot per stage
  // and the current one by name, the round's progress, then Next (it fills the prompt) and Dashboard. During a
  // /quorum:run the run's words take Next's place; on a row that doesn't fit, the words step down a form, then the
  // slug and the stage dots give way for a form that fits whole, else for the shortest form cut at the end; when
  // not even that can be drawn the words go, and the problem and the progress give way in that order. For a stopped
  // run the problem gives way first, and `run stopped` and Next stay whole.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const row = await bandItems($, e)
    const card = bandCard($, e)
    // The keys show while the band draws the card's rows; a placed row's own hook sets them for that form.
    const shown = bandKeysShown(e.surface, memory.liveOffer !== null && offers.get(memory.liveOffer)?.isPlaced === true, card !== null, e.props.isCollapsed === true)
    if (shown !== null) offerKeys.keysShown = shown
    const resume = card ? null : bandResume($, e)
    if (!card && !resume) return row ?? next(e)
    const { Box } = $.ui.resolve(e)
    return <Box flexDirection="column">{row}{card ?? resume}</Box>
  }).catch(($, e, next) => next(e))
}
