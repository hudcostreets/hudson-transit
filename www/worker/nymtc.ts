/** Daily watch for NYMTC's 2025 Hub Bound Travel report (the Worker's cron trigger).
 *
 * Until the report appears, keep one "Watching NYMTC…" thread in #hbt-data-bot:
 * each run adds a reply and bumps the OP's "Polled Nx". When it appears, post a
 * top-level announcement; later runs see that post and do nothing.
 *
 * A post's status emoji (⏳ watching, 🚀 published, ⚠️ couldn't check) is its sender
 * avatar, rather than leading its text; plain replies keep the app's icon.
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

export const POLLED_RE = /Polled \d+x/

export const watchOp = (polls: number): Post => ({
  emoji: ':hourglass_flowing_sand:',
  text: `${WATCH_MARKER}. Polled ${polls}x :thread:`,
})

export function reply(check: PageCheck | { kind: 'error', error: string }, now: Date): Post {
  const label = `<${NYMTC_URL}|${etLabel(now)}>`
  switch (check.kind) {
    case 'absent': return { text: `${label} · Still no 2025 HBT report on NYMTC.` }
    case 'unrecognized': return { emoji: ':warning:', text: `${label} · The NYMTC page doesn't list the 2024 report anymore, so this check can't tell whether 2025 is out. The page may have moved.` }
    case 'error': return { emoji: ':warning:', text: `${label} · Couldn't check NYMTC: ${check.error}` }
    case 'found': throw new Error('a found report gets a top-level post, not a reply')
  }
}

export type PollResult =
  | { action: 'already-announced' }
  | { action: 'announced', match: string }
  | { action: 'replied', threadTs: string, polls: number, check: string }

export async function poll({ slack, channel, fetchPage, now }: {
  slack: SlackCall
  channel: string
  fetchPage: () => Promise<string>
  now: Date
}): Promise<PollResult> {
  const { bot_id: botId, scopes } = await slack('auth.test') as { bot_id: string, scopes: string[] }
  const canCustomize = scopes.includes('chat:write.customize')
  const post = (p: Post, threadTs?: string) => slack('chat.postMessage', {
    channel, ...(threadTs ? { thread_ts: threadTs } : {}), ...postFields(p, canCustomize),
  }) as Promise<{ ts: string }>
  const { messages } = await slack('conversations.history', { channel, limit: 50 }) as { messages: SlackMessage[] }
  const own = messages.filter(m => m.bot_id === botId)
  if (own.some(m => m.text?.includes(FOUND_MARKER))) {
    return { action: 'already-announced' }
  }

  let check: PageCheck | { kind: 'error', error: string }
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

  const op = own.find(m => m.text?.includes(WATCH_MARKER))
  const polls = (op?.reply_count ?? 0) + 1
  const threadTs = op ? op.ts : (await post(watchOp(polls))).ts
  await post(reply(check, now), threadTs)
  if (op?.text) {
    // Only the count changes: an edit can't change the avatar, so an OP keeps the
    // form it was posted in (status emoji as avatar, or leading its text).
    await slack('chat.update', { channel, ts: threadTs, text: op.text.replace(POLLED_RE, `Polled ${polls}x`) })
  }
  return { action: 'replied', threadTs, polls, check: check.kind }
}

export async function fetchNymtcPage(fetcher: typeof fetch = fetch): Promise<string> {
  const res = await fetcher(NYMTC_URL, { headers: { 'User-Agent': 'hbt.hccs.dev NYMTC report watcher' } })
  if (!res.ok) throw new Error(`GET ${NYMTC_URL}: HTTP ${res.status}`)
  return res.text()
}
