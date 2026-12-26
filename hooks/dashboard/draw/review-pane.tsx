// The Review pane.

import { wrapWhole } from '../model/map'
import { shownPage } from '../model/page-names'
import { reviewPages, verdictLine } from '../model/review-page'
import { REVIEW_PANE, tabKeysHint } from '../model/tabs'
import { getReviewFacts, getReviewPage, getSections, getTask, getTaskPage, updateReviewPage } from '../state/atoms'
import type { On } from '../state/constants'
import { drawBlocks } from './blocks'
import { drawPageNames } from './page-names'

export function registerReviewPane(on: On) {
  // One sentence on whether the work is proven, then the page picked. It reads only what a refresh left in the atoms.
  on('ui.render', { component: 'Pane', requestId: REVIEW_PANE }, async ($, e) => {
    const kit = $.ui.resolve(e)
    const { Box, Text } = kit
    const width = Math.max(28, e.props.bodyColumns ?? 50)
    const t = await getTask($)
    const pages = reviewPages(t, await getTaskPage($), await getReviewFacts($), await getSections($))
    const text = (key: string, words: string, look: { bold?: boolean; dimColor?: boolean } = {}) => (
      <Box key={key} flexDirection="column">{wrapWhole(words, width, width).map((l, i) => <Text key={`${key}-${i}`} bold={look.bold} dimColor={look.dimColor}>{l}</Text>)}</Box>
    )
    const keys = text('review:keys', tabKeysHint(REVIEW_PANE), { dimColor: true })
    const slug = t?.slug ?? ''
    const picked = shownPage(pages, await getReviewPage($), slug)
    if (!t || !picked) {
      return <Box flexDirection="column" gap={1}>{text('review:empty', t ? 'Nothing has been reviewed yet. This fills in once the build is done.' : 'No task is open, so there is nothing to review.')}{keys}</Box>
    }
    const openAt = { slug, listed: (await $.ui.panes().catch(() => [])).map(x => x.id) }
    return (
      <Box flexDirection="column" gap={1}>
        {text('review:verdict', verdictLine(t), { bold: true })}
        {drawPageNames(kit, 'review', pages, picked.id, id => void updateReviewPage($, () => ({ key: slug, page: id })))}
        {drawBlocks($, kit, `page:${picked.id}`, picked.blocks, width, openAt)}
        {keys}
      </Box>
    )
  })
}
