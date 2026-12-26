// The Plan pane.

import { wrapWhole } from '../model/map'
import {
  coverageOf, criteriaRows, fileHref, fileMark, planHeader, stepFindings as planStepFindings, stepList,
} from '../model/plan-view'
import { shownPage } from '../model/page-names'
import { orderDrawing, partsDrawing } from '../model/drawing'
import { longestPath, pageKey, planPages, stepParts } from '../model/plan-pages'
import type { PlanPageId } from '../model/plan-pages'
import { stripControls } from '../model/run'
import { PLAN_PANE, tabKeysHint } from '../model/tabs'
import { plural } from '../model/task'
import { cutEnd, glue, wrap } from '../model/tree'
import { saveNote } from '../act/notes'
import { getPlanPage, getPlanTab, getSections, getTask, getTaskPage, updatePlanPage, updateSections } from '../state/atoms'
import type { On } from '../state/constants'
import { memory } from '../state/memory'
import { drawBlocks } from './blocks'
import { drawPageNames } from './page-names'

export function registerPlanPane(on: On) {
  // The Plan pane: a row of page names over the page picked (model/plan-pages.ts). Most pages are blocks
  // (draw/blocks.tsx); the Summary, Steps and Requirements pages also hold round boxes, whose first row is a bold
  // title and whose every row is one `planrow:` Box, its text stripped of control bytes and cut, or wrapped, to the room
  // the box leaves after the row's indent. While the task on show is PLANNING, a note box ends each open step and the
  // Notes box ends the Summary: a submit saves the note to plan-notes.md (saveNote), the pane's only write.
  on('ui.render', { component: 'Pane', requestId: PLAN_PANE }, async ($, e) => {
    const { Box, Button, Input, Link, Text } = $.ui.resolve(e)
    const tab = await getPlanTab($)
    const folds = await getSections($)
    const t = await getTask($)
    // The room inside a box's border and padding.
    const W = Math.max(24, (e.props.bodyColumns ?? 50) - 4)
    type Look = { bold?: boolean; dimColor?: boolean; color?: string }
    // A one-line row, cut at its end.
    const planLine = (key: string, text: string, indent: number, look: Look = {}) => (
      <Box key={`planrow:${key}`} marginLeft={indent}>
        <Text bold={look.bold} dimColor={look.dimColor} color={look.color}>{cutEnd(stripControls(text), W - indent)}</Text>
      </Box>
    )
    // Prose: a row per wrapped line, nothing cut.
    const planProse = (key: string, text: string, indent: number, look: Look = {}) => wrapWhole(stripControls(text), W - indent, W - indent).map((l, j) => (
      <Box key={`planrow:${key}-${j}`} marginLeft={indent}>
        <Text bold={look.bold} dimColor={look.dimColor} color={look.color}>{l}</Text>
      </Box>
    ))
    // A fold row, as the map's `sectionRow` draws one: `▸`/`▾` and its text, cut, labelled with that text and its
    // state in words, pressing to toggle `sections[key]`. `o.drawn` is drawn in place of the text, and `o.labelTail`
    // ends the label.
    const planFold = (key: string, text: string, isOpen: boolean, o: { drawn?: string; labelTail?: string } = {}) => {
      const shown = stripControls(text)
      return (
        <Box key={`planrow:${key}`}>
          <Button key={key} plain hover={{ color: 'claude' }} label={`${shown}, ${isOpen ? 'open' : 'folded'}${o.labelTail ?? ''}`} onPress={() => void updateSections($, f => ({ ...f, [key]: !isOpen }))}>
            <Text>
              <Text dimColor>{isOpen ? '▾ ' : '▸ '}</Text>
              <Text>{cutEnd(stripControls(o.drawn ?? text), W - 2)}</Text>
            </Text>
          </Button>
        </Box>
      )
    }
    // A step's field: its dim label and its prose on one row, wrapped as prose under it.
    const planField = (key: string, label: string, text: string, indent: number) => wrapWhole(stripControls(`${label}: ${text}`), W - indent, W - indent).map((l, j) => (
      <Box key={`planrow:${key}-${j}`} marginLeft={indent}>
        {j === 0 && l.startsWith(`${label}:`) ? [<Text key="label" dimColor>{`${label}:`}</Text>, <Text key="text">{l.slice(label.length + 1)}</Text>] : <Text>{l}</Text>}
      </Box>
    ))
    // The keys line (tabKeysHint), dim, last on every page, or in the no-plan box.
    const keysLine = planProse('tab-keys', tabKeysHint(PLAN_PANE), 0, { dimColor: true })
    const v = tab?.view ?? null
    if (!v || v.plan.steps.length === 0) {
      return <Box key="plan:empty" borderStyle="round" flexDirection="column" paddingX={1}>{planProse('empty', 'No plan to show yet.', 0)}{keysLine}</Box>
    }
    const taskPage = await getTaskPage($)
    const pages = planPages(v, t, taskPage)
    const key = pageKey(v, t)
    const picked = shownPage(pages, await getPlanPage($), key)
    const openAt = { slug: v.slug, listed: (await $.ui.panes().catch(() => [])).map(x => x.id) }
    // Notes are taken only while the plan on show waits for approval.
    const canNote = t?.status === 'PLANNING' && t.slug === v.slug
    const notes = canNote ? (tab?.notes ?? []) : []
    const savedNote = (key: string) => notes.find(n => n.key === key)?.text ?? ''
    // A note box: its Input, holding the box's unsaved text or else its saved note, and while its last save failed,
    // a row per wrapped line naming the box and the error, in the error colour, `width` wide.
    const noteInput = (key: string, label: string) => {
      const k = `${v.slug}:${key}`
      return (
        <Input
          key={key === 'whole' ? 'note-whole' : `note-${key.replace(':', '-')}`}
          label={label}
          rows={3}
          submitLabel="save note"
          placeholder={`sent to the planner with Revise · saved in .tasks/${v.slug}/plan-notes.md`}
          value={memory.noteDrafts[k] ?? savedNote(key)}
          onInput={s => { memory.noteDrafts[k] = s }}
          onSubmit={s => void saveNote($, v.slug, key, s)}
        />
      )
    }
    const noteError = (key: string, what: string, width: number) => {
      const error = memory.noteErrors[`${v.slug}:${key}`]
      return error === undefined ? [] : wrapWhole(`${what} not saved: ${error}`, width, width)
    }
    // The Header: the plan's title, its risk tier and step count, then its items, wrapped only between items.
    const head = planHeader(v)
    const isOpen = (section: string) => folds[`${v.slug}:plan:${section}`] === true
    // The Ticket box: its fields, the link only for an https URL with a copy button beside it (a Link is no focus stop,
    // so the button is the keyboard's way to the URL; the dashboard's `copy` lives in another hook, so it's written out
    // here), the summary as plain rows, the criteria folded.
    const tk = v.ticket
    const ticketBox = tk ? (() => {
      const url = tk.url
      const facts = [tk.id, tk.status, tk.priority === null ? null : `priority ${tk.priority}`].filter((x): x is string => x !== null).join(' · ')
      const open = isOpen('ticket')
      return (
        <Box key="plan:ticket" borderStyle="round" flexDirection="column" paddingX={1}>
          {planLine('ticket:title-box', 'Ticket', 0, { bold: true })}
          {facts ? planLine('ticket:facts', facts, 0) : null}
          {tk.title ? planProse('ticket:title', tk.title, 0) : null}
          {url !== null
            ? (
              <Box key="planrow:ticket:url" flexDirection="row" gap={1}>
                {/* The 5 is `copy` and the gap before it. */}
                <Link href={url} label={cutEnd(url, W - 5)} />
                <Button key="ticket-copy" plain dimColor label="copy ticket link" onPress={press => void $.ui.copy({ text: url, surface: press.surface }).catch(() => undefined)}><Text>copy</Text></Button>
              </Box>
            )
            : planLine('ticket:url', 'no https link', 0, { dimColor: true })}
          {tk.snapshot ? planLine('ticket:snapshot', `snapshot ${tk.snapshot}`, 0, { dimColor: true }) : null}
          {tk.summary ? tk.summary.split('\n').flatMap((l, i) => planProse(`ticket:summary-${i}`, l, 0)) : null}
          {tk.criteria.length > 0 ? planFold(`${v.slug}:plan:ticket`, `${tk.criteria.length} acceptance ${tk.criteria.length === 1 ? 'criterion' : 'criteria'}`, open) : null}
          {open ? tk.criteria.flatMap(c => planProse(`ticket:${c.id}`, `${c.id} ${c.text}`, 2)) : null}
        </Box>
      )
    })() : null
    // A step's detail: its fields, files with their files.tsv marks, requirements, code and the current round's
    // findings on its span.
    const stepDetail = (s: (typeof v.plan.steps)[number]) => {
      const at = `step:${s.n}`
      const fields: [string, string][] = [
        ['Why', s.why],
        ['Depends on', s.dependsOn.length === 0 ? 'none' : stepList(s.dependsOn)],
        ['Commit', s.commit],
        ['Reuses', s.reuses],
        ['Convention', s.convention],
        ['Trade-off', s.tradeOff],
        ['Kind', s.kind.join(', ')],
      ]
      // Tabs are expanded before planLine strips the line, as stripControls drops them.
      const code = (l: string) => l.replace(/\t/g, '    ')
      const block = s.diff
        ? [planLine(`${at}:diff`, `Diff: ${s.diff.path}`, 2, { dimColor: true }), ...s.diff.code.map((l, i) => {
            const line = code(l)
            const look = line.startsWith('-') ? { color: 'error' } : line.startsWith('+') ? { color: 'success' } : {}
            return planLine(`${at}:diff-${i}`, /^[-+ ]/.test(line) ? line : ` ${line}`, 4, look)
          })]
        : s.sketch
          ? [planLine(`${at}:sketch`, 'Sketch:', 2, { dimColor: true }), ...s.sketch.code.map((l, i) => planLine(`${at}:sketch-${i}`, ` ${code(l)}`, 4))]
          : []
      const work = taskPage?.slug === v.slug ? (taskPage.work.find(w => w.step === s.n)?.lines ?? []) : []
      return [
        ...(work.length > 0 ? [planLine(`${at}:work`, 'What gets done', 2, { bold: true }), ...work.flatMap((l, i) => planProse(`${at}:work-${i}`, `${l.depth > 0 ? '– ' : '· '}${l.text}`, 2 + l.depth * 2))] : []),
        ...fields.filter(([, text]) => text !== '').flatMap(([label, text]) => planField(`${at}:${label}`, label, text, 2)),
        ...s.files.map(f => planLine(`${at}:file:${f.path}`, [fileMark(f.path, v.files), f.path].filter(Boolean).join(' '), 2)),
        ...s.requirements.flatMap(n => planProse(`${at}:req-${n}`, `R${n} ${v.requirements.find(r => Number(r.n) === n)?.title ?? ''}`.trim(), 2)),
        ...block,
        <Box key={`page:step-${s.n}`} flexDirection="column" marginLeft={2}>{drawBlocks($, $.ui.resolve(e), `page:step-${s.n}`, stepParts(v, s.n), W - 2, openAt)}</Box>,
        ...planStepFindings(v, s).flatMap((f, i) => planProse(`${at}:finding-${i}`, `${f.tag}${f.id ? ` ${f.id}` : ''}: ${f.title}`, 2)),
        canNote
          ? (
            <Box key={`planrow:${at}:note`} flexDirection="column" marginLeft={2}>
              {noteInput(at, `Note on step ${s.n}`)}
              {noteError(at, `note on step ${s.n}`, W - 2).map((l, j) => <Text key={`error-${j}`} color="error">{l}</Text>)}
            </Box>
          )
          : null,
      ]
    }
    // The approach, each of its lines, so a sub-bullet or later paragraph starts a row.
    const approach = v.plan.approach.split('\n').filter(l => l.trim() !== '')
    const ideaBox = approach.length > 0 ? (
      <Box key="plan:idea" borderStyle="round" flexDirection="column" paddingX={1}>
        {planLine('idea:title', 'The idea', 0, { bold: true })}
        {approach.flatMap((l, i) => planProse(`plan:approach-${i}`, l, 0))}
      </Box>
    ) : null
    // A fold per step.
    const stepsBox = (
      <Box key="plan:steps" borderStyle="round" flexDirection="column" paddingX={1}>
        {planLine('steps:title', 'Steps', 0, { bold: true })}
        {v.plan.steps.flatMap(s => {
          const open = isOpen(`step:${s.n}`)
          const marked = savedNote(`step:${s.n}`) !== '' ? { drawn: `${s.n}. ✎ ${s.title}`, labelTail: ', has a note' } : {}
          return [planFold(`${v.slug}:plan:step:${s.n}`, `${s.n}. ${s.title}`, open, marked), ...(open ? stepDetail(s) : [])]
        })}
      </Box>
    )
    // The Criteria table: a ticket's criteria with their requirements and steps, or a row per requirement.
    const crit = criteriaRows(v)
    const coverage = coverageOf(v)
    const reqLine = (r: string) => {
      const steps = coverage.find(c => c.n === /^\d+/.exec(r)?.[0])?.steps ?? []
      const waits = [...new Set(v.plan.steps.filter(s => steps.includes(s.n)).flatMap(s => s.dependsOn))].sort((a, b) => a - b)
      return `req ${r} · ${stepList(steps)}${waits.length > 0 ? ` · wait on ${stepList(waits)}` : ''}`
    }
    const criteriaBox = crit.length > 0 ? (
      <Box key="plan:criteria" borderStyle="round" flexDirection="column" paddingX={1}>
        {planLine('crit:title', 'Criteria', 0, { bold: true })}
        {crit.flatMap((c, i) => {
          if (c.mark === '✓') {
            const open = isOpen(`crit:${c.id}`)
            return [
              planFold(`${v.slug}:plan:crit:${c.id}`, `✓ ${c.id}  req ${c.reqs.join(', ')} · ${stepList(c.steps)}`, open),
              ...(open ? [...(c.text ? planProse(`crit:${c.id}:text`, c.text, 2) : []), ...c.reqs.map(r => planLine(`crit:${c.id}:req:${r}`, reqLine(r), 2))] : []),
            ]
          }
          if (c.mark === '−') return planProse(`crit:${c.id}`, `− ${c.id}  left out: ${c.leftOut}`, 0)
          const n = c.reqs[0] ?? ''
          return planProse(`crit:req-${i}`, c.mark === '!' ? `! req ${n} · no step names it · ${c.text}` : `req ${n} · ${stepList(c.steps)} · ${c.text}`, 0)
        })}
      </Box>
    ) : null
    // Decide: each open question with its recommended answer, as prose.
    const decideBox = v.plan.decide.length > 0 ? (
      <Box key="plan:decide" borderStyle="round" borderColor="warning" flexDirection="column" paddingX={1}>
        {planLine('decide:title', '◆ To decide', 0, { bold: true, color: 'warning' })}
        {v.plan.decide.flatMap((d, i) => planProse(`decide:${i}`, d.recommended ? `${d.question} (recommended: ${d.recommended})` : d.question, 0))}
      </Box>
    ) : null
    // Notes: how many notes wait for the planner, and the note on the whole plan.
    const notesBox = canNote ? (
      <Box key="plan:notes" borderStyle="round" flexDirection="column" paddingX={1}>
        {planLine('notes:title', 'Notes', 0, { bold: true })}
        {planLine('notes:count', notes.length === 0 ? 'no notes yet' : `✎ ${plural(notes.length, 'note')} pending`, 0)}
        {noteInput('whole', 'Note on the whole plan')}
        {noteError('whole', 'note on the whole plan', W).map((l, j) => planLine(`notes:error-${j}`, l, 0, { color: 'error' }))}
      </Box>
    ) : null
    const items = head.items.map((item, i) => glue(i === 0 ? item : `· ${item}`)).join(' ')
    // plan.html's link while the page exists, with a copy button beside it, as the Ticket box's link has (a Link is no
    // focus stop); the label is the short fixed `plan.html`, so the button is never pushed out of the row.
    const html = v.html
    const headerBox = (
      <Box key="plan:header" borderStyle="round" flexDirection="column" paddingX={1}>
        {planLine('header:title', v.plan.title || v.slug, 0, { bold: true })}
        {planLine('header:line', head.line, 0)}
        {items ? wrap(items, W, W).map((l, j) => planLine(`header:items-${j}`, l, 0)) : null}
        {html !== null
          ? (
            <Box key="planrow:header:html" flexDirection="row" gap={1}>
              {/* The 5 is `copy` and the gap before it. */}
              <Link href={fileHref(html)} label={cutEnd('plan.html', W - 5)} />
              <Button key="plan-html-copy" plain dimColor label="copy plan.html path" onPress={press => void $.ui.copy({ text: html, surface: press.surface }).catch(() => undefined)}><Text>copy</Text></Button>
            </Box>
          )
          : null}
      </Box>
    )
    // The page names, the one shown in bold. A press keeps the page for this task until its plan's part of life changes.
    const nav = drawPageNames($.ui.resolve(e), 'plan', pages, picked?.id ?? '', page => void updatePlanPage($, () => ({ key, page })))
    const id: PlanPageId | null = picked?.id ?? null
    // The app draws the order of work and the parts; the rows under each say the same in words, which a terminal shows.
    const kit = $.ui.resolve(e)
    const drawing = !('Svg' in kit) ? null : id === 'order' ? orderDrawing(v, longestPath(v)) : id === 'parts' ? partsDrawing(v) : null
    const picture = drawing && 'Svg' in kit ? <Box key="plan:drawing"><kit.Svg source={drawing.source} alt={drawing.alt} width={drawing.width} height={drawing.height} /></Box> : null
    const blocks = drawBlocks($, $.ui.resolve(e), `page:${id ?? ''}`, picked?.blocks ?? [], W + 4, openAt)
    return (
      <Box flexDirection="column" gap={1}>
        {nav}
        {id === 'summary' ? [headerBox, decideBox, ideaBox] : id === 'steps' ? stepsBox : id === 'requirements' ? criteriaBox : null}
        {picture}
        {blocks}
        {id === 'summary' ? [ticketBox, notesBox] : null}
        <Box key="plan:keys" flexDirection="column">{keysLine}</Box>
      </Box>
    )
  })
}
