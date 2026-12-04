// plan.html's page code. bin/quorum-render-plan inlines it after hooks/dashboard/plan-md.js in one module script
// element, so plan-md.js's functions are in scope here. It reads the task's files from the plan-data JSON block and
// builds the Plan view as the dashboard does (hooks/dashboard/register.tsx), a missing file read as '' before any
// reader sees it. Every string goes into the page as text.

const data = JSON.parse(document.getElementById('plan-data').textContent)

const view = planViewOf({
  slug: data.slug,
  plan: data.plan ?? '',
  rd: data.rd ?? '',
  ticket: data.ticket,
  files: parseFileList(data.files ?? '')?.files ?? null,
  requirements: parseRequirements(data.rd ?? ''),
  rounds: data.survivors.map(s => ({ n: s.round, survivors: s.text })),
  current: data.current,
  roots: data.roots,
})

const pageTitle = view.plan.title === '' ? `Plan: ${data.slug}` : view.plan.title
document.getElementById('title').textContent = pageTitle
document.title = pageTitle
