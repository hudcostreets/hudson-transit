/** Daily watch for NYMTC's 2025 Hub Bound Travel report (the Worker's cron trigger).
 *
 * Quiet days stay quiet: until the report appears, one "Watching NYMTC…" thread in
 * #hbt-data-bot holds a running log, and each check adds a line to it and bumps the
 * OP's "Polled Nx, last …". Both are edits, which notify no one. Anything worth
 * noticing is a new top-level post: the report appearing (🚀; later runs do nothing),
 * or a check that failed (⚠️). Posts never unfurl links.
 *
 * A post's status emoji (⏳ watching, 🚀 published, ⚠️ couldn't check) is its sender
 * avatar; log replies keep the app's icon.
 *
 * The watcher keeps its own state (`WatchState`: its thread, poll count and log), in R2
 * at `WATCH_STATE_KEY`, and thrds' `sync` makes the thread match it. Nothing is found by
 * reading the channel, so other posts there can't hide the thread. */

import { SlackApiError, type Msg, type MsgLike, type SlackClient } from '@open-athena/thrds'

export const NYMTC_URL = 'https://www.nymtc.org/hub-bound-travel'
export const WATCH_MARKER = 'Watching NYMTC for 2025 HBT report'
export const FOUND_MARKER = 'NYMTC 2025 Hub Bound Travel report'

// Separators seen between words in the page's anchor text and file URLs:
// spaces, `&nbsp;`, URL-encoded spaces, `_`, `-`.
const SEP = String.raw`(?:\s|&nbsp;|%20|[_-])`

/** The 2025 report, as anchor text ("2025 Hub Bound Travel Report", "2025 Hub
 * Bound Excel Tables") or a file name ("2025 Hub Bound Report.pdf",
 * "DM_TDS_Hub_Bound_Travel_2025.zip", "HUBBOUND2025.zip"). A bare "2025 Hub
 * Bound" folder name doesn't count: the old site's 2025 folder held the 2024 report. */
export const FOUND_RE = new RegExp(
  `2025${SEP}+Hub${SEP}*Bound${SEP}+(?:Travel|Report|Excel|Tables|Data)` +
  `|Hub${SEP}*Bound${SEP}*(?:Travel${SEP}*)?2025`,
  'i',
)

/** The newest report the page should list. If it doesn't, the page moved or
 * changed shape, and "no 2025 report" means nothing: say so instead. */
export const LATEST_KNOWN_RE = new RegExp(`2024${SEP}+Hub${SEP}*Bound`, 'i')

export type PageCheck =
  | { kind: 'found', match: string }
  | { kind: 'absent' }
  | { kind: 'unrecognized' }

export function checkPage(html: string): PageCheck {
  const m = html.match(FOUND_RE)
  if (m) return { kind: 'found', match: m[0] }
  return LATEST_KNOWN_RE.test(html) ? { kind: 'absent' } : { kind: 'unrecognized' }
}

/** e.g. "Dec 13, 7:00 AM" (ET). ICU puts a narrow no-break space before AM/PM. */
export function etLabel(date: Date): string {
  return date.toLocaleString('en-US', {
    timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }).replace(/\u202f/g, ' ')
}

export const watchOp = (polls: number, now: Date): Msg => ({
  iconEmoji: ':hourglass_flowing_sand:',
  text: `${WATCH_MARKER}. Polled ${polls}x, last ${etLabel(now)} :thread:`,
})

/** Slack's text escapes, for text that isn't markup (an error message). */
const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export type Check = PageCheck | { kind: 'error', error: string }

/** A log line: no links, so an edit can't unfurl anything. */
export function logLine(check: Check, now: Date): string {
  const label = etLabel(now)
  switch (check.kind) {
    case 'absent': return `${label} · no report`
    case 'unrecognized': return `${label} · page doesn't list the 2024 report`
    case 'error': return `${label} · couldn't check: ${esc(check.error)}`
    case 'found': throw new Error('a found report gets a top-level post, not a log line')
  }
}

/** Past this, the next line starts a new log reply (Slack suggests ≤4,000 characters). */
export const LOG_MAX = 3000

/** The log's lines, in order, packed into replies of at most `LOG_MAX` characters. A new line changes only the last
 *  reply, or starts one. */
export function logReplies(lines: readonly string[]): string[] {
  const replies: string[] = []
  for (const line of lines) {
    const last = replies.at(-1)
    if (last !== undefined && last.length + 1 + line.length <= LOG_MAX) replies[replies.length - 1] = `${last}\n${line}`
    else replies.push(line)
  }
  return replies
}

const PAGE_LINK = `<${NYMTC_URL}|NYMTC's Hub Bound Travel page>`

export function alert(check: Check, now: Date): Msg | undefined {
  const when = etLabel(now)
  switch (check.kind) {
    case 'error': return { iconEmoji: ':warning:', text: `Couldn't check ${PAGE_LINK} (${when}): ${esc(check.error)}` }
    case 'unrecognized': return { iconEmoji: ':warning:', text: `${PAGE_LINK} doesn't list the 2024 report anymore (${when}), so the watcher can't tell whether 2025 is out. The page may have moved.` }
    default: return undefined
  }
}

export type PollResult =
  | { action: 'already-announced' }
  | { action: 'announced', match: string }
  | { action: 'logged', thread: string, polls: number, check: string, alertTs?: string }

/** What the watcher keeps between runs. */
export interface WatchState {
  /** The "Watching NYMTC…" thread's `ts` (none until its first post) */
  thread?: string
  polls: number
  /** One line per check, oldest first */
  log: string[]
  /** The 🚀 post's `ts`, once the report appeared: later runs do nothing */
  announced?: string
}

export const NEW_WATCH: WatchState = { polls: 0, log: [] }

/** Where the scheduled handler keeps `WatchState`, in `HBT_BUCKET` (outside `/files`' public prefixes) */
export const WATCH_STATE_KEY = 'state/nymtc-watch.json'

/** The Slack calls `poll` makes. */
export interface WatchSlack {
  /** Post `msg` at the top level; returns its `ts`. */
  post(msg: Msg): Promise<string>
  /** Make thread `thread` (a new one when absent) hold `messages`, the first as its parent; returns the parent's `ts`. */
  sync(messages: MsgLike[], thread?: string): Promise<string>
}

/** `WatchSlack` on a thrds client. A thread that's gone (deleted in Slack) starts over as a new one. */
export function watchSlack(client: Pick<SlackClient, 'post' | 'sync'>): WatchSlack {
  return {
    post: async msg => (await client.post(msg)).id,
    async sync(messages, thread) {
      if (thread === undefined) return (await client.sync({ messages })).threadId
      try {
        return (await client.sync({ messages }, { threadTs: thread })).threadId
      } catch (e) {
        if (e instanceof SlackApiError && e.code === 'thread_not_found') return (await client.sync({ messages })).threadId
        throw e
      }
    },
  }
}

/** Check the page, post what's worth noticing, and log the check in the watch thread. Returns the new state, for the
 *  caller to keep. */
export async function poll({ slack, state, fetchPage, now }: {
  slack: WatchSlack
  state: WatchState
  fetchPage: () => Promise<string>
  now: Date
}): Promise<{ result: PollResult, state: WatchState }> {
  if (state.announced !== undefined) return { result: { action: 'already-announced' }, state }

  let check: Check
  try {
    check = checkPage(await fetchPage())
  } catch (e) {
    check = { kind: 'error', error: e instanceof Error ? e.message : String(e) }
  }
  if (check.kind === 'found') {
    const announced = await slack.post({
      iconEmoji: ':rocket:',
      text: `*${FOUND_MARKER}* appears to be published! <${NYMTC_URL}|The page> mentions \`${check.match}\`.`,
    })
    return { result: { action: 'announced', match: check.match }, state: { ...state, announced } }
  }

  const alertPost = alert(check, now)
  const alertTs = alertPost && await slack.post(alertPost)
  const polls = state.polls + 1
  const log = [...state.log, logLine(check, now)]
  const thread = await slack.sync([watchOp(polls, now), ...logReplies(log)], state.thread)
  return {
    result: { action: 'logged', thread, polls, check: check.kind, ...(alertTs ? { alertTs } : {}) },
    state: { thread, polls, log },
  }
}

export async function fetchNymtcPage(fetcher: typeof fetch = fetch): Promise<string> {
  const res = await fetcher(NYMTC_URL, { headers: { 'User-Agent': 'hbt.hccs.dev NYMTC report watcher' } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.text()
}
