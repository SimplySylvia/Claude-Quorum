// Asking the engine to draw everything again.

import type { EngineInterface } from 'claude-code'

// Redraw for a change of `runTurn`, which no atom holds. Never throws.
export function redraw($: EngineInterface) {
  try {
    $.ui.invalidate('ui.render')
  } catch {
    // The dashboard only watches: the next redraw shows it.
  }
}
