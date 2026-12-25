// The rows the engine placed in the conversation: the divider after a clear, and a /clear offer.

import { clearedParts, clearedRoom } from '../model/cleared'
import { fit } from '../model/tree'
import { placedKeysShown } from '../act/clear-offer'
import { getCleared } from '../state/atoms'
import { OWN } from '../state/constants'
import type { On } from '../state/constants'
import { memory, offerKeys, offers } from '../state/memory'
import { offerCard } from './cards'

export function registerPlaced(on: On) {
  // The row `$.ui.place` made for the cleared divider: empty on the terminal, which shows the hook's line instead,
  // and on an app surface the rule, the glyph, the record's line and a rule, drawn from the `cleared` atom alone.
  on('ui.render', { component: 'Placed' }, async ($, e, next) => {
    const id = await $.session.id().catch(() => '')
    if (e.props.plugin !== OWN || e.props.id !== `cleared-${id}`) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    if (e.surface === 'terminal') return <Box />
    const shown = await getCleared($)
    if (shown === null || shown.session !== id) return next(e)
    const columns = e.viewport?.columns
    const rule = (key: string) => (
      <Box key={key} flexGrow={1} flexShrink={1} minWidth={3}><Text color="claude" wrap="clip">{'─'.repeat(columns ?? 120)}</Text></Box>
    )
    return (
      <Box flexDirection="row" gap={1}>
        {rule('rule-l')}
        <Text color="claude">⌫</Text>
        <Box flexShrink={0}>
          <Text wrap="truncate-end" maxLines={1}>
            {fit(clearedParts(shown.record), clearedRoom(columns)).map((p, i) => (
              <Text key={`part-${i}`} color={p.color} bold={p.bold} mono={p.mono}>{p.text}</Text>
            ))}
          </Text>
        </Box>
        {rule('rule-r')}
      </Box>
    )
  })

  // The /clear offer's row the engine placed (`clear-offer-<id>`): the card of that offer, drawn the whole width of the
  // terminal as the row can't know a docked pane's. Any other row is left to the hooks that know it.
  on('ui.render', { component: 'Placed' }, async ($, e, next) => {
    const id = e.props.plugin === OWN ? /^clear-offer-(\d+)$/.exec(e.props.id)?.[1] : undefined
    const card = id === undefined ? undefined : offers.get(Number(id))
    // The keys show while the live card's row is in the viewport (an absent `onScreen` is the surface not saying).
    const shown = card ? placedKeysShown(e.surface, card.id === memory.liveOffer, e.props.onScreen) : null
    if (shown !== null) offerKeys.keysShown = shown
    return (card && offerCard($, e, card, e.viewport?.columns ?? 80)) ?? next(e)
  }).catch(($, e, next) => next(e))
}
