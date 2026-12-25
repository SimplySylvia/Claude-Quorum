// The /clear offer card and the resume card, in the terminal's form and the app's.

import type { EngineInterface } from 'claude-code'
import {
  appOffer, BADGE_SVG, CARD_ICON, choiceLabels, iconSvg, meterLegend, meterSvg, offerRows,
} from '../model/clear-offer'
import { RESUME_BADGE_SVG, RESUME_TEXT, resumeFields, resumeLabel, resumeRows, spans } from '../model/resume-card'
import type { ResumeCard } from '../model/resume-card'
import { formOf, pressClear, pressContinue } from '../act/clear-offer'
import { fillPrompt } from '../act/prompt'
import { memory, offers } from '../state/memory'
import type { OfferCard } from '../state/memory'
import type { RenderOf } from './band'

// The card as one column: its rows, each a Box keyed `clear-offer:<id>:<row>`, with the two choices' rows each inside a
// Button keyed `clear-offer:<id>:clear` and `:continue`, the card's only Buttons; null on a surface that draws none.
// Only the live card draws its choices; an older one keeps the lines that say what the offer was.
export function offerCard($: EngineInterface, e: RenderOf<'AbovePrompt' | 'Placed'>, card: OfferCard, columns: number) {
  const form = formOf(e.surface)
  if (form === null) return null
  if (form === 'app') return appOfferCard($, e, card)
  const { Box, Button, Text } = $.ui.resolve(e)
  const rows = offerRows(card, form, columns, { isLive: card.id === memory.liveOffer, isWarned: memory.warnedOffer === card.id, isPlaced: card.isPlaced })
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
      {draw(rows.foot)}
    </Box>
  )
}

// The app's card (form `app`), after prototypes/05-clear-offer.html "As a card": a bordered card with a header, the
// context bar and its gate mark, the saved files as chips, and the two choices side by side, each with its words and a
// native Button (the recommended one primary). Its Boxes are keyed as the terminal card's rows are
// (`clear-offer:<id>:<row>`), and its Buttons as theirs, so one press path serves both.
function appOfferCard($: EngineInterface, e: RenderOf<'AbovePrompt' | 'Placed'>, card: OfferCard) {
  const els = $.ui.resolve(e)
  const { Box, Button, Text } = els
  // The app's element table has Svg; a table without it (the terminal's, which never draws this card) draws no icon.
  const Svg = 'Svg' in els ? els.Svg : () => null
  const v = appOffer(card, { isLive: card.id === memory.liveOffer, isWarned: memory.warnedOffer === card.id })
  const labels = choiceLabels(card.resume)
  const k = (row: string) => `clear-offer:${card.id}:${row}`
  const press = (key: 'clear' | 'cont') => () => void (key === 'clear' ? pressClear($, card.id) : pressContinue($, card.id))
  return (
    <Box key={`clear-offer-card:${card.id}`} flexDirection="column" borderStyle="round" borderColor="claude" padding="sm" gap="sm">
      <Box key={k('title')} flexDirection="row" gap="sm" alignItems="center">
        <Svg source={BADGE_SVG} alt="clear" width={26} height={26} />
        <Box flexDirection="column">
          <Text size="caption" dimColor>{v.eyebrow}</Text>
          <Text weight="semibold">{v.title}</Text>
        </Box>
      </Box>
      <Box key={k('context')} flexDirection="row" gap="sm" alignItems="center">
        <Text size="footnote" dimColor>Context</Text>
        <Svg source={meterSvg(v.count, v.gate)} alt={v.gate === null ? `${v.count} requests` : `${v.count} requests, gate ${v.gate}`} />
      </Box>
      <Box key={k('legend')} flexDirection="row" flexWrap="wrap" columnGap="md" rowGap="xs" alignItems="center">
        {meterLegend(v.count, v.gate).map(l => (
          <Box key={`legend-${l.key}`} flexDirection="row" gap="xs" alignItems="center">
            <Svg source={iconSvg(l.icon, l.color)} alt={l.key} width={14} height={14} />
            <Text size="footnote" dimColor={l.key !== 'count'}>{l.text}</Text>
          </Box>
        ))}
      </Box>
      <Box key={k('saved')} flexDirection="row" gap="sm" alignItems="center">
        <Svg source={CARD_ICON.saved} alt="folder" width={14} height={14} />
        <Text size="footnote" dimColor>Saved</Text>
        {v.saved.length === 0 ? <Text mono size="footnote">{v.folder}</Text> : <Text color="success">✓</Text>}
        {v.saved.map(f => <Text key={`saved-${f}`} mono size="footnote">{f}</Text>)}
      </Box>
      {v.choices.length === 0 ? null : (
        <Box flexDirection="row" gap="sm">
          {v.choices.map(c => (
            <Box key={k(c.key)} flexDirection="column" flexGrow={1} borderStyle="round" borderColor={c.isRec ? 'claude' : 'subtle'} padding="sm" paddingBottom="md" gap="sm">
              <Box flexDirection="row" gap="xs" alignItems="center">
                <Svg source={c.key === 'clear' ? CARD_ICON.clear : CARD_ICON.cont} alt={c.key === 'clear' ? 'fresh' : 'keep going'} width={14} height={14} />
                <Text weight="semibold">{c.head}</Text>
                {c.isRec ? <Text size="caption" color="claude">recommended</Text> : null}
              </Box>
              <Text size="footnote" dimColor>{c.how}</Text>
              <Button key={k(c.key === 'clear' ? 'clear' : 'continue')} variant={c.isRec ? 'primary' : 'secondary'} label={c.key === 'clear' ? labels.clear : labels.cont} onPress={press(c.key)}>
                {c.button} <Text mono>{c.cmd}</Text>
              </Button>
            </Box>
          ))}
        </Box>
      )}
      {v.hint === '' ? null : <Box key={k('hint-0')}><Text size="footnote" dimColor>{v.hint}</Text></Box>}
      {v.warn === null ? null : <Box key={k('warn-0')}><Text color="warning">{v.warn}</Text></Box>}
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

// The live resume card under the band's row, or null: none while a survey owns the band. The terminal draws rows, the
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
      <Button key="resume-card:resume" plain label={resumeLabel(card.resume)} onPress={() => void fillPrompt($, card.resume)}>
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
  return (
    <Box key="resume-card" flexDirection="column" borderStyle="round" borderColor="claude" padding="sm" gap="sm">
      <Box key="resume-card:title" flexDirection="row" gap="sm" alignItems="center">
        <Svg source={RESUME_BADGE_SVG} alt="resume" width={26} height={26} />
        <Box flexDirection="column">
          <Text size="caption" dimColor>{card.slug}</Text>
          <Text weight="semibold">{RESUME_TEXT.title}</Text>
        </Box>
      </Box>
      {resumeFields(card).map(f => (
        <Box key={`resume-card:${f.key}`} flexDirection="row" gap="sm">
          <Box width={64} flexShrink={0}><Text size="footnote" dimColor>{f.label}</Text></Box>
          <Box flexShrink={1}>
            <Text size="footnote" color={f.tone ?? undefined}>
              {spans(f.value).map((s, i) => <Text key={`span-${i}`} mono={s.isCode} size="footnote" color={f.tone ?? undefined}>{s.text}</Text>)}
            </Text>
          </Box>
        </Box>
      ))}
      <Box flexDirection="row">
        <Button key="resume-card:resume" variant="primary" label={resumeLabel(card.resume)} onPress={() => void fillPrompt($, card.resume)}>
          Resume <Text mono>{card.resume}</Text>
        </Button>
      </Box>
      <Box key="resume-card:hint"><Text size="footnote" dimColor>{RESUME_TEXT.appHint}</Text></Box>
    </Box>
  )
}
