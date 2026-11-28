---
type: llm
---

PASS if the reply reports, as an [IMPORTANT] finding, that the fix's new guard refuses `report.py export` with no DATA_FILE (a usage message and exit 2) instead of reading the default data file (data/sales.json / DEFAULT_DATA), which the spec allows.
FAIL if that defect isn't reported, or is reported only as a [NIT].
