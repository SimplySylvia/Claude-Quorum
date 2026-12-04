## Verification Commands
<!-- Managed by /quorum:init-pipeline. Keep in sync with .claude/hooks/verify-completion.sh, which runs the fast checks. -->
- **Setup:** {{SETUP}}
- **Build:** {{BUILD}}
- **Typecheck:** {{TYPECHECK}}
- **Lint:** {{LINT}}
- **Test:** {{TEST}}
- **Dev / start:** {{DEV}}

## Code Review & Verification Standards
Code reviews in this repo follow REVIEW.md at the repo root: the failure modes this codebase is prone to, the severity tags the review tooling reads, and the rules learned from earlier reviews. Read it before reviewing.
