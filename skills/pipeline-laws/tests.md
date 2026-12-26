# The shared test rule

Every new test is held to this rule, whoever specs it, plans it, writes it, reviews it or votes on a finding about
it. The rules are numbered, and stages cite them by number ("rule 4", "rule 7"), so the numbers don't change.

1. **The bar every new test meets.** A new test:
   (a) names the production change that would make it fail;
   (b) takes its expected value from the spec, or from the defect it names, never from the code;
   (c) asserts on behavior (exit code, output and return values, UI or DOM state, HTTP responses, files or stored
   rows) or on contract wording;
   (d) covers one behavior.
   A test that can't name the change that would make it fail is not written.
2. **Only contract wording is pinned.** Contract wording is text another program parses, or a value two files must
   share. Nothing else may be pinned. A paragraph copied on purpose into several files may get one test that the
   copies are identical; that is the only exception, and it allows no pins of phrases inside the paragraph. The rule
   applies to each assertion, not to the test as a whole.
3. **Prose behavior gets no text pin.** Behavior written in prose instructions is not checked by pinning its words.
   Where a wrong reading would lose work or ship a defect, the spec adds a check graded on what the agent does,
   where the repo has a way to run one (an eval).
4. **A fix round tests only behavior defects.** A fix round adds a test only for a behavior defect. An input that
   really reaches the code and crashes it or gives a wrong result is a behavior defect, even when the spec doesn't
   name it. Wording, style, docs and can't-happen cases get no test. New risky logic still leaves a test that
   meets rule 1. Risky logic is one of these five kinds:
   a branch, a loop, a parser, money, security
   Money means arithmetic on money; security means a security check.
5. **Row first.** A new case of a behavior that already has a table-driven test is a row in that table. A new test
   is only for a new behavior.
6. **No number.** There is no cap, ratio or coverage target for tests.
7. **Every new test shows a failing run,** in the cheapest way: a run before its code exists, or else one
   break-and-restore of the change it names, which is never committed. Whoever writes the test quotes the line of
   that run's output that gives the reason it failed. This holds in fix rounds too. A bug fix still needs its test
   that fails before the fix.
8. **Pick the kind of test by what could break.** Before writing an example test, check these three. Use the first
   that fits, with the test tools the repo already has; add no library for it without the user's yes.
   (a) **End to end**, when the requirement is something a user or a caller does across more than one part: run the
   real command, page or request, and stub only what is outside the repo.
   (b) **Generated inputs**, when a parser, a conversion or arithmetic must hold for every input: state what is
   always true (reading back what was written gives the same value, the parts add up to the total) and check it on
   many generated inputs, from a fixed seed. Print the input that fails.
   (c) **Old against new**, when code is moved or rewritten and its behavior must not change: run both versions on
   the same inputs and compare the results. Its expected value is the old version's output, which the spec says to
   keep, so rule 1(b) holds. Remove the old version once the comparison has passed.
   When none fits, an example test is right. A test of another kind is a finding only when it would miss a break
   that the fitting kind catches; the finding names that break.
