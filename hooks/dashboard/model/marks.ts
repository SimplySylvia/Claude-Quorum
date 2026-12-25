// The four marks that say whose move it is, each with its colour, and the words for a move that is the person's. The
// rail, the badge, the map's dots, the toasts and the notifications all take them from here. Imports nothing, so any
// file can use it.

export type Mark = 'working' | 'yours' | 'stopped' | 'done'

// Each mark's glyph and colour.
export const MARK = {
  working: { glyph: '●', color: 'claude' },
  yours: { glyph: '◆', color: 'warning' },
  stopped: { glyph: '✗', color: 'error' },
  done: { glyph: '✓', color: 'success' },
} as const satisfies Record<Mark, { glyph: string; color: string }>

// What the person is asked to do at each gate, for the badge and for the message that calls them back.
export const YOUR_MOVE = {
  plan: 'approve the plan',
  mockup: 'sign off the mockup',
} as const

// Whose move a task is at, from its status alone. PLANNING is Quorum's: only an open question makes it the person's.
export function markOf(status: string): Mark {
  if (status === 'MERGED') return 'done'
  if (status === 'HALTED' || status === 'ESCALATED') return 'stopped'
  return status === 'READY' || status === 'AWAITING-HUMAN' || status === 'DRAFT-AWAITING-VISUAL-SIGNOFF' ? 'yours' : 'working'
}
