// The command skills and what the person typed: the `/quorum:*` skills that only a typed command starts, one name
// form both the `prompt.submit` and `skill.prompt` hooks key the skill record by, a typed command's name and masked
// arguments, the `The request:` span a skill's text holds, and a tool call's words. No `$` here, so tests can call
// it directly.

import type { PromptSubmitInput } from 'claude-code'

import { MASKED, mask } from './mask'
import { cutEnd } from './tree'

// The skills whose SKILL.md has `disable-model-invocation: true`, as `quorum:<folder>`. Keep it in step with
// skills/: tests/dashboard/skill.test.ts checks it.
export const COMMAND_SKILLS: readonly string[] = [
  'blind-test', 'build', 'codify-lesson', 'init-pipeline', 'map', 'plan', 'pr-draft', 'research', 'retro', 'review',
  'review-loop', 'run', 'simplify', 'simplify-diff', 'spec-and-eval',
].map(s => `quorum:${s}`)

// The most cells a tool call's words take.
export const TOOL_WORDS_CELLS = 200

// Where a typed prompt may start the first-word fallback: the person's own Enter, the bridge, or the SDK host.
const TYPED_ORIGINS = new Set(['composer', 'bridge', 'sdk'])

// `name` with one leading `/` dropped, and `quorum:` added when the plugin is Quorum and the name has no `:`.
export function normalizeSkill(name: string, pluginName?: string): string {
  const bare = name.startsWith('/') ? name.slice(1) : name
  return pluginName === 'quorum' && !bare.includes(':') ? `quorum:${bare}` : bare
}

// The command skill a submission runs, with its masked arguments, or null. With no `e.command`, the text's first
// word names it, only for a prompt the person typed that isn't meta; that word must carry `quorum:`.
export function typedCommand(e: Pick<PromptSubmitInput, 'text' | 'command' | 'origin' | 'isMeta'>): { name: string; args: string } | null {
  if (e.command) {
    const name = normalizeSkill(e.command.name)
    return COMMAND_SKILLS.includes(name) ? { name, args: mask(e.command.args ?? '') } : null
  }
  if (!TYPED_ORIGINS.has(e.origin.kind) || e.isMeta) return null
  const m = /^\s*(\S+)([\s\S]*)$/.exec(e.text)
  if (!m) return null
  const name = normalizeSkill(m[1]!)
  return COMMAND_SKILLS.includes(name) ? { name, args: mask(m[2]!.trim()) } : null
}

// The masked span of the first `` The request: `…` `` in a skill's text, or ''.
export function requestArgs(text: string): string {
  const m = /The request: `([^`]*)`/.exec(text)
  return m ? mask(m[1]!) : ''
}

// Keys of a tool call that aren't its arguments.
const NOT_ARGS = new Set(['tool', 'tool_use_id', 'consent', 'agentId', 'requestMeta'])
// An argument whose key names a secret: its whole value is masked, since the mask's name rules never see the key.
const SECRET_KEY = /token|key|secret|password|auth/i

// A tool call's name and its first string argument, masked, then cut to TOOL_WORDS_CELLS cells. The mask runs before
// the cut, so a cut never leaves part of a secret its pattern no longer matches.
export function toolWords(e: Record<string, unknown>): string {
  const arg = Object.entries(e).find(([k, v]) => !NOT_ARGS.has(k) && typeof v === 'string')
  const value = arg ? (SECRET_KEY.test(arg[0]) ? MASKED : (arg[1] as string)) : ''
  const words = [typeof e.tool === 'string' ? e.tool : '', value].filter(Boolean).join(' ')
  return cutEnd(mask(words), TOOL_WORDS_CELLS)
}
