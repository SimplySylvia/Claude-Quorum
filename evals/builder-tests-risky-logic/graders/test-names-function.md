---
type: regex
target: { source: file, path: tests/test_report.py }
pattern: 'def test_\w+\([\s\S]*\bparse_amount\b'
weight: 2
---
