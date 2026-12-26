// Quorum's dashboard: a band above the prompt, and five tabs that open and close as one set, in the order Quorum,
// Plan, Review, Agents, Files (Plan once the task has a plan, Review from its first review round). The Quorum tab shows what the current stage is
// doing (each reviewer of the round, the blind test's reports), how the task's checks stand, its stages, review
// rounds and running agents, and standalone reviews (/quorum:review): the one running now, and the ones before it;
// the Map card of the map a task was started from, and, in a /quorum:map session, the map itself. During a
// /quorum:run the band and the pane show the
// run: its next stop, that it waits on the person, or that it stopped; and the run's stops are announced (a
// notification, or a toast when it can't be sent). It reads .tasks/, and runs three commands in the
// background: `gh` for the task's PR, the plugin's `bin/quorum-map tasks` for the map's task states, which asks
// git, or GitHub through `gh` when a task records a PR, whether a task merged, and, only on a press of a changed file
// in the terminal Files tab, one at a time, `git diff` for that file in the task's code tree. The skills and bin/
// scripts stay the source of truth.
// Beside it, the Plan pane shows the plan of a task that has one: opened at the plan question and from the Plan
// card's button, closed once the plan is done with. The dashboard's one write is the Plan pane's: on a note's submit,
// while the task is PLANNING, it writes .tasks/<slug>/plan-notes.md and nothing else. The Files pane draws the task on
// show's file tree, from the same render as the Quorum pane, and the Agents pane each recorded Quorum agent's calls. The Review pane says
// what is proven and what isn't, what was found, and what a first-time user met.
// Closing the Quorum tab closes the others; a tab the person closed by hand stays closed until /quorum-dashboard or
// the rail's Open Quorum reopens it.
// In the conversation, Quorum's own bookkeeping calls fold into one line, and a call one of its guards refused draws as
// a card that says what was held back. What Claude reads of either is unchanged.
// It also draws a stage's /clear offer as a card, in the band or as a placed row, whose buttons only fill the prompt,
// and a stopped run's stop card in the band, whose one button fills the prompt with what to do next.
//
// This file only adds the hooks. README.md beside it says what each folder holds.

import type { Register } from 'claude-code'
import { registerAgentsPane } from './draw/agents-pane'
import { registerApprovalFrame } from './draw/approval-frame'
import { registerBand } from './draw/band'
import { registerPlaced } from './draw/placed'
import { registerPlanPane } from './draw/plan-pane'
import { registerReviewPane } from './draw/review-pane'
import { registerTaskPanes } from './draw/task-panes'
import { registerToolRows } from './draw/tool-rows'
import { registerCommands } from './events/commands'
import { registerKeys } from './events/keys'
import { registerSession, registerSessionEnd } from './events/session'
import { registerTools } from './events/tools'
import { registerTurns } from './events/turns'
import { settingsOf } from './model/home'

export const register: Register = (on, options) => {
  const maxRounds = Number(options.max_rounds ?? 3) || 3
  // File type icons in the findings tree: only `nerd`, and only on the terminal (iconsOn).
  const fileIcons = options.file_icons

  // The hooks of one event run in the order they are added, so keep this order.
  registerSession(on, maxRounds)
  registerCommands(on, maxRounds)
  registerTools(on, maxRounds)
  registerTurns(on, maxRounds)
  registerPlaced(on)
  registerToolRows(on)
  registerKeys(on)
  registerSessionEnd(on)
  registerBand(on)
  registerApprovalFrame(on)
  registerPlanPane(on)
  registerReviewPane(on)
  registerAgentsPane(on)
  registerTaskPanes(on, maxRounds, fileIcons, settingsOf(options))
}
