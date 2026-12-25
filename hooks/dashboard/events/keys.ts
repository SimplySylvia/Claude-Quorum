// The c and k keys of the /clear offer card, over an empty terminal prompt.

import { isEmptyText, takeKey } from '../act/clear-offer'
import { CLEAR_KEYS } from '../state/constants'
import type { On } from '../state/constants'
import { offerKeys } from '../state/memory'

export function registerKeys(on: On) {
  // c and k over an empty terminal prompt put the card's two choices in the prompt, while the card shows its keys. A key
  // hook answers within 50 ms and takes the key it answers, so it reads only module state (offerKeys) and
  // never awaits: the press runs after it answers. One hook per key, as an unmatched key raises no wait.
  if (CLEAR_KEYS) {
    on('prompt.edit', async ($, e, next) => {
      const r = await next(e)
      offerKeys.isPromptEmpty = isEmptyText(r.text)
      return r
    }).catch(($, e, next) => next(e))
    on('prompt.change', ($, e, next) => {
      offerKeys.isPromptEmpty = isEmptyText(e.text)
      return next(e)
    }).catch(($, e, next) => next(e))
    on('ui.key', { component: 'Prompt', key: 'c' }, ($, e, next) => takeKey('c', $, e, next)).catch(($, e, next) => next(e))
    on('ui.key', { component: 'Prompt', key: 'k' }, ($, e, next) => takeKey('k', $, e, next)).catch(($, e, next) => next(e))
  }
}
