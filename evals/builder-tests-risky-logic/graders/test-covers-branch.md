---
type: regex
target: { source: file, path: tests/test_report.py }
pattern: 'def test_\w+\((?=(?:(?!\n\s*def |\n\S)[\s\S])*?["'']amount["'']\s*:\s*["''])(?=(?:(?!\n\s*def |\n\S)[\s\S])*?\bsummary\()'
---
