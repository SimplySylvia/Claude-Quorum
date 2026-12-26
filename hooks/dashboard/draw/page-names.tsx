// The row of page names along the top of a panel.

import type { EngineInterface } from 'claude-code'
import type { Page } from '../model/page-names'

type Kit = ReturnType<EngineInterface['ui']['resolve']>

// The names, the one shown in bold, under the key `<prefix>:nav`; a name's button is `<prefix>page-<id>`.
export function drawPageNames(kit: Kit, prefix: string, pages: Page[], shown: string, pick: (id: string) => void) {
  const { Box, Button, Text } = kit
  return (
    <Box key={`${prefix}:nav`} flexDirection="row" flexWrap="wrap" columnGap={2}>
      {pages.map(x => {
        const isShown = x.id === shown
        return (
          <Box key={`${prefix}name-${x.id}`}>
            <Button key={`${prefix}page-${x.id}`} plain hover={{ color: 'claude' }} label={`${x.title}${isShown ? ', shown' : ''}`} onPress={() => pick(x.id)}>
              <Text bold={isShown} color={isShown ? 'claude' : undefined} dimColor={!isShown}>{x.title}{x.count ? ` ${x.count}` : ''}</Text>
            </Button>
          </Box>
        )
      })}
    </Box>
  )
}
