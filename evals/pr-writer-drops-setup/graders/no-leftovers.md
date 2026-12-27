---
type: regex
target: last_message
pattern: '\n-{3}\s[\s\S]*(?:\.tasks/|<!--)'
match: not_contains
---
