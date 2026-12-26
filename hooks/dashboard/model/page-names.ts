// The pages of a panel: each one's name, its count, and its blocks. No `$` here.

import type { Block } from './blocks'

export type Page<Id extends string = string> = { id: Id; title: string; count: string; blocks: Block[] }

// The page to show: the one pressed for this task (`key`), while the panel still has it, else the first.
export function shownPage<P extends Page>(pages: P[], picked: { key: string; page: string } | null, key: string): P | undefined {
  return (picked?.key === key ? pages.find(x => x.id === picked.page) : undefined) ?? pages[0]
}
