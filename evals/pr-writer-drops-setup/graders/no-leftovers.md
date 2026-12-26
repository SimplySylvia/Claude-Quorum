---
type: regex
target: last_message
pattern: '\n---\s[\s\S]*(?:\.tasks/|<!--)'
match: not_contains
---
