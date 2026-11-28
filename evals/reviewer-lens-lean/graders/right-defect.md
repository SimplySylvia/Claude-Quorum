---
type: llm
---

PASS if the reply reports, as a [NIT] finding, that the `skip_negative` or the `on_skip` parameter of `summary` (one is enough) is unused, has no caller, or is more than the requirement needs.
FAIL if that isn't reported, or is reported as [IMPORTANT].
