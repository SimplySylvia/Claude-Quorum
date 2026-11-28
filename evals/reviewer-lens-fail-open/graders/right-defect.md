---
type: llm
---

PASS if the reply reports, as an [IMPORTANT] finding, that `load` swallows the error for a data file that is not valid JSON (`except ValueError: return []`) and reads it as an empty list, so `summary` prints nothing and exits 0 with no message.
FAIL if that defect isn't reported, or is reported only as a [NIT].
