/** Daily watch for NYMTC's 2025 Hub Bound Travel report (the Worker's cron trigger).
 *
 * Quiet days stay quiet: until the report appears, one "Watching NYMTC…" thread in
 * #hbt-data-bot holds a running log reply, and each check appends a line to it and
 * bumps the OP's "Polled Nx, last …". Both are edits, which notify no one. Anything
 * worth noticing is a new top-level post: the report appearing (🚀; later runs see
 * that post and do nothing), or a check that failed (⚠️). Posts never unfurl links.
 *
 * A post's status emoji (⏳ watching, 🚀 published, ⚠️ couldn't check) is its sender
 * avatar, rather than leading its text; log replies keep the app's icon.
 *
 * All state lives in the channel: messages are matched by the app's own `bot_id`
 * (`auth.test`), so threads another app posted (Crash Bot, before HBT had its own
 * app) are ignored rather than failing `chat.update` with `cant_update_message`. */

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

export interface SlackMessage {
  ts: string
  text?: string
  bot_id?: string
  reply_count?: number
  latest_reply?: string
}

/** One Slack Web API call: form-encoded POST (every method accepts it), throwing
 * on `ok: false`. `auth.test` results also get `scopes`, from the `x-oauth-scopes`
 * response header. */
export type SlackCall = (method: string, args?: Record<string, string | number>) => Promise<Record<string, unknown>>

export function slackCall(token: string, fetcher: typeof fetch = fetch): SlackCall {
  return async (method, args = {}) => {
    const body = new URLSearchParams(Object.entries(args).map(([k, v]) => [k, String(v)]))
    const res = await fetcher(`https://slack.com/api/${method}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body,
    })
    const json = await res.json() as Record<string, unknown>
    if (!json.ok) throw new Error(`Slack ${method}: ${json.error ?? res.status}`)
    if (method === 'auth.test') json.scopes = (res.headers.get('x-oauth-scopes') ?? '').split(',').filter(Boolean)
    return json
  }
}

/** e.g. "Dec 13, 7:00 AM" (ET). ICU puts a narrow no-break space before AM/PM. */
export function etLabel(date: Date): string {
  return date.toLocaleString('en-US', {
    timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }).replace(/\u202f/g, ' ')
}

/** A post's text, and the emoji that marks its status. */
export interface Post {
  emoji?: string
  text: string
}

/** Message fields for `post`. A status emoji is the sender avatar (`icon_emoji`) when
 * the token has `chat:write.customize`; else it leads the text. */
export function postFields({ emoji, text }: Post, canCustomize: boolean): Record<string, string> {
  if (!emoji) return { text }
  return canCustomize ? { text, icon_emoji: emoji } : { text: `${emoji} ${text}` }
}

export const POLLED_RE = /Polled (\d+)x/

export const watchOp = (polls: number, now: Date): Post => ({
  emoji: ':hourglass_flowing_sand:',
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

export const LOG_LINE_RE = /^[A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d{2} [AP]M · /
export const isLog = (text: string) => text.split('\n').every(line => LOG_LINE_RE.test(line))
/** Past this, the next line starts a new log reply (Slack suggests ≤4,000 characters). */
export const LOG_MAX = 3000

const PAGE_LINK = `<${NYMTC_URL}|NYMTC's Hub Bound Travel page>`

export function alert(check: Check, now: Date): Post | undefined {
  const when = etLabel(now)
  switch (check.kind) {
    case 'error': return { emoji: ':warning:', text: `Couldn't check ${PAGE_LINK} (${when}): ${esc(check.error)}` }
    case 'unrecognized': return { emoji: ':warning:', text: `${PAGE_LINK} doesn't list the 2024 report anymore (${when}), so the watcher can't tell whether 2025 is out. The page may have moved.` }
    default: return undefined
  }
}

export type PollResult =
  | { action: 'already-announced' }
  | { action: 'announced', match: string }
  | { action: 'logged', threadTs: string, logTs: string, polls: number, check: string, alertTs?: string }

export async function poll({ slack, channel, fetchPage, now }: {
  slack: SlackCall
  channel: string
  fetchPage: () => Promise<string>
  now: Date
}): Promise<PollResult> {
  const { bot_id: botId, scopes } = await slack('auth.test') as { bot_id: string, scopes: string[] }
  const canCustomize = scopes.includes('chat:write.customize')
  const post = async (p: Post, threadTs?: string) => (await slack('chat.postMessage', {
    channel, ...(threadTs ? { thread_ts: threadTs } : {}), ...postFields(p, canCustomize),
    unfurl_links: 'false', unfurl_media: 'false',
  }) as { ts: string }).ts
  const { messages } = await slack('conversations.history', { channel, limit: 50 }) as { messages: SlackMessage[] }
  const own = messages.filter(m => m.bot_id === botId)
  if (own.some(m => m.text?.includes(FOUND_MARKER))) {
    return { action: 'already-announced' }
  }

  let check: Check
  try {
    check = checkPage(await fetchPage())
  } catch (e) {
    check = { kind: 'error', error: e instanceof Error ? e.message : String(e) }
  }
  if (check.kind === 'found') {
    await post({
      emoji: ':rocket:',
      text: `*${FOUND_MARKER}* appears to be published! <${NYMTC_URL}|The page> mentions \`${check.match}\`.`,
    })
    return { action: 'announced', match: check.match }
  }

  const alertPost = alert(check, now)
  const alertTs = alertPost && await post(alertPost)

  const op = own.find(m => m.text?.includes(WATCH_MARKER))
  const prev = op?.text?.match(POLLED_RE)
  const polls = (prev ? Number(prev[1]) : op?.reply_count ?? 0) + 1
  const line = logLine(check, now)
  let threadTs: string
  let logTs: string
  if (!op) {
    threadTs = await post(watchOp(polls, now))
    logTs = await post({ text: line }, threadTs)
  } else {
    threadTs = op.ts
    // The thread's newest reply, if it's this app's log and has room, gets the line.
    let last: SlackMessage | undefined
    if (op.latest_reply) {
      const { messages: replies } = await slack('conversations.replies', {
        channel, ts: op.ts, oldest: op.latest_reply, inclusive: 'true', limit: 1,
      }) as { messages: SlackMessage[] }
      last = replies.find(m => m.ts === op.latest_reply)
    }
    if (last?.bot_id === botId && last.text && isLog(last.text) && last.text.length + 1 + line.length <= LOG_MAX) {
      logTs = last.ts
      await slack('chat.update', { channel, ts: logTs, text: `${last.text}\n${line}` })
    } else {
      logTs = await post({ text: line }, threadTs)
    }
    // An edit can't change the avatar, so an OP keeps the form it was posted in
    // (status emoji as avatar, or leading its text).
    const { emoji, text } = watchOp(polls, now)
    const lead = op.text?.startsWith(`${emoji} `) ? `${emoji} ` : ''
    await slack('chat.update', { channel, ts: threadTs, text: lead + text })
  }
  return { action: 'logged', threadTs, logTs, polls, check: check.kind, ...(alertTs ? { alertTs } : {}) }
}

export async function fetchNymtcPage(fetcher: typeof fetch = fetch): Promise<string> {
  const res = await fetcher(NYMTC_URL, { headers: { 'User-Agent': 'hbt.hccs.dev NYMTC report watcher' } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.text()
}
