// The "ready to continue" card, shown right after a clear and before the person types: what the cleared chat was on, where
// it is, and the command that goes on. libexec/pickup-card.sh says the same stage in the same words once the first
// message is sent. No `$` here, so tests can call it directly.

import type { Snapshot } from '../../../types'
import { ICONS } from './clear-offer'
import { stageWord } from './rail'

// `label`: the button's words when they aren't `Continue`. `also`: a second thing to do instead (model/next-card.ts).
export type Ready = { title: string; sub: string; command: string; label?: string; also?: { label: string; command: string; note: string } }

export const READY_TEXT = { idle: 'nothing is running yet', button: 'Continue' }
export const readyLabel = (command: string, words: string = READY_TEXT.button) => `${words}: puts ${command} in the prompt`

// What a stage reads from the task as the clear left it.
type Where = Pick<Snapshot, 'status' | 'risk' | 'isFast' | 'round' | 'rounds' | 'planSteps' | 'builtList'> & { steps: readonly { n: number }[] }

// Where a task is, as `Build, step 3` or `Review, round 2`; '' for one that is stopped or over. `isOffered`: a /clear
// offer ended the last turn, so the round that voted is over and the next one is named. A plan of 4 or more steps is
// built a step at a time (bin/quorum-plan), so only that one has a step to name.
export function whereWords(t: Where, isOffered: boolean): string {
  switch (t.status) {
    case 'SPECCING': case 'DRAFT-AWAITING-VISUAL-SIGNOFF': return 'Spec'
    case 'PLANNING': return 'Plan'
    case 'BUILDING': {
      const next = t.planSteps >= 4 && !t.isFast ? t.steps.find(s => !t.builtList.includes(s.n)) : undefined
      return next ? `Build, step ${next.n}` : 'Build'
    }
    case 'IN_REVIEW': {
      const isOver = isOffered && t.rounds.some(r => r.n === t.round && r.findings !== null)
      return `Review, round ${Math.max(1, t.round + (isOver ? 1 : 0))}`
    }
    case 'CONVERGED': case 'BLIND-TEST': return stageWord(t.risk === 'LOW' ? 'PR' : 'Blind test')
    case 'READY': case 'AWAITING-HUMAN': return stageWord('PR')
    default: return ''
  }
}

// The card for a task, or null when it is stopped or over, or has no command to go on with.
export function readyTask(slug: string, where: string, command: string | null): Ready | null {
  if (where === '' || command === null || !command.startsWith('/quorum:')) return null
  return { title: `${slug} is ready to continue`, sub: `${where} · ${READY_TEXT.idle}`, command }
}

// The card for a map session.
export const readyMap = (slug: string): Ready => ({ title: `The ${slug} map is ready to continue`, sub: 'Nothing is running yet', command: `/quorum:map ${slug}` })

// The app's badge: a spark in the tinted square the offer's badge uses.
const ACCENT = '#d97757'
export const READY_BADGE_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26"><rect width="26" height="26" rx="8" fill="${ACCENT}" fill-opacity="0.18"/>` +
  `<g transform="translate(5.5 5.5) scale(0.625)" fill="none" stroke="${ACCENT}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICONS.sparkle}</g></svg>`
