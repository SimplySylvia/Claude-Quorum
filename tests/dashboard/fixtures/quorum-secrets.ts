// bin/quorum-secrets' pattern lines (its `re[n] =` lines and its `generic =` line), copied as they are: the test kit
// can't read the repo's files, so tests/bin/quorum-secrets.bats checks this copy against the script.
export const SECRETS_PATTERN_LINES = String.raw`
      kind[++n] = "AWS access key ID";   re[n] = "(A3T[A-Z0-9]|AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}"
      kind[++n] = "private key";         re[n] = "-----BEGIN ([A-Z]+ )*PRIVATE KEY( BLOCK)?-----"
      kind[++n] = "GitHub token";        re[n] = "(gh[pousr]_[A-Za-z0-9]{36}[A-Za-z0-9]*|github_pat_[A-Za-z0-9_]{22}[A-Za-z0-9_]*)"
      kind[++n] = "Slack token";         re[n] = "xox[abposr]-[A-Za-z0-9-]{10}[A-Za-z0-9-]*"
      kind[++n] = "Stripe live key";     re[n] = "(sk|rk)_live_[A-Za-z0-9]{20}[A-Za-z0-9]*"
      kind[++n] = "Google API key";      re[n] = "AIza[0-9A-Za-z_-]{35}"
      kind[++n] = "Anthropic API key";   re[n] = "sk-ant-[A-Za-z0-9_-]{20}[A-Za-z0-9_-]*"
      kind[++n] = "OpenAI API key";      re[n] = "sk-(proj-)?[A-Za-z0-9]{32}[A-Za-z0-9]*"
      generic = "(password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)[\"'\'']?[ \t]*[:=][ \t]*[\"'\''][^\"'\'' \t]{12}[^\"'\'' \t]*[\"'\'']"
`
