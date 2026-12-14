### Fixed

- **The secret guard lets agents work with varlock's `.env.schema`.** Like `.env.example`, it's a committed file
  that declares env vars and holds no real values, so it's no longer treated as a credential file. Only that exact
  name is exempt: `.env.schema.local` is still blocked, and the commit-time scan still checks what a commit adds to
  `.env.schema`.
