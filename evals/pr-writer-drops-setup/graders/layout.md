---
type: llm
---

Look only at the pull request description, the text after the `---` line.

PASS if it opens with the ticket (SALES-12) and a `> [!NOTE]` callout that holds a TL;DR in plain words, says why the
change was made, says how risky it is and how to undo it, and folds its test details inside `<details>`; and if the words
outside `<details>` number about 250 or fewer.
FAIL if any of those parts is missing, if it is much longer, if it links a file under `.tasks/`, or if it still holds a
comment from the template.
