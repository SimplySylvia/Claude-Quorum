// The /clear offer card, the card that offers to go on after a clear and the stop card, in the terminal's form and the app's.

import type { EngineInterface } from 'claude-code'
import {
  choiceLabels, CHOICES, countWords, gateWords, meterSvg, OFFER_BADGE, OFFER_TEXT, offerHead, offerRows, savedText,
} from '../model/clear-offer'
import { READY_BADGE_SVG, READY_TEXT, readyLabel } from '../model/ready'
import type { Ready } from '../model/ready'
import { RESUME_TEXT, resumeBadge, resumeFields, resumeLabel, resumeRows, resumeSub, spans } from '../model/resume-card'
import type { ResumeCard } from '../model/resume-card'
import { formOf, offerState, pressClear, pressContinue, pressUndo } from '../act/clear-offer'
import { fillPrompt } from '../act/prompt'
import { memory, offers } from '../state/memory'
import type { OfferCard } from '../state/memory'
import type { RenderOf } from './band'

// The card as one column: its rows, each a Box keyed `clear-offer:<id>:<row>`, with the two choices' rows each inside a
// Button keyed `clear-offer:<id>:clear` and `:continue`, or the one `:undo` once /clear is in the prompt; null on a
// surface that draws none. Only the live card draws a Button; an older one keeps the two lines that say it was offered.
export function offerCard($: EngineInterface, e: RenderOf<'AbovePrompt' | 'Placed'>, card: OfferCard, columns: number) {
  const form = formOf(e.surface)
  if (form === null) return null
  if (form === 'app') return appOfferCard($, e, card)
  const { Box, Button, Text } = $.ui.resolve(e)
  const rows = offerRows(card, form, columns, { state: offerState(card.id), isPlaced: card.isPlaced })
  const draw = (list: typeof rows.head) => list.map(row => (
    <Box key={`clear-offer:${card.id}:${row.key}`}>
      <Text>
        {row.parts.map((p, i) => <Text key={`part-${i}`} color={p.color} dimColor={p.isDim} bold={p.isBold}>{p.text}</Text>)}
      </Text>
    </Box>
  ))
  const labels = choiceLabels(card.resume)
  return (
    <Box flexDirection="column">
      {draw(rows.head)}
      {rows.clear.length > 0 ? (
        <Button key={`clear-offer:${card.id}:clear`} plain label={labels.clear} onPress={() => void pressClear($, card.id)}>
          <Box flexDirection="column">{draw(rows.clear)}</Box>
        </Button>
      ) : null}
      {rows.cont.length > 0 ? (
        <Button key={`clear-offer:${card.id}:continue`} plain label={labels.cont} onPress={() => void pressContinue($, card.id)}>
          <Box flexDirection="column">{draw(rows.cont)}</Box>
        </Button>
      ) : null}
      {rows.undo.length > 0 ? (
        <Button key={`clear-offer:${card.id}:undo`} plain label={labels.undo} onPress={() => void pressUndo($, card.id)}>
          <Box flexDirection="column">{draw(rows.undo)}</Box>
        </Button>
      ) : null}
      {draw(rows.foot)}
    </Box>
  )
}

// The app's card (form `app`), after the approved boards: a bordered card with a badge and two lines, the bar with the
// setting's tick, what is saved, and the two choices side by side, each with its words and a native Button (the fresh
// start primary). With no size limit set the choices are two buttons in a row. Once /clear is in the prompt it shows the
// two commands in order and Undo. Its Boxes are keyed as the terminal card's rows are (`clear-offer:<id>:<row>`), and its
// Buttons as theirs, so one press path serves both.
function appOfferCard($: EngineInterface, e: RenderOf<'AbovePrompt' | 'Placed'>, card: OfferCard) {
  const els = $.ui.resolve(e)
  const { Box, Button, Text } = els
  // The app's element table has Svg; a table without it (the terminal's, which never draws this card) draws no icon.
  const Svg = 'Svg' in els ? els.Svg : () => null
  const state = offerState(card.id)
  const { title, sub } = offerHead(card.slug, state)
  const labels = choiceLabels(card.resume)
  const k = (row: string) => `clear-offer:${card.id}:${row}`
  const button = (key: 'clear' | 'cont') => (
    <Button key={k(key === 'clear' ? 'clear' : 'continue')} variant={key === 'clear' ? 'primary' : 'secondary'} label={labels[key]} onPress={() => void (key === 'clear' ? pressClear($, card.id) : pressContinue($, card.id))}>
      {CHOICES[key].button}
    </Button>
  )
  const step = (n: number, word: string, cmd: string) => (
    <Box key={k(`step-${n}`)} flexDirection="row" gap="xs" flexGrow={1}>
      <Text size="footnote" color={n === 1 ? 'claude' : undefined} dimColor={n !== 1}>{String(n)}</Text>
      <Text size="footnote" weight={n === 1 ? 'semibold' : undefined}>{word}</Text>
      <Text size="footnote" mono>{cmd}</Text>
    </Box>
  )
  const isOpen = state === 'live' || state === 'warned'
  return (
    <Box key={`clear-offer-card:${card.id}`} flexDirection="column" borderStyle="round" borderColor={state === 'warned' ? 'warning' : 'subtle'} padding="sm" gap="sm">
      <Box key={k('title')} flexDirection="row" gap="sm" alignItems="center">
        <Svg source={OFFER_BADGE[state]} alt="start fresh" width={26} height={26} />
        <Box flexDirection="column">
          <Text weight="semibold">{title}</Text>
          <Text size="footnote" dimColor>{sub}</Text>
        </Box>
      </Box>
      {!isOpen ? null : (
        <Box key={k('context')} flexDirection="column" gap="xs">
          <Svg source={meterSvg(card.count, card.gate)} alt={[countWords(card.count), gateWords(card.gate)].filter(Boolean).join(', ')} />
          <Box flexDirection="row" flexWrap="wrap" columnGap="md">
            <Text size="footnote" dimColor>{countWords(card.count)}</Text>
            {card.gate === null ? null : <Text size="footnote" dimColor>{gateWords(card.gate)}</Text>}
          </Box>
        </Box>
      )}
      {!isOpen ? null : (
        <Box key={k('saved')} flexDirection="row" gap="sm" alignItems="center">
          <Text color="success">✓</Text>
          <Text size="footnote">{savedText(card)}</Text>
        </Box>
      )}
      {!isOpen ? null : card.gate === null ? (
        <Box key={k('choices')} flexDirection="row" gap="sm">{button('clear')}{button('cont')}</Box>
      ) : (
        <Box flexDirection="row" gap="md">
          {(['clear', 'cont'] as const).map(key => (
            <Box key={k(key)} flexDirection="column" flexGrow={1} flexShrink={1} gap="xs">
              <Text weight="semibold">{CHOICES[key].head}</Text>
              <Text size="footnote" dimColor>{CHOICES[key].how}</Text>
              <Box flexDirection="row">{button(key)}</Box>
            </Box>
          ))}
        </Box>
      )}
      {!isOpen ? null : <Box key={k('hint-0')}><Text size="footnote" dimColor>{OFFER_TEXT.hint}</Text></Box>}
      {state !== 'filled' ? null : <Box flexDirection="row" gap="md">{step(1, 'Clear', '/clear')}{step(2, 'Continue', card.resume)}</Box>}
      {state !== 'filled' ? null : (
        <Box flexDirection="row">
          <Button key={k('undo')} variant="secondary" label={labels.undo} onPress={() => void pressUndo($, card.id)}>{OFFER_TEXT.undo}</Button>
        </Box>
      )}
    </Box>
  )
}

// The live card under the band's row, or null: none while a survey owns the band or when the offer's row is placed
// in the conversation. A card that fails to draw drops only itself.
export function bandCard($: EngineInterface, e: RenderOf<'AbovePrompt'>) {
  try {
    const card = memory.liveOffer === null ? undefined : offers.get(memory.liveOffer)
    if (!card || card.isPlaced || e.props.hasSurvey) return null
    return offerCard($, e, card, e.props.bodyColumns ?? 120)
  } catch {
    return null
  }
}

// The card that offers to go on, right after a clear or after a map, a research, a review or a setup, or null: none while
// a survey owns the band. Its Buttons, `ready-card:continue` and `ready-card:also`, only fill the prompt.
export function bandReady($: EngineInterface, e: RenderOf<'AbovePrompt'>) {
  try {
    const card = memory.ready
    if (card === null || e.props.hasSurvey) return null
    return e.surface === 'terminal' ? readyTerminal($, e, card) : readyApp($, e, card)
  } catch {
    return null
  }
}

function readyTerminal($: EngineInterface, e: RenderOf<'AbovePrompt'>, card: Ready) {
  const { Box, Button, Text } = $.ui.resolve(e)
  return (
    <Box key="ready-card" flexDirection="column">
      <Text wrap="truncate-end"><Text color="claude">◈</Text><Text bold> {card.title}</Text></Text>
      <Text dimColor wrap="truncate-end">  {card.sub}</Text>
      <Button key="ready-card:continue" plain label={readyLabel(card.command, card.label)} onPress={() => void fillPrompt($, card.command)}>
        <Text><Text bold color="claude">▶ {card.label ?? READY_TEXT.button}</Text><Text dimColor>  fills </Text><Text>{card.command}</Text></Text>
      </Button>
      {!card.also ? null : (
        <Button key="ready-card:also" plain label={readyLabel(card.also.command, card.also.label)} onPress={() => void fillPrompt($, card.also?.command ?? '')}>
          <Text><Text bold>▷ {card.also.label}</Text><Text dimColor>  fills </Text><Text>{card.also.command}</Text><Text dimColor>{card.also.note ? `  ${card.also.note}` : ''}</Text></Text>
        </Button>
      )}
    </Box>
  )
}

function readyApp($: EngineInterface, e: RenderOf<'AbovePrompt'>, card: Ready) {
  const els = $.ui.resolve(e)
  const { Box, Button, Text } = els
  const Svg = 'Svg' in els ? els.Svg : () => null
  return (
    <Box key="ready-card" flexDirection="column" borderStyle="round" borderColor="subtle" padding="sm" gap="sm">
      <Box flexDirection="row" gap="sm" alignItems="center">
        <Svg source={READY_BADGE_SVG} alt="ready" width={26} height={26} />
        <Box flexDirection="column">
          <Text weight="semibold">{card.title}</Text>
          <Text size="footnote" dimColor>{card.sub}</Text>
        </Box>
      </Box>
      <Box flexDirection="row" gap="sm" alignItems="center">
        <Button key="ready-card:continue" variant="primary" label={readyLabel(card.command, card.label)} onPress={() => void fillPrompt($, card.command)}>{card.label ?? READY_TEXT.button}</Button>
        {!card.also ? null : <Button key="ready-card:also" variant="secondary" label={readyLabel(card.also.command, card.also.label)} onPress={() => void fillPrompt($, card.also?.command ?? '')}>{card.also.label}</Button>}
        {card.also ? null : <Text size="footnote" dimColor>fills</Text>}
        {card.also ? null : <Text size="footnote" mono>{card.command}</Text>}
        {!card.also?.note ? null : <Text size="footnote" dimColor>{card.also.note}</Text>}
      </Box>
    </Box>
  )
}

// The live stop card under the band's row, or null: none while a survey owns the band. The terminal draws rows, the
// app a bordered card in the /clear offer card's style; each row's Box is keyed `resume-card:<row>`, and the one Button
// `resume-card:resume`. A card that fails to draw drops only itself: the answer's Markdown still shows it.
export function bandResume($: EngineInterface, e: RenderOf<'AbovePrompt'>) {
  try {
    const card = memory.liveResume
    if (card === null || e.props.hasSurvey) return null
    return e.surface === 'terminal' ? resumeTerminal($, e, card, e.props.bodyColumns ?? 120) : resumeApp($, e, card)
  } catch {
    return null
  }
}

function resumeTerminal($: EngineInterface, e: RenderOf<'AbovePrompt'>, card: ResumeCard, columns: number) {
  const { Box, Button, Text } = $.ui.resolve(e)
  const rows = resumeRows(card, columns)
  const draw = (list: typeof rows.head) => list.map(row => (
    <Box key={`resume-card:${row.key}`}>
      <Text>
        {row.parts.map((p, i) => <Text key={`part-${i}`} color={p.color} dimColor={p.isDim} bold={p.isBold}>{p.text}</Text>)}
      </Text>
    </Box>
  ))
  return (
    <Box flexDirection="column">
      {draw(rows.head)}
      <Button key="resume-card:resume" plain label={resumeLabel(card)} onPress={() => void fillPrompt($, card.command)}>
        <Box flexDirection="column">{draw(rows.resume)}</Box>
      </Button>
      {draw(rows.foot)}
    </Box>
  )
}

function resumeApp($: EngineInterface, e: RenderOf<'AbovePrompt'>, card: ResumeCard) {
  const els = $.ui.resolve(e)
  const { Box, Button, Text } = els
  const Svg = 'Svg' in els ? els.Svg : () => null
  const border = card.tone ?? 'subtle'
  const words = (value: string) => spans(value).map((s, i) => <Text key={`span-${i}`} mono={s.isCode} size="footnote">{s.text}</Text>)
  return (
    <Box key="resume-card" flexDirection="column" borderStyle="round" borderColor={border} padding="sm" gap="sm">
      <Box key="resume-card:title" flexDirection="row" gap="sm" alignItems="center">
        <Svg source={resumeBadge(card.tone)} alt={card.tone === 'error' ? 'stopped, something is broken' : card.tone === 'warning' ? 'your move' : 'paused'} width={26} height={26} />
        <Box flexDirection="column">
          <Text weight="semibold">{card.title}</Text>
          <Text size="footnote" dimColor>{resumeSub(card)}</Text>
        </Box>
      </Box>
      {resumeFields(card).map(f => (
        <Box key={`resume-card:${f.key}`} flexDirection="row" gap="sm">
          <Box width={44} flexShrink={0}><Text size="footnote" dimColor>{f.label}</Text></Box>
          <Box flexShrink={1}><Text size="footnote" color={f.isWarning ? 'warning' : undefined}>{words(f.value)}</Text></Box>
        </Box>
      ))}
      {card.ways.map((way, i) => (
        <Box key={`resume-card:way-${i}`} flexDirection="row" gap="sm">
          <Text size="footnote" dimColor>○</Text>
          <Text size="footnote">{words(way)}</Text>
        </Box>
      ))}
      <Box flexDirection="row" flexWrap="wrap" gap="sm" alignItems="center">
        <Button key="resume-card:resume" variant={card.tone === 'error' ? 'secondary' : 'primary'} label={resumeLabel(card)} onPress={() => void fillPrompt($, card.command)}>{card.label}</Button>
        <Text size="footnote" dimColor>{RESUME_TEXT.fills}</Text>
        {card.after ? <Text size="footnote" dimColor>{RESUME_TEXT.then} <Text mono size="footnote">{card.after}</Text></Text> : null}
      </Box>
    </Box>
  )
}
