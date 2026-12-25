// Names and switches that more than one folder of the dashboard uses.

import type { Register } from 'claude-code'

// This plugin's name, as `next.origin.plugin` gives it on the dashboard's own calls.
export const OWN = 'quorum'
// The /clear offer card's forms, from decision 06's probes. Each is true only where its probe passed.
// .tasks/clear-offer-card/research/probes.md, "Probe (a): prompt.fill in the Code tab": the app draws the card.
export const CLEAR_APP_CARD = true
// .tasks/clear-offer-card/research/probes.md, "Probe (b): keys over an empty terminal prompt": c and k fill it.
export const CLEAR_KEYS = true
// .tasks/clear-offer-card/research/probes.md, "Probe (c): Buttons in a placed row": a placed row, else the band.
export const CLEAR_PLACED_ROW = false

// What `register` is given to add a hook with.
export type On = Parameters<Register>[0]
