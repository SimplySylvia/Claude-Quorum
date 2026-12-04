// The Plan pane's model, re-exported from plan-md.js under its old names, so the pane and plan.html count with one
// model, and fileHref, the Plan tab's file:// link to plan.html.

import { slashes } from './plan-md.js'

export { coverageOf, criteriaCounts, criteriaRows, fileMark, historyRows, planHeader, plannedFiles, planStepFindings as stepFindings, planViewOf, riskRows, stepList, waveRows } from './plan-md.js'

// An absolute path as a file:// URL: backslashes read as `/`, a `/` put before a leading drive letter, then
// percent-encoded with encodeURI, and `#` and `?`, which encodeURI keeps, escaped too, so neither ends the path.
export function fileHref(path: string): string {
  const p = slashes(path).replace(/^(?=[A-Za-z]:)/, '/')
  return `file://${encodeURI(p).replace(/#/g, '%23').replace(/\?/g, '%3F')}`
}
