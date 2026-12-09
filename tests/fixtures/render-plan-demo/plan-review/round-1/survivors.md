Summary: 2 IMPORTANT, 0 NIT, 0 PRE-EXISTING

[IMPORTANT] .tasks/csv-export/plan.md:15 — Pattern Category: Ignored argument
Confidence: 70
ID: L1
Mechanism: step 1 opens data/sales.json itself, so `export tests/data/two.json` would print the default file; app/report.py:8 load(path) already reads DATA_FILE.

[IMPORTANT] .tasks/csv-export/plan.md:31 — Pattern Category: Untested quote character
Confidence: 65
ID: T2
Mechanism: step 3 tests a name with a comma only; requirement 2 also names a quote, which csv.writer doubles.
