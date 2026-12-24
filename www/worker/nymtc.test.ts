import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SlackApiError, type Msg, type MsgLike } from '@open-athena/thrds'
import { checkPage, etLabel, FOUND_MARKER, FOUND_RE, LOG_MAX, logReplies, NEW_WATCH, poll, WATCH_MARKER, watchSlack, type WatchSlack, type WatchState } from './nymtc'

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

const NOW = new Date('2026-12-17T12:00:00Z')
const URL_ = 'https://www.nymtc.org/hub-bound-travel'
const THREAD = '1797183781.603139'
const NEW_THREAD = '1797500000.000100'
const POSTED = '1797500000.000001'

const line = (day: number) => `Dec ${day}, 7:00 AM · no report`
/** Six checks in, Dec 11–16 */
const STATE: WatchState = { thread: THREAD, polls: 6, log: [11, 12, 13, 14, 15, 16].map(line) }
const op = (polls: number): Msg => ({ iconEmoji: ':hourglass_flowing_sand:', text: `${WATCH_MARKER}. Polled ${polls}x, last Dec 17, 7:00 AM :thread:` })

type Call = ['post', Msg] | ['sync', MsgLike[], string | undefined]

/** Records `poll`'s Slack calls: a post returns `POSTED`, a sync its thread (`NEW_THREAD` for a new one). */
function fakeSlack(): { slack: WatchSlack, calls: Call[] } {
  const calls: Call[] = []
  return {
    calls,
    slack: {
      async post(msg) { calls.push(['post', msg]); return POSTED },
      async sync(messages, thread) { calls.push(['sync', messages, thread]); return thread ?? NEW_THREAD },
    },
  }
}

const run = (slack: WatchSlack, { state = STATE, page = PAGE }: { state?: WatchState, page?: string } = {}) =>
  poll({ slack, state, fetchPage: async () => page, now: NOW })

describe('poll', () => {
  it('adds a line to its log, and bumps the OP', async () => {
    const { slack, calls } = fakeSlack()
    expect(await run(slack)).toEqual({
      result: { action: 'logged', thread: THREAD, polls: 7, check: 'absent' },
      state: { thread: THREAD, polls: 7, log: [11, 12, 13, 14, 15, 16, 17].map(line) },
    })
    expect(calls).toEqual([['sync', [op(7), [11, 12, 13, 14, 15, 16, 17].map(line).join('\n')], THREAD]])
  })

  it('starts a thread, with a ⏳ avatar, on its first run', async () => {
    const { slack, calls } = fakeSlack()
    expect(await run(slack, { state: NEW_WATCH })).toEqual({
      result: { action: 'logged', thread: NEW_THREAD, polls: 1, check: 'absent' },
      state: { thread: NEW_THREAD, polls: 1, log: [line(17)] },
    })
    expect(calls).toEqual([['sync', [op(1), line(17)], undefined]])
  })

  it('announces the report in a new post, with a 🚀 avatar', async () => {
    const { slack, calls } = fakeSlack()
    const page = PAGE.replace('2024 Hub Bound Travel Report', '2025 Hub Bound Travel Report')
    expect(await run(slack, { page })).toEqual({
      result: { action: 'announced', match: '2025 Hub Bound Travel' },
      state: { ...STATE, announced: POSTED },
    })
    expect(calls).toEqual([['post', {
      iconEmoji: ':rocket:',
      text: `*${FOUND_MARKER}* appears to be published! <${URL_}|The page> mentions \`2025 Hub Bound Travel\`.`,
    }]])
  })

  it('does nothing once announced, without fetching the page', async () => {
    const { slack, calls } = fakeSlack()
    const state = { ...STATE, announced: POSTED }
    const fetchPage = async (): Promise<string> => { throw new Error('should not fetch') }
    expect(await poll({ slack, state, fetchPage, now: NOW })).toEqual({ result: { action: 'already-announced' }, state })
    expect(calls).toEqual([])
  })

  it('reports a failed fetch in a new ⚠️ post, and logs it', async () => {
    const { slack, calls } = fakeSlack()
    const fetchPage = async (): Promise<string> => { throw new Error('HTTP 503 <Service Unavailable> & more') }
    const error = 'HTTP 503 &lt;Service Unavailable&gt; &amp; more'
    const logged = `Dec 17, 7:00 AM · couldn't check: ${error}`
    expect(await poll({ slack, state: STATE, fetchPage, now: NOW })).toEqual({
      result: { action: 'logged', thread: THREAD, polls: 7, check: 'error', alertTs: POSTED },
      state: { thread: THREAD, polls: 7, log: [...STATE.log, logged] },
    })
    expect(calls).toEqual([
      ['post', { iconEmoji: ':warning:', text: `Couldn't check <${URL_}|NYMTC's Hub Bound Travel page> (Dec 17, 7:00 AM): ${error}` }],
      ['sync', [op(7), [...STATE.log, logged].join('\n')], THREAD],
    ])
  })

  it("warns in a new ⚠️ post when the page doesn't list the 2024 report, and logs it", async () => {
    const { slack, calls } = fakeSlack()
    const logged = "Dec 17, 7:00 AM · page doesn't list the 2024 report"
    expect(await run(slack, { page: '<html>Page not found</html>' })).toEqual({
      result: { action: 'logged', thread: THREAD, polls: 7, check: 'unrecognized', alertTs: POSTED },
      state: { thread: THREAD, polls: 7, log: [...STATE.log, logged] },
    })
    expect(calls).toEqual([
      ['post', {
        iconEmoji: ':warning:',
        text: `<${URL_}|NYMTC's Hub Bound Travel page> doesn't list the 2024 report anymore (Dec 17, 7:00 AM), so the watcher can't tell whether 2025 is out. The page may have moved.`,
      }],
      ['sync', [op(7), [...STATE.log, logged].join('\n')], THREAD],
    ])
  })
})

describe('logReplies', () => {
  // 99 characters each: 30 fit in a reply (2,999 with their newlines), the 31st starts the next
  const lines = Array.from({ length: 31 }, (_, i) => `${String(i).padStart(2, '0')} ${'x'.repeat(96)}`)

  it(`packs lines into replies of at most ${LOG_MAX} characters`, () => {
    expect(logReplies(lines)).toEqual([lines.slice(0, 30).join('\n'), lines[30]])
  })

  it('changes only the last reply when a line is added', () => {
    expect(logReplies([...lines, 'new'])).toEqual([lines.slice(0, 30).join('\n'), `${lines[30]}\nnew`])
  })
})

describe('watchSlack', () => {
  type SyncCall = { messages: MsgLike[], threadTs?: string }

  /** A thrds client whose thread `gone` was deleted in Slack. */
  function fakeClient(gone?: string) {
    const syncs: SyncCall[] = []
    const client = {
      post: async () => ({ id: POSTED, content: '' }),
      sync: async ({ messages }: { messages: MsgLike[] }, { threadTs }: { threadTs?: string } = {}) => {
        syncs.push({ messages, ...(threadTs ? { threadTs } : {}) })
        if (threadTs === gone) throw new SlackApiError('conversations.replies', 'thread_not_found', 200)
        return { threadId: threadTs ?? NEW_THREAD, messageIds: [], actions: [] }
      },
    }
    return { client, syncs }
  }

  it('syncs the thread it was given', async () => {
    const { client, syncs } = fakeClient()
    expect(await watchSlack(client).sync(['op', 'log'], THREAD)).toBe(THREAD)
    expect(syncs).toEqual([{ messages: ['op', 'log'], threadTs: THREAD }])
  })

  it('starts a new thread when its thread was deleted in Slack', async () => {
    const { client, syncs } = fakeClient(THREAD)
    expect(await watchSlack(client).sync(['op', 'log'], THREAD)).toBe(NEW_THREAD)
    expect(syncs).toEqual([{ messages: ['op', 'log'], threadTs: THREAD }, { messages: ['op', 'log'] }])
  })
})
