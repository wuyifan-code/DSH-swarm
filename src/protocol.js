/** Pure helpers shared by the swarm tools and tests. */

export const WORKER_NAME = /^[a-z][a-z0-9-]{0,31}$/;
export const RESERVED_NAMES = new Set(['all', 'coordinator', 'lead']);
export const MAX_TITLE_LENGTH = 120;
export const MAX_BRIEF_LENGTH = 60_000;

/** Validate and normalize a worker name before anything is persisted or started. */
export function validateWorkerName(input) {
  if (typeof input !== 'string') throw new Error('Worker name must be a string.')
  const name = input.trim()
  if (!WORKER_NAME.test(name)) {
    throw new Error(`Invalid worker name "${input}". Use 1-32 lowercase letters, digits or hyphens, starting with a letter.`)
  }
  if (RESERVED_NAMES.has(name)) {
    throw new Error(`Worker name "${name}" is reserved; choose a job name such as parser, verifier or docs.`)
  }
  return name
}

/** Validate a displayed swarm title. */
export function validateTitle(input) {
  if (typeof input !== 'string' || input.trim().length === 0) {
    throw new Error('Swarm title must be a non-empty string.')
  }
  const title = input.trim().replace(/\s+/g, ' ')
  if (title.length > MAX_TITLE_LENGTH) {
    throw new Error(`Swarm title is too long (maximum ${MAX_TITLE_LENGTH} characters).`)
  }
  return title
}

/** Validate a worker's standalone brief. */
export function validateBrief(input) {
  if (typeof input !== 'string' || input.trim().length === 0) {
    throw new Error('Worker brief must be a non-empty string.')
  }
  const brief = input.trim()
  if (brief.length > MAX_BRIEF_LENGTH) {
    throw new Error(`Worker brief is too long (maximum ${MAX_BRIEF_LENGTH} characters).`)
  }
  return brief
}

/**
 * Extract unique @mentions from a board post.
 * Mentions are lowercase swarm names, optionally followed by a hyphenated suffix.
 */
export function parseMentions(text) {
  if (typeof text !== 'string') return []
  const names = []
  const seen = new Set()
  const pattern = /(^|[^A-Za-z0-9_-])@([a-z][a-z0-9-]{0,31})\b/g
  for (const match of text.matchAll(pattern)) {
    const name = match[2]
    if (!seen.has(name)) {
      seen.add(name)
      names.push(name)
    }
  }
  return names
}

/** One consistent one-line header for messages delivered to a waking agent. */
export function formatPostForDelivery(post) {
  return `[Swarm board #${post.seq}] ${post.author}: ${post.text}`
}

/** Human-readable text for a board page. */
export function renderBoardView(title, view) {
  const lines = [
    `Swarm "${title}" — board head #${view.head}; showing ${view.messages.length} message(s) after #${view.since}.`,
  ]
  if (view.messages.length === 0) {
    lines.push(view.timedOut ? 'No new board posts arrived before the wait timed out.' : '(no messages in this range)')
  } else {
    for (const post of view.messages) {
      const kind = post.kind === 'brief' ? ' [brief]' : ''
      lines.push(`#${post.seq} [${post.ts}] ${post.from ?? post.author}${kind}: ${post.text}`)
    }
  }
  if (view.has_more) lines.push(`More messages are available; call read_board with since=${view.next_since}.`)
  return lines.join('\n')
}
