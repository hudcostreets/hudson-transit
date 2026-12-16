import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkPage, etLabel, FOUND_MARKER, FOUND_RE, LOG_MAX, poll, slackCall, type SlackCall, type SlackMessage, WATCH_MARKER } from './nymtc'

// https://www.nymtc.org/hub-bound-travel, saved 2026-12-13: reports through 2024.
const PAGE = readFileSync(new URL('./fixtures/nymtc-hub-bound-travel-2026-12-13.html', import.meta.url), 'utf8')

describe('checkPage', () => {
  it('finds no 2025 report on the current page', () => {
    expect(checkPage(PAGE)).toEqual({ kind: 'absent' })
  })
  it("finds the 2024 entry's anchor texts, as they'd read for 2025", () => {
    expect(checkPage(PAGE.replaceAll('2024 Hub Bound', '2025 Hub Bound'))).toEqual({ kind: 'found', match: '2025 Hub Bound Travel' })
  })
  it("flags a page that doesn't list the 2024 report", () => {
    expect(checkPage('<html><body>Page not found</body></html>')).toEqual({ kind: 'unrecognized' })
  })
  it.each([
    // Anchor texts, in the shapes the 2014–2024 entries use
    ['<p>2025 Hub Bound Travel Report</p>', '2025 Hub Bound Travel'],
    ['<a>2025&nbsp;Hub Bound Excel Tables</a>', '2025&nbsp;Hub Bound Excel'],
    ['<a>2025 Hub Bound Travel Data</a>', '2025 Hub Bound Travel'],
    // File names, in the shapes NYMTC has used
    ['/sites/default/files/2027-03/2025%20Hub%20Bound%20Report.pdf', '2025%20Hub%20Bound%20Report'],
    ['/sites/default/files/rfp/2025%20Hub%20Bound%20Report-%203.18.27.pdf', '2025%20Hub%20Bound%20Report'],
    ['/sites/default/files/2027-03/DM_TDS_Hub_Bound_Travel_2025.zip', 'Hub_Bound_Travel_2025'],
    ['/sites/default/files/rfp/2025_HubBound_Excel.zip', '2025_HubBound_Excel'],
    ['/sites/default/files/rfp/HUBBOUND2025.zip', 'HUBBOUND2025'],
  ])('finds %s', (text, match) => {
    expect(checkPage(text)).toEqual({ kind: 'found', match })
  })
  it.each([
    '/sites/default/files/2025 Hub Bound/DM_TDS_Hub_Bound_Travel_2024.pdf',
    '/sites/default/files/rfp/2023%20Hub%20Bound%20Report-%203.18.25.pdf',
    '/sites/default/files/2026-12/2024%20Hub%20Bound%20Report.pdf',
  ])("doesn't take %s for a 2025 report", text => {
    expect(text.match(FOUND_RE)).toBeNull()
  })
})

it('etLabel', () => {
  expect(etLabel(new Date('2026-12-13T12:00:00Z'))).toBe('Dec 13, 7:00 AM')
  expect(etLabel(new Date('2027-07-04T16:05:00Z'))).toBe('Jul 4, 12:05 PM')
})

const CHANNEL = 'C0B4C1DUJGK'
const OLD_BOT = 'B05HUMG4M35' // nj-crashes "Crash Bot", which HBT used to post as
const BOT = 'B0CRZ42DFFV'
const NOW = new Date('2026-12-17T12:00:00Z')
const URL_ = 'https://www.nymtc.org/hub-bound-travel'

type Call = [string, Record<string, string | number>]

const SCOPES = ['chat:write', 'channels:history', 'chat:write.customize']

/** Records calls; answers `conversations.history` with `history`, `conversations.replies`
 * with `replies`, and each `chat.postMessage` with a fresh ts. */
function fakeSlack(history: SlackMessage[], { replies = [], scopes = SCOPES }: { replies?: SlackMessage[], scopes?: string[] } = {}): { slack: SlackCall, calls: Call[] } {
  const calls: Call[] = []
  let posted = 0
  const slack: SlackCall = async (method, args = {}) => {
    calls.push([method, args])
    switch (method) {
      case 'auth.test': return { ok: true, bot_id: BOT, scopes }
      case 'conversations.history': return { ok: true, messages: history }
      case 'conversations.replies': return { ok: true, messages: replies }
      case 'chat.postMessage': return { ok: true, ts: `1797500000.00000${++posted}` }
      default: return { ok: true }
    }
  }
  return { slack, calls }
}

const OP_TS = '1797183781.603139'
const LOG_TS = '1797336053.917469'
const op = (polls: number, { bot_id = BOT, latest_reply = LOG_TS, text = `${WATCH_MARKER}. Polled ${polls}x, last Dec 16, 7:00 AM :thread:` }: Partial<SlackMessage> = {}): SlackMessage => ({
  ts: OP_TS, bot_id, reply_count: 2, latest_reply, text,
})
const READS: Call[] = [['auth.test', {}], ['conversations.history', { channel: CHANNEL, limit: 50 }]]
const REPLIES: Call = ['conversations.replies', { channel: CHANNEL, ts: OP_TS, oldest: LOG_TS, inclusive: 'true', limit: 1 }]
const NO_UNFURL = { unfurl_links: 'false', unfurl_media: 'false' }
const LOG = 'Dec 15, 7:00 AM · no report\nDec 16, 7:00 AM · no report'
const LINE = 'Dec 17, 7:00 AM · no report'
const opUpdate = (polls: number, lead = ''): Call =>
  ['chat.update', { channel: CHANNEL, ts: OP_TS, text: `${lead}${WATCH_MARKER}. Polled ${polls}x, last Dec 17, 7:00 AM :thread:` }]
const run = (slack: SlackCall, page = PAGE) => poll({ slack, channel: CHANNEL, fetchPage: async () => page, now: NOW })

describe('poll', () => {
  it('appends a line to its log reply, and bumps the OP', async () => {
    const { slack, calls } = fakeSlack([op(6)], { replies: [op(6), { ts: LOG_TS, bot_id: BOT, text: LOG }] })
    expect(await run(slack)).toEqual({ action: 'logged', threadTs: OP_TS, logTs: LOG_TS, polls: 7, check: 'absent' })
    expect(calls).toEqual([
      ...READS,
      REPLIES,
      ['chat.update', { channel: CHANNEL, ts: LOG_TS, text: `${LOG}\n${LINE}` }],
      opUpdate(7),
    ])
  })

  it('starts a log reply when the newest reply is an old one-per-day post', async () => {
    const old = { ts: LOG_TS, bot_id: BOT, text: `<${URL_}|Dec 16, 7:00 AM> · Still no 2025 HBT report on NYMTC.` }
    const { slack, calls } = fakeSlack([op(4, { text: `${WATCH_MARKER}. Polled 4x :thread:` })], { replies: [old] })
    expect(await run(slack)).toEqual({ action: 'logged', threadTs: OP_TS, logTs: '1797500000.000001', polls: 5, check: 'absent' })
    expect(calls).toEqual([
      ...READS,
      REPLIES,
      ['chat.postMessage', { channel: CHANNEL, thread_ts: OP_TS, text: LINE, ...NO_UNFURL }],
      opUpdate(5),
    ])
  })

  it("starts a log reply after someone else's reply", async () => {
    const { slack, calls } = fakeSlack([op(6)], { replies: [{ ts: LOG_TS, text: 'any news?' }] })
    await run(slack)
    expect(calls.slice(3)).toEqual([
      ['chat.postMessage', { channel: CHANNEL, thread_ts: OP_TS, text: LINE, ...NO_UNFURL }],
      opUpdate(7),
    ])
  })

  it('starts a log reply when the current one is full', async () => {
    const full = Array(Math.ceil(LOG_MAX / LINE.length)).fill(LINE).join('\n')
    const { slack, calls } = fakeSlack([op(6)], { replies: [{ ts: LOG_TS, bot_id: BOT, text: full }] })
    await run(slack)
    expect(calls[3]).toEqual(['chat.postMessage', { channel: CHANNEL, thread_ts: OP_TS, text: LINE, ...NO_UNFURL }])
  })

  it("keeps a leading ⏳ on an OP posted before the app could set avatars", async () => {
    const { slack, calls } = fakeSlack([op(6, { text: `:hourglass_flowing_sand: ${WATCH_MARKER}. Polled 6x :thread:` })], { replies: [{ ts: LOG_TS, bot_id: BOT, text: LOG }] })
    await run(slack)
    expect(calls.at(-1)).toEqual(opUpdate(7, ':hourglass_flowing_sand: '))
  })

  it("starts a thread, with a ⏳ avatar, skipping another app's", async () => {
    const { slack, calls } = fakeSlack([
      { ts: '1797178994.966889', bot_id: BOT, text: ':test_tube: HBT Data Bot smoke test — wiring works.' },
      op(77, { bot_id: OLD_BOT }),
    ])
    expect(await run(slack)).toEqual({ action: 'logged', threadTs: '1797500000.000001', logTs: '1797500000.000002', polls: 1, check: 'absent' })
    expect(calls).toEqual([
      ...READS,
      ['chat.postMessage', { channel: CHANNEL, text: `${WATCH_MARKER}. Polled 1x, last Dec 17, 7:00 AM :thread:`, icon_emoji: ':hourglass_flowing_sand:', ...NO_UNFURL }],
      ['chat.postMessage', { channel: CHANNEL, thread_ts: '1797500000.000001', text: LINE, ...NO_UNFURL }],
    ])
  })

  it("leads the text with the status emoji when the token can't set avatars", async () => {
    const { slack, calls } = fakeSlack([], { scopes: ['chat:write', 'channels:history'] })
    await run(slack)
    expect(calls[2]).toEqual(['chat.postMessage', { channel: CHANNEL, text: `:hourglass_flowing_sand: ${WATCH_MARKER}. Polled 1x, last Dec 17, 7:00 AM :thread:`, ...NO_UNFURL }])
  })

  it('announces the report in a new post, with a 🚀 avatar', async () => {
    const { slack, calls } = fakeSlack([op(6)])
    const page = PAGE.replace('2024 Hub Bound Travel Report', '2025 Hub Bound Travel Report')
    expect(await run(slack, page)).toEqual({ action: 'announced', match: '2025 Hub Bound Travel' })
    expect(calls).toEqual([
      ...READS,
      ['chat.postMessage', {
        channel: CHANNEL,
        text: `*${FOUND_MARKER}* appears to be published! <${URL_}|The page> mentions \`2025 Hub Bound Travel\`.`,
        icon_emoji: ':rocket:',
        ...NO_UNFURL,
      }],
    ])
  })

  it('does nothing once announced, without fetching the page', async () => {
    const { slack, calls } = fakeSlack([
      { ts: '1797600000.000100', bot_id: BOT, text: `*${FOUND_MARKER}* appears to be published!` },
      op(6),
    ])
    const fetchPage = async (): Promise<string> => { throw new Error('should not fetch') }
    expect(await poll({ slack, channel: CHANNEL, fetchPage, now: NOW })).toEqual({ action: 'already-announced' })
    expect(calls).toEqual(READS)
  })

  it('reports a failed fetch in a new ⚠️ post, and logs it', async () => {
    const { slack, calls } = fakeSlack([op(6)], { replies: [{ ts: LOG_TS, bot_id: BOT, text: LOG }] })
    const fetchPage = async (): Promise<string> => { throw new Error('HTTP 503 <Service Unavailable> & more') }
    expect(await poll({ slack, channel: CHANNEL, fetchPage, now: NOW })).toEqual({
      action: 'logged', threadTs: OP_TS, logTs: LOG_TS, polls: 7, check: 'error', alertTs: '1797500000.000001',
    })
    const error = 'HTTP 503 &lt;Service Unavailable&gt; &amp; more'
    expect(calls).toEqual([
      ...READS,
      ['chat.postMessage', {
        channel: CHANNEL, icon_emoji: ':warning:', ...NO_UNFURL,
        text: `Couldn't check <${URL_}|NYMTC's Hub Bound Travel page> (Dec 17, 7:00 AM): ${error}`,
      }],
      REPLIES,
      ['chat.update', { channel: CHANNEL, ts: LOG_TS, text: `${LOG}\nDec 17, 7:00 AM · couldn't check: ${error}` }],
      opUpdate(7),
    ])
  })

  it("warns in a new ⚠️ post when the page doesn't list the 2024 report, and logs it", async () => {
    const { slack, calls } = fakeSlack([op(6)], { replies: [{ ts: LOG_TS, bot_id: BOT, text: LOG }] })
    expect(await run(slack, '<html>Page not found</html>')).toEqual({
      action: 'logged', threadTs: OP_TS, logTs: LOG_TS, polls: 7, check: 'unrecognized', alertTs: '1797500000.000001',
    })
    expect(calls[2]).toEqual(['chat.postMessage', {
      channel: CHANNEL, icon_emoji: ':warning:', ...NO_UNFURL,
      text: `<${URL_}|NYMTC's Hub Bound Travel page> doesn't list the 2024 report anymore (Dec 17, 7:00 AM), so the watcher can't tell whether 2025 is out. The page may have moved.`,
    }])
    expect(calls[4]).toEqual(['chat.update', { channel: CHANNEL, ts: LOG_TS, text: `${LOG}\nDec 17, 7:00 AM · page doesn't list the 2024 report` }])
  })
})

describe('slackCall', () => {
  it("adds auth.test's scopes from the response header", async () => {
    const fetcher = (async () => new Response(JSON.stringify({ ok: true, bot_id: BOT }), {
      headers: { 'x-oauth-scopes': 'chat:write,channels:history' },
    })) as unknown as typeof fetch
    expect(await slackCall('xoxb-test', fetcher)('auth.test')).toEqual({ ok: true, bot_id: BOT, scopes: ['chat:write', 'channels:history'] })
  })
  it('throws on ok: false', async () => {
    const fetcher = (async () => Response.json({ ok: false, error: 'not_in_channel' })) as unknown as typeof fetch
    await expect(slackCall('xoxb-test', fetcher)('conversations.history', { channel: CHANNEL })).rejects.toThrow('Slack conversations.history: not_in_channel')
  })
})
