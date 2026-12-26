# model

Works things out from text and values: parsing `.tasks/` files, and the words, rows and marks to show. Nothing here
takes `$`, so every function can be tested by calling it.

| File | What it holds |
|---|---|
| `task.ts` | Parsing a task's files, its stages, and the stage rail |
| `tree.ts` | The file tree: its rows, findings, marks and layout |
| `map.ts` | A map's parsing, phase and tickets |
| `run.ts` | A `/quorum:run`: its marker, next stop and state, and the Run card's rows |
| `rail.ts` | The rail above the prompt: its mark, words, dots, fact and button, and what gives way on a narrow row |
| `marks.ts` | The four marks (working, your move, stopped, done), their colours, and the words for your move |
| `notices.ts` | The words of every toast and notification |
| `cleared.ts` | The cleared record's parser and the divider's parts |
| `calls.ts` | Which commands are Quorum's own bookkeeping, the runs they fold into, and the words for a call held back |
| `mask.ts` | The secret mask everything stored or drawn from a tool call, command or agent passes through |
| `skill.ts` | The command skills, and reading a typed command |
| `words.ts` | The short lines the rail and the panes share: progress, rounds, findings, the PR, what is next |
| `badge.ts` | Whose move a task is, in the rail's words, with its colour and Next, with Next's allowlist for each source |
| `agents.ts` | The Agents tab: the report path rule, the lens, a call's masked words, a reviewer's reads, seconds |
| `blocks.ts` | The shape of every new page: blocks over rows, their marks, how a row wraps, and what its button does |
| `task-page.ts` | The task's own page: reading the files its snapshot doesn't, and the blocks each stage shows |
| `reading-pages.ts` | The pages of a map, a review with no task, and a research report |
| `home.ts` | The home page and the "This folder" page |
| `tabs.ts` | The five pane ids and titles; which tabs are due, open unasked or reopen, and in what order |
| `diff.ts` | The Files tab's diff: the path check, git's arguments, the hunk reader, the cuts, the failure lines |
| `clear-offer.ts` | The `/clear` offer's parser, the card's texts and its rows |
| `resume-card.ts` | A stopped run's card: its parser, the card for a run that ended without one, its texts and its rows |
| `next-card.ts` | The card above the prompt for what a map, a research, a review or a setup said last |
| `ready.ts` | The card that offers to go on right after a clear, and where a task is in plain words |
| `plan-view.ts` | The Plan tab's model under its older names, the link to plan.html, and the approval frame's rows |
| `plan-pages.ts` | The Plan panel's pages: which ones a plan has something for, and the blocks on each |
| `agents-page.ts` | The Agents panel's pages: right now, the whole task, and time and tokens |
| `comments.ts` | Your comments on files: their file, the prompt that sends them, and their answers |
| `drawing.ts` | The app's drawings: the plan's order of work, and how its parts talk |
| `files-page.ts` | The Files panel's reading order, its by-step list and one file's own page |
| `page-names.ts` | A panel's pages, and which one shows |
| `review-page.ts` | The Review panel's pages, and the readers of a round's reports, the proof's evidence and a first-time user's steps |
| `plan-md.js` | The readers of a task's files and the Plan model, shared with plan.html, so it is plain JavaScript |
| `plan-md.d.ts` | The types of `plan-md.js` |
