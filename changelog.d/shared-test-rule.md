### Changed

- **One shared test rule for every stage that asks for a test.** `skills/pipeline-laws/tests.md` says when a new test
  is called for and what it must do: name the change that would make it fail, take its expected value from the spec
  or the defect, assert on behavior or contract wording, and show a failing run. The eval rows and the Spec Improver,
  the planner and the plan template, the builder, the code reviewer and the verifier-voter apply it. Every step that
  starts one of those agents names the file in its prompt, and the five agent files keep one identical fallback
  paragraph for when it can't be read. The plan's Requirement coverage column may now name the rule that rules a test
  out instead of a test. A fix round adds a test only for a behavior defect, never for a wording, style, docs or
  can't-happen finding. A new test that breaks the rule is a `[NIT]` with the Pattern Category
  `Test breaks the shared test rule`, and the voter drops a finding that asks for a test the rule rules out (DROP
  reason (f)). A bug fix still needs its test that fails before the fix, and simplify's keep-list is unchanged.
  `CONTRIBUTING.md` lists this repo's contract kinds and the commands that count a branch's test lines.
