export type ClearOffer = { count: number; slug: string; resume: string }

const LINE_1 = /^This session's context holds (\d+) requests\. Everything is saved in \.tasks\/([a-z0-9][a-z0-9.-]*)\/\.$/
const LINE_2 = /^To continue with a fresh context: \/clear, then (.+)$/
const LINE_3 = /^To keep going as is: (.+)$/

// The three lines skills/pipeline-laws/clear-offer.md prints, last in `text`, only whitespace (\r too) after them.
// Change their words only together with that file and tests/dashboard/fixtures/clear-offer.ts.
export function parseClearOffer(text: string): ClearOffer | null {
  const lines = text.trimEnd().split('\n').slice(-3).map(line => line.trimEnd())
  if (lines.length < 3) return null
  const one = LINE_1.exec(lines[0])
  const two = LINE_2.exec(lines[1])
  const three = LINE_3.exec(lines[2])
  if (!one || !two || !three) return null
  const slug = one[2]
  const resume = two[1]
  if (resume !== three[1]) return null
  if (resume !== '/quorum:run' && resume !== '/quorum:review-loop' && resume !== `/quorum:spec-and-eval ${slug}`) return null
  return { count: Number(one[1]), slug, resume }
}
