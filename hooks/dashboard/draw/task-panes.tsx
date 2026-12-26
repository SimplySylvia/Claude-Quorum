// The Quorum pane and the Files pane. They share one render, so both draw the task's tree the same way.

import type {
  Blind, ChangedFile, Findings, FindingsView, MapTask, MapView, Now, QuorumAgent, Review, Reviewer, Section, ShowFilter,
  Snapshot,
} from '../../../types'
import { agentCounts, agentState, whereOf } from '../model/agents'
import { nextOf } from '../model/badge'
import { ALL_LINES, cutDiff, FIRST_LINES } from '../model/diff'
import {
  isClosed, isFrontier, isHandoffOf, mapPhase, mapStepper, mapWaits, mergedCount, nowTicket, readyTasks, statesOf,
  taskDots, taskRow, taskState, ticketOrder, ticketRow, ticketSummary, wrapWhole,
} from '../model/map'
import { folderBlocks, homeBlocks, homeTitle } from '../model/home'
import type { Settings } from '../model/home'
import { MARK, markOf } from '../model/marks'
import { stageWord } from '../model/rail'
import { BUTTON_FRAME, runCardRows, runView } from '../model/run'
import { AGENTS_PANE, FILES_PANE, PLAN_PANE, QUORUM_PANE as PANE, TAB_TITLE, tabKeysHint } from '../model/tabs'
import {
  ago, blindSummary, buildingStep, checkNote, checksRow, choiceLabel, currentStage, FAILING_NEXT, GLYPH, isFinished,
  isHookActive, isPrStage, isReportedPass, isReviewRunning, liveReview, modelMismatches, openByDefault, othersSummary,
  plural, requirementState, ROLE_LABEL, sessionsNote, spendOf, splitTicket, STAGES, stepProgress, stopHookNote,
  tokenCount, unmetNote, unmetNow, unmetWords, voterNext, whoseMove, withRunning,
} from '../model/task'
import { nextNeed, riskWord, stageBar, stageBlocks } from '../model/task-page'
import {
  awaitingOf, cellWidth, changeHeader, confidenceRow, cutEnd, footprint, glue, iconsOn, isBigTree, isEditShown,
  markWords, QUIET, SHOW_EMPTY, SHOW_FILTERS, showDefault, showLines, showOf, stepFindings, stepRows, treeHeader,
  treeRows, wrap,
} from '../model/tree'
import type { StepLine, TreeChange, TreeEdit, TreePart, TreeRow } from '../model/tree'
import { canDiff, closeDiff, diffStatus, diffView, pressDiff } from '../act/diffs'
import { EDIT_STATUSES, FLASH_MS } from '../act/edits'
import { fillPrompt } from '../act/prompt'
import { redraw } from '../act/redraw'
import { showPage } from '../act/pages'
import { badgeNow } from '../act/skill-record'
import { forgetClosed, openTabs, upOf } from '../act/tabs'
import {
  getAgents, getClock, getDiffOpen, getFilesRead, getFilesShow, getFilesView, getHome, getLastPrompt, getMap,
  getMapStates, getOtherTasks, getPanelPage, getPlanTab, getPr, getReviews, getRun, getSections, getSessionTasks,
  getTask, getTaskPage, updateFilesShow, updateSections,
} from '../state/atoms'
import type { On } from '../state/constants'
import { drawBlocks } from './blocks'
import { drawFilesPages } from './files-pages'
import { memory } from '../state/memory'
import {
  agentHeads, findingsText, nextFor, nowTitle, nowWith, prOf, prState, railFor, reviewerProgress, reviewWith, stageLabel,
  roundText, roundWords, runningRoles, seconds, stageDetails,
} from '../model/words'

// The Plan card's hint while the Plan tab is up: the engine adds the tab without showing it, so the person moves to it.
const PLAN_TAB_HINT = 'Plan tab open: Shift+Tab past ✕ and the tabs right of Plan, then Enter (or click it)'

const REQUIREMENT_GLYPH = { pass: ['✓', 'success'], fail: ['✗', 'error'], open: ['○', 'inactive'], none: ['–', 'inactive'] } as const

// A review round as whereOf names it from a report's path, but for its number.
const ROUND_AT = { plan: 'plan r', review: 'code r', standalone: 'run ', breakdown: 'tasks r' } as const

// From Review on, the plan's steps fold to one row.
const FOLDED_STEPS = [
  'IN_REVIEW', 'CONVERGED', 'BLIND-TEST', 'READY', 'AWAITING-HUMAN', 'MERGED', 'HALTED', 'ESCALATED',
]

export function registerTaskPanes(on: On, maxRounds: number, fileIcons: unknown, settings: Settings) {
  // The Quorum pane and the Files pane share one render, so the Files tab draws the task's tree exactly as the Quorum
  // tab drew it. `pane` 'files' draws only the task on show's tree (stageTree), never a map session's cards; the
  // 'quorum' pane draws the cards, with a line naming the Agents and Files tabs under the Now card.
  for (const [requestId, pane] of [[PANE, 'quorum'], [FILES_PANE, 'files']] as const) on('ui.render', { component: 'Pane', requestId }, async ($, e) => {
    const { Box, Button, Code, Link, Text } = $.ui.resolve(e)
    const t = await getTask($)
    const all = await getReviews($)
    const rv = liveReview(all)
    const past = all.filter(r => r !== rv)
    const crew = await getAgents($)
    // A running reviewer that hasn't replied yet is in its round's roster (nowWith, reviewWith).
    const running = runningRoles(crew)
    const folds = await getSections($)
    const stored = await getFilesShow($)
    const opened = await getDiffOpen($)
    const m = await getMap($)
    const ms = await getMapStates($)
    const tab = await getPlanTab($)
    // The panes the engine lists, for the Plan button's open and the summary lines' (openTabs), and the ones of them
    // that are up (upOf), for the summary lines; the Files pane has no such button.
    const panes = pane === 'quorum' ? await $.ui.panes().catch(() => []) : []
    const listed = panes.map(p => p.id)
    const up = upOf(panes)
    await getClock($) // redraw on each tick
    const clockNow = await $.clock.now()

    // A small filled label: the severity of a finding, or a check's result.
    const badge = (key: string, label: string, color: string) => (
      <Text key={key} backgroundColor={color} color="inverseText" bold> {label} </Text>
    )
    const copy = (key: string, text: string, label = 'copy') => (
      <Button key={key} plain dimColor label={label} onPress={press => void $.ui.copy({ text, surface: press.surface }).catch(() => undefined)} />
    )

    // The findings tree: its header and key, then a pressable row per folder, file, and finding, inside a card's
    // border and padding. A press folds or opens the row; an open finding adds the rest of its title, its
    // confidence, and a button that copies its `path:line`.
    const treeWidth = Math.max(24, (e.props.bodyColumns ?? 50) - 4)
    const partsOf = (key: string, parts: TreePart[]) => parts.map((p, i) => (
      <Text key={`${key}:${i}`} color={p.color} dimColor={p.dim} bold={p.bold} italic={p.italic}>{p.text}</Text>
    ))
    // With a recorded `change`, the tree holds its files too, and `header` (the Plan or Build one) replaces the
    // findings header. Past 15 files a line says the clean folders start folded (under `show all` only).
    // `selected`: the plan step whose files are highlighted, their folders held open. `edit`: the file being edited.
    // `show` (the Files pane only): the filter in force, what a filter Button's press does, and the list's base ('' for
    // none). With it, a filter line follows the key, the rows are the filter's, and a filter that keeps no row says so
    // in their place; and in the terminal a press on a changed file opens its diff under its findings (diffBlock).
    const findingsTree = (id: string, view: FindingsView | null, isHigh: boolean, width: number, change: TreeChange | null = null, header?: string, selected: number | null = null, edit: TreeEdit | null = null, show: { filter: ShowFilter; onShow: (f: ShowFilter) => void; base: string } | null = null) => {
      const head = treeHeader(view, width, change, edit)
      if (!head) return null
      const title = header ?? head.header
      const filter = show?.filter ?? 'all'
      const opts = { scope: id, width, icons: iconsOn(fileIcons, e.surface), isHigh, folds, change, selected, edit }
      const rows = treeRows(view, { ...opts, show: filter })
      const isEmpty = filter !== 'all' && rows.length === 0
      // A file's diff: in the Files pane on the terminal only. Elsewhere a file press folds or opens it, as any row's.
      const isDiffs = show !== null && e.surface === 'terminal'
      const base = show?.base ?? ''
      // A diff's key: the task and the list row's own path, which runJob finds the row by.
      const keyOf = (row: TreeRow & { file: ChangedFile }) => `${id}\t${row.file.path}`
      const isDiffRow = (row: TreeRow): row is TreeRow & { file: ChangedFile } => isDiffs && row.kind === 'file' && canDiff(row.file, base)
      // A file row that can show a diff says whether it's open, and once open, its status line.
      const labelOf = (row: TreeRow) => {
        if (!isDiffRow(row)) return row.label
        const k = keyOf(row)
        if (opened !== k) return `${row.label}, diff closed`
        const status = diffStatus(k, row.file)
        return `${row.label}, diff open${status ? `, ${status}` : ''}`
      }
      // Under a filter other than all every shown folder is held open, so a press on one changes nothing.
      const onRow = (row: TreeRow) => {
        if (filter !== 'all' && row.kind === 'folder') return
        if (isDiffRow(row)) void pressDiff($, keyOf(row), row.key, row.file).catch(() => undefined)
        else void updateSections($, all => ({ ...all, [row.key]: !row.isOpen }))
      }
      // The file row whose diff block goes after row `i`: the file itself, or its last finding row; none mid-findings.
      const ownerAt = (i: number) => {
        if (!isDiffs || rows[i + 1]?.kind === 'finding') return null
        let j = i
        while (j > 0 && rows[j]!.kind === 'finding') j--
        return rows[j]?.kind === 'file' ? rows[j]! : null
      }
      // Under a file's findings: `no diff yet` for an unfolded file that can't show a diff; for an open diff, its status
      // line, then its `Code` cut at hunk edges, with `Show all` or the too-long note. Each line is indented to the
      // findings' column and cut to the tree's width. Drawing a cached diff marks it the most recently shown.
      const diffBlock = (row: TreeRow) => {
        const pad = ' '.repeat(Math.min(row.indent, width))
        const line = (key: string, text: string, isDim: boolean) => (
          <Box key={key}><Text {...(isDim ? QUIET : {})}>{pad}{cutEnd(text, width - pad.length)}</Text></Box>
        )
        if (!isDiffRow(row)) return row.isOpen ? [line(`${row.key}:no-diff`, 'no diff yet', true)] : []
        const k = keyOf(row)
        if (opened !== k) return []
        const view = diffView(k, row.file)
        const status = diffStatus(k, row.file)
        const run = memory.diffRun
        const out = status ? [line(`${row.key}:diff-status`, status, view === 'press' || (view === 'code' && run.stale.has(k)))] : []
        const outcome = run.outcomes.get(k)
        const entry = view === 'code' && outcome?.kind === 'diff' ? run.cache.get(outcome.cacheKey) : undefined
        if (!entry || outcome?.kind !== 'diff') return out
        run.cache.delete(outcome.cacheKey)
        run.cache.set(outcome.cacheKey, entry)
        if (entry.diff.hunks.length === 0) return out
        const isFull = run.full.has(k)
        const cut = cutDiff(entry.diff.hunks, isFull ? ALL_LINES : FIRST_LINES)
        // Lines are the only cut: Show all follows any cut of the first view, and the 400-line view, when it still
        // cuts, gets the too-long note. Each line is already cut at LINE_MAX characters (cleanDiff).
        const all = isFull ? cut : cutDiff(entry.diff.hunks, ALL_LINES)
        const long = isFull && cut.isCut ? `diff too long: ${cut.shown} of ${cut.total} lines shown` : ''
        const showAll = () => {
          memory.diffRun.full.add(k)
          redraw($)
          void $.ui.focus({ requestId: FILES_PANE, key: row.key }).catch(() => undefined)
        }
        return [
          ...out,
          <Box key={`${row.key}:diff`} width={width}><Code source={cut.lines.join('\n')} format="diff" path={row.file.path} wrap="truncate-end" /></Box>,
          ...(!isFull && cut.isCut ? [
            <Box key={`${row.key}:show-all-line`} flexDirection="row">
              <Text>{' '.repeat(Math.min(row.indent, Math.max(0, width - 8)))}</Text>
              <Button key={`${row.key}:show-all`} plain hover={{ color: 'claude' }} label={`Show all, ${all.shown} lines of the diff`} onPress={showAll}>
                <Text>Show all</Text>
              </Button>
            </Box>,
          ] : []),
          ...(long ? [line(`${row.key}:diff-long`, long, true)] : []),
        ]
      }
      // Before filter `f` is set: the open diff of this tree closes, its row keeping its fold, when `f` hides its file.
      // The open diff is read at the press, not at the draw.
      const closeHidden = async (f: ShowFilter) => {
        const k = await getDiffOpen($)
        if (!k.startsWith(`${id}\t`)) return
        const path = k.slice(id.length + 1)
        if (treeRows(view, { ...opts, show: f }).some(r => r.kind === 'file' && r.file?.path === path)) return
        await closeDiff($, k)
      }
      // The current filter's result, for its Button's label: how many files it shows, or the empty line's words.
      const result = filter === 'all' || !isEmpty ? `${plural(rows.filter(r => r.kind === 'file').length, 'file')} shown` : SHOW_EMPTY[filter].replace(/^N/, 'n')
      const filterLine = show ? showLines(filter, width).map((items, i) => (
        <Box key={`${id}:show-${i}`} flexDirection="row">
          <Text {...QUIET}>{i === 0 ? 'show ' : '     '}</Text>
          {items.flatMap((item, j) => {
            const f = SHOW_FILTERS.find(x => x.filter === item.filter)
            const isCurrent = item.filter === filter
            const label = `show ${f?.word ?? item.filter}: ${f?.what ?? ''}${isCurrent ? `, current, ${result}` : ''}`
            return [
              ...(j > 0 ? [<Text key={`${id}:show-${i}-gap-${j}`}>  </Text>] : []),
              <Button key={`files-show:${item.filter}`} plain hotkey={item.hotkey} label={label} onPress={() => void closeHidden(item.filter).catch(() => undefined).then(() => show.onShow(item.filter))}>
                <Text {...(isCurrent ? {} : QUIET)}>{item.text}</Text>
              </Button>,
            ]
          })}
        </Box>
      )) : []
      return (
        <Box key={`${id}:tree`} flexDirection="column">
          {title ? <Box key={`${id}:tree-header`}><Text dimColor wrap="truncate-end">{title}</Text></Box> : null}
          {filter === 'all' && isBigTree(view, change) ? <Box key={`${id}:tree-big`}><Text dimColor wrap="truncate-end">clean folders folded (15+ files)</Text></Box> : null}
          {head.key.map((parts, i) => (
            <Box key={`${id}:tree-key-${i}`}><Text wrap="truncate-end">{partsOf(`${id}:tree-key-${i}`, parts)}</Text></Box>
          ))}
          {filterLine}
          {isEmpty ? [
            ...wrapWhole(SHOW_EMPTY[filter], width, width).map((l, i) => <Box key={`${id}:show-empty-${i}`}><Text>{l}</Text></Box>),
            ...wrapWhole('press a to show all', width, width).map((l, i) => <Box key={`${id}:show-hint-${i}`}><Text {...QUIET}>{l}</Text></Box>),
          ] : null}
          {rows.flatMap((row, i) => {
            // A finding dropped on dispute is drawn dim throughout.
            const isDim = row.kind === 'finding' && row.parts.every(p => p.dim)
            const confidence = row.kind === 'finding' && row.isOpen ? confidenceRow(row, width) : []
            const owner = ownerAt(i)
            return [
              <Button key={row.key} plain hover={{ color: 'claude' }} label={labelOf(row)} onPress={() => onRow(row)}>
                <Text wrap="truncate-end" dimColor={isDim}>{partsOf(row.key, row.parts)}</Text>
              </Button>,
              ...(row.kind === 'finding' && row.isOpen ? row.more.map((text, i) => (
                <Box key={`${row.key}:more-${i}`}><Text wrap="truncate-end" dimColor={isDim}>{text}</Text></Box>
              )) : []),
              confidence.length > 0 ? (
                <Box key={`${row.key}:detail`} flexDirection="row">
                  {/* The copy button's text is the row's last part. */}
                  <Text dimColor>{(row.copy === null ? confidence : confidence.slice(0, -1)).map(p => p.text).join('')}</Text>
                  {row.copy === null ? null : copy(`${row.key}:copy`, row.copy, 'copy path')}
                </Box>
              ) : null,
              ...(owner ? diffBlock(owner) : []),
            ]
          })}
        </Box>
      )
    }

    // One line per reviewer or report: ● running, ✓ or ✗ done, ○ waiting. An agent's own row is agentLine's.
    const line = (key: string, state: 'running' | 'done' | 'waiting', label: string, detail: string, isBad = false) => (
      <Text key={key} wrap="truncate-end">
        <Text color={state === 'running' ? 'claude' : state === 'waiting' ? 'inactive' : isBad ? 'error' : 'success'}>
          {state === 'running' ? '●' : state === 'waiting' ? '○' : isBad ? '✗' : '✓'}{' '}
        </Text>
        <Text dimColor={state === 'waiting'}>{label.padEnd(22)}</Text>
        {detail ? <Text dimColor>{detail}</Text> : null}
      </Text>
    )
    // An agent's row by how it stands (agentState): its time while it runs or once it answered, else how it ended too.
    const agentLine = (key: string, a: QuorumAgent, label: string, detail: string) => {
      const { glyph, color, word } = agentState(a)
      return (
        <Text key={key} wrap="truncate-end">
          <Text color={color} dimColor={color === undefined}>{glyph} </Text>
          <Text>{label.padEnd(22)}</Text>
          <Text dimColor>{word === 'running' || word === 'done' ? detail : `${word} · ${detail}`}</Text>
        </Text>
      )
    }
    const runningAs = (role: string) => crew.findLast(a => a.role === role && a.endedAt === null)
    // Counts in the tree's marks, each coloured as the tree colours it: `✗1 n1 p1`, or `none` when all are zero.
    // `awaiting` of the IMPORTANT ones are awaiting re-review, drawn `↻` after the rest's `✗`.
    const marks = (f: Findings, none: string, awaiting = 0) => {
      const items = [
        f.important - awaiting > 0 ? <Text key="important" color="error" bold>✗{f.important - awaiting}</Text> : null,
        awaiting > 0 ? <Text key="awaiting" color="warning">↻{awaiting}</Text> : null,
        f.nit > 0 ? <Text key="nit" dimColor>n{f.nit}</Text> : null,
        f.preExisting > 0 ? <Text key="pre" dimColor>p{f.preExisting}</Text> : null,
      ].filter(item => item !== null)
      return items.length === 0 ? <Text dimColor>{none}</Text> : <Text>{items.flatMap((item, i) => (i > 0 ? [' ', item] : [item]))}</Text>
    }
    // A reply's glyph: ✓ only when clean, ✗ with an IMPORTANT finding, • for nits or pre-existing only. During a
    // round's fix, a reply whose IMPORTANT findings are now awaiting re-review (`awaiting`) reads `• ↻1 found ✗1`.
    const findingsLine = (key: string, label: string, f: Findings, awaiting = 0) => {
      const [glyph, color] = awaiting > 0 ? ['•', undefined] : f.important > 0 ? ['✗', 'error'] : f.nit + f.preExisting > 0 ? ['•', undefined] : ['✓', 'success']
      return (
        <Text key={key} wrap="truncate-end">
          <Text color={color} dimColor={color === undefined}>{glyph} </Text>
          <Text>{label.padEnd(22)}</Text>
          {awaiting > 0 ? <Text><Text color="warning">↻{awaiting}</Text><Text dimColor> found </Text></Text> : null}
          {marks(f, 'clean')}
        </Text>
      )
    }
    // A role with no reply yet: running, waiting, or, when its last agent of this round (`at`, as whereOf names it)
    // failed or was stopped, that.
    const pending = (role: string, label: string, at: string) => {
      const agent = runningAs(role)
      const last = crew.findLast(a => a.role === role)
      if (!agent && last && (last.end === 'failed' || last.end === 'stopped') && whereOf(last.reportPath) === at) return agentLine(role, last, label, seconds(last, clockNow))
      return agent ? line(role, 'running', label, `running ${seconds(agent, clockNow)}`) : line(role, 'waiting', label, 'waiting')
    }
    const reviewerLine = (r: Reviewer, at: string, awaiting = 0) => {
      const label = ROLE_LABEL[r.role] ?? r.role
      return r.findings ? findingsLine(r.role, label, r.findings, awaiting) : pending(r.role, label, at)
    }
    // The voter row, once the round's survivors.md exists: what it kept (after the nit cap), what the round's own
    // disputes.md dropped, and the pipeline's next step, so the verdict sits on this row. `awaiting` of the kept
    // IMPORTANT findings are awaiting re-review: `↻`, and a fix round reads `→ re-review`. `prefix` names the round
    // when the verdict is an earlier round's (`round 1: `).
    const voterLine = (kind: 'plan' | 'review' | 'standalone' | 'breakdown', survivors: Findings | null, round: number, of: number, status: string, dropped: number, awaiting = 0, prefix = '') => {
      const label = ROLE_LABEL.voter ?? 'voter'
      if (!survivors) return pending('voter', label, `${ROUND_AT[kind]}${round}`)
      const [glyph, color] = survivors.important > awaiting ? ['✗', 'error'] : awaiting > 0 ? ['↻', 'warning'] : ['✓', 'success']
      const next = voterNext(kind, survivors.important, round, of, status)
      return (
        <Text key="voter" wrap="truncate-end">
          <Text color={color}>{glyph} </Text>
          <Text>{label.padEnd(22)}</Text>
          <Text dimColor>{prefix}kept </Text>
          {marks(survivors, 'nothing', awaiting)}
          {dropped > 0 ? <Text dimColor> · {dropped} dropped on dispute</Text> : null}
          <Text dimColor> → {awaiting > 0 && next === 'fix round' ? 're-review' : next}</Text>
        </Text>
      )
    }
    // A report that only some runs write: shown once it exists or its agent runs.
    const reportLine = (role: string, important: number | null, detail: (k: number) => string) => {
      const agent = runningAs(role)
      if (important !== null) return line(role, 'done', ROLE_LABEL[role] ?? role, detail(important), important > 0)
      return agent ? line(role, 'running', ROLE_LABEL[role] ?? role, `running ${seconds(agent, clockNow)}`) : null
    }
    // A blind run's rows: the blind user, then the accessibility, security and triage reports. In the blind-test
    // stage a report not written yet shows while its agent runs. At the handoff nothing runs: the blind user and
    // triage rows always show, as `no report` when their file is missing, and the other two only when written.
    // `width`: the rows' columns. The triage's CAUSED-LOW note goes beside its detail when it fits after the line's
    // mark and padded label (24 columns), else on its own dim line under it, so the pane's width never cuts it away.
    const blindRows = (b: Blind, atHandoff: boolean, width: number) => {
      const blindLabel = ROLE_LABEL.blind ?? 'Blind user'
      const triageLabel = ROLE_LABEL.triage ?? 'triage'
      const running = atHandoff ? undefined : runningAs('blind')
      const report = (role: string, important: number | null, detail: (k: number) => string) => atHandoff
        ? important === null ? null : line(role, 'done', ROLE_LABEL[role] ?? role, detail(important), important > 0)
        : reportLine(role, important, detail)
      const caused = (k: number) => k ? `${plural(k, 'item')} caused by this change` : 'nothing caused by this change'
      const lowNote = b.low ? `${b.low} low, not blocking` : ''
      const isLowBeside = b.caused !== null && lowNote !== '' && cellWidth(`${caused(b.caused)} · ${lowNote}`) <= width - 24
      const triage = atHandoff && b.caused === null
        ? line('triage', 'waiting', triageLabel, 'no report')
        : report('triage', b.caused, k => caused(k) + (isLowBeside ? ` · ${lowNote}` : ''))
      return [
        b.result
          ? line('blind', 'done', blindLabel, `${b.result === 'REACHED' ? 'reached the goal' : 'did not reach the goal'} · ${plural(b.blockers, 'blocker')} · ${b.friction} friction`, b.result !== 'REACHED' || b.blockers > 0)
          : atHandoff
            ? line('blind', 'waiting', blindLabel, 'no report')
            : running
              ? line('blind', 'running', blindLabel, `running ${seconds(running, clockNow)}`)
              : line('blind', 'waiting', blindLabel, 'waiting'),
        report('a11y', b.a11y, k => k ? `${k} IMPORTANT` : 'clean'),
        report('security', b.security, k => k ? `${k} IMPORTANT` : 'clean'),
        triage,
        b.caused !== null && lowNote !== '' && !isLowBeside ? <Text key="triage-low" dimColor wrap="truncate-end">  {lowNote}</Text> : null,
      ]
    }

    // A section folds to one row; it opens by itself while it holds a problem, and a click overrides that. With no
    // task, only Reviews can show, and it opens by itself.
    // Spend opens while an agent ran on another model than the task chose.
    const mismatches = t ? modelMismatches(crew, t.reviewerModel, t.standardModel, t.helperModel) : []
    const defaults: Record<Section, boolean> = t ? { ...openByDefault(t), spend: mismatches.length > 0 }
      : { tasks: true, requirements: false, checks: false, rounds: false, reviews: true, spend: false }
    const scope = t?.slug ?? ''
    const isOpen = (id: Section) => folds[`${scope}:${id}`] ?? defaults[id]
    // `name`: the toggle's label, when its on-screen summary isn't in words or its note may be cut or moved under the
    // row; its state goes last. `layout`: the note as drawn, beside the summary or on its own line under the row; the
    // label keeps the whole `note`. The row is cut at the pane's edge, as the other folding rows are.
    const fold = (id: Section, label: string, summary: [string, string], note: string, body: () => unknown, name?: string, layout?: { beside: string; under: string }) => {
      const open = isOpen(id)
      const beside = layout ? layout.beside : note
      return (
        <Box key={`section-${id}`} flexDirection="column">
          <Button
            key={`toggle-${id}`}
            plain
            hover={{ color: 'claude' }}
            label={name === undefined ? undefined : `${name}${note ? `, ${note}` : ''}, ${open ? 'open' : 'folded'}`}
            onPress={() => void updateSections($, all => ({ ...all, [`${scope}:${id}`]: !open }))}
          >
            <Text wrap="truncate-end">
              <Text dimColor>{open ? '▾ ' : '▸ '}</Text>
              <Text bold>{label.padEnd(15)}</Text>
              <Text color={summary[1]}>{summary[0]}</Text>
              {beside ? <Text color={defaults[id] ? 'warning' : undefined} dimColor={!defaults[id]}>  {beside}</Text> : null}
            </Text>
          </Button>
          {layout?.under ? <Text key={`${id}-note`} color={defaults[id] ? 'warning' : undefined} dimColor={!defaults[id]} wrap="truncate-end">  {layout.under}</Text> : null}
          {open ? <Box flexDirection="column" marginLeft={2}>{body() as never}</Box> : null}
        </Box>
      )
    }

    // The reviews before the live one, newest first. A row opens to its range and what its latest run kept.
    // INTERRUPTED: quorum-reviews found it unfinished. Running, but not in this session: another session runs it, or
    // ran it and stopped, which only that session's next Quorum command can tell.
    const isElsewhere = (r: Review) => isReviewRunning(r.status) && !r.isOurs
    const reviewRow = (r: Review) => {
      const isRowOpen = folds[`review:${r.id}`] ?? false
      const [glyph, color, result]: [string, string, string] = r.status === 'INTERRUPTED' ? ['!', 'warning', 'interrupted']
        : isElsewhere(r) ? ['●', 'warning', 'running elsewhere or interrupted']
          : r.status !== 'REVIEWED' ? ['○', 'inactive', r.status || 'no status']
            : !r.survivors ? ['✓', 'subtle', 'no findings saved']
              : r.survivors.important > 0 ? ['✗', 'error', findingsText(r.survivors)] : ['✓', 'success', findingsText(r.survivors)]
      return (
        <Box key={`past-${r.id}`} flexDirection="column">
          <Button
            key={`past-toggle-${r.id}`}
            plain
            hover={{ color: 'claude' }}
            label={[r.id, r.status === 'REVIEWED' && r.survivors ? markWords(r.survivors) : result, r.risk || 'no tier', plural(r.run, 'run'), ago(clockNow, r.changedAt), isRowOpen ? 'open' : 'folded'].join(', ')}
            onPress={() => void updateSections($, all => ({ ...all, [`review:${r.id}`]: !isRowOpen }))}
          >
            <Text color={color}>{glyph} </Text>
            <Text>{r.id}  </Text>
            <Text color={color === 'warning' ? 'warning' : undefined} dimColor={color !== 'warning'}>{result}</Text>
            <Text dimColor> · {r.risk || 'no tier'} · {plural(r.run, 'run')} · {ago(clockNow, r.changedAt)}</Text>
          </Button>
          {isRowOpen ? (
            <Box flexDirection="column" marginLeft={2}>
              {r.range ? <Text dimColor wrap="truncate-end">{r.range}</Text> : null}
              {r.status === 'INTERRUPTED' ? <Text color="warning" wrap="truncate-end">Run {r.run} never finished; /quorum:review on the same target starts a new run</Text> : null}
              {isElsewhere(r) ? <Text color="warning" wrap="truncate-end">Another session runs it, or stopped mid-run; its next Quorum command marks it interrupted</Text> : null}
              {findingsTree(r.id, r.tree, r.risk === 'HIGH', treeWidth)}
            </Box>
          ) : null}
        </Box>
      )
    }
    // The repo's other unfinished tasks, one row each: its status in the color of whose move it is, and
    // whether it has a worktree of its own.
    const rest = await getOtherTasks($)
    const tasksFold = rest.length > 0 && fold('tasks', 'Other tasks',
      [othersSummary(rest), 'text'], '',
      () => rest.map(o => (
        <Text key={`other-${o.slug}`} wrap="truncate-end">
          <Text>{o.slug}</Text>
          <Text color={whoseMove(o.status)}>  {o.status}</Text>
          <Text dimColor> · {[o.risk, o.worktree ? 'own worktree' : '', ago(clockNow, o.changedAt)].filter(Boolean).join(' · ')}</Text>
        </Text>
      )))

    const stalled = past.filter(r => r.status === 'INTERRUPTED' || isElsewhere(r)).length
    const reviewsFold = past.length > 0 && fold('reviews', 'Reviews',
      [`${plural(past.length, 'review')} · newest ${ago(clockNow, past[0]?.changedAt ?? clockNow)}`, 'text'],
      stalled ? `${stalled} unfinished` : '',
      () => past.map(reviewRow))

    // A standalone review still running, as a card of its own: its reviewers, then the voter and what it kept, then
    // (FIXING) the builder. Beside a task it goes under the Now card, so it never hides the task.
    const reviewCard = rv && (() => {
      const builder = crew.findLast(a => a.role === 'builder')
      const important = rv.survivors?.important ?? 0
      const roster = reviewWith(rv, running).reviewers
      return (
        <Box key="review" borderStyle="round" borderColor="claude" flexDirection="column" paddingX={1}>
          <Text wrap="truncate-end">
            <Text bold>Review · </Text>
            <Text bold color="claude">{rv.id}</Text>
          </Text>
          <Text dimColor wrap="truncate-end">
            {[rv.status, rv.risk, rv.range, rv.run > 0 ? `run ${rv.run}` : ''].filter(Boolean).join(' · ')}
          </Text>
          {rv.run === 0 ? <Text dimColor>Picking the reviewers</Text> : (
            <Box flexDirection="column">
              <Text dimColor>reviewers {roster.filter(r => r.findings !== null).length}/{roster.length} replied</Text>
              {roster.map(r => reviewerLine(r, `run ${rv.run}`))}
              {voterLine('standalone', rv.survivors, rv.run, 0, rv.status, 0)}
              {rv.status === 'FIXING'
                ? builder ? agentLine('builder', builder, 'Builder', `fixes ✗${important} · ${seconds(builder, clockNow)}`)
                  : line('builder', 'waiting', 'Builder', `fixes ✗${important}`)
                : null}
              {findingsTree(rv.id, rv.tree, rv.risk === 'HIGH', treeWidth)}
            </Box>
          )}
        </Box>
      )
    })()

    // The row the finished tickets or merged tasks fold under above the prompt: `▸ ✓ N finished tickets`, labelled with
    // what it holds, folded by default.
    const finishedRow = (key: string, text: string, ns: string[], isRowOpen: boolean) => (
      <Button key={key} plain hover={{ color: 'claude' }} label={[text, ...ns, isRowOpen ? 'open' : 'folded'].join(', ')} onPress={() => void updateSections($, f => ({ ...f, [key]: !isRowOpen }))}>
        <Text wrap="truncate-end">
          <Text dimColor>{isRowOpen ? '▾ ' : '▸ '}</Text>
          <Text color="success">✓</Text>
          <Text>{` ${text}`}</Text>
        </Text>
      </Button>
    )

    // A map's task list, kept open or folded under `<scope>:maptasks`: `▸ Tasks  M of N merged`, then the key line and
    // a row per tasks.md task with its second line. A row opens to its read-only file tree when its change is recorded
    // and it merged or finished, and it isn't the task on show outside a map session (whose tree the Files tab holds). With `foldMerged` (above the prompt in a map session),
    // the merged tasks fold under one `<scope>:merged` row after the key line, `▸ ✓ N merged tasks`. In a map session
    // (`mp.isSession`) no row gets the agent `●`, since the running agents are the map's and the agents atom records
    // no task.
    const mapTasks = (scope: string, mp: MapView, defaultOpen: boolean, foldMerged: boolean) => {
      const all = mp.tasks ?? []
      const key = `${scope}:maptasks`
      const merged = mergedCount(mp, ms)
      const isListOpen = folds[key] ?? defaultOpen
      const isRunning = crew.some(a => a.endedAt === null)
      const keyLines = wrap(`key: the dots are Spec, Plan, Build, Review, Blind test, PR ${glue('· – skipped')}`, treeWidth, treeWidth - 5)
      const isMergedTask = (task: MapTask) => statesOf(mp, ms)?.[String(task.n)] === 'merged'
      const mergedKey = `${scope}:merged`
      const mergedTasks = foldMerged ? all.filter(isMergedTask) : []
      const isMergedOpen = folds[mergedKey] ?? false
      const rows = all.flatMap(task => {
        const run = mp.runs.find(r => r.n === task.n) ?? null
        const isShown = run !== null && run.slug === t?.slug
        const state = taskState(task, mp, ms, !mp.isSession && isShown && isRunning)
        const isMerged = isMergedTask(task)
        if (isMerged && mergedTasks.length > 0 && !isMergedOpen) return []
        const rowKey = `${scope}:maptask:${task.n}`
        const isOpenable = (!isShown || mp.isSession) && run !== null && run.files !== null && (isMerged || isFinished(run.status))
        const isRowOpen = isOpenable && (folds[rowKey] ?? false)
        // Only the task on show knows its agent and its final proof at HEAD.
        const live = { isAgentRunning: !mp.isSession && isShown && isRunning, isFinalFailing: isShown && t !== null ? t.marks.isFinalFailing : false }
        const row = taskRow(task, run, state, taskDots(run, task.tier, isMerged, live), isShown, isOpenable, isRowOpen, treeWidth)
        const text = <Text wrap="truncate-end">{partsOf(rowKey, row.parts)}</Text>
        return [
          isOpenable
            ? <Button key={rowKey} plain hover={{ color: 'claude' }} label={row.label} onPress={() => void updateSections($, f => ({ ...f, [rowKey]: !isRowOpen }))}>{text}</Button>
            : <Box key={rowKey}>{text}</Box>,
          row.sub ? <Box key={`${rowKey}:sub`}><Text dimColor wrap="truncate-end">{row.sub}</Text></Box> : null,
          isRowOpen && run?.files ? (
            <Box key={`${rowKey}:tree`} flexDirection="column" marginLeft={2}>
              {findingsTree(run.slug, run.codeView, run.risk === 'HIGH', treeWidth - 2, { files: run.files.files, hasPlan: run.hasPlan, built: [], allBuilt: true, rereview: run.rereview })}
            </Box>
          ) : null,
        ]
      })
      return (
        <Box key={`${key}-list`} flexDirection="column">
          <Button
            key={key}
            plain
            hover={{ color: 'claude' }}
            label={`Tasks, ${merged} of ${all.length} merged, ${isListOpen ? 'open' : 'folded'}`}
            onPress={() => void updateSections($, f => ({ ...f, [key]: !isListOpen }))}
          >
            <Text wrap="truncate-end">
              <Text dimColor>{isListOpen ? '▾ ' : '▸ '}</Text>
              <Text bold>Tasks</Text>
              <Text>  </Text>
              <Text color={all.length > 0 && merged === all.length ? 'success' : undefined}>{String(merged)}</Text>
              <Text>{` of ${all.length} merged`}</Text>
            </Text>
          </Button>
          {isListOpen ? [
            ...keyLines.map((l, i) => (
              <Box key={i === 0 ? `${key}-key` : `${key}-key-${i}`}><Text dimColor>{i === 0 ? l : `     ${l}`}</Text></Box>
            )),
            mergedTasks.length > 0 ? finishedRow(mergedKey, plural(mergedTasks.length, 'merged task'), mergedTasks.map(x => String(x.n)), isMergedOpen) : null,
            ...rows,
          ] : null}
        </Box>
      )
    }

    // The Map card's head, in a map's task and in a map session: the title row, `Map · <title>` cut by cells before the
    // slug, then the phase stepper, wrapping between phases.
    const mapHead = (mp: MapView) => [
      <Box key="map-card:title" flexDirection="row" justifyContent="space-between" gap={1}>
        <Box flexShrink={1}>
          <Text wrap="truncate-end">
            <Text dimColor>Map · </Text>
            <Text bold>{cutEnd(mp.title, treeWidth - cellWidth('Map · ') - cellWidth(mp.slug) - 1)}</Text>
          </Text>
        </Box>
        <Text dimColor>{mp.slug}</Text>
      </Box>,
      <Box key="map-card:stepper" flexDirection="row" flexWrap="wrap">
        {mapStepper(mp, ms).map((parts, i) => (
          <Box key={`map-card:phase-${i}`}><Text>{i > 0 ? ' ' : ''}{partsOf(`map-card:phase-${i}`, parts)}</Text></Box>
        ))}
      </Box>,
    ]

    // The footprint of a task's recorded change (null before the build has a base), with the IMPORTANT findings
    // awaiting re-review read as the tree reads them.
    const footprintOf = (task: Snapshot) => (task.files ? footprint(task.files, task.rounds, task.head, awaitingOf(task.codeView, task.rereview)) : null)
    // Under the Now card, a line per tab that took a part of it: `Agents tab` with how many recorded agents run and
    // how many are done, and, with a task on show, `Files tab` with its change's files and open IMPORTANT findings.
    // The tab names are drawn bold. A tab that isn't up (upOf: a listed pane held undrawn has no tab) starts its
    // summary with `closed, press to reopen`, and its name is a plain button that opens it with focus (openTabs, before
    // any await) and forgets its hand close, as the rail's Open Quorum does, so the way back is in the pane. A tab that
    // is up gets no button: the engine refuses the focus of an open pressed in a pane, so a press could not show it.
    // Each summary is cut by cells to the pane's body. Under them, the keys line (tabKeysHint): the Quorum tab draws it
    // there, or under its empty card with no task, and the Files tab draws it first.
    const bodyWidth = e.props.bodyColumns ?? 50
    const keysLine = <Box key="tab-keys" flexDirection="column">{wrapWhole(tabKeysHint(pane === 'files' ? FILES_PANE : PANE), bodyWidth, bodyWidth).map((l, i) => <Box key={`tab-keys-${i}`}><Text dimColor>{l}</Text></Box>)}</Box>
    const openTab = (id: string) => {
      const opening = openTabs($, [id], t?.slug ?? '', true, listed)
      void opening.then(() => forgetClosed($, [id], true))
    }
    const summaryLine = (key: string, id: string, text: string) => {
      const tab = `${TAB_TITLE[id] ?? id} tab`
      const isClosed = !up.includes(id)
      const summary = isClosed ? `closed, press to reopen · ${text}` : text
      return (
        <Box key={key} flexDirection="row">
          {isClosed ? (
            <Button key={`open-${id}`} plain hover={{ color: 'claude' }} label={`${tab}, closed, press to reopen`} onPress={() => openTab(id)}>
              <Text bold>{tab}</Text>
            </Button>
          ) : <Text bold>{tab}</Text>}
          <Text>  </Text>
          <Text>{cutEnd(summary, bodyWidth - cellWidth(tab) - 2)}</Text>
        </Box>
      )
    }
    const summaryLines = (task: Snapshot | null) => {
      const fp = task ? footprintOf(task) : null
      const changed = !fp || fp.files === 0 ? 'no file has changed yet'
        : fp.important === null ? `${plural(fp.files, 'file')} · not reviewed yet`
          : `${plural(fp.files, 'file')} · ${fp.important} important open${fp.awaiting > 0 ? ` · ${fp.awaiting} awaiting re-review` : ''}`
      return (
        <Box key="summary" flexDirection="column">
          {summaryLine('summary:agents', AGENTS_PANE, crew.length === 0 ? 'none has run yet' : agentCounts(crew))}
          {task ? summaryLine('summary:files', FILES_PANE, changed) : null}
          {keysLine}
        </Box>
      )
    }

    // A map session takes the pane, even with a task on show: the Map card (with the Destination and the tickets'
    // summary, no task line), the map's Now card, Tickets, Tasks (once tasks.md exists), Decisions, then a running
    // review, past reviews and the other tasks (the task on show first). Above the prompt the Now card comes first,
    // and the finished tickets and merged tasks fold to one row each, so the open work stays in view.
    // The Files pane never draws the map's cards: with no task on show it says so here, and with one it draws the
    // task's tree below, in a map session or not.
    if (pane === 'files' && !t) {
      return (
        <Box flexDirection="column" gap={1}>
          {keysLine}
          <Box flexDirection="column">
            {wrapWhole('No task is open, so there are no files to show.', treeWidth, treeWidth).map((l, i) => <Text key={`files-empty-${i}`}>{l}</Text>)}
          </Box>
        </Box>
      )
    }
    if (pane === 'quorum' && m?.isSession) {
      const scopeOf = `map-${m.slug}`
      const isInline = e.props.placement === 'inline'
      const phase = mapPhase(m)
      const nowColor = mapWaits(m) ? 'warning' : 'claude'
      const isRunning = crew.some(a => a.endedAt === null)
      // A line of the Now card's body: text, cut to the card (dim unless `isPlain`), or a drawn row.
      type NowLine = { text: string; isPlain?: true } | { node: unknown }
      const nowCard = (): { title: string; body: NowLine[] } => {
        if (phase === 0) return { title: 'charting the map', body: [] }
        if (phase === 1) {
          const tk = nowTicket(m.tickets)
          if (!tk) return { title: 'between tickets', body: [{ text: `${m.tickets.filter(x => isFrontier(x, m.tickets)).length} ready` }] }
          const title = tk.type === 'grilling' ? `◆ waiting for you · answer ${glue(`ticket ${tk.n}`)}`
            : tk.type === 'prototype' ? `◆ waiting for you · pick a variant for ${glue(`ticket ${tk.n}`)}` : `${glue(`ticket ${tk.n}`)} · ${tk.type}`
          const heads = agentHeads(crew)
          const agentLines = crew.filter(a => a.endedAt === null).map(a => ({ node: line(a.id, 'running', heads.get(a.id) ?? a.role, `running ${seconds(a, clockNow)}`) }))
          return { title, body: [{ text: tk.title, isPlain: true as const }, { text: tk.question }, ...agentLines].filter(l => !('text' in l) || l.text !== '') }
        }
        const review = m.review
        if (phase === 2) {
          if (!review?.exists) return { title: 'hand off · writing the task breakdown', body: [] }
          return {
            title: 'hand off · reviewing the task breakdown',
            body: [...withRunning('breakdown', review.reviewers, running).map(r => ({ node: reviewerLine(r, `tasks r${review.round}`) })), { node: voterLine('breakdown', review.survivors, review.round, 0, '', 0) }],
          }
        }
        const ready = readyTasks(m, ms).map(x => ({ text: `ready: task ${x.n} ${x.request}` }))
        if (m.runs.length === 0) {
          const kept = review?.survivors ?? review?.voter.findings ?? null
          return { title: '◆ waiting for you · approve the task breakdown', body: [{ text: kept && kept.important > 0 ? `kept ✗${kept.important}` : 'clean' }, ...ready] }
        }
        // The first started task not merged, its word from its own state.md's status; else the last one, merged.
        const states = statesOf(m, ms)
        const started = [...m.runs].sort((a, b) => a.n - b.n)
        const live = started.find(r => states?.[String(r.n)] !== 'merged')
        const shownRun = live ?? started.at(-1)
        const shownTask = shownRun ? m.tasks?.find(x => x.n === shownRun.n) ?? { n: shownRun.n, request: '', tier: '', blockedBy: [] } : null
        const word = !shownRun || !shownTask ? ''
          : !live ? 'merged'
            : taskState(shownTask, m, { slug: m.slug, states: { ...(states ?? {}), [String(shownRun.n)]: shownRun.status }, triedAt: 0, ready: null, isHandoff: false }, false)?.word ?? ''
        return { title: [`task ${shownRun?.n ?? ''}`, word].filter(Boolean).join(' · '), body: ready }
      }
      const now = nowCard()

      const ticketsKey = `${scopeOf}:tickets`
      const isTicketsOpen = folds[ticketsKey] ?? true
      const summary = ticketSummary(m.tickets)
      // A ticket row opens to its detail line, hung at the `NN` column and wrapped whole: a resolved ticket's gist and
      // who decided, an out-of-scope ticket's reason, an open or claimed ticket's question.
      const finishedKey = `${scopeOf}:finished`
      const finished = isInline ? m.tickets.filter(isClosed).map(x => x.n) : []
      const isFinishedOpen = folds[finishedKey] ?? false
      const ticketRows = () => ticketOrder(m.tickets).flatMap(entry => {
        const tk = entry.ticket
        if (finished.length > 0 && !isFinishedOpen && isClosed(tk)) return []
        const key = `${scopeOf}:ticket:${tk.n}`
        const isRowOpen = folds[key] ?? isClosed(tk)
        const row = ticketRow(entry, m.tickets, isRunning, isRowOpen, treeWidth)
        // Who decided wraps whole, with its `·`, so no line ends on `decided by` or a bare `·`.
        const decider = `decided by ${tk.answeredBy === 'user' ? 'you' : 'the agent'}`
        const detail = tk.status === 'resolved' ? (tk.gist ? `${tk.gist} ${glue(`· ${decider}`)}` : glue(decider))
          : tk.status === 'out-of-scope' ? tk.gist : tk.question
        const indent = 4 + 2 * entry.depth
        return [
          <Button key={key} plain hover={{ color: 'claude' }} label={row.label} onPress={() => void updateSections($, f => ({ ...f, [key]: !isRowOpen }))}>
            <Text wrap="truncate-end">{partsOf(key, row.parts)}</Text>
          </Button>,
          ...(isRowOpen && detail ? wrapWhole(detail, treeWidth - indent, treeWidth - indent).map((l, i) => (
            <Box key={`${key}:more-${i}`} marginLeft={indent}><Text dimColor>{l}</Text></Box>
          )) : []),
        ]
      })
      const decisionsKey = `${scopeOf}:decisions`
      const isDecisionsOpen = folds[decisionsKey] ?? false
      const decided = m.decisions.length > 0 ? `${m.decisions.length} so far` : 'none yet'
      // `<title>: <gist> · you|agent`, the decider being the linked ticket's Answered by, wrapped whole and `· you` kept
      // together.
      const decisionRows = () => m.decisions.flatMap((dl, i) => {
        const tk = dl.ticket ? m.tickets.find(x => x.n === dl.ticket) : undefined
        const text = dl.ticket ? `${[dl.title, dl.gist].filter(Boolean).join(': ')}${tk ? ` ${glue(`· ${tk.answeredBy === 'user' ? 'you' : 'agent'}`)}` : ''}` : dl.text
        return wrapWhole(text, treeWidth - 2, treeWidth - 2).map((l, j) => (
          <Box key={`${scopeOf}:decision:${i}-${j}`} marginLeft={2}><Text dimColor>{l}</Text></Box>
        ))
      })
      // A section's row, as `fold` draws one: `▸`/`▾`, its name, and its summary, labelled in words.
      const sectionRow = (key: string, name: string, text: string, isRowOpen: boolean) => (
        <Button key={key} plain hover={{ color: 'claude' }} label={`${name}, ${text}, ${isRowOpen ? 'open' : 'folded'}`} onPress={() => void updateSections($, f => ({ ...f, [key]: !isRowOpen }))}>
          <Text wrap="truncate-end">
            <Text dimColor>{isRowOpen ? '▾ ' : '▸ '}</Text>
            <Text bold>{name}</Text>
            <Text>  </Text>
            <Text>{cutEnd(text, treeWidth - 4 - cellWidth(name))}</Text>
          </Text>
        </Button>
      )

      const mapCard = (
        <Box key="map-card" borderStyle="round" borderColor="subtle" flexDirection="column" paddingX={1}>
          {mapHead(m)}
          {m.destination ? <Box key="map-card:destination"><Text dimColor>{cutEnd(m.destination, treeWidth)}</Text></Box> : null}
          {m.tickets.length > 0 ? <Box key="map-card:summary"><Text dimColor>{cutEnd(summary, treeWidth)}</Text></Box> : null}
        </Box>
      )
      const nowBox = (
        <Box key="map-now" borderStyle="round" borderColor={nowColor} flexDirection="column" paddingX={1}>
          {wrapWhole(now.title, treeWidth - cellWidth('Now · '), treeWidth).map((l, i) => (
            <Box key={`map-now:title-${i}`}>
              <Text>{i === 0 ? <Text bold>Now · </Text> : null}<Text bold color={nowColor}>{l}</Text></Text>
            </Box>
          ))}
          {now.body.map((l, i) => (
            <Box key={`map-now:line-${i}`}>
              {'node' in l ? l.node as never : <Text dimColor={!l.isPlain}>{cutEnd(l.text, treeWidth)}</Text>}
            </Box>
          ))}
        </Box>
      )
      return (
        <Box flexDirection="column" gap={1}>
          {isInline ? [nowBox, summaryLines(t), mapCard] : [mapCard, nowBox, summaryLines(t)]}
          {m.tickets.length > 0 ? (
            <Box key={`${ticketsKey}-section`} flexDirection="column">
              {sectionRow(ticketsKey, 'Tickets', summary, isTicketsOpen)}
              {isTicketsOpen ? [
                finished.length > 0 ? finishedRow(finishedKey, plural(finished.length, 'finished ticket'), finished, isFinishedOpen) : null,
                ...ticketRows(),
              ] : null}
            </Box>
          ) : null}
          {m.tasks !== null ? mapTasks(scopeOf, m, true, isInline) : null}
          <Box key={`${decisionsKey}-section`} flexDirection="column">
            {sectionRow(decisionsKey, 'Decisions', decided, isDecisionsOpen)}
            {isDecisionsOpen ? decisionRows() : null}
          </Box>
          {reviewCard}
          {reviewsFold}
          {tasksFold}
        </Box>
      )
    }

    // The panel's other pages: what needs the person across the repo, and how the folder is set up. The home page is also
    // what shows with no task open.
    const page = await getPanelPage($)
    const home = await getHome($)
    const pageAt = { slug: t?.slug ?? '', listed }
    const link = (key: string, text: string, to: 'task' | 'home' | 'folder') => (
      <Box key={`${key}:row`}>
        <Button key={key} plain hover={{ color: 'claude' }} label={text.replace(/^‹ /, 'Back to ')} onPress={() => void showPage($, to)}><Text dimColor>{text}</Text></Button>
      </Box>
    )
    if (home && page === 'folder') {
      return (
        <Box flexDirection="column" gap={1}>
          {link('page-home', '‹ All tasks', 'home')}
          <Text bold>This folder</Text>
          {drawBlocks($, $.ui.resolve(e), 'folder', folderBlocks(home, settings), treeWidth, pageAt)}
        </Box>
      )
    }
    if (home && t && page === 'home') {
      return (
        <Box flexDirection="column" gap={1}>
          {link('page-task', `‹ ${cutEnd(t.spec?.title || t.slug, treeWidth - 2)}`, 'task')}
          <Text bold>{homeTitle(home)}</Text>
          {drawBlocks($, $.ui.resolve(e), 'home', homeBlocks(home, clockNow), treeWidth, pageAt)}
          {link('page-folder', 'This folder ›', 'folder')}
        </Box>
      )
    }

    if (!t) {
      // With no task of its own, the tasks other sessions are working on.
      const note = sessionsNote(await getSessionTasks($))
      const noteRows = note ? wrapWhole(note, treeWidth, treeWidth) : []
      return (
        <Box flexDirection="column" gap={1}>
          {reviewCard}
          {/* With this session's review on top, the review is what it is doing, so nothing says it does nothing. */}
          {reviewCard ? null : (
            <Box key="empty" flexDirection="column">
              <Text bold>{home ? homeTitle(home) : 'No task open'}</Text>
              {noteRows.map((l, i) => (
                <Box key={`empty:sessions-${i}`}><Text>{l}</Text></Box>
              ))}
            </Box>
          )}
          {home ? drawBlocks($, $.ui.resolve(e), 'home', homeBlocks(home, clockNow), treeWidth, pageAt) : null}
          {reviewsFold}
          {home ? link('page-folder', 'This folder ›', 'folder') : null}
          {keysLine}
        </Box>
      )
    }
    const known = prOf(t, await getPr($))
    const { stages: rail, label: railLabel, isFailing } = railFor(t, known, crew.some(a => a.endedAt === null))
    // The Files pane's show filter for a tree over `view`: the one pressed for this task in the rail's current stage,
    // else the stage's default. A press stores it and moves the focus to its Button. The Quorum pane draws none.
    const stageName = currentStage(rail)?.name ?? ''
    const showFor = (view: FindingsView | null) => (pane === 'files' ? {
      filter: showOf(stored, t.slug, stageName, showDefault(t.status, view)),
      base: t.files?.base ?? '',
      onShow: (filter: ShowFilter) => void updateFilesShow($, () => ({ slug: t.slug, stage: stageName, filter }))
        .then(() => $.ui.focus({ requestId: FILES_PANE, key: `files-show:${filter}` }))
        .catch(() => undefined),
    } : null)
    const n = nowWith(t.now, running)
    const spec = t.spec
    // The recorded change as the tree joins it: `rows` of it, against the plan's steps. Null without a list.
    const changeOf = (rows: ChangedFile[], rereview: string[]): TreeChange | null =>
      t.files ? { files: rows, hasPlan: t.planSteps > 0, ...stepProgress(t), rereview } : null
    // Plan, and a task halted at plan approval (which sits on Plan): the planned files. Build, Review, and HALTED after
    // the review loop or blind test: the whole change, with the Build header until a round votes.
    const planChange = changeOf((t.files?.files ?? []).filter(f => f.steps.length > 0), [])
    const codeChange = changeOf(t.files?.files ?? [], t.rereview)
    const buildHeader = codeChange ? changeHeader('build', codeChange, t.planSteps) : undefined
    // The steps fold, from Review on, kept open or folded per task like the Files row.
    const stepsKey = `${t.slug}:steps`
    const isStepsOpen = folds[stepsKey] ?? false
    // A step selection reaches the tree only while pressable step rows are drawn above it: in Plan (from round 1)
    // and Build, or with the steps fold open, over a files.tsv, for this task and a step its plan still has.
    const isStepsDrawn = !t.isFast && t.steps.length > 0 && (t.status === 'PLANNING' || t.status === 'BUILDING' || (FOLDED_STEPS.includes(t.status) && isStepsOpen))
    const isTreeUnder = n.kind !== 'spec' && !((n.kind === 'plan' || n.kind === 'review') && n.round === 0)
    const selectedStep = isStepsDrawn && isTreeUnder && t.files !== null && memory.selected?.slug === t.slug && t.steps.some(s => s.n === memory.selected?.n) ? memory.selected.n : null
    // A step is being built while a builder runs for the task, not for this session's standalone review (FIXING).
    const progress = stepProgress(t)
    const isBuilding = t.status === 'BUILDING' && crew.some(a => a.role === 'builder' && a.endedAt === null) && rv?.status !== 'FIXING'
    const beingBuilt = isBuilding ? buildingStep(t.steps, progress) : null
    // The file being edited, in Build and review, while it flashes and after; in Build not on a file whose steps
    // are all built and none being built (isEditShown).
    const shownEdit: TreeEdit | null = memory.edit && memory.edit.slug === t.slug && EDIT_STATUSES.includes(t.status) && codeChange && isEditShown(memory.edit.path, codeChange, t.status === 'BUILDING', beingBuilt)
      ? { path: memory.edit.path, isFlash: clockNow - memory.edit.at < FLASH_MS }
      : null
    const codeTree = (view: FindingsView | null) => findingsTree(t.slug, view, t.risk === 'HIGH', treeWidth, codeChange, view ? undefined : buildHeader, selectedStep, shownEdit, showFor(view))
    // The footprint: the change's files, lines, and latest verdict, once the build has a base. Each item is its own
    // Text after a ` · `, so a wrapped line breaks only between items.
    const fp = footprintOf(t)
    const fpItems = (key: string) => (fp?.parts ?? []).map((parts, i) => (
      <Text key={`${key}-${i}`}>{i > 0 ? <Text dimColor> · </Text> : null}{partsOf(`${key}-${i}`, parts)}</Text>
    ))
    // From Blind test on (HALTED aside), the tree folds to one Files row whose summary is the footprint; a press
    // opens the Review tree, and the choice is kept like a section's.
    const filesKey = `${t.slug}:files`
    const isFilesOpen = folds[filesKey] ?? false
    const filesRow = fp && t.stage >= STAGES.indexOf('Blind test') && t.status !== 'HALTED' ? (
      <Box key={`${filesKey}-row`} flexDirection="column">
        <Button
          key={filesKey}
          plain
          hover={{ color: 'claude' }}
          label={`Files, ${fp.words.join(', ')}, ${isFilesOpen ? 'open' : 'folded'}`}
          onPress={() => void updateSections($, all => ({ ...all, [filesKey]: !isFilesOpen }))}
        >
          <Text wrap="truncate-end">
            <Text dimColor>{isFilesOpen ? '▾ ' : '▸ '}</Text>
            <Text bold>Files</Text>
            <Text>  </Text>
            {fpItems('files')}
          </Text>
        </Button>
        {isFilesOpen ? codeTree(t.codeView) : null}
      </Box>
    ) : null
    // At the PR handoff, the last blind run folds to one row whose summary leads with what made it not clean; it
    // opens by itself while not clean, to the rows the blind-test stage showed, and the choice is kept per task.
    const blindKey = `${t.slug}:blind`
    // When the whole text doesn't fit, the row shows it without the CAUSED-LOW count, and folded, the count goes on
    // its own dim line under the row; open, the triage line under it carries the count.
    const blindRow = (b: Blind) => {
      const summary = blindSummary(b)
      const isOpen = folds[blindKey] ?? !summary.isClean
      const room = treeWidth - 14
      const isLowCut = summary.text !== summary.head && cellWidth(summary.text) > room
      return (
        <Box key={`${blindKey}-row`} flexDirection="column">
          <Button
            key={blindKey}
            plain
            hover={{ color: 'claude' }}
            label={`Blind test, ${summary.words}, ${isOpen ? 'open' : 'folded'}`}
            onPress={() => void updateSections($, all => ({ ...all, [blindKey]: !isOpen }))}
          >
            <Text wrap="truncate-end">
              <Text dimColor>{isOpen ? '▾ ' : '▸ '}</Text>
              <Text bold>Blind test</Text>
              <Text>  </Text>
              <Text color={summary.isClean ? 'success' : 'warning'}>{cutEnd(isLowCut ? summary.head : summary.text, room)}</Text>
            </Text>
          </Button>
          {isLowCut && !isOpen ? <Text key={`${blindKey}-low`} dimColor wrap="truncate-end">  {b.low} low, not blocking</Text> : null}
          {isOpen ? <Box flexDirection="column" marginLeft={2}>{blindRows(b, true, treeWidth - 2)}</Box> : null}
        </Box>
      )
    }
    // The code review's voter row. While round N+1 reviews with no vote yet, and round N's fix awaits re-review,
    // it keeps round N's verdict, labelled with its round.
    const roundVoter = (n: Extract<Now, { kind: 'plan' | 'review' }>) => {
      const of = n.of || t.maxRounds
      const awaiting = n.kind === 'review' ? awaitingOf(n.tree, t.rereview) : 0
      if (n.tree && n.tree.round === n.round) return voterLine(n.kind, n.survivors, n.round, of, t.status, n.tree.dropped, awaiting)
      const last = n.tree && awaiting > 0 ? t.rounds.find(r => r.n === n.tree?.round)?.findings ?? null : null
      if (n.tree && last && !n.survivors) return voterLine(n.kind, last, n.tree.round, of, t.status, n.tree.dropped, awaiting, `round ${n.tree.round}: `)
      return voterLine(n.kind, n.survivors, n.round, of, t.status, 0)
    }
    // The plan's steps, in Plan and Build; in Plan a step carries the plan review's open findings on its lines.
    const stepLines = (): StepLine[] => t.steps.map(s => ({
      n: s.n,
      title: s.title,
      requirements: s.requirements,
      mark: t.status === 'PLANNING' ? '○' : progress.allBuilt || progress.built.includes(s.n) ? '✓' : s.n === beingBuilt ? '●' : '○',
      files: t.files ? t.files.files.filter(f => f.steps.includes(s.n)).length : null,
      findings: t.status === 'PLANNING' && n.kind === 'plan' ? stepFindings(n.tree, `.tasks/${t.slug}/plan.md`, s, []) : null,
      isSelected: s.n === selectedStep,
    }))
    // A press on a step selects it, or clears it when it is already selected or names no file. A selection opens
    // a folded Files row (`filesKey`), stored as the person's own choice, so the lit files show.
    const pressStep = (step: number, files: number | null, filesKey?: string) => {
      memory.selected = !files || step === selectedStep ? null : { slug: t.slug, n: step }
      if (memory.selected && filesKey && folds[filesKey] !== true) void updateSections($, all => ({ ...all, [filesKey]: true }))
      $.ui.invalidate('ui.render')
    }
    // `isPressable`: the Files tab draws a file tree for the rows, so each row is a Button and the hint says what a
    // press does; without one they are plain rows. From Review on, the list folds to one row.
    const stepsPart = (opts: { isPressable: boolean; filesKey?: string }) => {
      if (t.isFast || t.steps.length === 0) return null
      const isFolding = FOLDED_STEPS.includes(t.status)
      if (!isFolding && t.status !== 'PLANNING' && t.status !== 'BUILDING') return null
      // The hint names the tab the lit files are on, wrapped whole.
      const hint = opts.isPressable
        ? wrapWhole(selectedStep === null ? 'press a step to light its files in the Files tab' : `step ${selectedStep}'s files are lit in the Files tab`, treeWidth, treeWidth)
          .map((l, j) => <Box key={`${t.slug}:steps-hint-${j}`}><Text dimColor>{l}</Text></Box>)
        : null
      const lines = stepLines()
      const rows = stepRows(lines, treeWidth).map(row => {
        const key = `${t.slug}:step:${row.n}`
        const text = <Text wrap="truncate-end">{partsOf(key, row.parts)}</Text>
        if (!opts.isPressable) return <Box key={key}>{text}</Box>
        const files = lines.find(l => l.n === row.n)?.files ?? null
        return <Button key={key} plain hover={{ color: 'claude' }} label={row.label} onPress={() => pressStep(row.n, files, opts.filesKey)}>{text}</Button>
      })
      if (!isFolding) {
        return (
          <Box key={`${t.slug}:steps-list`} flexDirection="column">
            <Box flexDirection="row" gap={2}>
              <Text bold>Plan steps</Text>
              <Button key="plan-open" label="Plan" onPress={() => void openTabs($, [PLAN_PANE], t.slug, true, listed)} />
            </Box>
            {tab?.isUp === true ? wrapWhole(PLAN_TAB_HINT, treeWidth, treeWidth).map((line, j) => <Box key={`plan-tab-hint-${j}`}><Text dimColor>{line}</Text></Box>) : null}
            {hint}
            {rows}
          </Box>
        )
      }
      const built = progress.allBuilt ? t.steps.length : t.steps.filter(s => progress.built.includes(s.n)).length
      const count = `${built} of ${t.steps.length} built`
      return (
        <Box key={`${t.slug}:steps-list`} flexDirection="column">
          <Button
            key={stepsKey}
            plain
            hover={{ color: 'claude' }}
            label={`Plan steps, ${built} of ${t.steps.length} steps built, ${isStepsOpen ? 'open' : 'folded'}`}
            onPress={() => void updateSections($, all => ({ ...all, [stepsKey]: !isStepsOpen }))}
          >
            <Text wrap="truncate-end">
              <Text dimColor>{isStepsOpen ? '▾ ' : '▸ '}</Text>
              <Text bold>Plan steps</Text>
              <Text>  </Text>
              <Text color={built === t.steps.length ? 'success' : undefined}>{count}</Text>
            </Text>
          </Button>
          {isStepsOpen ? hint : null}
          {isStepsOpen ? rows : null}
        </Box>
      )
    }
    const isPlanning = n.kind === 'plan' && t.status === 'PLANNING'
    // The stage's tree, as the Files pane draws it (the Quorum pane names the Files tab in its place): from
    // round 1, Plan's planned files with the plan review's findings, and Review's change (or, from Blind test on, the
    // Files row); Build's change; a blind run's Files row, or after a HALTED one the Review tree; done's Files row.
    // Null in any other stage, and while no change is recorded.
    const stageTree = () => {
      if ((n.kind === 'plan' || n.kind === 'review') && n.round > 0) {
        return n.kind === 'plan'
          ? findingsTree(t.slug, n.tree, t.risk === 'HIGH', treeWidth, planChange, planChange ? changeHeader('plan', planChange, t.planSteps) : undefined, selectedStep, null, showFor(n.tree))
          : filesRow ?? codeTree(n.tree)
      }
      if (n.kind === 'build') return codeTree(null)
      if (n.kind === 'blind') return t.status === 'HALTED' && codeChange ? codeTree(t.codeView) : filesRow
      if (n.kind === 'done') return filesRow
      return null
    }
    if (pane === 'files') {
      const tree = stageTree()
      // The tree scrolls under the keys line: an open diff can push rows past the pane, and the engine's scrolling
      // Box counts the rows below what shows.
      // Once the task has a list of files, the pages: the tree is the one that lists them by folder.
      const pages = tree && t.files && t.files.files.length > 0 ? drawFilesPages($, $.ui.resolve(e), t, await getFilesView($), await getFilesRead($), treeWidth) : null
      if (pages?.isWhole) return <Box flexDirection="column" gap={1}>{keysLine}{pages.nodes}</Box>
      return (
        <Box flexDirection="column" gap={1}>
          {keysLine}
          {pages?.nodes}
          <Box flexDirection="column" overflowY="scroll">
            {tree ?? [
              ...wrapWhole('No file has changed yet', treeWidth, treeWidth).map((l, i) => <Text key={`files-none-${i}`}>{l}</Text>),
              ...wrapWhole('The tree appears once the build records its first file.', treeWidth, treeWidth).map((l, i) => <Text key={`files-hint-${i}`} dimColor>{l}</Text>),
            ]}
          </Box>
        </Box>
      )
    }
    const { title, ticket } = splitTicket(spec?.title || t.slug)

    const spend = spendOf(crew)
    const taskChecks = t.checks.filter(c => c.id !== 'fast').length
    const passed = t.checks.filter(c => c.result === 'PASS').length
    // No proof file, but the round log says every check passed: mark them, muted, as reported rather than proven.
    const isReported = !t.proof && isReportedPass(t.checksNote)
    const REPORTED: readonly [string, string] = ['✓', 'subtle']
    const requirements = (spec?.requirements ?? []).map(r => ({ ...r, ...requirementState(r.n, t.checks, t.proof?.verdicts) }))
    const met = requirements.filter(r => r.state === 'pass').length

    // The Now card's border says whose move it is: green when the task is MERGED, amber when it waits on the person
    // (a main-session question open included), red when it's stuck.
    const isAsking = memory.runTurn.asking > 0
    const nowMark = isAsking ? 'yours' : markOf(t.status)
    const nowColor = MARK[nowMark].color
    // While a proof fails, the Next line says to fix the checks, with no button.
    const next = isFailing ? FAILING_NEXT : nextFor(t, known)
    // During a run: the Run card's rows, and the color its state has on the band.
    const marker = await getRun($)
    const view = marker ? runView(marker, t.status, t.risk, memory.runTurn, t.isFast, t.escalatedCause) : null
    const runRows = marker && view ? runCardRows(marker, view) : []
    const runColor = view?.state === 'waiting' || view?.reason === 'aborted' ? 'warning' : view?.state === 'stopped' ? 'error' : 'claude'
    // The Now card's last row. A run that goes or waits has no Next: lines say so in its place. Its Next is the
    // band's (nextOf), hidden while a main turn runs as the band's is while Claude works: a stopped run's ready stage
    // fills /quorum:run with its `--until`, and HALTED keeps its redesign, since /quorum:run doesn't continue a halted
    // task.
    const runLines = !view || view.state === 'stopped' ? null
      : view.state === 'waiting' ? runRows.slice(2)
        : ['the run goes on by itself', ...(view.stop ? [`next stop: ${view.stop.long}`] : [])]
    const shownBadge = await badgeNow($, t, known)
    const nowCommand = nextOf(shownBadge.badge, { view, until: marker?.until ?? '' }, memory.runTurn.isRunning === true || shownBadge.agentType !== null || shownBadge.record === 'live')
    // Beside the button, the status's own words unless they are its command or name another one (a stopped run's
    // Next), else that it fills the prompt; with no button, those words alone.
    const named: string[] = next.match(/\/quorum:[a-z][a-z-]*/g) ?? []
    const nowNext = nowCommand !== null && next !== nowCommand && (named.length === 0 || named.includes(nowCommand.split(' ')[0] ?? '')) ? next : 'fills the prompt'
    // The button's label names the command it fills; a run's flags that don't fit the card beside it read as `…`
    // (the Run card's second row has them), and any other command is cut at the end.
    const nowFull = `▶ Next: ${nowCommand ?? ''}`
    const nowLabel = cellWidth(nowFull) + BUTTON_FRAME <= treeWidth ? nowFull
      : nowCommand?.startsWith('/quorum:run') ? '▶ Next: /quorum:run …' : cutEnd(nowFull, treeWidth - BUTTON_FRAME)


    const failedRequirements = requirements.filter(r => r.state === 'fail')
    const uncheckedRequirement = requirements.find(r => r.state === 'none')
    // With a proof, `M of N met`: red when a final proof's verdict leaves one unmet, amber while anything else is.
    const requirementsSummary: [string, string] = t.proof
      ? [`${met} of ${requirements.length} met`, met === requirements.length ? 'success' : failedRequirements.some(r => r.verdict) ? 'error' : 'warning']
      : isReported ? [`${requirements.length} reported passing`, 'subtle'] : [`${requirements.length} in rd.md`, 'inactive']
    // The first unmet requirement, beside the summary, or under the row when it doesn't fit within the pane.
    const columns = e.props.bodyColumns ?? 50
    const [firstFailed] = failedRequirements
    const requirementsLayout = firstFailed
      ? unmetNote(firstFailed, failedRequirements.length - 1, columns - 17 - cellWidth(requirementsSummary[0]) - 2, columns - 2)
      : undefined
    // The label reads the whole note: unmetNote with unlimited room keeps it beside, uncut.
    const requirementsNote = firstFailed ? unmetNote(firstFailed, failedRequirements.length - 1, Infinity, Infinity).beside
      : uncheckedRequirement ? `${uncheckedRequirement.n} has no check` : ''
    const unmet = unmetNow(t)
    // With a proof, `P/N pass @ <rev>`, and ` · stale` when it ran before HEAD: then never green, since its passes
    // may not hold now.
    const checksSummary: [string, string] = t.proof
      ? [`${passed}/${t.checks.length} pass`, passed < t.checks.length ? 'error' : t.isProofStale ? 'warning' : 'success']
      : t.expectedProof ? ['no proof saved', 'warning']
        : isReported ? [`${t.checks.length} reported passing`, 'subtle'] : [`${taskChecks} not run yet`, 'inactive']
    // The Stop hook's blocks and timeouts in a row, while its checks run on the task's status.
    const stopNote = isHookActive(t.status) ? stopHookNote(t.stopBlocks, t.stopTimeouts) : ''
    const checksNote = t.isProofStale ? 'proof older than HEAD'
      : !t.proof && t.expectedProof ? `${t.expectedProof} missing`
        : stopNote ? stopNote
          : t.pending > 0 ? `${plural(t.pending, 'finding')} pending`
            : (t.checks.find(c => c.result === 'FAIL') ? `✗ ${t.checks.find(c => c.result === 'FAIL')?.id} ${t.checks.find(c => c.result === 'FAIL')?.label}` : '')
    // The row as drawn, within the pane: the note gives way first, then the rev.
    const checksLayout = t.proof ? checksRow(checksSummary[0], t.proof.rev, t.isProofStale, checksNote, columns - 17) : null
    const rev7 = t.proof?.rev.slice(0, 7) ?? ''
    const checksName = t.proof ? `Checks, ${passed} of ${t.checks.length} pass${rev7 ? ` at ${rev7}` : ''}${t.isProofStale ? ', stale' : ''}` : undefined
    // Review rounds: the plan rounds, then the code rounds, each group left out when it has none.
    const roundGroups = ([['plan', t.planReviewRounds], ['code', t.rounds]] as const).filter(([, rs]) => rs.length > 0)
    const lastRound = roundGroups.at(-1)?.[1].at(-1)
    const roundsSummary = roundGroups.map(([g, rs]) => `${g} ${rs.map(roundText).join(' · ')}`).join('  ')
    const roundsName = `Review rounds, ${roundGroups.map(([g, rs]) => `${g} ${rs.map(roundWords).join(', ')}`).join('; ')}`

    // The Map card, above the Task card, when the task was started from a map whose files read (the map on show is
    // that map, not this session's own). Each line is its own keyed Box: the title cut by cells before the slug, the
    // phase stepper wrapping between phases, and `task k of n · <request>` with the next ready task and, before any
    // result, `task states unknown`, each item cut to the card and wrapping between items, as the footprint does.
    const shownMap = t.mapSlug !== '' && t.mapTask > 0 && m?.slug === t.mapSlug && !m.isSession ? m : null
    const mapCard = shownMap && (() => {
      const k = t.mapTask
      const all = shownMap.tasks ?? []
      const own = k <= all.length ? all.find(x => x.n === k) ?? null : null
      const ready = own ? readyTasks(shownMap, ms).find(x => x.n !== k) : undefined
      const head = `task ${k} of ${all.length} · `
      const items: TreePart[][] = own ? [
        [{ text: head }, { text: cutEnd(own.request, treeWidth - cellWidth(head)) }],
        ...(ready ? [[{ text: ' · ', dim: true }, { text: cutEnd(`next: ${ready.n} ${ready.request}`, treeWidth - 3) }]] : []),
        ...(statesOf(shownMap, ms) === null ? [[{ text: ' · ', dim: true }, { text: 'task states unknown', dim: true }]] : []),
      ] : [[{ text: `task ${k}` }]]
      return (
        <Box key="map-card" borderStyle="round" borderColor="subtle" flexDirection="column" paddingX={1}>
          {mapHead(shownMap)}
          <Box key="map-task-line" flexDirection="row" flexWrap="wrap">
            {items.map((parts, i) => <Box key={`map-task-line:${i}`}><Text>{partsOf(`map-task-line:${i}`, parts)}</Text></Box>)}
          </Box>
          {shownMap.tasks !== null ? mapTasks(t.slug, shownMap, isPrStage(t.status) || isHandoffOf(shownMap, ms), false) : null}
        </Box>
      )
    })()
    const bar = stageBar(rail)
    const header = (
      <Box key="header" flexDirection="column">
        <Box flexDirection="row" justifyContent="space-between" gap={1}>
          <Box flexShrink={1}><Text bold wrap="truncate-end">{title}</Text></Box>
          {ticket ? <Text dimColor>{ticket}</Text> : null}
        </Box>
        <Text wrap="truncate-end">
          <Text color={t.risk === 'HIGH' ? 'warning' : undefined}>{riskWord(t.risk).replace(/^./, c => c.toUpperCase())}</Text>
          <Text dimColor> · {t.status === 'MERGED' ? 'merged' : stageWord(currentStage(rail)?.name ?? 'PR')}{spec?.isUi ? ' · changes a screen' : ''} · {t.slug}</Text>
        </Text>
        {spec?.goal ? <Text dimColor wrap="truncate-end">{spec.goal}</Text> : null}
        {/* One Box per stage in a wrapping row, a bar over its mark and word, so a long label wraps between stages. */}
        <Box key="task-card:stepper" flexDirection="row" flexWrap="wrap" columnGap={1}>
          {rail.map((s, i) => {
            // From CONVERGED on, a requirement a current proof leaves unmet turns Review's tick into a `!`; a current
            // Review keeps its mark.
            const [glyph, color] = s.name === 'Review' && s.state === 'done' && unmet.length > 0 ? ['!', 'warning'] : GLYPH[s.state]
            const isCurrent = bar[i]?.isCurrent === true
            const label = isCurrent && railLabel ? stageLabel(railLabel, s.name) : s.name === 'Review' && t.round > 0 ? `${s.name} ${t.round}/${t.maxRounds}` : stageWord(s.name)
            return (
              <Box key={`task-card:stepper:${s.name}`} flexDirection="column">
                <Text color={bar[i]?.color}>{'━'.repeat(cellWidth(`${glyph}${label}`))}</Text>
                <Text color={color} bold={s.state === 'active' || s.state === 'next' || s.state === 'stuck'} dimColor={s.state === 'todo' || s.state === 'skipped'}>
                  {glyph}{label}
                </Text>
              </Box>
            )
          })}
        </Box>
        {stageDetails(t, known) ? <Text dimColor wrap="truncate-end">{stageDetails(t, known)}</Text> : null}
        {fp ? <Box key="footprint" flexDirection="row" flexWrap="wrap">{fpItems('footprint')}</Box> : null}
        {known && known.number > 0 && known.url ? (
          <Box flexDirection="row" gap={1}>
            {/* The PR's number is the link; its state follows, as GitHub last reported it (none when unknown). */}
            <Link href={known.url} label={`PR #${known.number}`} />
            {prState(known) ? <Text color={known.state === 'MERGED' ? 'success' : known.state === 'CLOSED' ? 'error' : 'warning'}>{prState(known)}</Text> : null}
            {copy('copy-pr', known.url)}
          </Box>
        ) : null}
      </Box>
    )
    const now = (
      <Box key="now" borderStyle="round" borderColor={nowColor} flexDirection="column" paddingX={1}>
        <Text wrap="truncate-end">
          {/* First, so the end-of-line cut never takes the words the amber border stands for. */}
          <Text bold color={nowColor}>{MARK[nowMark].glyph} {nowMark === 'yours' ? (isAsking ? 'Your move, answer in the chat · ' : 'Your move · ') : ''}</Text>
          <Text bold color={nowColor}>{nowTitle(n, t.maxRounds, t.status === 'MERGED')}</Text>
          {unmet.length > 0 ? <Text color="warning"> · {unmetWords(unmet).short}</Text> : null}
        </Text>
        {/* Before the first round, and in Plan throughout, the steps sit under the title, above the reviewer and
            voter rows. */}
        {(n.kind === 'plan' || n.kind === 'review') && (n.round === 0 || isPlanning) && stepsPart({ isPressable: n.round > 0 && t.files !== null })}
        {n.kind === 'spec' && <Text dimColor>{plural(n.requirements, 'requirement')} in rd.md · {plural(taskChecks, 'check')} in eval.md</Text>}
        {n.kind === 'spec' && n.reviewers.map(r => reviewerLine(r, 'spec'))}
        {(n.kind === 'plan' || n.kind === 'review') && n.round > 0 && (
          <Box flexDirection="column">
            <Text dimColor>{reviewerProgress(n)} replied</Text>
            {/* During round N's fix, a reviewer whose IMPORTANT finding is now awaiting re-review says so; once
                round N+1 starts, the rows are its own. */}
            {n.reviewers.map(r => reviewerLine(r, `${ROUND_AT[n.kind]}${n.round}`, n.tree?.round === n.round ? n.rereviewBy[r.role] ?? 0 : 0))}
            {/* While round N+1 reviews, the tree shows round N, whose drops aren't this round's. */}
            {roundVoter(n)}
            {isPlanning ? null : stepsPart({ isPressable: t.files !== null, filesKey: n.kind === 'review' && filesRow ? filesKey : undefined })}
          </Box>
        )}
        {n.kind === 'build' && (
          <Box flexDirection="column">
            {(['builder', 'prover'] as const).map(role => {
              const agent = crew.findLast(a => a.role === role)
              const label = role === 'builder' ? 'Builder' : 'Prover'
              if (!agent) return line(role, 'waiting', label, role === 'builder' ? 'implements plan.md' : 'runs checks, not final-only')
              return agentLine(role, agent, label, `${agent.endedAt === null ? 'running' : 'took'} ${seconds(agent, clockNow)}`)
            })}
            {stepsPart({ isPressable: t.files !== null })}
          </Box>
        )}
        {n.kind === 'blind' && (
          <Box flexDirection="column">
            {blindRows(n.blind, false, treeWidth)}
            {stepsPart({ isPressable: t.files !== null, filesKey: t.status !== 'HALTED' && filesRow ? filesKey : undefined })}
          </Box>
        )}
        {n.kind === 'done' && !(known && known.number > 0) && (
          <Text dimColor>{t.prDrafted ? 'Every stage is done; pr.md is drafted.' : 'Every stage is done.'}</Text>
        )}
        {n.kind === 'done' && n.blind ? blindRow(n.blind) : null}
        {n.kind === 'done' && stepsPart({ isPressable: t.files !== null, filesKey })}
        {nowMark === 'working' && !runLines && nextNeed(t.status, t.isFast) !== '' ? <Text key="next-need" dimColor wrap="truncate-end">Next time it needs you: {nextNeed(t.status, t.isFast)}</Text> : null}
        {runLines ? (
          <Box key="now-run" flexDirection="column" marginTop={1}>
            {runLines.flatMap(row => wrap(row, treeWidth, treeWidth)).map((l, i) => (
              <Box key={`now-run:${i}`}>
                {view?.state === 'waiting' ? <Text color="warning" bold>{l}</Text> : <Text dimColor>{l}</Text>}
              </Box>
            ))}
          </Box>
        ) : (
          <Box flexDirection="row" gap={1} marginTop={1}>
            {nowCommand
              ? <Button key="next" variant="primary" label={nowLabel} onPress={() => void fillPrompt($, nowCommand)} />
              : <Text><Text dimColor>Next: </Text><Text>{next}</Text></Text>}
            {nowCommand ? <Text dimColor wrap="truncate-end">{nowNext}</Text> : null}
          </Box>
        )}
      </Box>
    )
    // The Run card: `Run · ` in bold with the run's state and start time, how it was started, dim, and what the state
    // says, in the color the band draws it in (bold while waiting). Each wrapped line is its own Box.
    // What each stage has to say, under its card.
    const blocks = stageBlocks(t, await getTaskPage($), rail, await getLastPrompt($), clockNow)
    const stageParts = <Box key="stage-blocks" flexDirection="column" gap={1}>{drawBlocks($, $.ui.resolve(e), 'stage', blocks, treeWidth, { slug: t.slug, listed })}</Box>
    const runCard = view ? (
      <Box key="run" borderStyle="round" borderColor={view.state === 'going' ? 'subtle' : runColor} flexDirection="column" paddingX={1}>
        {runRows.flatMap((row, n) => wrap(row, treeWidth, treeWidth).map((l, i) => (
          <Box key={`run:${n}-${i}`}>
            {n === 0 ? <Text>{i === 0 ? <Text bold>Run · </Text> : null}{i === 0 ? l.slice('Run · '.length) : l}</Text>
              : n === 1 ? <Text dimColor>{l}</Text>
                : <Text color={runColor} bold={view.state === 'waiting'}>{l}</Text>}
          </Box>
        )))}
      </Box>
    ) : null
    // During a run the Run card comes first, docked and above the prompt. Then: docked, the Map card sits above the
    // Task card; above the prompt, the Now card comes first and the Map card last. Without a Map card the order is
    // the Task card, then the Now card.
    const summary = summaryLines(t)
    const cards = mapCard ? (e.props.placement === 'inline' ? [now, stageParts, summary, header, mapCard] : [mapCard, header, now, stageParts, summary]) : [header, now, stageParts, summary]

    return (
      <Box flexDirection="column" gap={1}>
        {link('page-home', '‹ All tasks', 'home')}
        {runCard ? [runCard, ...cards] : cards}

        {reviewCard}

        <Box flexDirection="column" gap={1}>
          {requirements.length > 0 && fold('requirements', 'Requirements', requirementsSummary, requirementsNote,
            () => [
              isReported ? <Text key="reported" dimColor>From the round log, not a saved proof</Text> : null,
              ...requirements.map(r => {
                const [glyph, color] = isReported && r.state === 'open' ? REPORTED : REQUIREMENT_GLYPH[r.state]
                return (
                  <Text key={`req-${r.n}`} wrap="truncate-end">
                    <Text color={color}>{glyph} </Text>
                    <Text dimColor>{r.n}  </Text>
                    <Text>{r.title}</Text>
                    {r.verdict && r.verdict.verdict !== 'MET' ? <Text color="error">  {r.verdict.verdict}</Text> : null}
                    {r.verdict?.evidence ? <Text dimColor>  {r.verdict.evidence}</Text> : null}
                    {r.state === 'none' ? <Text color="warning">  no check in eval.md</Text> : null}
                  </Text>
                )
              }),
              ...(spec && spec.nonGoals.length > 0 ? [
                <Text key="non-head" dimColor bold>Not in scope</Text>,
                ...spec.nonGoals.slice(0, 4).map((g, i) => <Text key={`non-${i}`} dimColor wrap="truncate-end">- {g}</Text>),
                spec.nonGoals.length > 4 ? <Text key="non-more" dimColor>and {spec.nonGoals.length - 4} more in rd.md</Text> : null,
              ] : []),
            ], t.proof ? `Requirements, ${requirementsSummary[0]}` : undefined, requirementsLayout)}

          {fold('checks', 'Checks', checksLayout ? [checksLayout.summary, checksSummary[1]] : checksSummary, checksNote, () => [
            t.proof && !t.isProofStale ? <Text key="proof" dimColor>{t.proof.file}{t.proof.rev ? ` at ${t.proof.rev}` : ''}</Text> : null,
            t.proof && t.isProofStale ? (
              <Text key="stale" color="warning">
                {t.proof.file} ran at {t.proof.rev}, before HEAD ({t.head.slice(0, 7)}): these results may be out of date
              </Text>
            ) : null,
            !t.proof && t.expectedProof ? (
              <Text key="missing" color="warning">
                {t.expectedProof} is missing{t.expectedProof === 'proof-final.md' ? ', so /quorum:pr-draft will stop' : ''}
              </Text>
            ) : null,
            !t.proof && t.expectedProof && t.checksNote ? <Text key="note" dimColor>Round log: {t.checksNote}</Text> : null,
            ...t.checks.map(c => (
              <Box key={`check-${c.id}`} flexDirection="row" gap={1}>
                {c.result === 'PASS' ? badge(`b-${c.id}`, 'PASS', t.isProofStale ? 'inactive' : 'success')
                  : c.result === 'FAIL' ? badge(`b-${c.id}`, 'FAIL', 'error')
                    : c.result === 'SKIPPED' ? badge(`b-${c.id}`, 'SKIP', 'warning')
                      : <Text color={isReported ? 'subtle' : 'inactive'}>{isReported ? '  ✓   ' : '  ○   '}</Text>}
                <Text dimColor>{c.id.padEnd(4)}</Text>
                <Box flexShrink={1}><Text dimColor={c.result === null} wrap="truncate-end">{c.label}</Text></Box>
                {c.note ? <Text color={c.result === 'FAIL' ? 'warning' : undefined} dimColor={c.result !== 'FAIL'} wrap="truncate-end">{checkNote(c.note)}</Text> : null}
              </Box>
            )),
            stopNote ? <Text key="blocks" color="warning">{stopNote} in a row</Text> : null,
            t.pending > 0 ? <Text key="pending" color="warning">{plural(t.pending, 'finding')} pending for the builder</Text> : null,
          ], checksName, checksLayout ? { beside: checksLayout.note, under: '' } : undefined)}

          {roundGroups.length > 0 && fold('rounds', 'Review rounds',
            [roundsSummary, lastRound?.findings && lastRound.findings.important > 0 ? 'error' : 'text'],
            t.status === 'HALTED' ? 'HALTED: see the post-mortem' : '',
            () => roundGroups.flatMap(([g, rs]) => rs.map(r => (
              <Text key={`${g === 'plan' ? 'plan-' : ''}round-${r.n}`} wrap="truncate-end">
                <Text dimColor>{g} r{r.n}  </Text>
                {r.findings === null
                  ? <Text dimColor>{r.candidates === null ? 'reviewing…' : `${r.candidates} candidates, voting…`}</Text>
                  : marks(r.findings, 'clean')}
                {r.findings !== null && r.candidates !== null
                  ? <Text dimColor>  (voter kept {r.findings.important + r.findings.nit + r.findings.preExisting} of {r.candidates})</Text>
                  : null}
              </Text>
            ))),
            roundsName)}

          {reviewsFold}

          {tasksFold}

          {spend.agents > 0 && fold('spend', 'Spend',
            [`${plural(spend.agents, 'agent')} · ${tokenCount(spend.tokensIn)} in · ${tokenCount(spend.tokensOut)} out`, 'text'],
            mismatches.length > 0 ? 'model mismatch' : '',
            () => [
              <Text key="since" dimColor>Since the last command; {tokenCount(spend.tokensCached)} of the input was cached</Text>,
              <Text key="models" dimColor wrap="truncate-end">{spend.models.map(([m, k]) => `${m} ×${k}`).join(' · ')}</Text>,
              <Text key="chosen" dimColor wrap="truncate-end">
                Chosen: deciding {choiceLabel(t.reviewerModel)} · second opinion {choiceLabel(t.standardModel)} · worker {choiceLabel(t.workerModel)} · helpers {choiceLabel(t.helperModel)}
              </Text>,
              ...mismatches.map((m, i) => <Text key={`mismatch-${i}`} color="warning" wrap="truncate-end">⚠ {m}</Text>),
            ])}

        </Box>
      </Box>
    )
  })
}
