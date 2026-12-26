# draw

Draws. Each `register…` function adds the hook that draws one place.

| File | What it draws |
|---|---|
| `band.tsx` | The rail above the prompt |
| `cards.tsx` | The `/clear` offer card, the card that offers to go on after a clear, and the stop card |
| `placed.tsx` | The rows placed in the conversation: the divider after a clear, and a placed offer |
| `tool-rows.tsx` | Claude's tool calls: Quorum's own bookkeeping as one line, and the card for a call a guard held back |
| `approval-frame.tsx` | The plan's summary and "your move" above one of Claude's questions |
| `blocks.tsx` | A page's blocks (`model/blocks.ts`), the same way in every panel |
| `task-panes.tsx` | The Quorum pane and the Files pane, which share one render |
| `plan-pane.tsx` | The Plan pane |
| `review-pane.tsx` | The Review pane |
| `diff.tsx` | A file's open diff, under its row and on its own page |
| `files-pages.tsx` | The Files pane's reading order, by-step and one-file pages |
| `page-names.tsx` | The row of page names along the top of a panel |
| `agents-pane.tsx` | The Agents pane |
