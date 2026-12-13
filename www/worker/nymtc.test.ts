import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkPage, etLabel, FOUND_MARKER, FOUND_RE, poll, slackCall, type SlackCall, type SlackMessage, WATCH_MARKER } from './nymtc'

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
const NOW = new Date('2026-12-14T12:00:00Z')
const LABEL = '<https://www.nymtc.org/hub-bound-travel|Dec 14, 7:00 AM>'

type Call = [string, Record<string, string | number>]

const SCOPES = ['chat:write', 'channels:history', 'chat:write.customize']

/** Records calls; answers `conversations.history` with `history`, and each `chat.postMessage` with a fresh ts. */
function fakeSlack(history: SlackMessage[], scopes = SCOPES): { slack: SlackCall, calls: Call[] } {
  const calls: Call[] = []
  let posted = 0
  const slack: SlackCall = async (method, args = {}) => {
    calls.push([method, args])
    switch (method) {
      case 'auth.test': return { ok: true, bot_id: BOT, scopes }
      case 'conversations.history': return { ok: true, messages: history }
      case 'chat.postMessage': return { ok: true, ts: `1797300000.00000${++posted}` }
      default: return { ok: true }
    }
  }
  return { slack, calls }
}

const op = (ts: string, bot_id: string, reply_count: number): SlackMessage => ({
  ts, bot_id, reply_count, text: `:hourglass_flowing_sand: ${WATCH_MARKER}. Polled ${reply_count}x :thread:`,
})
const READS: Call[] = [['auth.test', {}], ['conversations.history', { channel: CHANNEL, limit: 50 }]]

const WATCHING = `${WATCH_MARKER}. Polled 1x :thread:`
const STILL_NONE = `${LABEL} · Still no 2025 HBT report on NYMTC.`

describe('poll', () => {
  it("extends its own thread, skipping the old app's newer one", async () => {
    const { slack, calls } = fakeSlack([
      { ts: '1797178994.966889', bot_id: BOT, text: ':test_tube: HBT Data Bot smoke test (Dec 13, 11:23 AM ET) — wiring works.' },
      op('1797100000.000100', OLD_BOT, 77),
      op('1797000000.000100', BOT, 3),
    ])
    const result = await poll({ slack, channel: CHANNEL, fetchPage: async () => PAGE, now: NOW })
    expect(result).toEqual({ action: 'replied', threadTs: '1797000000.000100', polls: 4, check: 'absent' })
    expect(calls).toEqual([
      ...READS,
      ['chat.postMessage', { channel: CHANNEL, thread_ts: '1797000000.000100', text: STILL_NONE }],
      // Posted before the app could set avatars, so its ⏳ leads the text; the edit keeps that.
      ['chat.update', { channel: CHANNEL, ts: '1797000000.000100', text: `:hourglass_flowing_sand: ${WATCH_MARKER}. Polled 4x :thread:` }],
    ])
  })

  it("bumps the count of an OP whose ⏳ is its avatar", async () => {
    const { slack, calls } = fakeSlack([{ ts: '1797000000.000100', bot_id: BOT, reply_count: 1, text: WATCHING }])
    await poll({ slack, channel: CHANNEL, fetchPage: async () => PAGE, now: NOW })
    expect(calls.slice(2)).toEqual([
      ['chat.postMessage', { channel: CHANNEL, thread_ts: '1797000000.000100', text: STILL_NONE }],
      ['chat.update', { channel: CHANNEL, ts: '1797000000.000100', text: `${WATCH_MARKER}. Polled 2x :thread:` }],
    ])
  })

  it("starts a thread, with a ⏳ avatar, when only another app's exists", async () => {
    const { slack, calls } = fakeSlack([op('1785400000.000100', OLD_BOT, 77)])
    const result = await poll({ slack, channel: CHANNEL, fetchPage: async () => PAGE, now: NOW })
    expect(result).toEqual({ action: 'replied', threadTs: '1797300000.000001', polls: 1, check: 'absent' })
    expect(calls).toEqual([
      ...READS,
      ['chat.postMessage', { channel: CHANNEL, text: WATCHING, icon_emoji: ':hourglass_flowing_sand:' }],
      ['chat.postMessage', { channel: CHANNEL, thread_ts: '1797300000.000001', text: STILL_NONE }],
    ])
  })

  it('leads the text with the status emoji when the token can\'t set avatars', async () => {
    const { slack, calls } = fakeSlack([], ['chat:write', 'channels:history'])
    await poll({ slack, channel: CHANNEL, fetchPage: async () => PAGE, now: NOW })
    expect(calls.slice(2)).toEqual([
      ['chat.postMessage', { channel: CHANNEL, text: `:hourglass_flowing_sand: ${WATCHING}` }],
      ['chat.postMessage', { channel: CHANNEL, thread_ts: '1797300000.000001', text: STILL_NONE }],
    ])
  })

  it('announces the report, with a 🚀 avatar', async () => {
    const { slack, calls } = fakeSlack([op('1797000000.000100', BOT, 3)])
    const page = PAGE.replace('2024 Hub Bound Travel Report', '2025 Hub Bound Travel Report')
    const result = await poll({ slack, channel: CHANNEL, fetchPage: async () => page, now: NOW })
    expect(result).toEqual({ action: 'announced', match: '2025 Hub Bound Travel' })
    expect(calls).toEqual([
      ...READS,
      ['chat.postMessage', {
        channel: CHANNEL,
        text: `*${FOUND_MARKER}* appears to be published! <https://www.nymtc.org/hub-bound-travel|The page> mentions \`2025 Hub Bound Travel\`.`,
        icon_emoji: ':rocket:',
      }],
    ])
  })

  it('does nothing once announced, without fetching the page', async () => {
    const { slack, calls } = fakeSlack([
      { ts: '1797200000.000100', bot_id: BOT, text: `*${FOUND_MARKER}* appears to be published!` },
      op('1797000000.000100', BOT, 3),
    ])
    const fetchPage = async (): Promise<string> => { throw new Error('should not fetch') }
    expect(await poll({ slack, channel: CHANNEL, fetchPage, now: NOW })).toEqual({ action: 'already-announced' })
    expect(calls).toEqual(READS)
  })

  it('reports a failed fetch in the thread, with a ⚠️ avatar', async () => {
    const { slack, calls } = fakeSlack([op('1797000000.000100', BOT, 3)])
    const fetchPage = async (): Promise<string> => { throw new Error('GET https://www.nymtc.org/hub-bound-travel: HTTP 503') }
    const result = await poll({ slack, channel: CHANNEL, fetchPage, now: NOW })
    expect(result).toEqual({ action: 'replied', threadTs: '1797000000.000100', polls: 4, check: 'error' })
    expect(calls[2]).toEqual(['chat.postMessage', {
      channel: CHANNEL, thread_ts: '1797000000.000100', icon_emoji: ':warning:',
      text: `${LABEL} · Couldn't check NYMTC: GET https://www.nymtc.org/hub-bound-travel: HTTP 503`,
    }])
  })

  it("warns when the page doesn't list the 2024 report", async () => {
    const { slack, calls } = fakeSlack([op('1797000000.000100', BOT, 3)])
    const result = await poll({ slack, channel: CHANNEL, fetchPage: async () => '<html>Page not found</html>', now: NOW })
    expect(result).toEqual({ action: 'replied', threadTs: '1797000000.000100', polls: 4, check: 'unrecognized' })
    expect(calls[2]).toEqual(['chat.postMessage', {
      channel: CHANNEL, thread_ts: '1797000000.000100', icon_emoji: ':warning:',
      text: `${LABEL} · The NYMTC page doesn't list the 2024 report anymore, so this check can't tell whether 2025 is out. The page may have moved.`,
    }])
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
